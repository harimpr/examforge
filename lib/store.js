// Storage: Supabase REST when configured, else in-memory demo store.
// If Supabase is configured but failing, we fall back to the in-memory store
// so students can still practise; /api/health reports the DB problem to the owner.
// Trade-off: in fallback, uploads/history live only in this server instance and
// can reset when the instance restarts. Limits are therefore not durable until
// the database connection is fixed (see README-DEPLOY.md troubleshooting).
const mem = new Map();
let lastDbError = null; // { category, status } — never contains keys or URLs

function cleanEnv(v) {
  if (typeof v !== 'string') return '';
  let s = v.trim();
  // Tolerate values pasted with surrounding quotes, e.g. "https://..." or 'sb_secret_...'
  if (s.length >= 2 && ((s[0] === '"' && s.endsWith('"')) || (s[0] === "'" && s.endsWith("'")))) s = s.slice(1, -1).trim();
  return s;
}

function keyKind(key) {
  if (!key) return 'none';
  if (key.startsWith('sb_secret_')) return 'secret';
  if (key.startsWith('sb_publishable_')) return 'publishable';
  if (key.startsWith('eyJ')) {
    try {
      const payload = JSON.parse(Buffer.from(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
      if (payload.role === 'service_role') return 'legacy_service_role';
      if (payload.role === 'anon') return 'legacy_anon';
    } catch { /* fall through */ }
    return 'legacy_jwt';
  }
  return 'unknown';
}

function sbConfig() {
  const rawUrl = cleanEnv(process.env.SUPABASE_URL);
  const key = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) || cleanEnv(process.env.SUPABASE_SECRET_KEY);
  if (!rawUrl && !key) return null;
  if (!rawUrl || !key) return { invalid: 'not_configured' };
  let url = rawUrl.replace(/\/+$/, '').replace(/\/rest\/v1$/i, '').replace(/\/+$/, '');
  let parsed;
  try { parsed = new URL(url); } catch { return { invalid: 'invalid_url' }; }
  const local = ['localhost', '127.0.0.1'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) return { invalid: 'invalid_url' };
  // Note: Project URL should be just https://<ref>.supabase.co (no path).
  // Extra path is left as-is so /api/health can report the real failure.
  return { url, key, kind: keyKind(key) };
}

class DbError extends Error {
  constructor(category, status) { super(category); this.category = category; this.status = status || null; }
}

function categorize(status, bodyText) {
  const t = String(bodyText || '');
  if (status === 401 || status === 403) return 'auth_failed';
  if (status === 404 || /PGRST205|42P01|Could not find the table|relation .* does not exist/i.test(t)) return 'table_missing';
  if (/PGRST204|42703|Could not find the .* column|column .* does not exist/i.test(t)) return 'schema_mismatch';
  if (status >= 500) return 'server_error';
  return 'request_failed';
}

async function sbFetch(path, opts = {}) {
  const cfg = sbConfig();
  if (!cfg || cfg.invalid) throw new DbError(cfg ? cfg.invalid : 'not_configured');
  // New Supabase keys (sb_secret_...) are NOT JWTs: they must go only in the
  // apikey header. Sending them as Authorization: Bearer is rejected (401).
  // Legacy service_role JWTs go in both headers.
  const headers = { apikey: cfg.key, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opts.headers || {}) };
  if (cfg.kind === 'legacy_service_role' || cfg.kind === 'legacy_anon' || cfg.kind === 'legacy_jwt') {
    headers.Authorization = `Bearer ${cfg.key}`;
  }
  let r;
  try {
    r = await fetch(`${cfg.url}/rest/v1/${path}`, { ...opts, headers, signal: AbortSignal.timeout(8000) });
  } catch (e) {
    console.error('[examforge] supabase network error:', e && e.name ? e.name : 'fetch failed');
    throw new DbError('network');
  }
  const text = await r.text();
  if (!r.ok) {
    const category = categorize(r.status, text);
    // Server log only (Vercel Logs): status + category + short body. Never log keys/URL.
    console.error(`[examforge] supabase request failed status=${r.status} category=${category} keyKind=${cfg.kind} body=${text.slice(0, 300)}`);
    throw new DbError(category, r.status);
  }
  return text ? JSON.parse(text) : null;
}

function memStudent(deviceId) {
  if (!mem.has(deviceId)) mem.set(deviceId, { deviceId, uploads: 0, history: [] });
  return mem.get(deviceId);
}

async function getStudent(deviceId) {
  const cfg = sbConfig();
  if (!cfg) { lastDbError = null; return { student: memStudent(deviceId), mode: 'demo-no-database' }; }
  if (cfg.invalid) {
    lastDbError = { category: cfg.invalid, status: null };
    console.error(`[examforge] supabase config invalid category=${cfg.invalid}`);
    return { student: memStudent(deviceId), mode: 'fallback-database-unavailable' };
  }
  try {
    const rows = await sbFetch(`examforge_students?device_id=eq.${encodeURIComponent(deviceId)}&select=device_id,uploads,history`);
    lastDbError = null;
    if (rows && rows[0]) {
      const s = { deviceId, uploads: rows[0].uploads || 0, history: Array.isArray(rows[0].history) ? rows[0].history : [] };
      mem.set(deviceId, s);
      return { student: s, mode: 'database' };
    }
    await sbFetch('examforge_students?on_conflict=device_id', {
      method: 'POST',
      headers: { Prefer: 'return=representation,resolution=merge-duplicates' },
      body: JSON.stringify({ device_id: deviceId, uploads: 0, history: [] }),
    });
    const s = { deviceId, uploads: 0, history: [] };
    mem.set(deviceId, s);
    return { student: s, mode: 'database' };
  } catch (e) {
    lastDbError = { category: e.category || 'request_failed', status: e.status || null };
    return { student: memStudent(deviceId), mode: 'fallback-database-unavailable' };
  }
}

async function saveStudent(s) {
  mem.set(s.deviceId, s);
  const cfg = sbConfig();
  if (!cfg || cfg.invalid) return s;
  try {
    await sbFetch('examforge_students?on_conflict=device_id', {
      method: 'POST',
      headers: { Prefer: 'return=representation,resolution=merge-duplicates' },
      body: JSON.stringify({ device_id: s.deviceId, uploads: s.uploads, history: s.history, updated_at: new Date().toISOString() }),
    });
    lastDbError = null;
  } catch (e) {
    // Keep practising from memory; health endpoint surfaces the DB problem.
    lastDbError = { category: e.category || 'request_failed', status: e.status || null };
  }
  return s;
}

async function health() {
  const cfg = sbConfig();
  const out = {
    ok: true,
    supabaseConfigured: !!cfg && !cfg.invalid,
    supabaseReachable: false,
    tablesOk: false,
    aiConfigured: !!cleanEnv(process.env.OPENAI_API_KEY),
    accessCodesConfigured: cleanEnv(process.env.ACCESS_CODES).length > 0,
    keyKind: cfg && !cfg.invalid ? cfg.kind : 'none',
    mode: 'demo-no-database',
    errorCategory: null,
  };
  if (!cfg) { out.errorCategory = 'not_configured'; return out; }
  if (cfg.invalid) { out.ok = false; out.mode = 'fallback-database-unavailable'; out.errorCategory = cfg.invalid; return out; }
  if (cfg.kind === 'publishable' || cfg.kind === 'legacy_anon') {
    out.ok = false; out.mode = 'fallback-database-unavailable'; out.errorCategory = 'wrong_key_type';
    return out;
  }
  try {
    await sbFetch('examforge_students?select=device_id,uploads,history,updated_at&limit=1');
    out.supabaseReachable = true; out.tablesOk = true; out.mode = 'database'; out.errorCategory = null;
    lastDbError = null;
  } catch (e) {
    out.ok = false; out.mode = 'fallback-database-unavailable';
    out.errorCategory = e.category || 'request_failed';
    out.supabaseReachable = out.errorCategory !== 'network' && out.errorCategory !== 'invalid_url';
    lastDbError = { category: out.errorCategory, status: e.status || null };
  }
  return out;
}

module.exports = {
  getStudent, saveStudent, health, cleanEnv,
  hasDb: () => { const c = sbConfig(); return !!c && !c.invalid; },
  lastDbError: () => lastDbError,
};
