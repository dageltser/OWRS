// Rainfall and temperature from NOAA's National Centers for Environmental Information.
import { json } from './net.js';
import { keep } from './cache.js';
const B = 'https://www.ncei.noaa.gov/access/services/', DAY = 864e5, iso = t => new Date(t).toISOString().slice(0, 10);
export const km = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const nice = s => String(s || '').replace(/,? ([A-Z]{2}) US$/, ', $1').replace(/^(.*?)(, [A-Z]{2})?$/, (m, a, b) => a.toLowerCase().replace(/\b[a-z]/g, x => x.toUpperCase()) + (b || ''));
// Stations near a point, wider each time until some are found
async function stations(ds, lat, lon, good, extra = '') {
  for (const d of [.18, .45, 1]) {
    const w = d / Math.max(.3, Math.cos(lat / 57.3)), j = await json(`${B}search/v1/data?dataset=${ds}&bbox=${(lat + d).toFixed(3)},${(lon - w).toFixed(3)},${(lat - d).toFixed(3)},${(lon + w).toFixed(3)}&limit=${d > .5 ? 100 : 60}${extra}`, { ms: 30000, max: 3e7 });
    const L = (j.results || []).map(r => { const s = (r.stations || [])[0] || {}, c = r.location && r.location.coordinates || r.centroid; return { id: s.id || String(r.name || '').replace(/\.csv$/, ''), name: nice(s.name), km: c ? km(lat, lon, c[1], c[0]) : 999, t: Object.fromEntries((s.dataTypes || r.dataTypes || []).map(x => [x.id, x])) }; }).filter(good).sort((a, b) => a.km - b.km);
    if (L.length) return L;
  } return [];
}
const yrs = x => (Date.parse(x.endDate) - Date.parse(x.startDate)) / DAY / 365.25;
// A good record: long, nearly complete and still running. Distance counts against it.
export function rank(L, now = Date.now()) {
  return L.map(s => { const p = s.t.PRCP, y = Math.min(30, yrs(p)), late = (now - Date.parse(p.endDate)) / DAY, cov = p.coverage == null ? 80 : p.coverage; return { ...s, y, cov, late, score: y * 1.2 + (cov - 60) * .5 - s.km * .9 - (late > 200 ? 25 : 0) }; }).filter(s => s.y >= 5 && s.cov >= 60).sort((a, b) => b.score - a.score);
}
export async function rain(lat, lon, fresh) {
  const cell = `${lat.toFixed(1)},${lon.toFixed(1)}`, L = rank(await keep('st:' + cell, () => stations('daily-summaries', lat, lon, s => s.t.PRCP).then(L => L.map(s => ({ ...s, t: { PRCP: s.t.PRCP } }))), fresh)); let err;
  const end = new Date(); end.setUTCDate(end.getUTCDate() - 7); const e = iso(end), s0 = new Date(end); s0.setUTCFullYear(s0.getUTCFullYear() - 30); const s = iso(s0.getTime() + DAY);
  for (const st of L.slice(0, 4)) { try { return { id: st.id, name: st.name, km: st.km, ...await keep('rain:' + st.id, async () => { const j = await json(`${B}data/v1?dataset=daily-summaries&stations=${st.id}&startDate=${s}&endDate=${e}&dataTypes=PRCP&units=metric&format=json`, { ms: 60000, max: 2e7 }), r = pack(j); if (!r) throw new Error('The nearest rainfall records have too many gaps.'); return r; }, fresh) }; } catch (x) { err = x; } }
  throw err || new Error('No rainfall station with a good record was found nearby.');
}
// Values by day from the first reading, null where the day is missing
export function pack(j) {
  const m = new Map(); for (const r of j) { const v = r.PRCP == null || String(r.PRCP).trim() === '' ? null : Number(r.PRCP); if (v != null && isFinite(v) && v >= 0) m.set(Date.parse(r.DATE + 'T00:00:00Z') / DAY, v); } if (m.size < 365) return null;
  let a = Infinity, b = -Infinity; for (const d of m.keys()) { if (d < a) a = d; if (d > b) b = d; } const mm = []; let miss = 0; for (let d = a; d <= b; d++) { const v = m.has(d) ? m.get(d) : null; if (v == null) miss++; mm.push(v); }
  return mm.length < 1825 || miss > mm.length * .25 ? null : { start: iso(a * DAY), mm, missing: miss };
}
// Hourly readings repeat a running total within the hour, so take the largest
export function hours(j) { const o = {}; for (const r of j) { let v = r.HourlyPrecipitation; if (v == null || v === '') continue; v = /^T/i.test(v) ? 0 : parseFloat(v); if (!(v >= 0)) continue; const d = r.DATE.slice(0, 10), h = +r.DATE.slice(11, 13), a = o[d] || (o[d] = new Array(24).fill(0)); a[h] = Math.max(a[h], v); } for (const d in o) if (!o[d].some(x => x > 0)) delete o[d]; return o; }
// The search is limited to last year, so stations that have closed are left out
export async function hourly(lat, lon, end, fresh) {
  const cell = `${lat.toFixed(1)},${lon.toFixed(1)}`, y = +end.slice(0, 4), L = await keep('hst:' + cell + ':' + y, () => stations('local-climatological-data-v2', lat, lon, s => /^USW/.test(s.id), `&startDate=${y - 1}-01-01&endDate=${y - 1}-12-31`).then(L => L.filter((s, i) => L.findIndex(x => x.id === s.id) === i).slice(0, 4).map(s => ({ id: s.id, name: s.name, km: s.km }))), fresh), near = L.filter((s, i) => s.km <= 60 && L.findIndex(x => x.id === s.id) === i).slice(0, 2); let err;
  for (const s of near) try {
    const r = await keep('hr:' + s.id, async () => { const o = {}; for (const x of await Promise.all([y - 2, y - 1].map(k => json(`${B}data/v1?dataset=local-climatological-data-v2&stations=${s.id}&startDate=${k}-01-01&endDate=${k}-12-31&dataTypes=HourlyPrecipitation&units=metric&format=json`, { ms: 60000, max: 3e7, empty: [] })))) Object.assign(o, hours(x)); return { hr: o, from: `${y - 2}-01-01`, to: `${y - 1}-12-31` }; }, fresh);
    if (Object.keys(r.hr).length >= 20) return { id: s.id, name: s.name, km: s.km, ...r };
  } catch (e) { err = e; }
  if (err) throw err; return null;
}
const N = 'normals-monthly-1991-2020', NT = ['MLY-PRCP-NORMAL', 'MLY-PRCP-AVGNDS-GE001HI', 'MLY-TMIN-NORMAL', 'MLY-TMAX-NORMAL'];
export function months(j) { const o = { mm: [], d: [], lo: [], hi: [] }; for (const r of j) { const m = +r.DATE - 1; [['mm', NT[0]], ['d', NT[1]], ['lo', NT[2]], ['hi', NT[3]]].forEach(([k, n]) => { const v = Number(r[n]); if (r[n] != null && String(r[n]).trim() !== '' && isFinite(v) && v > -90) o[k][m] = v; }); } for (const k in o) if (o[k].length !== 12 || Array.from(o[k]).some(v => v == null)) o[k] = null; return o; }
export async function normals(lat, lon, fresh) {
  const cell = `${lat.toFixed(1)},${lon.toFixed(1)}`, L = await keep('nst:' + cell, () => stations(N, lat, lon, s => NT.every(k => s.t[k])).then(L => L.slice(0, 5).map(s => ({ id: s.id, name: s.name, km: s.km }))), fresh);
  for (const s of L) { const r = await keep('norm:' + s.id, async () => months(await json(`${B}data/v1?dataset=${N}&stations=${s.id}&dataTypes=${NT.join(',')}&units=metric&format=json`)), fresh); if (r.lo && r.hi) return { id: s.id, name: s.name, km: s.km, ...r }; }
  throw new Error('No station with monthly averages was found nearby.');
}
// Plant water demand (reference evapotranspiration) in mm a day, from the Hargreaves equation: FAO Irrigation and Drainage Paper 56, equations 21 to 25 and 52
export function et0(lat, lo, hi) { const f = lat * Math.PI / 180; return lo.map((a, m) => { const J = Math.round(30.4 * m + 15), dr = 1 + .033 * Math.cos(2 * Math.PI * J / 365), de = .409 * Math.sin(2 * Math.PI * J / 365 - 1.39), ws = Math.acos(Math.max(-1, Math.min(1, -Math.tan(f) * Math.tan(de)))), Ra = 24 * 60 / Math.PI * .082 * dr * (ws * Math.sin(f) * Math.sin(de) + Math.cos(f) * Math.cos(de) * Math.sin(ws)); return Math.max(0, Math.round(.0023 * ((a + hi[m]) / 2 + 17.8) * Math.sqrt(Math.max(0, hi[m] - a)) * Ra * .408 * 100) / 100); }); }
