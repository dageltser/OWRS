// Remembers results for 30 days by weather station or utility. Addresses are never written here.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const DIR = process.env.CACHE_DIR || path.join(process.cwd(), 'cache'), TTL = (Number(process.env.CACHE_DAYS) || 30) * 864e5; let ok = true;
try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) { ok = false; }
const file = k => path.join(DIR, crypto.createHash('sha256').update(k).digest('hex').slice(0, 32) + '.json');
export function read(k) { if (!ok) return null; try { const j = JSON.parse(fs.readFileSync(file(k), 'utf8')); if (Date.now() - j.at < TTL) return j.v; fs.unlinkSync(file(k)); } catch (e) { /* not there */ } return null; }
export function write(k, v) { if (!ok) return; try { const f = file(k), t = f + '.' + process.pid + Math.random().toString(36).slice(2, 7); fs.writeFileSync(t, JSON.stringify({ at: Date.now(), k, v })); fs.renameSync(t, f); } catch (e) { /* the lookup still works without it */ } }
export async function keep(k, fn, fresh, good) { const h = fresh ? null : read(k); if (h) return h; const v = await fn(); if (!good || good(v)) write(k, v); return v; }
export function sweep() { if (!ok) return; try { for (const f of fs.readdirSync(DIR)) { const p = path.join(DIR, f); if (Date.now() - fs.statSync(p).mtimeMs > TTL) fs.unlinkSync(p); } } catch (e) { /* try again tomorrow */ } }
