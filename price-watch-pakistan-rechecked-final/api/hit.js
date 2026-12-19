const crypto = require('node:crypto');
const { pipeline, readBody, json, pkDate } = require('./_redis');
const SITE = 'pricewatch';
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|axios|node-fetch|go-http/i;

function clean(s, max) { return String(s || '').replace(/[\r\n\t]/g, '').slice(0, max); }

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST only' });
  const ua = String(req.headers['user-agent'] || '');
  if (!ua || BOT.test(ua)) return json(res, 200, { ok: true, skipped: 'bot' });
  try {
    let body = {};
    try { body = JSON.parse(await readBody(req) || '{}'); } catch (_) {}
    let path = clean(body.p, 120) || '/';
    if (!path.startsWith('/')) path = '/';
    let ref = 'direct';
    try {
      const host = new URL(String(body.r || '')).hostname.replace(/^www\./, '');
      const own = String(req.headers.host || '').split(':')[0];
      if (host && host !== own) ref = clean(host, 80);
    } catch (_) {}
    const country = clean(req.headers['x-vercel-ip-country'], 4) || '??';
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const visitor = crypto.createHash('sha256').update(`${SITE}|${ip}|${ua}`).digest('hex').slice(0, 24);
    const day = pkDate();
    const k = `v:${SITE}`;
    await pipeline([
      ['INCR', `${k}:total`],
      ['INCR', `${k}:day:${day}`],
      ['INCR', `${k}:month:${day.slice(0, 7)}`],
      ['HINCRBY', `${k}:pages`, path, 1],
      ['HINCRBY', `${k}:refs`, ref, 1],
      ['HINCRBY', `${k}:countries`, country, 1],
      ['PFADD', `${k}:uv`, visitor],
      ['PFADD', `${k}:uv:${day}`, visitor],
      ['SETNX', `${k}:since`, day]
    ]);
    return json(res, 200, { ok: true });
  } catch (err) {
    return json(res, 500, { error: err.message });
  }
};
