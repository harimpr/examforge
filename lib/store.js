// Storage: Supabase REST when configured, else in-memory demo store.
const mem = new Map();
function sb() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url: url.replace(/\/$/, ''), key } : null;
}
async function sbFetch(path, opts = {}) {
  const { url, key } = sb();
  const r = await fetch(`${url}/rest/v1/${path}`, {
    ...opts,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opts.headers || {}) },
  });
  if (!r.ok) throw new Error(`Supabase error ${r.status}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
async function getStudent(deviceId) {
  if (sb()) {
    const rows = await sbFetch(`examforge_students?device_id=eq.${encodeURIComponent(deviceId)}&select=*`);
    if (rows && rows[0]) return { deviceId, uploads: rows[0].uploads || 0, history: rows[0].history || [] };
    const created = await sbFetch('examforge_students', { method: 'POST', body: JSON.stringify({ device_id: deviceId, uploads: 0, history: [] }) });
    return { deviceId, uploads: 0, history: [] };
  }
  if (!mem.has(deviceId)) mem.set(deviceId, { deviceId, uploads: 0, history: [] });
  return mem.get(deviceId);
}
async function saveStudent(s) {
  if (sb()) {
    await sbFetch(`examforge_students?device_id=eq.${encodeURIComponent(s.deviceId)}`, {
      method: 'PATCH', body: JSON.stringify({ uploads: s.uploads, history: s.history, updated_at: new Date().toISOString() }),
    });
  } else mem.set(s.deviceId, s);
  return s;
}
module.exports = { getStudent, saveStudent, hasDb: () => !!sb() };
