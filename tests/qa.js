// Automated QA: starts local server, drives API workflow + limit/security tests.
const { spawn } = require('child_process');
const http = require('http');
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
    check('submit uses inline confirmation, no native confirm/alert', home.includes('id="submit-confirm"') && home.includes('id="confirm-submit"') && home.includes('id="cancel-submit"') && !home.includes('confirm(') && !home.includes('alert('));
    check('submit double-click guard + error surface', home.includes('submitted || submitting') && home.includes('could not be saved to history'));
    check('auto-submit on timer expiry wired', home.includes('submit(true)'));
    check('student wording has no owner tech names', !/Supabase|OPENAI_API_KEY|Vercel/.test(home));
    check('friendly trial/practice wording', home.includes('Free trial mode') && home.includes('Practice mode'));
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
    // Submit regression: short material -> fewer questions with clear count note
    const SHORT = TEXT.split('. ').slice(0,5).join('. ') + '.';
    let genShort = await post('generate', { deviceId: 'qa-device-003', count: 10, text: SHORT });
    check('short material makes fewer, countNote explains', genShort.status === 200 && genShort.data.generated < 10 && /asked for 10/.test(genShort.data.countNote) && /more study text/.test(genShort.data.countNote), JSON.stringify(genShort.data).slice(0,300));
    check('generate warning student-friendly', !/OPENAI|Vercel|Supabase/.test(genShort.data.warning));
    // Submit flow: answered+unanswered+marked scenario saved, history + dashboard counts update
    let res = await post('result', { deviceId: dev, result: { exam: 'TNPSC Group 4', score: 7, total: 10, correct: 7, wrong: 2, unanswered: 1, accuracy: 78, timeTakenSec: 300 } });
    check('result saved to history', res.status === 200 && res.data.history.length === 1);
    let hist = await post('history', { deviceId: dev });
    check('history endpoint shows submitted test', hist.data.history.length === 1 && hist.data.history[0].score === 7);
    let sess2 = await post('session', { deviceId: dev });
    check('dashboard session reflects uploads after submit', sess2.data.uploadsUsed === 1 && sess2.data.uploadsLeft === 2);
    await post('upload', { deviceId: dev, name: 'n2', text: TEXT });
    let up3 = await post('upload', { deviceId: dev, name: 'n3', text: TEXT });
    check('upload 3 ok, left=0', up3.status === 200 && up3.data.uploadsLeft === 0);
    let up4 = await post('upload', { deviceId: dev, name: 'n4', text: TEXT });
    check('4th upload blocked upgrade', up4.status === 403 && up4.data.upgrade === true);
    let bad = await post('session', { deviceId: '!!' });
    check('invalid device rejected', bad.status === 400);
    let huge = await post('upload', { deviceId: 'qa-device-002', name: 'big', text: 'word '.repeat(120000) });
    check('huge material rejected 413', huge.status === 413);

    // ---- Supabase mock scenarios: success (new + legacy keys) and failure fallback ----
    async function startApp(port, extraEnv) {
      const e = { ...process.env, PORT: String(port) };
      delete e.OPENAI_API_KEY; delete e.ACCESS_CODES; delete e.SUPABASE_SECRET_KEY;
      Object.assign(e, extraEnv);
      const proc = spawn('node', ['server.js'], { env: e, stdio: 'pipe' });
      await new Promise(r => setTimeout(r, 700));
      return proc;
    }
    async function postTo(port, action, payload) {
      const r = await fetch(`http://localhost:${port}/api/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const t = await r.text(); let data; try { data = JSON.parse(t); } catch { data = t; }
      return { status: r.status, data };
    }
    // Mock PostgREST: behaviour by path prefix /ok /auth401 /missing ; records headers
    const seen = [];
    const rows = new Map();
    const mock = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      seen.push({ path: u.pathname, apikey: req.headers.apikey || null, auth: req.headers.authorization || null, method: req.method });
      res.setHeader('Content-Type', 'application/json');
      if (u.pathname.startsWith('/auth401/')) { res.statusCode = 401; return res.end(JSON.stringify({ message: 'Invalid API key' })); }
      if (u.pathname.startsWith('/missing/')) { res.statusCode = 404; return res.end(JSON.stringify({ code: 'PGRST205', message: "Could not find the table 'public.examforge_students'" })); }
      if (req.method === 'GET') {
        const m = /device_id=eq\.([^&]+)/.exec(u.search);
        const row = m && rows.get(decodeURIComponent(m[1]));
        return res.end(JSON.stringify(row ? [row] : []));
      }
      let raw = ''; req.on('data', c => raw += c); req.on('end', () => {
        const b = JSON.parse(raw || '{}');
        rows.set(b.device_id, { device_id: b.device_id, uploads: b.uploads || 0, history: b.history || [], updated_at: new Date().toISOString() });
        res.statusCode = 201; res.end(JSON.stringify([rows.get(b.device_id)]));
      });
    });
    await new Promise(r => mock.listen(3199, r));
    const procs = [];
    try {
      // 1) New sb_secret_ key, env pasted with quotes/spaces and /rest/v1 suffix
      procs.push(await startApp(3201, { SUPABASE_URL: '  "http://localhost:3199/ok/rest/v1/"  ', SUPABASE_SERVICE_ROLE_KEY: " 'sb_secret_testkey123' " }));
      let h = await (await fetch('http://localhost:3201/api/health')).json();
      check('health ok with sb_secret key', h.ok === true && h.supabaseConfigured && h.supabaseReachable && h.tablesOk && h.keyKind === 'secret' && h.errorCategory === null, JSON.stringify(h));
      check('health leaks no key or host', !JSON.stringify(h).includes('sb_secret_testkey') && !JSON.stringify(h).includes('localhost'));
      let upSb = await postTo(3201, 'upload', { deviceId: 'sb-device-001', name: 'n', text: TEXT });
      check('upload works in database mode', upSb.status === 200 && upSb.data.uploadsLeft === 2, JSON.stringify(upSb.data));
      check('sb_secret sent as apikey only, no Bearer', seen.some(x => x.apikey === 'sb_secret_testkey123' && x.auth === null));
      let sessSb = await postTo(3201, 'session', { deviceId: 'sb-device-001' });
      check('database mode + counts persist', sessSb.data.mode === 'database' && sessSb.data.uploadsUsed === 1);
      // 2) Legacy service_role JWT: Bearer expected
      const jwtPayload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
      const legacyJwt = `eyJhbGciOiJIUzI1NiJ9.${jwtPayload}.fakesig`;
      procs.push(await startApp(3202, { SUPABASE_URL: 'http://localhost:3199/ok', SUPABASE_SERVICE_ROLE_KEY: legacyJwt }));
      h = await (await fetch('http://localhost:3202/api/health')).json();
      check('health ok with legacy service_role JWT', h.ok === true && h.keyKind === 'legacy_service_role', JSON.stringify(h));
      check('legacy JWT sent as Bearer + apikey', seen.some(x => x.apikey === legacyJwt && x.auth === `Bearer ${legacyJwt}`));
      // 3) Publishable key = wrong type
      procs.push(await startApp(3203, { SUPABASE_URL: 'http://localhost:3199/ok', SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_testkey' }));
      h = await (await fetch('http://localhost:3203/api/health')).json();
      check('health flags publishable key', h.ok === false && h.errorCategory === 'wrong_key_type' && h.keyKind === 'publishable', JSON.stringify(h));
      // 4) 401 auth failure -> fallback, students still practise
      procs.push(await startApp(3204, { SUPABASE_URL: 'http://localhost:3199/auth401', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_badkey' }));
      h = await (await fetch('http://localhost:3204/api/health')).json();
      check('health auth_failed on 401', h.ok === false && h.errorCategory === 'auth_failed' && h.tablesOk === false, JSON.stringify(h));
      let sessFb = await postTo(3204, 'session', { deviceId: 'fb-device-001' });
      check('fallback session counts not dashes', sessFb.data.mode === 'fallback-database-unavailable' && sessFb.data.uploadsLeft === 3);
      let upFb = await postTo(3204, 'upload', { deviceId: 'fb-device-001', name: 'n', text: TEXT });
      let genFb = await postTo(3204, 'generate', { deviceId: 'fb-device-001', count: 10, text: TEXT });
      check('fallback upload+generate still work', upFb.status === 200 && genFb.status === 200 && genFb.data.questions.length === 10);
      // 5) Table missing -> health table_missing + fallback
      procs.push(await startApp(3205, { SUPABASE_URL: 'http://localhost:3199/missing', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_testkey123' }));
      h = await (await fetch('http://localhost:3205/api/health')).json();
      check('health table_missing when schema not run', h.ok === false && h.errorCategory === 'table_missing', JSON.stringify(h));
      let upMiss = await postTo(3205, 'upload', { deviceId: 'miss-device-1', name: 'n', text: TEXT });
      check('table-missing fallback upload works', upMiss.status === 200);
      // 6) Network failure -> health network + fallback
      procs.push(await startApp(3206, { SUPABASE_URL: 'https://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_testkey123' }));
      h = await (await fetch('http://localhost:3206/api/health')).json();
      check('health network on unreachable DB', h.ok === false && h.errorCategory === 'network' && h.supabaseReachable === false, JSON.stringify(h));
      let upNet = await postTo(3206, 'upload', { deviceId: 'net-device-01', name: 'n', text: TEXT });
      check('network fallback upload works', upNet.status === 200);
      // 7) Invalid URL + not configured
      procs.push(await startApp(3207, { SUPABASE_URL: 'not-a-url', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_testkey123' }));
      h = await (await fetch('http://localhost:3207/api/health')).json();
      check('health invalid_url', h.ok === false && h.errorCategory === 'invalid_url', JSON.stringify(h));
      h = await (await fetch(BASE + '/api/health')).json();
      check('health not_configured in demo', h.supabaseConfigured === false && h.errorCategory === 'not_configured' && h.mode === 'demo-no-database', JSON.stringify(h));
    } finally { procs.forEach(pr => pr.kill()); mock.close(); }
    console.log(`\nQA RESULT: ${pass} passed, ${fail} failed`);
    process.exitCode = fail ? 1 : 0;
  } finally { srv.kill(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
