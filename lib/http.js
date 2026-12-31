const MAX_UPLOADS = 3, MAX_QUESTIONS = 10;
const hits = new Map();
function rateLimit(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
  const now = Date.now(), arr = (hits.get(ip) || []).filter(t => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  if (arr.length > 60) { send(res, 429, { error: 'Too many requests. Please wait a minute.' }); return false; }
  return true;
}
function send(res, status, obj) {
  res.statusCode = status; res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(obj));
}
async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 2_000_000) throw new Error('Request too large'); }
  return raw ? JSON.parse(raw) : {};
}
function accessOk(code) {
  const codes = (process.env.ACCESS_CODES || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!codes.length) return { required: false, granted: true };
  return { required: true, granted: codes.includes((code || '').trim()) };
}
function validDevice(id) { return typeof id === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(id); }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
module.exports = { MAX_UPLOADS, MAX_QUESTIONS, rateLimit, send, body, accessOk, validDevice, esc };
