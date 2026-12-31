const { getStudent, saveStudent, health, cleanEnv, lastDbError } = require('../lib/store');
const { offlineQuestions, aiQuestions } = require('../lib/generate');
const { MAX_UPLOADS, MAX_QUESTIONS, rateLimit, send, body, accessOk, validDevice, esc } = require('../lib/http');

module.exports = async (req, res) => {
  try {
    if (!rateLimit(req, res)) return;
    const url = new URL(req.url, 'http://localhost');
    const action = url.searchParams.get('action') || url.pathname.replace('/api/', '');
    // No admin, no answer-key/solutions/package downloads in Limited Edition.
    if (['admin', 'download-answer-key', 'download-solutions', 'download-package'].includes(action)) {
      return send(res, 404, { error: 'Not available in Limited Edition.' });
    }
    // Safe owner diagnostics: booleans + error category only, never keys/URLs.
    if (action === 'health') return send(res, 200, await health());
    const b = req.method === 'POST' ? await body(req) : {};
    const deviceId = b.deviceId || url.searchParams.get('deviceId');
    if (!validDevice(deviceId)) return send(res, 400, { error: 'Invalid device id.' });
    const access = accessOk(b.accessCode || url.searchParams.get('accessCode'));
    const { student, mode } = await getStudent(deviceId);
    const base = {
      mode,
      aiMode: cleanEnv(process.env.OPENAI_API_KEY) ? 'ai' : 'offline-draft',
      accessRequired: access.required, accessGranted: access.granted,
      uploadsUsed: student.uploads, uploadsLeft: Math.max(0, MAX_UPLOADS - student.uploads),
      maxUploads: MAX_UPLOADS, maxQuestions: MAX_QUESTIONS,
      payhipUrl: cleanEnv(process.env.PAYHIP_URL),
    };
    if (action === 'session') return send(res, 200, base);
    if (action === 'history') return send(res, 200, { ...base, history: student.history });
    if (!access.granted) return send(res, 403, { error: 'A valid access code is required. Please enter the code from your purchase.', ...base });

    if (action === 'upload') {
      const text = String(b.text || '');
      if (text.trim().length < 100) return send(res, 400, { error: 'Text is too short. Upload a text PDF or paste at least a paragraph.' });
      if (text.length > 500000) return send(res, 413, { error: 'Material too large (max 500,000 characters).' });
      if (student.uploads >= MAX_UPLOADS) return send(res, 403, { error: `Limited Edition allows ${MAX_UPLOADS} uploads. Upgrade to Full Edition for unlimited uploads.`, upgrade: true, ...base });
      student.uploads += 1; await saveStudent(student);
      return send(res, 200, { ok: true, name: String(b.name || 'Material').slice(0, 120), chars: text.length, uploadsUsed: student.uploads, uploadsLeft: MAX_UPLOADS - student.uploads });
    }
    if (action === 'generate') {
      const count = Number(b.count || 10);
      if (!Number.isInteger(count) || count < 1) return send(res, 400, { error: 'Invalid question count.' });
      if (count > MAX_QUESTIONS) return send(res, 400, { error: `Limited Edition allows maximum ${MAX_QUESTIONS} questions per generation. Upgrade for up to 100.`, upgrade: true });
      const text = String(b.text || '');
      if (text.trim().length < 100) return send(res, 400, { error: 'Upload or paste study material first.' });
      const meta = {
        exam: String(b.exam || 'TNPSC Group 4').slice(0, 60), subject: String(b.subject || 'General Studies').slice(0, 80),
        topic: String(b.topic || '').slice(0, 120), difficulty: String(b.difficulty || 'Mixed').slice(0, 20),
        language: String(b.language || 'English').slice(0, 20),
      };
      let questions, mode;
      if (cleanEnv(process.env.OPENAI_API_KEY)) {
        try { questions = await aiQuestions(text, count, meta); mode = 'ai'; }
        catch (e) { console.error('[examforge] AI generation failed, using practice mode:', e && e.message ? e.message : 'error'); questions = offlineQuestions(text, count, meta); mode = 'offline-draft'; }
      } else { questions = offlineQuestions(text, count, meta); mode = 'offline-draft'; }
      if (!questions.length) return send(res, 422, { error: 'Could not make questions from this material. Paste clearer text with full sentences.' });
      const made = questions.slice(0, MAX_QUESTIONS);
      const countNote = made.length < count ? `You asked for ${count} questions, but only ${made.length} could be made from this material. Each question needs a full sentence from your notes, so upload or paste more study text to get ${count} questions.` : '';
      return send(res, 200, { questions: made, mode, requested: count, generated: made.length, countNote, warning: mode === 'offline-draft' ? 'Practice mode: fill-in-the-blank questions made directly from your text. Answers are not externally verified — please check against your textbook or official sources.' : 'AI-generated questions. Verification pending — check answers against official sources.' });
    }
    if (action === 'result') {
      const r = b.result || {};
      const entry = {
        date: new Date().toISOString(), exam: String(r.exam || '').slice(0, 60),
        score: Number(r.score) || 0, total: Number(r.total) || 0,
        correct: Number(r.correct) || 0, wrong: Number(r.wrong) || 0,
        unanswered: Number(r.unanswered) || 0, accuracy: Number(r.accuracy) || 0,
        timeTakenSec: Number(r.timeTakenSec) || 0,
      };
      student.history = [entry, ...student.history].slice(0, 50); await saveStudent(student);
      return send(res, 200, { ok: true, history: student.history });
    }
    if (action === 'download-paper') {
      const qs = Array.isArray(b.questions) ? b.questions.slice(0, MAX_QUESTIONS) : [];
      if (!qs.length) return send(res, 400, { error: 'No questions to download.' });
      // Question paper ONLY: correct answers and explanations are stripped here.
      const items = qs.map((q, i) => `<li><p>${esc(q.question)}</p><ol type="A">${(q.options || []).slice(0, 4).map(o => `<li>${esc(o)}</li>`).join('')}</ol></li>`).join('');
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>ExamForge AI Question Paper</title><style>body{font-family:Georgia,serif;max-width:800px;margin:40px auto;padding:0 20px;color:#12233f}h1{color:#0b2a5b}li{margin:14px 0}</style></head><body><h1>EXAMFORGE AI — Limited Edition</h1><h2>${esc(b.title || 'Mock Test Question Paper')}</h2><p>Questions: ${qs.length}. Answer key and solutions are available in Full Edition.</p><ol>${items}</ol><script>window.print()</script></body></html>`;
      res.statusCode = 200; res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="examforge-question-paper.html"');
      return res.end(html);
    }
    return send(res, 404, { error: 'Unknown action.' });
  } catch (e) {
    console.error('[examforge] request failed:', e && e.stack ? e.stack.split('\n')[0] : 'unknown error');
    return send(res, 500, { error: 'Something went wrong on our side. Please try again in a minute.' });
  }
};
