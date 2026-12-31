// Address lookup server for the water reuse simulator. Also serves the website, so one small machine can run both.
// Keys come from environment variables. Addresses are used for the lookup only: never logged, never saved.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import net from 'node:net';
import { find, street, isStreet, abroad } from './lib/place.js';
import { lookup, PARTS } from './lib/jobs.js';
import { sweep } from './lib/cache.js';
const env = process.env, PORT = Number(env.PORT) || 8080, SITE = path.resolve(env.SITE_DIR || './site'), ORIGIN = (env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean), PER_DAY = Number(env.LOOKUPS_PER_DAY) || 20, PER_MIN = Number(env.SUGGESTIONS_PER_MINUTE) || 60, BUSY = Number(env.LOOKUPS_AT_ONCE) || 6, TRUST = env.TRUST_PROXY === '1', IPH = (env.CLIENT_IP_HEADER || '').toLowerCase();
const salt = crypto.randomBytes(16), // One IPv6 visitor usually holds a whole /64 block of addresses, so the block counts as one visitor
  block = a => { a = String(a).replace(/^::ffff:(?=\d+\.)/, ''); if (net.isIP(a) !== 6) return a; const [h, t = ''] = a.split('%')[0].split('::'), H = h ? h.split(':') : [], T = t ? t.split(':') : []; if (a.includes('::')) while (H.length + T.length < 8) H.push('0'); return [...H, ...T].slice(0, 4).map(x => parseInt(x, 16) || 0).join(':'); },
  who = q => crypto.createHash('sha256').update(salt).update(block(TRUST && (IPH ? String(q.headers[IPH] || '').trim() : String(q.headers['x-forwarded-for'] || '').split(',').pop().trim()) || q.socket.remoteAddress || '')).digest('base64').slice(0, 16);
const days = new Map(), mins = new Map(), jobs = new Map();
const spend = (m, k, max, ms) => { const t = Date.now(); let x = m.get(k); if (!x || t > x.t) m.set(k, x = { n: 0, t: t + ms }); if (x.n >= max) return false; x.n++; return true; };
setInterval(() => { const t = Date.now(); for (const m of [days, mins]) for (const [k, x] of m) if (t > x.t) m.delete(k); for (const [k, j] of jobs) if (t - j.t > 9e5) jobs.delete(k); }, 6e4).unref(); setInterval(sweep, 864e5).unref(); sweep();
// Error log: errors.txt, kept under 200 KB. Never holds an address, a project or a message that could quote one
const T0 = Date.now(), ELOG = path.resolve(env.ERROR_LOG || './errors.txt'), errs = [], recent = () => errs.filter(t => Date.now() - t < 864e5).length;
function logError(...f) { errs.push(Date.now()); if (errs.length > 1000) errs.shift(); try { if (fs.existsSync(ELOG) && fs.statSync(ELOG).size > 2e5) fs.renameSync(ELOG, ELOG.replace(/\.txt$/, '') + '-older.txt'); fs.appendFileSync(ELOG, [new Date().toISOString(), ...f].join('\t') + '\n'); } catch (e) {} }
const fault = (where, e) => { const m = /([\w-]+\.js):(\d+)/.exec(e && e.stack || '') || []; logError(where, e && e.name || 'Error', m[1] || '-', m[2] || '-'); };
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
// Sent with every answer. The site can't be shown inside another website, and browsers that reached it over https keep using https
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'", 'Strict-Transport-Security': 'max-age=31536000' };
class Bad extends Error {} // a request the visitor's side got wrong. Only these messages are sent back
const send = (r, s, o, h = {}) => { r.writeHead(s, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...SAFE, ...h }); r.end(JSON.stringify(o)); };
const body = q => new Promise((ok, no) => { let n = 0; const L = []; q.on('data', b => { n += b.length; if (n > 4000) { L.length = 0; no(new Bad('That request is too long.')); if (n > 1e6) q.destroy(); } else L.push(b); }); q.on('end', () => { try { const o = JSON.parse(Buffer.concat(L).toString('utf8') || '{}'); if (!o || typeof o !== 'object' || Array.isArray(o)) throw 0; ok(o); } catch (e) { no(new Bad('That request can\'t be read.')); } }); q.on('error', no); });
const ABROAD = 'The address lookup covers US addresses only for now. You can still enter each value yourself.';
async function api(q, r, u) {
  const o = q.headers.origin, same = !o || (() => { try { return new URL(o).host === q.headers.host; } catch (e) { return false; } })(), h = o && ORIGIN.includes(o) ? { 'Access-Control-Allow-Origin': o, Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST' } : {}; if (!same && !h.Vary) return send(r, 403, { error: 'This website isn\'t on the server\'s list.' }); if (q.method === 'OPTIONS') { r.writeHead(204, h); return r.end(); }
  // For an uptime check: answers quickly and shows no private data
  if (u.pathname === '/api/health') return send(r, 200, { ok: true, hours: +((Date.now() - T0) / 36e5).toFixed(1), errors24h: recent(), lookupsRunning: [...jobs.values()].filter(j => !j.done).length }, h);
  // A short report from a page that broke. Only these fields are kept, and each is checked, so typed text can't get in
  if (u.pathname === '/api/error' && q.method === 'POST') { if (!spend(mins, 'e' + who(q), 5, 6e4)) return send(r, 429, { ok: false }, h); const b = await body(q), w = (x, re) => re.test(String(x ?? '')) ? String(x) : '-'; logError('page', w(b.kind, /^[A-Za-z]{1,30}$/), w(b.file, /^[a-z-]{1,30}\.js$/), w(b.line, /^\d{1,6}$/), w(b.screen, /^(building|treatment|report|defaults)$/)); return send(r, 200, { ok: true }, h); }
  if (u.pathname === '/api/status') return send(r, 200, { ok: true, search: !!env.SEARCH_API_KEY, power: !!env.EIA_API_KEY }, h);
  // Typed text comes in the body, not the web address, so it can't end up in an access log
  if (u.pathname === '/api/suggest' && q.method === 'POST') { if (!spend(mins, who(q), PER_MIN, 6e4)) return send(r, 429, { error: 'Too many searches in a minute. Wait a moment.' }, h); const b = await body(q), t = String(b.q || '').slice(0, 200).trim(); if (t.length < 2) return send(r, 200, { list: [] }, h); if (abroad(t)) return send(r, 200, { list: [], note: ABROAD, abroad: true }, h); if (!isStreet(t)) return send(r, 200, { list: find(t) }, h); if (!b.street) return send(r, 200, { list: [], street: true }, h); try { const L = await street(t); return send(r, 200, { list: L, street: true, note: L.length ? '' : 'That street address wasn\'t found. New buildings are often missing. Try the ZIP code, or place a pin on the map.' }, h); } catch (e) { return send(r, 200, { list: [], street: true, down: true, note: 'The address service isn\'t answering. Try a ZIP code or a city, or place a pin on the map.' }, h); } }
  if (u.pathname === '/api/lookup' && q.method === 'POST') {
    const b = await body(q), lat = Number(b.lat), lon = Number(b.lon); if (!(lat > 17 && lat < 72 && lon > -180 && lon < -64)) return send(r, 400, { error: ABROAD }, h); const running = [...jobs.values()].filter(j => !j.done).length; if (running >= BUSY) return send(r, 503, { error: 'The server is busy. Try again in a minute.' }, h); if (!spend(days, who(q), PER_DAY, 864e5)) return send(r, 429, { error: `This server allows ${PER_DAY} lookups a day for each visitor. Try again tomorrow, or enter the values yourself.` }, h);
    const id = crypto.randomUUID(), j = { t: Date.now(), got: {}, done: false }, s = (x, n) => typeof b[x] === 'string' ? b[x].slice(0, n) : ''; jobs.set(id, j); const p = { lat, lon, city: s('city', 60), county: s('county', 60), st: /^[A-Z]{2}$/.test(b.st) ? b.st : '', place: s('place', 60), inCity: !!b.inCity };
    lookup(p, ['multifamily', 'office', 'hotel'].includes(b.type) ? b.type : 'multifamily', !!b.fresh, (k, v) => { j.got[k] = v; }).then(o => { j.at = o.at; }).catch(() => { j.error = 'The lookup stopped early. What was found is still shown.'; }).finally(() => { j.done = true; }); return send(r, 200, { id, parts: PARTS }, h);
  }
  const m = /^\/api\/lookup\/([\w-]{36})$/.exec(u.pathname); if (m) { const j = jobs.get(m[1]); if (!j) return send(r, 404, { error: 'That lookup has expired. Start it again.' }, h); const got = j.done ? j.got : Object.fromEntries(Object.entries(j.got).map(([k, v]) => [k, { st: v.st, on: v.on }])); send(r, 200, { done: j.done, got, error: j.error, at: j.at }, h); if (j.done) jobs.delete(m[1]); return; }
  send(r, 404, { error: 'Not found.' }, h);
}
// Text files are sent compressed. Each is packed once, then kept in memory
const PACK = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt']), packed = new Map();
function file(q, r, u) {
  let p; try { p = path.posix.normalize(decodeURIComponent(u.pathname).replace(/\\/g, '/')); } catch (e) { r.writeHead(400, SAFE); return r.end(); } if (p.includes('\0')) { r.writeHead(400, SAFE); return r.end(); } if (p.endsWith('/')) p += 'index.html'; const f = path.join(SITE, p); if (!f.startsWith(SITE + path.sep) || /(^|\/)\./.test(p)) { r.writeHead(404, SAFE); return r.end('Not found'); }
  fs.stat(f, (e, s) => {
    if (e || !s.isFile()) { r.writeHead(404, { 'Content-Type': 'text/plain', ...SAFE }); return r.end('Not found'); }
    const x = path.extname(f), h = { 'Content-Type': TYPE[x] || 'application/octet-stream', 'Cache-Control': /\?v=/.test(u.href) ? 'public, max-age=31536000, immutable' : 'no-cache', ...SAFE }, enc = PACK.has(x) && ['br', 'gzip'].find(t => new RegExp(`\\b${t}\\b(?!\\s*;\\s*q=0(\\.0*)?\\s*(,|$))`).test(q.headers['accept-encoding'] || '')); if (PACK.has(x)) h.Vary = 'Accept-Encoding';
    const go = (b, t) => { r.writeHead(200, { ...h, ...(t ? { 'Content-Encoding': t } : {}), 'Content-Length': b.length }); r.end(q.method === 'HEAD' ? undefined : b); };
    if (!enc) { r.writeHead(200, { ...h, 'Content-Length': s.size }); if (q.method === 'HEAD') return r.end(); return fs.createReadStream(f).on('error', () => r.destroy()).pipe(r); }
    const k = enc + f, c = packed.get(k); if (c && c.m === s.mtimeMs && c.n === s.size) return go(c.b, enc);
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(500, SAFE); return r.end(); } const done = (e, z) => { if (e) return go(b); packed.set(k, { b: z, m: s.mtimeMs, n: s.size }); go(z, enc); }; enc === 'br' ? zlib.brotliCompress(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }, done) : zlib.gzip(b, { level: 9 }, done); });
  });
}
const nope = r => { if (!r.headersSent) r.writeHead(400, SAFE); r.end(); };
export const server = http.createServer((q, r) => {
  let u; try { u = new URL(q.url, 'http://x'); } catch (e) { return nope(r); } // an unreadable address must never stop the server
  if (u.pathname.startsWith('/api/')) return void api(q, r, u).catch(e => { const bad = e instanceof Bad; if (!bad) fault('server', e); if (!r.headersSent) send(r, bad ? 400 : 500, { error: bad ? e.message : 'Something went wrong.' }); });
  if (!['GET', 'HEAD'].includes(q.method)) { r.writeHead(405, SAFE); return r.end(); }
  try { file(q, r, u); } catch (e) { fault('server', e); nope(r); }
});
server.requestTimeout = 20000;
process.on('unhandledRejection', e => fault('server', e)); process.on('uncaughtException', e => { fault('server', e); console.error('The server stopped because of an error. See errors.txt.'); process.exit(1); });
if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] || '')).href) server.listen(PORT, () => console.log(`Water reuse server running on port ${PORT}. Web search ${env.SEARCH_API_KEY ? 'on' : 'off'}, electricity prices ${env.EIA_API_KEY ? 'on' : 'off'}.`));
