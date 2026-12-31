// The whole site with made-up outside services, for trying the screens without the internet: node test/demo.js 8124 ../water-reuse-site
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.SITE_DIR = process.argv[3] || './site'; process.env.CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'wrd-')); process.env.EIA_API_KEY = 'SECRET-EIA'; process.env.SEARCH_API_KEY = 'SECRET-SEARCH'; process.env.LOOKUPS_PER_DAY = '500'; process.env.SUGGESTIONS_PER_MINUTE = '1000';
const N = await import('../lib/net.js'), { fake, down } = await import('./fake.js'); (process.env.DOWN || '').split(',').filter(Boolean).forEach(x => down.add(x)); N.setFetcher(async u => { await new Promise(r => setTimeout(r, 60)); return fake(u); });
const { server } = await import('../server.js'); server.listen(Number(process.argv[2]) || 8124, '127.0.0.1', () => console.log('demo ready'));
