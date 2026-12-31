// Runs all 50 places through the real services and writes live-results.csv. Needs the internet and your keys: npm run test:live
import fs from 'node:fs';
import { LIST } from './addresses.js';
import { find, street, isStreet, abroad } from '../lib/place.js';
import { lookup, PARTS } from '../lib/jobs.js';
import { PER } from '../lib/rates.js';
const rows = [['Group', 'Typed', 'Matched', ...Object.values(PARTS), 'Water rate check', 'Sewer rate check', 'Seconds']], sum = {}; const same = (r, a) => Math.abs(r.m3 / (a[0] / PER[a[1]]) - 1) < .01;
const grade = (r, a) => { if (!a) return 'no answer to compare'; const L = r.list || []; const i = L.findIndex(x => same(x, a)); return i === 0 ? 'first' : i > 0 ? 'lower in the list' : L.length ? 'wrong' : 'missing'; };
for (const [g, q, , w, s] of LIST) { const t = Date.now(); let m = null; if (abroad(q)) { rows.push([g, q, 'another country']); continue; } try { m = isStreet(q) ? (await street(q))[0] : find(q)[0]; } catch (e) { rows.push([g, q, 'service down']); continue; } if (!m) { rows.push([g, q, 'not found']); console.log(q, '| not found'); continue; }
  const o = await lookup({ lat: m.lat, lon: m.lon, city: m.city || (m.kind === 'zip' ? m.label.split(', ')[1] : m.label.split(',')[0]), st: m.st || m.label.slice(-2), county: m.county, place: m.place, inCity: m.inCity }, 'multifamily', false, () => {}), a = grade(o.rateW, w), b = grade(o.rateS, s); for (const [k, x] of [['water ' + a, w], ['sewer ' + b, s]]) if (x) sum[k] = (sum[k] || 0) + 1;
  rows.push([g, q, m.label, ...Object.keys(PARTS).map(k => o[k].st + (o[k].why ? ': ' + o[k].why : '')), a, b, Math.round((Date.now() - t) / 1000)]); console.log(q, '|', Object.keys(PARTS).map(k => k + ' ' + o[k].st).join(', '), '| water', a, '| sewer', b); }
fs.writeFileSync('live-results.csv', rows.map(r => r.map(x => '"' + String(x ?? '').replace(/"/g, '""') + '"').join(',')).join('\n')); console.log('\nRates compared with the hand-read answers:', sum, '\nSaved live-results.csv'); process.exit(0);
