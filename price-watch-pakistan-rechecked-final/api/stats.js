const crypto = require('node:crypto');
const { pipeline, json, pkDate } = require('./_redis');
const SITES = ['pricewatch', 'majorly'];

function sameSecret(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
function pairs(arr) {
  const out = [];
  for (let i = 0; i + 1 < (arr || []).length; i += 2) out.push([arr[i], Number(arr[i + 1])]);
  return out.sort((a, b) => b[1] - a[1]);
}

module.exports = async function handler(req, res) {
  const pass = process.env.STATS_PASSWORD;
  if (!pass) return json(res, 503, { error: 'Set STATS_PASSWORD in Vercel to unlock stats' });
  const given = req.headers['x-stats-key'] || '';
  if (!given || !sameSecret(given, pass)) return json(res, 401, { error: 'Wrong password' });
  const url = new URL(req.url, 'http://x');
  const site = String(url.searchParams.get('site') || SITES[0]);
  if (!SITES.includes(site)) return json(res, 400, { error: 'Unknown site' });
  try {
    const k = `v:${site}`;
    const now = new Date();
    const days = [];
    for (let i = 89; i >= 0; i--) days.push(pkDate(new Date(now.getTime() - i * 86400000)));
    const today = days[days.length - 1];
    const r = await pipeline([
      ['GET', `${k}:total`],
      ['PFCOUNT', `${k}:uv`],
      ['GET', `${k}:since`],
      ['MGET', ...days.map(d => `${k}:day:${d}`)],
      ['PFCOUNT', `${k}:uv:${today}`],
      ['HGETALL', `${k}:pages`],
      ['HGETALL', `${k}:refs`],
      ['HGETALL', `${k}:countries`],
      ['KEYS', `${k}:month:*`]
    ]);
    const monthKeys = (r[8] || []).sort();
    const monthVals = monthKeys.length ? (await pipeline([['MGET', ...monthKeys]]))[0] : [];
    return json(res, 200, {
      site,
      sites: SITES,
      since: r[2],
      total: Number(r[0] || 0),
      uniqueVisitors: Number(r[1] || 0),
      today: Number((r[3] || [])[days.length - 1] || 0),
      uniqueToday: Number(r[4] || 0),
      daily: days.map((d, i) => [d, Number((r[3] || [])[i] || 0)]),
      monthly: monthKeys.map((m, i) => [m.split(':month:')[1], Number(monthVals[i] || 0)]),
      pages: pairs(r[5]).slice(0, 25),
      referrers: pairs(r[6]).slice(0, 25),
      countries: pairs(r[7]).slice(0, 25)
    });
  } catch (err) {
    return json(res, 500, { error: err.message });
  }
};
