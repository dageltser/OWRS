// Every request to another website goes through here: https only, no private addresses, size and time limits, polite spacing.
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';

export const AGENT = process.env.USER_AGENT || 'WaterReuseSimulator/1.0 (address lookup)';
const block = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]) block.addSubnet(a, n, 'ipv4');
export const isPrivate = ip => {
  if (net.isIPv4(ip)) return block.check(ip, 'ipv4');
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip); if (v4) return block.check(v4[1], 'ipv4');
  return !/^[23]/.test(ip); // only global IPv6 addresses
};
// The address is checked at the moment of connecting, so a site can't pass the check and then switch
const lookup = (host, o, cb) => dns.lookup(host, { all: true }, (e, list) => {
  if (e) return cb(e); const ok = list.filter(x => !isPrivate(x.address)); if (!ok.length) return cb(new Error('That website uses a private address.'));
  return o && o.all ? cb(null, ok) : cb(null, ok[0].address, ok[0].family);
});

function once(url, { headers = {}, ms, max }) {
  return new Promise((res, rej) => {
    const u = new URL(url); if (u.protocol !== 'https:' || u.username || (u.port && u.port !== '443') || net.isIP(u.hostname.replace(/[[\]]/g, ''))) return rej(new Error('Only ordinary https addresses are allowed.'));
    const r = https.get(u, { lookup, headers: { 'User-Agent': AGENT, 'Accept-Encoding': 'gzip, br', Accept: '*/*', ...headers } }, x => {
      const s = x.statusCode; if (s >= 300 && s < 400 && x.headers.location) { x.resume(); return res({ status: s, to: new URL(x.headers.location, u).href }); }
      const enc = x.headers['content-encoding'], z = enc === 'br' ? zlib.createBrotliDecompress() : enc === 'gzip' ? zlib.createGunzip() : null, src = z ? x.pipe(z) : x, L = []; let n = 0;
      src.on('data', b => { n += b.length; if (n > max) { r.destroy(); rej(new Error('That page is too large to read.')); } else L.push(b); });
      src.on('end', () => res({ status: s, type: String(x.headers['content-type'] || ''), body: Buffer.concat(L), url: u.href })); src.on('error', rej);
    });
    const t = setTimeout(() => r.destroy(new Error('No answer in time.')), ms); r.on('close', () => clearTimeout(t)); r.on('error', rej);
  });
}
async function live(url, o = {}) {
  const ms = o.ms || 15000, max = o.max || 8e6; let u = url;
  for (let i = 0; i < 6; i++) { const r = await once(u, { headers: i && new URL(u).host !== new URL(url).host ? {} : o.headers, ms, max }); if (!r.to) return r; if (o.redirect && !(await o.redirect(r.to))) throw new Error('The page moved to a website that isn\'t official.'); u = r.to.replace(/^http:/, 'https:'); }
  throw new Error('Too many redirects.');
}
let get_ = live;
export const setFetcher = f => { get_ = f || live; }; // tests swap in recorded answers
export const get = (u, o) => get_(u, o);
// Public data services drop a connection or return a passing error now and then, so each request gets up to three tries
export async function json(u, o = {}) {
  for (let i = 0; ; i++) {
    try { const r = await get(u, o); if (r.status !== 200) throw Object.assign(new Error(`Answered with error ${r.status}.`), { final: r.status < 500 && r.status !== 429 }); const t = r.body.toString('utf8'); return o.empty && !t.trim() ? o.empty : JSON.parse(t); }
    catch (e) { if (i >= 2 || e.final || /in time|too large|private|https addresses|redirects/.test(e.message)) throw e; await new Promise(r => setTimeout(r, (o.wait ?? 1500) * (i * 2 + 1))); }
  }
}

// ---- robots.txt ----
const robots = new Map(), last = new Map();
export function parseRobots(text, agent = AGENT) {
  const me = agent.split('/')[0].toLowerCase(), G = []; let g = null, open = false;
  for (const raw of text.split(/\r?\n/)) { const l = raw.replace(/#.*/, '').trim(), m = /^([\w-]+)\s*:\s*(.*)$/.exec(l); if (!m) continue; const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!open) { g = { a: [], r: [], delay: 0 }; G.push(g); open = true; } g.a.push(v.toLowerCase()); } else if (g) { open = false; if (k === 'allow' || k === 'disallow') { if (v) g.r.push([k === 'allow', v]); } else if (k === 'crawl-delay' && +v > 0) g.delay = +v; } }
  const mine = G.filter(x => x.a.some(a => a !== '*' && me.includes(a))), use = mine.length ? mine : G.filter(x => x.a.includes('*'));
  return { rules: use.flatMap(x => x.r), delay: Math.max(0, ...use.map(x => x.delay)) };
}
const hit = (p, path) => { const end = p.endsWith('$'), q = (end ? p.slice(0, -1) : p).split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*'); return new RegExp('^' + q + (end ? '$' : '')).test(path); };
export const allowed = (R, path) => { let best = null; for (const [ok, p] of R.rules) if (hit(p, path) && (!best || p.length > best[1].length || (p.length === best[1].length && ok))) best = [ok, p]; return !best || best[0]; };
// Fetch a page from a utility's website, only if its robots.txt allows it
export async function page(url, o = {}) {
  const u = new URL(url), h = u.host; let R = robots.get(h);
  if (!R || Date.now() - R.at > 864e5) {
    try { const r = await get(`https://${h}/robots.txt`, { ms: 8000, max: 5e5 }); R = r.status === 200 ? parseRobots(r.body.toString('utf8')) : r.status >= 500 || r.status === 429 ? { rules: [[false, '/']], delay: 0 } : { rules: [], delay: 0 }; } catch (e) { throw new Error('The website did not answer.'); }
    R.at = Date.now(); robots.set(h, R); if (robots.size > 2000) robots.delete(robots.keys().next().value);
  }
  if (!allowed(R, u.pathname + u.search)) throw Object.assign(new Error('The website asks automated readers not to open this page.'), { robots: true });
  if (R.delay > 10) throw Object.assign(new Error('The website asks automated readers to go too slowly for a live lookup.'), { robots: true });
  const gap = Math.max(400, R.delay * 1000), at = Math.max(Date.now(), (last.get(h) || 0) + gap); last.set(h, at); if (last.size > 2000) last.delete(last.keys().next().value);
  if (get_ === live && at > Date.now()) await new Promise(r => setTimeout(r, at - Date.now()));
  return get(url, o);
}
export const forgetRobots = () => robots.clear();
