// Minimal Upstash REST client (no dependencies).
const URL_ = process.env.KV_REST_API_URL;
const TOKEN = process.env.KV_REST_API_TOKEN;

async function pipeline(commands) {
  if (!URL_ || !TOKEN) throw new Error('Database not connected (KV_REST_API_URL / KV_REST_API_TOKEN missing)');
  const res = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(commands)
  });
  if (!res.ok) throw new Error(`Database error ${res.status}`);
  const out = await res.json();
  return out.map(r => (r && 'result' in r ? r.result : null));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 10_000) reject(new Error('Body too large')); });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(payload));
}

// Dates in Pakistan time (UTC+5) so "today" matches the owner's day.
function pkDate(d = new Date()) {
  return new Date(d.getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

module.exports = { pipeline, readBody, json, pkDate };
