// Runs every test, one after another: npm test
import { spawnSync } from 'node:child_process';
import path from 'node:path';
const here = import.meta.dirname, T = [['Lookup server', 'run.js'], ['50 places', 'places.js'], ['Unsafe designs', 'sim/unsafe-designs.js'], ['Calculations', 'sim/calculations.js']], o = [];
for (const [n, f] of T) { console.log('\n=== ' + n); const r = spawnSync(process.execPath, [path.join(here, f)], { stdio: 'inherit', cwd: path.join(here, '..') }); o.push([n, r.status === 0]); }
console.log('\n' + o.map(([n, k]) => (k ? 'PASS  ' : 'FAIL  ') + n).join('\n')); process.exit(o.every(x => x[1]) ? 0 : 1);
