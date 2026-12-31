/* DETAILED DRAWING. Works out where every unit, part and pipe goes. Used by the canvas, the report and the printable drawing. */
(function (root) {
const NW = 124, GAP = 29, SLOT = NW + GAP, SYM = 48, YK = 1.48, Y0 = 48;
const H = n => n.t === 'sewer' || n.t === 'storm' ? 94 : 130;
// Returns pos (units), box (blocks), sym (symbols on pipes), bad (symbols on units), and pieces: the runs of pipe to route. flat: the Simple view, without parts
function layout(g, flat, keep) {
  const P = root.WRParts, K = P.K, N = Object.fromEntries(g.nodes.map(n => [n.id, n])), pos = {}, box = {}, sym = {}, bad = {}, pieces = [], sh = {}, main = g.edges.filter(e => e.p === 'main'), port = {}, PT = (n, s) => flat ? [] : port[n + s] || (port[n + s] = P.onPort(g, n, s)), wide = a => a.reduce((w, c) => w + (K[c.k].how === 'in' ? SLOT : SYM), 0);
  if (flat) g.nodes.forEach(n => { pos[n.id] = { x: n.x, y: n.y, sh: 0 }; }); else {
    const seen = {}, S = id => { if (sh[id] != null) return sh[id]; if (seen[id]) return 0; seen[id] = 1; const inn = main.filter(e => e.b === id), wst = g.edges.filter(e => e.b === id && e.p === 'waste'), own = wide(PT(id, 'in')); let v = 0; if (inn.length) v = Math.max(...inn.map(e => S(e.a) + wide(PT(e.a, 'out')))) + own; else if (wst.length) { const f = wst.map(e => N[e.a]).filter(Boolean).sort((a, b) => b.x - a.x), near = f.find(a => a.x <= N[id].x) || f[f.length - 1]; v = S(near.id) + own; } return sh[id] = v; };
    g.nodes.forEach(n => S(n.id)); const far = Math.max(0, ...g.nodes.filter(n => n.t === 'end').map(n => sh[n.id])); g.nodes.forEach(n => { if (n.t === 'end') sh[n.id] = far + (far ? 46 : 0); });
    g.nodes.forEach(n => { pos[n.id] = n.d ? { x: n.d[0], y: n.d[1] } : { x: n.x + sh[n.id], y: Math.round(n.y * YK) + Y0 }; pos[n.id].sh = sh[n.id]; });
  }
  // parts in line with a pipe
  const L = {}, line = (id, side) => { const a = PT(id, side), p = pos[id]; let x = side === 'out' ? p.x + NW : p.x - GAP - wide(a); return a.map(c => { if (K[c.k].how === 'in') { const b = box[c.id] = c.d ? { x: c.d[0], y: c.d[1] } : { x: x + GAP, y: p.y }; x += SLOT; return { c, l: b.x, r: b.x + NW, y: b.y + 35 }; } const cx = x + GAP / 2 + SYM / 2; x += SYM; return { c, s: 1, l: cx - 13, r: cx + 13, cx, y: p.y + 35 }; }); };
  if (!flat) g.nodes.forEach(n => ['out', 'in'].forEach(s => { if (PT(n.id, s).length) L[n.id + s] = line(n.id, s); }));
  g.nodes.forEach(n => PT(n.id, 'on').forEach((c, i) => { bad[c.id] = { x: pos[n.id].x + 22 + i * 44, y: pos[n.id].y - 32 }; }));
  // blocks beside a unit, in the row below it
  const rects = () => [...g.nodes.map(n => ({ id: n.id, x: pos[n.id].x, y: pos[n.id].y, w: NW, h: H(n) })), ...Object.entries(box).map(([id, b]) => ({ id: 'c:' + id, ...b, w: NW, h: 130 }))], hit = (x, y) => rects().some(r => x < r.x + NW + 26 && x + NW + 26 > r.x && y < r.y + r.h + 6 && y + 130 + 6 > r.y), eq = flat ? [] : P.list(g), link = [];
  eq.filter(c => K[c.k].how === 'sv' && !K[c.k].free).forEach(c => { const p = pos[c.n]; if (c.d) box[c.id] = { x: c.d[0], y: c.d[1] }; else { let x = p.x, k = 0; const y = p.y + Math.round(168 * YK); while (hit(x, y) && k < 200) { x += 12; k++; } box[c.id] = { x, y }; } link.push(c); });
  const bot = Math.max(0, ...rects().map(r => r.y + r.h)), fr = eq.filter(c => K[c.k].free); fr.forEach((c, i) => { box[c.id] = c.d ? { x: c.d[0], y: c.d[1] } : { x: 16 + i * SLOT, y: bot + 52 }; });
  g.edges.forEach((e, i) => {
    const a = pos[e.a], b = pos[e.b]; if (!a || !b) return; const w = e.p === 'waste', dr = N[e.b].t === 'sewer' || N[e.b].t === 'storm', st = [...(w ? [] : L[e.a + 'out'] || []), ...(L[e.b + 'in'] || [])]; let at = w ? { x: a.x + 62, y: a.y + H(N[e.a]), d: 'd' } : { x: a.x + NW, y: a.y + 35, d: 'r' }, from = e.a, own = [], grp = w ? 'w' + e.b : 'm' + e.a; const say = (b, to, sy) => { const key = `${from}>${to}${w && from === e.a ? '~' : ''}`; if (!pieces.some(p => p.key === key)) pieces.push({ key, e, i, w, g: grp, a: at, b, own: [...own, ...(sy ? [sy] : [])] }); };
    st.forEach(s => { const to = 'c:' + s.c.id; say([{ x: s.l, y: s.y, d: 'r' }, ...(w && !s.s && from === e.a ? [{ x: s.l + 62, y: s.y - 35, d: 'd' }] : [])], to, s.s ? 's:' + s.c.id : null); if (s.s) sym[s.c.id] = { x: s.cx, y: s.y }; at = { x: s.r, y: s.y, d: 'r' }; from = to; own = s.s ? ['s:' + s.c.id] : []; grp = w ? grp : 'm' + to; });
    say([{ x: b.x, y: b.y + 35, d: 'r' }, ...(w && dr && !st.length ? [{ x: b.x + 62, y: b.y, d: 'd' }] : []), ...(w && !st.length ? [{ x: b.x + NW, y: b.y + 35, d: 'l' }] : [])], e.b);
  });
  const all = rects(), obs = [...all, ...Object.entries(sym).map(([i, s]) => ({ id: 's:' + i, x: s.x - 20, y: s.y - 14, w: 40, h: 41 })), ...Object.entries(bad).map(([i, s]) => ({ id: 's:' + i, x: s.x - 20, y: s.y - 14, w: 40, h: 41 }))];
  link.forEach(c => { const p = pos[c.n], b = box[c.id], up = b.y > p.y; pieces.push({ key: 'l' + c.id, link: c.id, w: 1, g: 'l' + c.id, a: { x: p.x + 100, y: p.y + (up ? H(N[c.n]) : 0), d: up ? 'd' : 'u' }, b: [{ x: b.x + 62, y: b.y + (up ? 0 : 130), d: up ? 'd' : 'u' }, { x: b.x, y: b.y + 60, d: 'r' }] }); });
  const rt = root.WRRoute.solve(pieces, obs, keep); pieces.forEach(p => { p.pts = rt.get(p.key); p.d = root.WRRoute.path(p.pts); });
  return { pos, box, sym, bad, pieces, obs, pipe: pieces.filter(p => !p.link), link: pieces.filter(p => p.link), w: Math.max(1080, ...all.map(r => r.x + NW + 40), ...Object.values(sym).map(s => s.x + 40)), h: Math.max(540, ...all.map(r => r.y + r.h + 34)) };
}
// Control signals, from the panel to one part or to all of them. They share one line where they can
function control(g, L, want) {
  const P = root.WRParts, cp = P.list(g).find(c => c.k === 'panel'); if (!cp || !L.box[cp.id]) return []; const b = L.box[cp.id], T = P.list(g).filter(c => c.id !== cp.id && (P.K[c.k].pump || ['vdiv', 'vsol', 'dose', 'blow'].includes(c.k) || P.SENS.includes(c.k)) && want(c)), ps = T.map(c => { const q = L.box[c.id], s = L.sym[c.id] || L.bad[c.id]; return { key: 'k' + c.id, c: c.id, g: 'k', a: { x: b.x + 62, y: b.y, d: 'u' }, b: q ? [{ x: q.x + 108, y: q.y + 130, d: 'u' }, { x: q.x + 108, y: q.y, d: 'd' }] : [{ x: s.x, y: s.y + 28, d: 'u' }, { x: s.x, y: s.y - 13, d: 'd' }], own: s ? ['s:' + c.id] : [] }; }), rt = root.WRRoute.solve(ps, L.obs); ps.forEach(p => { p.pts = rt.get(p.key); p.d = root.WRRoute.path(p.pts); }); return ps;
}
// Where a dropped part should attach: the pipe or unit nearest the pointer
function nearest(g, lay, k, x, y) {
  const P = root.WRParts, how = P.K[k].how; let best = null; const say = (d, n, side) => { if (P.fits(g, k, g.nodes.find(m => m.id === n), side) && (!best || d < best.d)) best = { d, n, side }; };
  g.nodes.forEach(n => { const p = lay.pos[n.id], dx = Math.max(p.x - x, 0, x - p.x - NW), dy = Math.max(p.y - y, 0, y - p.y - H(n)); say(Math.hypot(dx, dy) + (how === 'in' || how === 'sym' ? 30 : 0), n.id); });
  if (how === 'in' || how === 'sym') g.edges.forEach(e => { const a = lay.pos[e.a], b = lay.pos[e.b]; if (!a || !b || (e.p === 'waste' && k !== 'lift')) return; const x1 = a.x + NW, x2 = b.x, px = Math.max(Math.min(x1, x2), Math.min(Math.max(x1, x2), x)), py = a.y + 35 + (b.y - a.y) * (x2 === x1 ? 0 : Math.max(0, Math.min(1, (px - x1) / (x2 - x1)))), d = Math.hypot(px - x, py - y), bt = g.nodes.find(n => n.id === e.b).t; if (bt === 'tt' || (k === 'lift')) say(d, e.b, 'in'); else say(d, e.a, 'out'); if (k === 'boost' || k === 'tpump') say(d, e.a, 'out'); });
  return best && best.d < (how === 'sv' || how === 'bad' ? 160 : 90) ? best : null;
}
// Simple pipe symbols on a 28 by 28 grid
const T = { slev: 'L', sflow: 'F', spres: 'P', sturb: 'Tu', schl: 'Cl', suv: 'UV', sph: 'pH', snh: 'NH', suvt: '%T', stemp: 'T', tap: 'S' };
function symbol(k, c = 'var(--ib)', bg = 'var(--bg)') {
  if (T[k]) return `<circle cx="14" cy="14" r="12" fill="${bg}" stroke="${c}" stroke-width="2.2"/><text x="14" y="18.5" text-anchor="middle" font-size="${T[k].length > 1 ? 11 : 13}" font-weight="600" fill="${c}">${T[k]}</text>`;
  if (k === 'lab') return `<rect x="1" y="8" width="26" height="12" rx="2" fill="#7a2fa3"/><path d="M6 14h16" stroke="#fff" stroke-width="2.4"/>`;
  const bow = `<path d="M2 6v16L26 6v16z" fill="${c}"/>`, x = { vdiv: `<path d="M2 5v14l12-7zM26 5v14l-12-7zM7 27h14l-7-14z" fill="${c}"/>`, vchk: `<path d="M3 5v18l18-9z" fill="${c}"/><path d="M23 5v18" stroke="${c}" stroke-width="3.5"/>`, vsol: bow + `<path d="M14 14V7" stroke="${c}" stroke-width="2"/><rect x="9" y="0" width="10" height="8" fill="${c}"/>`, vprv: bow + `<path d="M14 14V6M8 6a6 6 0 0 1 12 0z" stroke="${c}" stroke-width="2" fill="${c}"/>`, vbyp: `<path d="M2 12v12L26 12v12z" fill="${c}"/><path d="M4 11V4h20v7" fill="none" stroke="${c}" stroke-width="2.4"/>`, vbf: `<path d="M2 6v16l10-8zM14 6v16l10-8z" fill="${c}"/><path d="M12.500 6v16M25.500 6v16" stroke="${c}" stroke-width="2.6"/>` }[k]; return x || bow;
}
const icon = (k, attr = 'width="28" height="28"') => `<svg class="ic" viewBox="0 0 28 28" ${attr} aria-hidden="true">${symbol(k)}</svg>`;
root.WRDraw = { control, layout, nearest, symbol, icon, H, NW, YK, Y0 };
})(typeof window === 'undefined' ? globalThis : window);
