// Checks that a site is up every 5 minutes and writes uptime.txt when it goes down or comes back.
// Run it on a different computer from the server: node uptime.js https://your-site.com
import fs from 'node:fs';
const site = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, ''), every = Math.max(1, Number(process.argv[3]) || 5), once = process.argv.includes('--once'); let was = null, miss = 0;
const note = s => { const t = new Date().toLocaleString('en-US') + '  ' + s; console.log(t); fs.appendFileSync('uptime.txt', t + '\n'); };
async function check() {
  let ok = false, s = ''; try { const r = await fetch(site + '/api/health', { signal: AbortSignal.timeout(15000) }), j = await r.json(); ok = r.ok && j.ok; s = `Up for ${j.hours} hours, ${j.errors24h} error${j.errors24h === 1 ? '' : 's'} in the last day`; } catch (e) { s = 'No answer'; }
  miss = ok ? 0 : miss + 1; const now = ok ? true : miss >= 2 || once ? false : was; if (now !== was && now !== null) { note((now ? 'UP    ' : 'DOWN  ') + site + '. ' + s); if (!now) process.stdout.write('\x07'); was = now; }
  if (once) process.exit(ok ? 0 : 1);
}
await check(); setInterval(check, every * 6e4);
