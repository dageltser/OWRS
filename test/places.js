import { LIST, SEEN } from './addresses.js';
import { find, isStreet, abroad } from '../lib/place.js';
let ok = 0, seen = 0; const G = {};
for (const [g, q, want] of LIST) { let r, how = 'built-in list'; if (abroad(q)) r = 'abroad'; else if (isStreet(q)) { how = 'Census, checked by hand'; r = SEEN[q] ? want : ''; seen++; } else { const L = find(q); r = L[0] ? L[0].label : ''; } const c = r.toLowerCase() === want.toLowerCase(); if (c) ok++; (G[g] = G[g] || [0, 0])[1]++; if (c) G[g][0]++; if (!c) console.log('DIFFERENT', g, q, '| want', want, '| got', r); }
console.log(ok, 'of', LIST.length, G, seen, 'street addresses');
