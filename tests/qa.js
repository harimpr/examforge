// Automated QA: starts local server, drives API workflow + limit/security tests.
const { spawn } = require('child_process');
const PORT = 3107, BASE = `http://localhost:${PORT}`;
const TEXT = `The Constitution of India came into force on 26 January 1950 and India became a republic. Fundamental Rights are given in Part III of the Constitution of India. The President of India is elected by an electoral college consisting of elected members. Tamil Nadu has 234 Assembly constituencies and its capital is Chennai city. The Kaveri river flows through Tamil Nadu and Karnataka states in southern India. The Brihadeeswarar Temple in Thanjavur was built by Raja Raja Chola the First. The Reserve Bank of India was established in the year 1935 under British rule. Photosynthesis is the process by which green plants prepare food using sunlight. Water boils at one hundred degrees Celsius at standard atmospheric pressure level. The Nilgiri tahr is the state animal of Tamil Nadu and lives in the Western Ghats.`;
let pass = 0, fail = 0;
function check(name, cond, extra = '') { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } }
async function post(action, payload) {
  const r = await fetch(`${BASE}/api/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const t = await r.text(); let data; try { data = JSON.parse(t); } catch { data = t; }
  return { status: r.status, data, headers: r.headers };
}
async function main() {
  const env = { ...process.env, PORT: String(PORT) };
  delete env.OPENAI_API_KEY; delete env.SUPABASE_URL; delete env.SUPABASE_SERVICE_ROLE_KEY; delete env.ACCESS_CODES;
  const srv = spawn('node', ['server.js'], { env, stdio: 'pipe' });
  try {
    await new Promise(r => setTimeout(r, 800));
    const home = await (await fetch(BASE + '/')).text();
    check('home loads, branding + limited badge', home.includes('EXAMFORGE AI') && home.includes('LIMITED EDITION'));
    check('no admin UI', !/admin/i.test(home));
    check('mobile viewport meta', home.includes('width=device-width'));
    check('labels present (a11y)', home.includes('for="exam"') && home.includes('aria-label="Main"'));
    const admin = await fetch(BASE + '/admin');
    check('admin page 404', admin.status === 404);
    const dev = 'qa-device-001';
    let s = await post('session', { deviceId: dev });
    check('session demo/offline labelled', s.data.mode === 'demo-no-database' && s.data.aiMode === 'offline-draft' && s.data.uploadsLeft === 3);
    let up = await post('upload', { deviceId: dev, name: 'notes', text: TEXT });
    check('upload 1 ok, left=2', up.status === 200 && up.data.uploadsLeft === 2, JSON.stringify(up.data));
    let short = await post('upload', { deviceId: dev, name: 'x', text: 'too short' });
    check('short text rejected, no count used', short.status === 400);
    let gen = await post('generate', { deviceId: dev, exam: 'TNPSC Group 4', subject: 'GS', topic: '<script>alert(1)</script>', count: 10, difficulty: 'Mixed', language: 'English', text: TEXT });
    check('generate 10 offline questions', gen.status === 200 && gen.data.questions.length === 10, JSON.stringify(gen.data).slice(0, 200));
    check('questions have 4 options + correctIndex', gen.data.questions.every(q => q.options.length === 4 && q.correctIndex >= 0 && q.correctIndex < 4));
    check('verification pending, warning shown', gen.data.questions.every(q => q.verification === 'pending') && /not externally verified/i.test(gen.data.warning));
    let over = await post('generate', { deviceId: dev, count: 25, text: TEXT });
    check('>10 questions blocked with upgrade', over.status === 400 && over.data.upgrade === true);
    let paper = await post('download-paper', { deviceId: dev, title: 'Test <script>alert(2)</script>', questions: gen.data.questions });
    check('question paper download ok', paper.status === 200 && String(paper.data).includes('Question Paper') || String(paper.data).includes('Mock Test'));
    check('paper has no answers/explanations', !String(paper.data).includes('Correct answer') && !String(paper.data).includes('Offline draft'));
    check('paper XSS escaped', !String(paper.data).includes('<script>alert(2)</script>'));
    for (const a of ['admin', 'download-answer-key', 'download-solutions', 'download-package']) {
      const r = await post(a, { deviceId: dev, questions: gen.data.questions });
      check(`${a} blocked 404`, r.status === 404);
    }
    let res = await post('result', { deviceId: dev, result: { exam: 'TNPSC Group 4', score: 7, total: 10, correct: 7, wrong: 2, unanswered: 1, accuracy: 78, timeTakenSec: 300 } });
    check('result saved to history', res.status === 200 && res.data.history.length === 1);
    await post('upload', { deviceId: dev, name: 'n2', text: TEXT });
    let up3 = await post('upload', { deviceId: dev, name: 'n3', text: TEXT });
    check('upload 3 ok, left=0', up3.status === 200 && up3.data.uploadsLeft === 0);
    let up4 = await post('upload', { deviceId: dev, name: 'n4', text: TEXT });
    check('4th upload blocked upgrade', up4.status === 403 && up4.data.upgrade === true);
    let bad = await post('session', { deviceId: '!!' });
    check('invalid device rejected', bad.status === 400);
    let huge = await post('upload', { deviceId: 'qa-device-002', name: 'big', text: 'word '.repeat(120000) });
    check('huge material rejected 413', huge.status === 413);
    console.log(`\nQA RESULT: ${pass} passed, ${fail} failed`);
    process.exitCode = fail ? 1 : 0;
  } finally { srv.kill(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
