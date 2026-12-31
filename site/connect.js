/* CONNECTING. The rules for what may join to what, and the automatic steps: insert, attach, bridge, drain, tidy. No screen code and no calculations. */
(function (root) {
const W = root.WRData, E = root.WREngine, NW = 124, STEP = 153, PITCH = 290;
const node = (g, id) => g.nodes.find(n => n.id === id), outs = (g, id, p) => g.edges.filter(e => e.a === id && (!p || e.p === p)), ins = (g, id) => g.edges.filter(e => e.b === id), drain = t => t === 'sewer' || t === 'storm', H = n => drain(n.t) ? 94 : 130;
const lab = n => E.label(n), low = n => /^[A-Z]{2}/.test(lab(n)) ? lab(n) : lab(n).toLowerCase(), many = t => t === 'split' || t === 'tt', one = t => E.isU(t) || t === 'split', hasMain = n => n.t !== 'end' && !drain(n.t), hasWaste = n => n.t === 'raw' || (E.isU(n.t) && n.p.rec < 1);
const reaches = (g, a, b) => { const s = new Set(), w = i => i === b || (!s.has(i) && (s.add(i), outs(g, i).some(e => w(e.b)))); return w(a); };
const treats = t => E.isU(t) && !['screen', 'vortex', 'cart'].includes(t);
// Can these two kinds of block ever join? Returns the reason when they can't
function typeRule(A, B, p) {
  if (B.t === 'src') return 'A water source can\'t receive water.';
  if (p === 'waste' && !drain(B.t) && B.t !== 'raw') return 'Overflow and waste go to a sewer, a storm drain or a raw tank.';
  if (A.t === 'tt' && B.t !== 'end') return 'A treated tank can only feed end uses.';
  if (B.t === 'end' && A.t !== 'tt') return 'End uses need a treated tank first.';
  return null;
}
// Full check for one connection. ok, or no (with a reason and fixes), or ask (a choice to make). skip: a pipe that is being moved
function check(g, a, p, b, skip) {
  const A = node(g, a), B = node(g, b); if (!A || !B) return { no: '' }; if (a === b) return { no: 'A unit can\'t connect to itself.' };
  const r = typeRule(A, B, p); if (r) return { no: r, fix: B.t === 'end' && A.t !== 'tt' && !drain(A.t) ? [{ k: 'complete', l: 'Add what\'s missing' }] : p === 'waste' ? [{ k: 'drain', l: 'Send it to a drain' }] : [] };
  const E0 = g.edges.filter(e => e !== skip); if (reaches({ ...g, edges: E0 }, b, a)) return { no: 'That would send water back to an earlier unit, which isn\'t supported.' };
  if (E0.some(e => e.a === a && e.b === b && e.p === p)) return { no: 'Those are already connected.' };
  const inn = one(B.t) ? E0.find(e => e.b === b && e.a !== a) : null, out = !(p === 'main' && many(A.t)) ? E0.find(e => e.a === a && e.p === p) : null; if (!inn && !out) return { ok: true };
  const ask = [{ k: 'replace', l: inn && out ? 'Replace the old pipes' : 'Replace the old pipe' }]; if (inn && !out) ask.push({ k: 'mix', l: 'Join both with a mixer' }); if (out && !inn && p === 'main') ask.push({ k: 'split', l: 'Split the flow' });
  return { ask, why: inn ? `${lab(B)} already has water coming in from ${low(node(g, inn.a))}.` : `${lab(A)} already ${p === 'waste' ? 'sends its waste to' : 'feeds'} ${low(node(g, out.b))}.`, out: !inn };
}
const shares = (g, a) => { const o = outs(g, a, 'main'); o.forEach((x, i) => x.pct = i === o.length - 1 ? Math.round((100 - Math.floor(1000 / o.length) / 10 * (o.length - 1)) * 10) / 10 : Math.floor(1000 / o.length) / 10); };
function join(g, a, p, b) { const A = node(g, a); if (!(p === 'main' && many(A.t))) g.edges = g.edges.filter(e => !(e.a === a && e.p === p)); g.edges.push({ a, b, p }); if (A.t === 'split') shares(g, a); fixStorm(g); }
// Greywater or blackwater must never end up in a storm drain
function fixStorm(g) { const moved = []; g.edges.forEach(e => { if (node(g, e.b) && node(g, e.b).t === 'storm' && e.p === 'waste' && E.routesTo(g, e.a).some(s => s !== 'rain')) { const s = nearDrain(g, node(g, e.a), 'sewer') || addDrain(g, node(g, e.a), 'sewer'); e.b = s.id; moved.push(e.a); } }); dropLoose(g); return moved; }
const dropLoose = g => { g.nodes = g.nodes.filter(n => !(n.auto && !ins(g, n.id).length)); };

// ---- placing blocks ----
const rects = (g, not) => g.nodes.filter(n => !(not || []).includes(n.id)).map(n => ({ x: n.x, y: n.y, w: NW, h: H(n) })), hits = (R, x, y, w, h, m = 12) => R.some(r => x < r.x + r.w + m && x + w + m > r.x && y < r.y + r.h + m && y + h + m > r.y);
// The nearest free place to x, y. ok: an extra condition to meet if possible
function free(R, x, y, w, h, ok) { x = Math.max(0, x); y = Math.max(0, y); if (!hits(R, x, y, w, h) && (!ok || ok(x, y))) return [x, y]; let alt = null; for (let r = 10; r < 2400; r += 10) { let best = null; for (let k = -r; k <= r; k += 10) for (const [a, b] of [[x + k, y - r], [x + k, y + r], [x - r, y + k], [x + r, y + k]]) { if (a < 0 || b < 0 || hits(R, a, b, w, h)) continue; const d = Math.hypot(a - x, b - y); if (ok && !ok(a, b)) { if (!alt || d < alt[2]) alt = [a, b, d]; } else if (!best || d < best[2]) best = [a, b, d]; } if (best) return [best[0], best[1]]; if (alt && r > 700) break; } return alt ? [alt[0], alt[1]] : [x, y]; }
const shift = (g, x0, d, not) => g.nodes.forEach(n => { if (n.x >= x0 && n.id !== not) { n.x += d; if (n.d) n.d = [n.d[0] + d, n.d[1]]; } });
const nearDrain = (g, n, t) => g.nodes.filter(m => m.t === t && Math.abs(m.x - n.x) < 520 && m.y > n.y - 40 && m.y - n.y < 420).sort((a, b) => Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b.x - n.x, b.y - n.y))[0];
const fresh = (g, D, t, x, y, o) => { const n = E.make(D, t, Math.round(x), Math.round(y), o); n.id = E.nid(g); g.nodes.push(n); return n; };
function addDrain(g, n, t) { const [x, y] = free(rects(g), n.x, n.y + 168, NW, 94), m = { t, x, y, p: {}, auto: 1, id: E.nid(g) }; g.nodes.push(m); return m; }
// Give a unit's waste somewhere to go
function autoWaste(g, n) { if (!hasWaste(n) || outs(g, n.id, 'waste').length) return null; const src = E.routesTo(g, n.id), t = n.t === 'raw' && src.length && src.every(s => s === 'rain') ? 'storm' : 'sewer', d = nearDrain(g, n, t) || addDrain(g, n, t); g.edges.push({ a: n.id, b: d.id, p: 'waste' }); return d; }
// Starting size for a new unit, from the building and what it's connected to
function sizeNew(g, n, inp, D) {
  const up = E.routesTo(g, n.id); if (!up.length) return; const prev = ins(g, n.id).map(e => node(g, e.a)).find(m => E.isU(m.t)), next = outs(g, n.id, 'main').map(e => node(g, e.b)).find(m => m && E.isU(m.t));
  if (E.isU(n.t) && n.t !== 'vortex' && (prev && prev.t !== 'vortex' || next)) { const m = prev && prev.t !== 'vortex' ? prev : next; E.setCap(n, m.p.cap, D); n.p.peak = Math.max(n.p.peak, m.p.peak); if (n.t === 'uv') E.setUV(n, D); return; }
  const days = E.building(inp, { ...D, _on: { ...D._on, vary: false } }).days, all = g.nodes.filter(m => m.t === 'end'), mine = all.filter(m => reaches(g, n.id, m.id)), open = all.filter(m => !ins(g, m.id).length), us = (mine.length ? mine : open.length ? open : all).map(m => m.k), dm = Math.max(.5, ...days.map(b => us.reduce((a, u) => a + b.dem[u], 0))), wet = up.some(s => s !== 'rain'), need = wet ? Math.min(dm, Math.max(...days.map(b => up.reduce((a, s) => a + b[s], 0)))) : dm, rd = x => Math.max(1, E.round(x)), tank = v => { n.p.vol = v; E.setTank(n, E.stdTank(E.autoType(v), v)); };
  if (n.t === 'raw') tank(rd(wet ? need / .95 * 1.08 : Math.max(5, days.reduce((a, b) => a + up.reduce((x, s) => x + b[s], 0), 0) / days.length * 30))); else if (n.t === 'tt') tank(rd(dm * 1.1)); else if (n.t === 'vortex') E.setVortex(n, inp.roof); else if (E.isU(n.t)) { E.setCap(n, rd(need / .95 * 1.08), D); if (n.t === 'uv') E.setUV(n, D); }
}
const canInsert = (g, t, e) => { if (!e || e.p !== 'main' || drain(t) || t === 'src' || t === 'end') return false; const a = node(g, e.a), b = node(g, e.b), n = { t }; return !typeRule(a, n, 'main') && !typeRule(n, b, 'main') && !(t === 'raw' && a.t === 'raw'); };
// Put a unit into a pipe. n: an existing loose block, or a kind to create
function insert(g, x, e, inp, D) {
  const a = node(g, e.a), b = node(g, e.b); let n = typeof x === 'string' ? null : x; const i = g.edges.indexOf(e); if (i < 0) return null;
  let px = a.x + STEP; if (!(b.x - a.x >= 2 * STEP - 1)) { shift(g, Math.max(a.x + 60, Math.min(b.x, a.x + STEP) - 5), STEP, n && n.id); } else px = Math.round(a.x + Math.max(STEP, Math.min(b.x - a.x - STEP, (b.x - a.x) / 2)));
  if (n) { const [fx, fy] = free(rects(g, [n.id]), px, a.y, NW, H(n)); n.x = fx; n.y = fy; delete n.d; } else { const [fx, fy] = free(rects(g), px, a.y, NW, 130); n = fresh(g, D, x, fx, fy); }
  const pct = e.pct; g.edges.splice(i, 1, { a: a.id, b: n.id, p: 'main', ...(pct != null ? { pct } : {}) }, { a: n.id, b: b.id, p: 'main', ...(n.t === 'split' ? { pct: 100 } : {}) }); if (typeof x === 'string') sizeNew(g, n, inp, D); autoWaste(g, n); fixStorm(g); return { n, msg: `${lab(n)} added between ${low(a)} and ${low(b)}.` };
}
// Add a unit after a port, or in front of a unit, already connected
function attach(g, t, at, inp, D, xy) {
  const s = node(g, at.id), wst = at.p === 'waste', before = at.p === 'in'; let n;
  if (drain(t)) { const [x, y] = free(rects(g), xy ? xy[0] : wst ? s.x : s.x + STEP, xy ? xy[1] : wst ? s.y + 168 : s.y, NW, 94); n = { t, x, y, p: {}, id: E.nid(g) }; g.nodes.push(n); join(g, s.id, at.p, n.id); return { n, msg: `${lab(n)} added. ${lab(s)} now ${wst ? 'overflows' : 'drains'} to it.` }; }
  let x = xy ? xy[0] : before ? s.x - STEP : wst ? s.x : s.x + STEP, y = xy ? xy[1] : wst ? s.y + 168 : s.y; if (!xy && before && x < 0) { shift(g, 0, STEP); x = s.x - STEP; } if (!xy && !before && !wst && hits(rects(g), x, y, NW, 130)) shift(g, x - 100 > s.x ? x - 100 : s.x + 60, STEP); [x, y] = free(rects(g), x, y, NW, 130);
  n = fresh(g, D, t, x, y); before ? join(g, n.id, 'main', s.id) : join(g, s.id, at.p, n.id); const fed = t === 'tt' ? feedEnds(g, n) : []; sizeNew(g, n, inp, D); autoWaste(g, n); fixStorm(g);
  return { n, msg: before ? `${lab(n)} added in front of ${low(s)}.` : `${lab(n)} added after ${low(s)}.${fed.length ? ` It feeds ${fed.map(low).join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : ''}` };
}
const feedEnds = (g, n) => { const o = g.nodes.filter(m => m.t === 'end' && !ins(g, m.id).length); o.forEach(m => g.edges.push({ a: n.id, b: m.id, p: 'main' })); return o; };
// Everything still waiting for a pipe, in flow order
function open(g) { const o = []; [...g.nodes].sort((a, b) => a.y - b.y || a.x - b.x).forEach(n => { if (n.t !== 'src' && !drain(n.t) && !ins(g, n.id).length) o.push({ id: n.id, p: 'in' }); if (hasMain(n) && !outs(g, n.id, 'main').length) o.push({ id: n.id, p: 'main' }); if (hasWaste(n) && !outs(g, n.id, 'waste').length) o.push({ id: n.id, p: 'waste' }); }); return o; }
const fitsPort = (g, t, o) => { const n = node(g, o.id), x = { t, p: { rec: 1 } }; if (o.p === 'in') return t !== 'src' && t !== 'end' && !drain(t) && !typeRule(x, n, 'main'); return !typeRule(n, x, o.p); };
const treated = (g, id) => { const s = new Set(), w = i => !s.has(i) && (s.add(i), ins(g, i).some(e => { const n = node(g, e.a); return treats(n.t) || w(n.id); })); return treats(node(g, id).t) || w(id); };
// Add a unit in the most sensible place. Returns null when nothing suits it
function smart(g, t, sel, inp, D) {
  const s = sel && node(g, sel);
  if (s) {
    if (s.t === t && !E.isU(t)) { const src = g.nodes.find(n => n.t === 'src' && !outs(g, n.id).length); if (t === 'raw' && src) return attach(g, t, { id: src.id, p: 'main' }, inp, D); }
    if (drain(t)) { if (hasWaste(s) && !typeRule(s, { t }, 'waste') && !outs(g, s.id, 'waste').length) return attach(g, t, { id: s.id, p: 'waste' }, inp, D); }
    else { const o = outs(g, s.id, 'main'); if (hasMain(s) && !o.length && fitsPort(g, t, { id: s.id, p: 'main' })) return attach(g, t, { id: s.id, p: 'main' }, inp, D); if (o.length === 1 && canInsert(g, t, o[0])) return insert(g, t, o[0], inp, D); const i = ins(g, s.id).filter(e => e.p === 'main'); if (i.length === 1 && canInsert(g, t, i[0])) return insert(g, t, i[0], inp, D); if (!ins(g, s.id).length && s.t !== 'src' && s.t !== 'end' && fitsPort(g, t, { id: s.id, p: 'in' })) return attach(g, t, { id: s.id, p: 'in' }, inp, D); }
  }
  const O = open(g).filter(o => o.p !== 'in' && fitsPort(g, t, o) && (drain(t) ? o.p === 'waste' : o.p === 'main')).filter(o => { const n = node(g, o.id); return t === 'raw' ? n.t === 'src' : t === 'tt' ? E.isU(n.t) : treats(t) ? n.t !== 'src' : true; }); return O.length ? attach(g, t, O[0], inp, D) : null;
}
// What to offer at an open port: existing blocks first, then kinds to add
function options(g, id, p) {
  const n = node(g, id), o = [], src = E.routesTo(g, id), worst = ['black', 'grey', 'rain'].find(s => src.includes(s) || n.k === s), up = new Set(), w = i => ins(g, i).forEach(e => { const m = node(g, e.a); if (!up.has(m.t)) up.add(m.t); w(m.id); }); w(id); up.add(n.t);
  if (p === 'in') { open(g).forEach(x => { const m = node(g, x.id); if (x.p === 'main' && m.id !== id && check(g, m.id, 'main', id).ok) o.push({ from: m.id, l: `From ${low(m)}` }); }); (n.t === 'end' ? g.nodes.filter(m => m.t === 'tt' && check(g, m.id, 'main', id).ok).map(m => ({ from: m.id, l: `From ${low(m)}` })) : []).forEach(x => { if (!o.some(y => y.from === x.from)) o.push(x); }); const T = n.t === 'end' ? ['tt'] : n.t === 'tt' ? ['cl', 'uv', 'mem', 'mbr'] : n.t === 'raw' ? ['screen', 'mix'] : ['raw', 'screen', 'mbr', 'media']; T.filter(t => fitsPort(g, t, { id, p })).forEach(t => o.push({ t, l: `Add ${low({ t })} before` })); return o; }
  g.nodes.forEach(m => { const c = check(g, id, p, m.id); if (c.ok && (m.t === 'end' || !ins(g, m.id).length || (p === 'waste' && drain(m.t) && nearDrain(g, n, m.t) === m) || (m.t === 'raw' && p === 'main' && n.t === 'src'))) o.push({ to: m.id, l: `To ${low(m)}` }); });
  const wet = worst && worst !== 'rain'; let T = p === 'waste' ? (wet || n.t !== 'raw' ? ['sewer'] : ['storm', 'sewer']) : n.t === 'src' ? (n.k === 'rain' ? ['raw', 'vortex', 'screen'] : ['raw', 'screen']) : n.t === 'raw' ? (wet ? ['mbr', 'pack', 'media', 'screen'] : ['media', 'cart', 'uv', 'mem']) : n.t === 'tt' ? [] : up.has('cl') ? ['tt'] : up.has('uv') ? (wet ? ['cl', 'tt'] : ['tt', 'cl']) : treated(g, id) ? ['uv', 'cl', 'tt'] : wet ? ['mbr', 'media', 'uv'] : ['media', 'uv'];
  if (p === 'main' && n.t !== 'src' && n.t !== 'tt') T = [...T, 'split']; T.filter(t => fitsPort(g, t, { id, p }) && !(p === 'waste' && drain(t) && o.some(x => x.to && node(g, x.to).t === t))).forEach(t => o.push({ t, l: `Add ${low({ t })}` })); return o;
}
// Carry out a fix or a choice offered by check()
function resolve(g, k, a, p, b, inp, D) {
  const A = node(g, a), B = node(g, b);
  if (k === 'replace') { if (one(B.t)) g.edges = g.edges.filter(e => e.b !== b); join(g, a, p, b); return `${lab(A)} now ${p === 'waste' ? 'sends its waste to' : 'feeds'} ${low(B)}. The old pipe was removed.`; }
  if (k === 'mix') { const e = g.edges.find(e => e.b === b), r = insert(g, 'mix', e, inp, D); join(g, a, p, r.n.id); return `A mixer now joins ${low(A)} and ${low(node(g, e.a))} before ${low(B)}.`; }
  if (k === 'split') { const e = outs(g, a, 'main')[0], r = insert(g, 'split', e, inp, D); join(g, r.n.id, 'main', b); return `A splitter now shares the flow between ${low(node(g, e.b))} and ${low(B)}.`; }
  if (k === 'drain') { g.edges = g.edges.filter(e => !(e.a === a && e.p === 'waste')); const d = autoWaste(g, A); return `${lab(A)} now drains to the ${low(d)}.`; }
  if (k === 'complete') { let cur = a; const made = [], put = (t, set) => { const r = attach(g, t, { id: cur, p: 'main' }, inp, D); if (set) Object.assign(r.n.p, E.preset(t, set)); if (t === 'uv') E.setUV(r.n, D); cur = r.n.id; made.push(low(r.n)); }; if (!many(A.t)) g.edges = g.edges.filter(e => !(e.a === a && e.p === 'main')); if (![...upTypes(g, a), A.t].includes('raw')) put('raw'); if (!treated(g, a)) { const s = E.routesTo(g, cur); E.stdSeq(s.includes('black') || (s.includes('grey') && D._kg) ? 'black' : s.includes('grey') ? 'grey' : 'rain', D).forEach(x => put(...x)); } put('tt'); if (!g.edges.some(e => e.a === cur && e.b === b)) join(g, cur, 'main', b); sizeNew(g, node(g, cur), inp, D); return `Added ${made.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`; }
}
const upTypes = (g, id) => { const s = new Set(), seen = new Set(), w = i => ins(g, i).forEach(e => { if (seen.has(e.a)) return; seen.add(e.a); s.add(node(g, e.a).t); w(e.a); }); w(id); return [...s]; };
// Delete a block, joining its neighbours when that makes sense
function removeNode(g, id) {
  const n = node(g, id), i = ins(g, id).filter(e => e.p === 'main'), o = outs(g, id, 'main'), dr = outs(g, id).map(e => e.b).filter(b => drain(node(g, b).t)); g.nodes = g.nodes.filter(m => m !== n); g.edges = g.edges.filter(e => e.a !== id && e.b !== id); if (g.eq) g.eq = g.eq.filter(c => c.n !== id); let msg = `${lab(n)} removed.`;
  if ((E.isU(n.t) || n.t === 'split' || n.t === 'mix') && o.length === 1 && i.length) { const b = o[0].b, ok = i.filter((e, k) => !(k && one(node(g, b).t)) && check(g, e.a, 'main', b).ok); if (ok.length === i.length) { ok.forEach(e => { join(g, e.a, 'main', b); const x = g.edges[g.edges.length - 1]; if (e.pct != null) x.pct = e.pct; }); msg += ` ${ok.map(e => lab(node(g, e.a))).join(' and ')} now feed${ok.length > 1 ? '' : 's'} ${low(node(g, b))}.`; } }
  dr.forEach(b => { if (!ins(g, b).length) g.nodes = g.nodes.filter(m => m.id !== b); }); return msg;
}
// Which end use is supplied first, for tanks that feed more than one
const priority = g => { const o = []; g.nodes.filter(n => n.t === 'tt').forEach(t => { const e = outs(g, t.id, 'main').map(x => node(g, x.b)).filter(n => n && n.t === 'end').sort((a, b) => a.y - b.y); for (let i = 0; i < e.length; i++) for (let j = i + 1; j < e.length; j++) o.push([e[i].id, e[j].id]); }); return o; };
const swapped = (g, was) => { const Y = Object.fromEntries(g.nodes.map(n => [n.id, n.y])); return was.find(([a, b]) => Y[a] >= Y[b]); };

// ---- tidy layout: sources left, treatment in rows, end uses right, drains below ----
function tidy(g) {
  const was = priority(g), y0 = new Map(g.nodes.map(n => [n.id, n.y])), idx = new Map(g.nodes.map((n, i) => [n.id, i])), byY = (a, b) => y0.get(a.id) - y0.get(b.id) || idx.get(a.id) - idx.get(b.id), main = g.edges.filter(e => e.p === 'main' && !drain(node(g, e.b).t)), col = {}, seen = {}; g.nodes.forEach(n => { delete n.d; }); (g.eq || []).forEach(c => { delete c.d; });
  const C = id => { if (col[id] != null) return col[id]; if (seen[id]) return 0; seen[id] = 1; const i = main.filter(e => e.b === id); return col[id] = i.length ? Math.max(...i.map(e => C(e.a))) + 1 : node(g, id).t === 'src' ? 0 : 1; }; g.nodes.forEach(n => C(n.id));
  const mid = g.nodes.filter(n => n.t !== 'end' && !drain(n.t)), last = Math.max(1, ...mid.map(n => col[n.id])), placed = new Set(), ends = g.nodes.filter(n => n.t === 'end').sort(byY), used = [], upMin = id => Math.min(...E0(id)); function E0(id) { const o = [y0.get(id)], s = new Set(), w = i => main.filter(e => e.b === i).forEach(e => { if (!s.has(e.a)) { s.add(e.a); if (node(g, e.a).t === 'src') o.push(y0.get(e.a)); w(e.a); } }); w(id); return node(g, id).t === 'src' ? o : o.slice(1).length ? o.slice(1) : o; }
  const X = c => 16 + c * STEP, busy = (x, y, h) => used.some(r => x < r.x + NW + 14 && x + NW + 14 > r.x && y < r.y + r.h + 14 && y + h + 14 > r.y), put = (n, x, y) => { n.x = x; n.y = y; used.push({ x, y, h: H(n) }); placed.add(n.id); };
  // one row per treated tank, then whatever is left over
  const tts = mid.filter(n => n.t === 'tt').sort((a, b) => upMin(a.id) - upMin(b.id) || byY(a, b)), endX = X(last + 1) + 34, feeds = t => ends.filter(e => main.some(x => x.a === t.id && x.b === e.id)); let y = 24;
  const row = (tail, yr) => { let cur = tail, bot = yr; while (cur && !placed.has(cur.id)) { put(cur, X(col[cur.id]), yr); const p = main.filter(e => e.b === cur.id).map(e => node(g, e.a)).filter(n => !placed.has(n.id)).sort((a, b) => col[b.id] - col[a.id] || byY(a, b)); cur = p[0]; } return bot; };
  const branches = (yr) => { let more = true, bot = yr; while (more) { more = false; for (const e of main) { const a = node(g, e.a), b = node(g, e.b); if (placed.has(b.id) && !placed.has(a.id) && a.t !== 'end') { let yy = yr + (col[a.id] === 0 ? 150 : 300); while (busy(X(col[a.id]), yy, H(a))) yy += col[a.id] === 0 ? 150 : 10; row(a, yy); bot = Math.max(bot, yy + 130 - 262); more = true; } } } return bot; };
  const drains = () => g.nodes.filter(n => drain(n.t) && !placed.has(n.id)).forEach(d => { const f = ins(g, d.id).map(e => node(g, e.a)).filter(n => placed.has(n.id)); if (!f.length) return; if (ins(g, d.id).some(e => !placed.has(e.a) && node(g, e.a).t !== 'end')) return; const a = f.sort((p, q) => q.x - p.x)[0], only = ins(g, d.id).every(e => e.p === 'main'); let x = only ? a.x + STEP : a.x, yy = only ? a.y : a.y + 168; while (busy(x, yy, 94)) x += 10; put(d, x, yy); });
  const E1 = []; tts.forEach(t => { if (placed.has(t.id)) return; const yr = y; row(t, yr); const b = branches(yr); drains(); let ey = yr; feeds(t).filter(e => !placed.has(e.id)).forEach(e => { put(e, endX, ey); E1.push(e); ey += 150; }); const low0 = Math.max(yr, ...used.filter(r => r.x < endX - 20).map(r => r.y + r.h)); y = Math.max(yr + (low0 - yr > 135 ? PITCH : 190), low0 + 50, ey, b + PITCH); });
  mid.filter(n => !placed.has(n.id)).sort((a, b) => col[b.id] - col[a.id] || byY(a, b)).forEach(n => { if (placed.has(n.id)) return; row(n, y); branches(y); drains(); y = Math.max(y + 150, ...used.filter(r => r.x < endX - 20).map(r => r.y + r.h + 50)); });
  let ey = Math.max(24, ...used.filter(r => r.x === endX).map(r => r.y + 150)); ends.filter(e => !placed.has(e.id)).forEach(e => { put(e, endX, ey); ey += 150; }); drains(); g.nodes.filter(n => !placed.has(n.id)).forEach(n => { let x = X(1); while (busy(x, y, H(n))) x += STEP; put(n, x, y); });
  if (swapped(g, was)) { let yy = 24; [...ends].sort(byY).forEach(e => { e.x = endX; e.y = yy; yy += 150; }); } return g;
}
root.WRConnect = { typeRule, check, join, insert, canInsert, attach, smart, options, open, fitsPort, resolve, removeNode, autoWaste, sizeNew, fixStorm, tidy, free, rects, hits, priority, swapped, hasMain, hasWaste, reaches, H, NW, STEP };
})(typeof window === 'undefined' ? globalThis : window);
