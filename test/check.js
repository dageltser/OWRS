// Tries the address lookup with the real services and writes address-check.txt. Run: npm run check
import fs from 'node:fs';
import { find, street, isStreet } from '../lib/place.js';
import { lookup, PARTS } from '../lib/jobs.js';
import { LIST } from './addresses.js';
import { PER } from '../lib/rates.js';
const want = ['350 5th Ave, New York, NY 10118', '202 C St, San Diego, CA', '900 E Broad St, Richmond, VA', 'San Francisco, CA', 'Phoenix, AZ', 'Denver, CO', 'Seattle, WA', 'Atlanta, GA', '301 W 2nd St, Austn, TX', 'Smyrna, GA', 'Encinitas, CA', 'Silver Spring, MD'];
const out = [], say = s => { console.log(s); out.push(...s.split('\n')); }, n = {}, W = { found: 'found', estimated: 'estimated', check: 'needs checking', missing: 'MISSING' };
say('Address lookup check, ' + new Date().toLocaleString('en-US')); say(`Node.js ${process.version} on ${process.platform}. Web search key: ${process.env.SEARCH_API_KEY ? 'yes' : 'no'}. Electricity price key: ${process.env.EIA_API_KEY ? 'yes' : 'no'}.`); say('This takes a few minutes. Leave the window open.\n');
const same = (r, a) => Math.abs(r.m3 / (a[0] / PER[a[1]]) - 1) < .01, rate = (r, a) => { const L = r && r.list || [], i = a ? L.findIndex(x => same(x, a)) : -1; return !L.length ? 'none found' : !a ? L.length + ' found' : i === 0 ? 'correct, listed first' : i > 0 ? 'correct, lower in the list' : `${L.length} found, but not the one read by hand in December 2026 (it may have changed)`; };
for (const q of want) {
  const [, , , w, s] = LIST.find(x => x[1] === q) || [], t = Date.now(); let m = null; try { m = isStreet(q) ? (await street(q))[0] : find(q)[0]; } catch (e) { say(`${q}\n  Address service: no answer (${e.message})`); n.address = (n.address || 0) + 1; continue; }
  if (!m) { say(`${q}\n  Address: not found`); n.address = (n.address || 0) + 1; continue; }
  let o; try { o = await lookup({ lat: m.lat, lon: m.lon, city: m.city || (m.kind === 'zip' ? m.label.split(', ')[1] : m.label.split(',')[0]), st: m.st || m.label.slice(-2), county: m.county, place: m.place, inCity: m.inCity }, 'multifamily', true, () => {}); } catch (e) { say(`${q}\n  Lookup stopped: ${e.message}`); continue; }
  say(`${q}  (${Math.round((Date.now() - t) / 1000)} seconds)`); for (const k of Object.keys(PARTS)) { const x = o[k] || { st: 'missing' }; if (x.st === 'missing') n[k] = (n[k] || 0) + 1; say(`  ${PARTS[k]}: ${W[x.st] || x.st}${x.why ? ' (' + x.why + ')' : ''}${k === 'rateW' ? '. Rate ' + rate(x, w) : k === 'rateS' ? '. Rate ' + rate(x, s) : ''}`); }
}
say(`\nSummary, out of ${want.length} places:`); for (const k of ['address', ...Object.keys(PARTS)]) say(`  ${k === 'address' ? 'Address' : PARTS[k]}: ${want.length - (n[k] || 0) - (k === 'address' ? 0 : n.address || 0)} worked`);
fs.writeFileSync('address-check.txt', out.join('\r\n')); console.log('\nSaved address-check.txt in this folder. Send that file back.'); process.exit(0);
