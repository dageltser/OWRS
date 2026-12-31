import { PAGES, FRESH } from './pages.js';
import { htmlLines, textLines, read, best, PER } from '../lib/rates.js';
export function run(show, set = PAGES) {
  const R = { first: 0, listed: 0, wrong: 0, missing: 0, n: 0, shares: [0, 0] }, rows = [];
  for (const p of set) for (const [i, [kind, type, amt, unit]] of p.want.entries()) {
    const r = read(p.html ? htmlLines(p.html) : textLines(p.text), { type, now: '2026-12-29', title: p.title, inCity: true }), L = best(r.rates.map(x => ({ ...x, url: p.url })), kind), k = L.findIndex(x => Math.abs(x.m3 - amt / PER[unit]) < .002), out = k === 0 ? 'first' : k > 0 ? 'listed' : L.length ? 'wrong' : 'missing'; R.n++; R[out]++;
    rows.push([p.id, type, kind, out]); if (show) console.log(out.padEnd(8), p.id.padEnd(26), type.padEnd(12), kind.padEnd(6), 'want', amt, unit, '| got', L.map(x => `${x.amount}/${x.unit}[${x.score}${x.date ? ' ' + x.date : ''}${x.tier ? ' ' + x.tier : ''}]`).join('  '));
    if (!i && p.share) { R.shares[1]++; const s = r.shares[0]; if (s && Math.abs(s.share - p.share) < 1e-6) R.shares[0]++; else if (show) console.log('  share', p.share, r.shares); }
  } return { R, rows };
}
if (process.argv[1].endsWith('reader.js')) { console.log(run(true).R); console.log(run(true, FRESH).R); }
