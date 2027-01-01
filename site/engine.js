/* CALCULATION ENGINE. No interface code. Depends only on defaults.js.
   WREngine.run(inputs, D, graph, csv) steps one day at a time and returns results plus issues. */
(function (root) {
const W = root.WRData, C = root.WRCat, BIO = W.BIO, GAL = 264.172, EPS = 1e-7, ML = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const UNITS = Object.keys(W.U), isU = t => UNITS.includes(t);
const NC = 9; // bod tss turb tn tds + share of rain, grey, black, + ammonia
const zero = () => new Array(NC).fill(0);
const mix = (a, va, b, vb) => { const v = va + vb, n = a.length; if (!(v > EPS)) return a.slice(); const o = new Array(n); for (let i = 0; i < n; i++) o[i] = (a[i] * va + b[i] * vb) / v; return o; };
const RU = root.WRRules, TMIN = (W.ROWS.find(r => r.k === 'cl.tmin') || {}).v;
// Clear height for indoor tanks, in metres. A typed room height comes first, then the floor height. 0 means no limit, such as outdoors or on the roof
const roomOf = (inp, D) => inp && inp.bd && inp.bd.on && inp.bd.loc === 'out' ? 0 : D && D['sp.room'] > 0 ? D['sp.room'] : inp && inp.bd && inp.bd.on && ['basement', 'ground'].includes(inp.bd.loc) && inp.bd.fh > 0 ? inp.bd.fh : 0;
const defaults = (ov, inp) => {
  const D = {}; W.ROWS.forEach(r => D[r.k] = r.v); const l = W.local(inp), own = Object.keys(ov || {}).filter(k => k.startsWith('lrt.')); for (const k in l) D[k] = l[k].v; const law = own.map(k => [k, D[k]]); Object.assign(D, ov || {});
  D._rule = RU.setOf(inp); D._own = own.filter((k, i) => D[k] !== law[i][1]); D._kg = !!inp && kitchenOf(inp) === 'grey' && W.usesOf(inp).some(u => D[u.type + '.kitchen'] > 0); D._on = features(inp); D._room = roomOf(inp, D);
  D._g = {}; if (inp) for (const u of W.usesOf(inp)) if (W.isG(u.type)) { D._g[u.type] = u.gp || W.blankGp(); const m = W.gpMiss(u.gp); if (m.length) (D._ask = D._ask || []).push(...m.map(k => u.type + '.' + k)); }
  if (inp && W.usesOf(inp).some(u => u.type === 'other')) D._need = W.OTHER.map(k => 'other.' + k).filter(k => !(k in (ov || {}))); return D;
};
// Kitchen water counts as blackwater unless the project says otherwise
const kitchenOf = inp => inp.kitchen === 'grey' ? 'grey' : 'black';
// The germ removal a unit earns: the published figure for its type, dose or CT
const Z4 = [0, 0, 0, 0], atSet = (L, v) => { let c = Z4; for (const x of L) if (x[0] <= v + 1e-9) c = x[1]; return c; }, CREDIT = n => { const c = RU.STD.credits[n.t]; return !c ? Z4 : Array.isArray(c[0]) ? atSet(c, n.p.set) : c; };
// Projects saved under earlier criteria: units that still hold those published credits get today's. Credits typed by hand stay
const WAS = { mbr: () => [1, 2.5, 2.5, 0], mem: () => Z4, uf: () => Z4, uv: s => ({ 40: [0, 1.5, 0, 0], 120: [2, 3, 2, 0], 160: [3, 4.5, 3.5, 0], 240: [5, 4.5, 3.5, 0] })[s], cl: s => ({ 7: [2, 0, 0, 0], 10: [3, 0, 0, 0], 12: [4, 0, 0, 0], 16: [4, 0, 0, 0] })[s] };
const regrade = g => { ((g && g.nodes) || []).forEach(n => { const w = WAS[n.t] && n.p && n.p.lr && WAS[n.t](n.p.set); if (w && w.every((x, i) => x === n.p.lr[i])) n.p.lr = [...CREDIT(n)]; }); return g; };
// The usual treatment for a water source, with the lowest UV dose that meets the project's germ targets
const stdSeq = (worst, D) => { const B = worst === 'rain' ? ['media'] : ['mbr'], C = RU.STD.credits, T = Z4.map((_, i) => Math.max(D[`lrt.${worst}.in.${i}`], D[`lrt.${worst}.out.${i}`])), base = (worst === 'rain' ? [Z4] : [C.mbr, C.cl[1][1]]).reduce((a, c) => a.map((x, i) => x + c[i]), Z4), u = C.uv.filter(x => x[0] >= 80), x = u.find(x => T.every((t, i) => base[i] + x[1][i] >= t - 1e-9)) || u[u.length - 1]; return [B, ['uv', x[0]], ...(worst === 'rain' ? [] : [['cl', 10]])]; };
// Which Realistic features are on. Basic mode has none, and then every formula below reduces to the original one.
const features = inp => { const o = {}, z = inp && inp.rz; if (z && z.on) for (const k in W.FEAT) if (W.featOn(z.f, k)) o[k] = true; return o; };
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const VAR = new Map();
// Daily use factor: bell-shaped on a log scale, capped at the peak day, averaging exactly 1
function variation(n, cv, peak) {
  const k = n + '|' + cv + '|' + peak; if (VAR.has(k)) return VAR.get(k); const r = rng(7041), s = Math.sqrt(Math.log(1 + (cv / 100) ** 2)), a = []; peak = Math.max(1, peak);
  for (let i = 0; i < n; i++) a.push(Math.min(peak, Math.exp(s * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()) - s * s / 2)));
  for (let j = 0; j < 8; j++) { const m = a.reduce((x, y) => x + y, 0) / n; for (let i = 0; i < n; i++) a[i] = Math.min(peak, a[i] / m); }
  if (VAR.size > 20) VAR.clear(); VAR.set(k, a); return a;
}
// Days a unit is stopped. More downtime always adds days to the same set, so results change smoothly.
const PMDAY = (() => { const a = []; for (let i = 0; i < 365; i++) { let x = i + 1, f = .5, v = 0; while (x) { v += (x & 1) * f; x >>= 1; f /= 2; } a.push([v, i]); } const o = new Array(365), used = new Set(); a.forEach(([v], rank) => { let d = Math.floor(v * 365); while (used.has(d)) d = (d + 1) % 365; used.add(d); o[d] = rank; }); return o; })();
// Breakdowns happen at their average rate each year, on days shuffled by unit type and position, so the same design always gets the same days.
const SHUF = new Map(); const shuffled = key => { if (!SHUF.has(key)) { let h = 17; for (const c of key) h = (h * 31 + c.charCodeAt(0)) | 0; const r = rng(h), a = [...Array(365).keys()]; for (let i = 364; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } SHUF.set(key, a); } return SHUF.get(key); };
const HALF = [.5, 0, .75, .25, .875, .375, .625, .125];
function stops(D, t, nth, n) {
  const m = D._down ?? 1, dn = new Uint8Array(n), pm = Math.round(D[t + '.pm'] * m), fix = Math.max(1, Math.round(D[t + '.mttr']));
  for (let d = 0; d < n; d++) if (PMDAY[d % 365] < pm) dn[d] = 1;
  for (let y = 0; y * 365 < n; y++) { const k = Math.min(365, Math.floor(D[t + '.bf'] * m + HALF[y % 8])), a = shuffled(t + nth + '-' + y); for (let i = 0; i < k; i++) for (let j = y * 365 + a[i], e = j + fix; j < Math.min(n, e); j++) dn[j] = 1; }
  return dn;
}
const absorb = t => -Math.log10(Math.max(1e-6, Math.min(.9999, t / 100)));
// UV dose falls when flow passes the design flow or the water is less clear than the design minimum
function uvCredit(p, flow, uvt, min) {
  if (uvt < min) return Z4; const dose = p.set * Math.min(1, (flow > 0 ? p.cap / flow : 1) * absorb(min) / absorb(uvt)); if (dose >= p.set - 1e-9) return p.lr;
  return atSet(W.PRESET.uv, dose).map((v, i) => Math.min(v, p.lr[i]));
}
// Greywater and blackwater leave the building warm. Rain comes in at about the temperature of the air. A mix is somewhere between, by its share of rain
const waterTemp = (D, doy, rain = 0) => { const k = D._cold ? 0 : (1 - Math.cos((doy - 14) / 365 * 2 * Math.PI)) / 2, t = (a, b) => a + (b - a) * k; return rain > 0 ? t(D['temp.cold'], D['temp.hot']) * (1 - rain) + t(D['temp.rain'], Math.max(D['temp.rain'], D['temp.rainh'])) * rain : t(D['temp.cold'], D['temp.hot']); };
// Cooling tower water in the hottest month, m³ a day, and where it comes from. Water evaporated × C ÷ (C − 1) also covers what is drained off to control salt
function tower(inp, D) {
  const F = D._on || {}, c = cycles(D, D['q.mains.tds']), k = c / (c - 1); if (D['cool.ev'] > 0) return { how: 'old', k, c, max: F.cool ? D['cool.ev'] * k : D.coolpk };
  if (D.coolpk > 0) return { how: 'typed', k, c, max: D.coolpk }; const b = root.WRBld && root.WRBld.on(inp) ? root.WRBld.est(inp) : null, tons = D['cool.tons'] > 0 ? D['cool.tons'] : b ? b.gfa * 10.7639 / Math.max(1, D['cool.sf']) : 0, f = D['cool.hrs'] > 0 ? { h: Math.min(8760, D['cool.hrs']) } : W.flh(inp);
  return { how: D['cool.tons'] > 0 ? 'tons' : 'est', k, c, tons, hrs: f.h, near: f.n, src: f.s, typedH: D['cool.hrs'] > 0, evap: tons * D['cool.evt'] * f.h / GAL, year: tons * D['cool.evt'] * f.h / GAL * k, hour: tons * D['cool.evt'] / GAL * k };
}
// The same by day. The year's total is shared between days by how dry and hot the weather is
function towerDays(inp, D, w) {
  const T = tower(inp, D), n = w.et.length, s = w.et.reduce((a, b) => a + b, 0); if (T.max != null) return s > 0 ? w.et.map(x => T.max * x / w.etmax) : w.et.map(() => T.how === 'typed' ? T.max : 0);
  const day = T.year / 365, top = T.hour * 24; let o = s > 0 ? w.et.map(x => day * x / (s / n)) : w.et.map(() => day); for (let i = 0; i < 6 && o.some(x => x > top); i++) { const q = o.map(x => Math.min(x, top)), miss = day * n - q.reduce((a, b) => a + b, 0), room = q.reduce((a, x) => a + (top - x), 0); o = q.map(x => room > 0 ? x + (top - x) * Math.min(1, miss / room) : x); } return o;
}
// Share of a contaminant that passes a biological unit at temperature T
const coldPass = (share, theta, T) => share > 0 && share < 1 ? share ** (theta ** (T - 20)) : share;
const cycles = (D, tds) => Math.max(1.2, Math.min(D['cool.max'], D['cool.lim'] / Math.max(1, tds)));
const pumpKwh = D => D._on && D._on.pump ? .002725 * (D['pump.h'] + D['pump.p'] + D['pump.l']) / Math.max(.05, D['pump.e']) : D.pumpE;

// Rainfall may be a plain list of millimetres, or { mm, start } with a real start date
const mmOf = csv => Array.isArray(csv) ? csv : csv && csv.mm;
const CAL = new WeakMap();
function calendar(csv, n) {
  if (csv && csv.start) {
    if (CAL.has(csv)) return CAL.get(csv);
    const c = { dated: true, y: [], m: [], day: [], doy: [], dow: [] }, t0 = Date.parse(csv.start + 'T00:00:00Z');
    for (let d = 0; d < n; d++) { const t = new Date(t0 + d * 864e5), y = t.getUTCFullYear(); c.y.push(y); c.m.push(t.getUTCMonth()); c.day.push(t.getUTCDate()); c.doy.push(Math.round((t - Date.UTC(y, 0, 1)) / 864e5)); c.dow.push((t.getUTCDay() + 6) % 7); }
    CAL.set(csv, c); return c;
  }
  const c = { dated: false, y: [], m: [], day: [], doy: [], dow: [] };
  for (let d = 0; d < n; d++) { let x = d % 365, m = 0; c.doy.push(x); while (x >= ML[m]) x -= ML[m++]; c.m.push(m); c.day.push(x + 1); c.y.push(1 + Math.floor(d / 365)); c.dow.push((d + 4) % 7); }
  return c;
}
function weather(inp, D, csv) {
  const c = W.clim(inp), rain = [], et = [], M = c.etm, MID = i => ML.slice(0, i).reduce((a, b) => a + b, 0) + ML[i] / 2;
  const own = mmOf(csv), useCsv = own && own.length >= 365, wet = D._rain ?? 1;
  if (!useCsv) {
    let s = 20260422; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    ML.forEach((n, m) => {
      const day = new Array(n).fill(0), wet = c.mm[m] > 0 ? Math.max(1, c.d[m]) : 0;
      const pick = [...day.keys()].map(i => [rnd(), i]).sort((a, b) => a[0] - b[0]).slice(0, wet).map(x => x[1]);
      const amt = pick.map(() => -Math.log(1 - rnd() * .98) + .05), tot = amt.reduce((a, b) => a + b, 0);
      pick.forEach((i, j) => day[i] = amt[j] / tot * c.mm[m]); rain.push(...day);
    });
  } else for (const x of own) rain.push(x);
  if (wet !== 1) for (let d = 0; d < rain.length; d++) rain[d] *= wet;
  const cal = calendar(useCsv ? csv : null, rain.length);
  // With monthly values, each day falls between the middles of two months
  const E12 = M && Array.from({ length: 366 }, (_, y) => { let i = 11; for (let k = 0; k < 12; k++) if (y >= MID(k)) i = k; else break; const j = (i + 1) % 12, a = MID(i) - (y < MID(0) ? 365 : 0), b = MID(j) + (i === 11 && y >= MID(0) ? 365 : 0); return M[i] + (M[j] - M[i]) * (y - a) / (b - a); });
  for (let d = 0; d < rain.length; d++) et.push(E12 ? E12[cal.doy[d]] : c.et[0] + (c.et[1] - c.et[0]) * (1 - Math.cos((cal.doy[d] - 14) / 365 * 2 * Math.PI)) / 2);
  return { rain, et, cal, etmax: c.et[1] || 1, synthetic: !useCsv };
}
const tapOf = (D, t) => t === 'office' || D._g && D._g[t] && D._g[t].z === false ? 'v.tapo' : 'v.tap';
// Litres of sink water per person: minutes times flow, or the volume itself for a building of type Other
const sinkOf = (D, t) => t === 'other' ? D['other.basin'] : D[t + '.basin'] * D[tapOf(D, t)], cookOf = (D, t) => t === 'other' ? D['other.kitchen'] : D[t + '.kitchen'] * D['v.ktap'];
// Share of people present. dow: 0 is Monday. A building of type Other is open the first so many days of the week
const byMonth = (inp, m) => Array.isArray(inp.om) && inp.om.length === 12 ? Math.max(0, inp.om[m]) / 100 : 1;
const here = (D, t, dow) => D._g && D._g[t] ? (D._g[t].dy[dow] ? dow > 4 ? D[t + '.wkend'] : D[t + '.wkday'] : 0) : t === 'other' ? Math.max(0, Math.min(1, D['other.days'] - dow)) : dow > 4 ? D[t + '.wkend'] : D[t + '.wkday'];
// Litres a person uses on a day they are in the building
const perPerson = (D, t) => { const toilet = D[t + '.flush'] * D['v.flush'], rest = D[t + '.shower'] * D['v.shower'] + sinkOf(D, t) + D[t + '.wash'] * D['v.wash'] + cookOf(D, t); return { toilet, all: toilet + rest }; };
const month = d => { let x = d % 365, m = 0; while (x >= ML[m]) x -= ML[m++]; return m; };

// Volumes generated and demanded, before any treatment
function building(inp, D, csv) {
  const RC = Math.min(1, (root.WRBld ? root.WRBld.runoff(inp, D) : D.runoff) * (D._rc ?? 1)), w = weather(inp, D, csv), n = w.rain.length, U = W.usesOf(inp), o = [], TW = towerDays(inp, D, w);
  const F = D._on || {}, um = D._use ?? 1, vf = D._peak ? null : F.vary ? variation(n, D['vary.cv'], D['vary.peak']) : null; let credit = 0;
  for (let d = 0; d < n; d++) {
    const dow = w.cal.dow[d], mo = byMonth(inp, w.cal.m[d]), fac = D._peak ? D['vary.peak'] : vf ? vf[d] : 1; let toilet = 0, bath = 0, laundry = 0, kitchen = 0; const pt = U.length > 1 ? [] : null;
    for (const u of U) { const t = u.type + '.', occ = u.occ * (D._full ? 1 : here(D, u.type, dow) * mo) / 1000 * um * fac, a = occ * D[t + 'flush'] * D['v.flush'] * (D._fl ?? 1), b = (D._ot ?? 1) * occ * (D[t + 'shower'] * D['v.shower'] + sinkOf(D, u.type)), l = (D._ot ?? 1) * occ * D[t + 'wash'] * D['v.wash'], k = (D._ot ?? 1) * occ * cookOf(D, u.type); toilet += a; bath += b; laundry += l; kitchen += k; if (pt) pt.push([a, b, l, k]); }
    const mm = w.rain[d], harvest = Math.max(0, mm * RC - D.firstflush) / 1000 * inp.roof;
    credit = Math.min(25, credit + mm * .8); const need = D.kc * w.et[d], off = Math.min(credit, need); credit -= off;
    const kg = kitchenOf(inp) === 'grey';
    o.push({ mm, rain: harvest, grey: bath + laundry + (kg ? kitchen : 0), black: toilet + (kg ? 0 : kitchen), bath, kitchen, kg, fac, pt,
      dem: { toilet, laundry, irrigation: (need - off) / D.irreff / 1000 * inp.garden, cooling: TW[d] } });
  }
  return { days: o, synthetic: w.synthetic, cal: w.cal };
}

const byId = g => Object.fromEntries(g.nodes.map(n => [n.id, n]));
const outs = (g, id, port) => g.edges.filter(e => e.a === id && (port ? e.p === port : true));
const ins = (g, id) => g.edges.filter(e => e.b === id);
function topo(g) {
  const deg = {}; g.nodes.forEach(n => deg[n.id] = 0); g.edges.forEach(e => deg[e.b]++);
  const q = g.nodes.filter(n => !deg[n.id]).map(n => n.id), r = [];
  while (q.length) { const i = q.shift(); r.push(i); outs(g, i).forEach(e => { if (!--deg[e.b]) q.push(e.b); }); }
  return r.length === g.nodes.length ? r : null;
}
// All routes from source to end use: [{src, end, ids}]
function routes(g) {
  const N = byId(g), res = [];
  const walk = (id, path, src) => { if (res.length > 400) return; const n = N[id]; path = [...path, id]; if (n.t === 'end') return res.push({ src, end: id, ids: path }); outs(g, id).forEach(e => { if (!path.includes(e.b)) walk(e.b, path, src); }); };
  g.nodes.filter(n => n.t === 'src').forEach(n => walk(n.id, [], n.k));
  return res;
}
const label = n => n.name || (n.t === 'src' ? W.SN[n.k] : n.t === 'end' ? W.USES[n.k].n : n.t === 'raw' ? 'Raw tank' : n.t === 'tt' ? 'Treated tank' : W.U[n.t] ? W.U[n.t].n : { split: 'Splitter', mix: 'Mixer', sewer: 'Sewer', storm: 'Storm drain' }[n.t]);

// Checks before a run. Returns [{node, msg}]
function precheck(inp, D, g) {
  const N = byId(g), out = [], bad = (n, msg) => out.push({ node: n && n.id, msg });
  if (!(inp.occ >= 0) || !(inp.roof >= 0) || !(inp.garden >= 0)) bad(null, 'A building input is missing or negative.');
  if (D._ask) bad(null, 'Answer the quick questions about who is in the building.');
  if (D._need && D._need.length) bad(null, 'Fill in the water use and opening hours for the building type Other.');
  else if (D._need && (D['other.days'] > 7 || D['other.open'] > 23 || D['other.close'] > 24)) bad(null, 'Days open can\'t be more than 7, and opening hours must fall within one day.');
  if (D._need && inp.bd && inp.bd.on && !(inp.bd.toilets > 0)) bad(null, 'Enter the number of toilets.');
  if (D._need && inp.bd && inp.bd.on && inp.use.laundry && !(inp.bd.washers >= 0)) bad(null, 'Enter the number of washing machines.');
  if (inp.use && inp.use.cooling && !(inp.bd && inp.bd.on) && tower(inp, D).how === 'est') bad(null, 'Enter the cooling tower\'s size in tons, or its water use, on the Building screen.');
  if (!g.nodes.some(n => n.t === 'src')) bad(null, 'Turn on at least one water source on the Building screen.');
  if (!g.nodes.some(n => n.t === 'end')) bad(null, 'Turn on at least one end use on the Building screen.');
  const order = topo(g); if (!order) bad(null, 'A pipe loops back to an earlier unit. Remove it.');
  for (const n of g.nodes) {
    const l = label(n), o = outs(g, n.id, 'main'), w = outs(g, n.id, 'waste'), i = ins(g, n.id);
    if (n.t === 'src') { if (!o.length) bad(n, `${l} isn't connected to anything.`); continue; }
    if (n.t === 'end') { i.forEach(e => { if (N[e.a].t !== 'tt') bad(n, `${l} must be fed from a treated water tank.`); }); continue; }
    if (n.t === 'sewer' || n.t === 'storm') continue;
    if (!i.length) bad(n, `${l} has nothing flowing in.`);
    if (!o.length) bad(n, `${l} has no outlet connection.`);
    if (n.t === 'raw' || n.t === 'tt') { if (!(n.p.vol > 0)) bad(n, `${l} needs a volume above zero.`); }
    if (n.t === 'raw' && !w.length) bad(n, `${l} has nowhere to overflow. Connect its lower outlet to a sewer, storm drain or raw tank.`);
    if (isU(n.t)) {
      const p = n.p;
      if (!(p.cap > 0) || !(p.peak > 0)) bad(n, `${l} needs a daily capacity and peak flow above zero.`);
      if (!(p.rec > 0 && p.rec <= 1) || p.rem.some(x => !(x >= 0 && x <= 1)) || p.lr.some(x => !(x >= 0)) || !(p.mnt > 0) || !(p.life > 0) || [p.kwh, p.loss, p.c0, p.c1, p.om].some(x => !(x >= 0))) bad(n, `${l} has a missing or impossible value.`);
      if (p.rec < 1 && !w.length) bad(n, `${l} produces waste water. Connect its lower outlet.`);
    }
    if (n.t === 'split') { const s = o.reduce((a, e) => a + (+e.pct || 0), 0); if (o.length && Math.abs(s - 100) > .01) bad(n, `${l} shares add up to ${Math.round(s * 10) / 10}%, not 100%.`); }
    if (n.t === 'tt' && o.some(e => N[e.b].t !== 'end')) bad(n, `${l} can only feed end uses.`);
  }
  if (order) {
    const seen = new Set(), say = (k, n, m) => { if (!seen.has(k)) { seen.add(k); bad(n, m); } };
    for (const r of routes(g)) {
      const ns = r.ids.map(i => N[i]), tt = ns.findIndex(n => n.t === 'tt'), rw = ns.findIndex(n => n.t === 'raw');
      if (tt >= 0 && (rw < 0 || rw > tt)) say('r' + r.src, ns[0], `${label(ns[0])} needs a raw tank before the treated water tank.`);
      ns.forEach(n => { if (n.t === 'vortex' && r.src !== 'rain') say('v' + n.id, n, 'Rain vortex filters are for roof water only.'); if (n.t === 'pack' && n.p.pk && r.src !== 'rain' && !n.p.pk.water.split(',').includes(r.src)) say('k' + n.id + r.src, n, `${n.p.pk.name} isn't made for ${W.SN[r.src].toLowerCase()}. Choose a different packaged system.`); });
      if (r.src !== 'rain' && W.USES[N[r.end].k].io === 'in' && !ns.some(n => isU(n.t) && !['screen', 'vortex', 'cart'].includes(n.t))) say('u' + r.src + r.end, ns[ns.length - 1], `Untreated ${W.SN[r.src].toLowerCase()} would reach ${label(N[r.end]).toLowerCase()}. Add treatment.`);
    }
    if (!out.length && !g.nodes.some(n => n.t === 'end' && ins(g, n.id).length)) bad(null, 'Connect a treated water tank to at least one end use.');
  }
  return out;
}

// ---- hourly patterns ----
// The user's own pattern if there is one, otherwise the default for the building type. Scaled so 24 hours add up to 1.
const openHours = D => { const a = D['other.open'], b = D['other.close'], n = b > a ? b - a : b - a + 24; return hours(a, n); };
const patOf = (inp, k, we, D) => { const u = inp.hp && inp.hp[k], a = (u || W.patFor(inp, k))[we ? 'we' : 'wd'] || openHours(D), s = a.reduce((x, y) => x + y, 0); return s > 0 ? a.map(x => x / s) : a.map(() => 1 / 24); };
// Share of each hour covered by a run of `len` hours starting at `from`, wrapping past midnight
function hours(from, len) { const o = new Array(24).fill(0); from = ((Math.floor(from) % 24) + 24) % 24; len = Math.max(0, Math.min(24, len)); for (let i = 0; i < 24 && len > 0; i++, len--) o[(from + i) % 24] = Math.min(1, len); return o; }
// Splits a day's water into hours. The hours always add up to the daily figures.
function hourly(inp, D, csv) {
  const one = (inp, type) => { const t = type + '.', sh = D[t + 'shower'] * D['v.shower'], tp = sinkOf(D, type), ws = sh + tp > 0 ? sh / (sh + tp) : 0; return [0, 1].map(we => { const p = {}; for (const k in W.HN) p[k] = patOf(inp, k, we, D); p.bath = p.shower.map((x, i) => x * ws + p.tap[i] * (1 - ws)); return p; }); };
  const U = W.usesOf(inp), PU = U.map((u, i) => one(i ? { ...inp, type: u.type, gp: u.gp, hp: u.hp || null } : inp, u.type)), P = PU[0];
  const rh = Math.max(1, Math.min(24, D['ts.rainh'] || 24)), rn = hours(D['ts.rain0'], rh).map(x => x / rh), own = csv && csv.hr && csv.mm && csv.mm.length >= 365 ? csv.hr : null;
  return { P, real: !!own, at(b, d, dow, h) {
    const wk = dow > 4 ? 1 : 0, p = P[wk], x = own && own[d], all = (i, k) => b.pt.reduce((a, v, j) => a + v[i] * PU[j][wk][k][h], 0), rs = !(b.rain > 0) ? 0 : x ? x[h] / x.reduce((a, c) => a + c, 0) : rn[h], m = b.dem, dem = { toilet: b.pt ? all(0, 'toilet') : m.toilet * p.toilet[h], laundry: b.pt ? all(2, 'laundry') : m.laundry * p.laundry[h], irrigation: m.irrigation * p.irrigation[h], cooling: m.cooling * p.cooling[h] }, bath = b.pt ? all(1, 'bath') : b.bath * p.bath[h], kitchen = b.pt ? all(3, 'kitchen') : b.kitchen * p.kitchen[h];
    return { rain: b.rain * rs, grey: bath + dem.laundry + (b.kg ? kitchen : 0), black: dem.toilet + (b.kg ? 0 : kitchen), dem, fac: b.fac }; } };
}

// ---- treatment equations ----
// Share of each contaminant that passes a unit, before wear. load: flow as a share of capacity. T: water temperature. Index 5 is ammonia.
const TANKS = [...BIO, 'pack'];
function passEq(n, D, load, T) {
  const L = D['eq.ref'] / Math.max(.3, Math.min(1.5, load)), p = n.p.rem.map(r => 1 - r); let nh = 1;
  if (TANKS.includes(n.t)) { // first-order removal in mixed tanks in series
    const N = Math.max(1, D[n.t + '.tis']), f = (p0, th) => p0 <= 0 ? 0 : p0 >= 1 ? 1 : (1 + (p0 ** (-1 / N) - 1) * th ** (T - 20) * L) ** -N;
    p[0] = f(p[0], D.theta); p[3] = f(p[3], D.theta); nh = f(1 - D[n.t + '.nh'], D['eq.thn']);
  } else if (n.t === 'media' || n.t === 'gac') { for (const i of [0, 1, 2, 3]) if (p[i] > 0) p[i] **= L ** D['eq.m']; } // depth filter: slower flow, better capture
  else if (n.t === 'ro') { const k = (1 + D['eq.ro']) ** (T - 25); for (const i of [0, 3, 4]) p[i] = Math.min(1, p[i] * k); nh = p[3]; } // salts pass faster in warm water
  return [...p, nh];
}
// Chlorine needed: ammonia and organic matter are used up first, then the free chlorine the design calls for
const clNeed = (n, D, c) => D['eq.cln'] * c[8] + D['eq.clb'] * c[0] + (W.RESID[n.p.set] || 1);

function run(inp, D, g, csv) {
  const HR = inp.ts === 'hour', H = HR ? 24 : 1, HP = HR ? hourly(inp, D, csv) : null, runh = Math.max(.5, Math.min(24, D.runh)), win = HR ? hours(D['ts.start'], runh) : [1];
  const B = building(inp, D, csv), N = byId(g), order = topo(g), nd = B.days.length;
  const ends = g.nodes.filter(n => n.t === 'end').sort((a, b) => a.y - b.y), srcs = g.nodes.filter(n => n.t === 'src');
  const tanks = g.nodes.filter(n => n.t === 'raw' || n.t === 'tt'), st = {}, nxt = {}, wst = {}, spl = {};
  g.nodes.forEach(n => { nxt[n.id] = (outs(g, n.id, 'main')[0] || {}).b; wst[n.id] = (outs(g, n.id, 'waste')[0] || {}).b; spl[n.id] = outs(g, n.id, 'main'); });
  // the minimum level starts full, credited to the tank's own source
  function prime(id) { const c = zero(), r = routesTo(g, id), k = ['black', 'grey', 'rain'].findIndex(s => r.includes(s)); if (k >= 0) c[7 - k] = 1; return c; }
  const feeders = {}; ends.forEach(e => feeders[e.id] = ins(g, e.id).map(x => x.a));
  const R = { start0: tanks.reduce((a, t) => a + (t.t === 'raw' ? t.p.min * t.p.vol : 0), 0), nd, synthetic: B.synthetic, B: B.days, cal: B.cal, tank: {}, unit: {}, end: {}, flow: {}, kwh: 0, balErr: 0, badStorm: {}, day: [], over: {}, peak: {}, ev: Array.from({ length: nd }, () => ({})) };
  tanks.forEach(t => { st[t.id] = { v: t.t === 'raw' ? t.p.min * t.p.vol : 0, c: prime(t.id) }; R.tank[t.id] = { start: [], in: [], out: [], over: [], end: [], hold: [], tds: [], low: t.t === 'raw' ? t.p.min * t.p.vol : 0 }; });
  g.nodes.filter(n => isU(n.t)).forEach(n => { R.unit[n.id] = { f: new Array(nd).fill(0), kwh: 0 }; R.over[n.id] = { days: 0, need: 0 }; R.peak[n.id] = { days: 0, need: 0 }; });
  ends.forEach(e => R.end[e.id] = { dem: 0, reuse: 0, mains: 0, unmet: 0, unmetDays: 0, mainsDays: 0, fullDays: 0, cv: zero(), drawDays: 0, okDays: { bod: 0, tss: 0, turb: 0 }, by: [0, 0, 0], d: [] });
  const sink = { sewer: 0, storm: 0, sewerBy: [0, 0, 0], stormBy: [0, 0, 0] }, srcTot = { rain: 0, grey: 0, black: 0 }, qs = { rain: zero(), grey: zero(), black: zero() };
  let used, inbox, today, wh = 1, rates; const usedh = {}, fed = new Set(), hq = f => HR ? f * runh / (wh || 1) : f; // hq: an hour's flow as the daily flow it stands for
  // What a unit can still take: the rest of today's capacity, or in the hourly balance the rest of this hour's if a tank feeds it
  const room = n => HR && fed.has(n.id) ? Math.max(0, n.p.cap / runh * wh - usedh[n.id]) : Math.max(0, n.p.cap - used[n.id]);
  const hr = R.hr = HR ? { tank: {}, inflow: new Float32Array(nd * 24), reuse: new Float32Array(nd * 24), mains: new Float32Array(nd * 24), over: new Float32Array(nd * 24), real: HP.real } : null; R.ts = HR ? 'hour' : 'day'; if (HR) tanks.forEach(t => { hr.tank[t.id] = new Float32Array(nd * 24); });
  const F = D._on || {}, zq = { lr: Z4, cl: 0 }, PE = pumpKwh(D), units = g.nodes.filter(n => isU(n.t)), down = {}, chain = {}, tgt = {}; let coolTds = D['q.mains.tds'];
  const Z = R.rz = { lost: 0, lostDays: 0, div: 0, divDays: 0, bod: 0, solids: 0, kgBod: 0, kgTss: 0, pumpKwh: 0, cyc: 0, cycN: 0, coolExtra: 0, downDays: {}, trainDown: {}, cl: {}, lowCl: {}, uvt: {}, clUse: {}, wash: 0, dump: 0, leak: 0, leakTap: 0, top: 0, topUsed: 0, tapLost: 0, short: {} };
  const px = R.px = root.WRBld && root.WRBld.on(inp) ? root.WRParts.ctx(inp, D, g, nd) : null; if (px) Z.partDown = Object.fromEntries(Object.entries(px.down).map(([k, a]) => [k, a.reduce((x, y) => x + y, 0)])); const at = (o, i, d) => !!(px && o[i] && o[i][d]);
  const nth = {}; units.forEach(n => { nth[n.t] = (nth[n.t] || 0) + 1; down[n.id] = F.down ? (n.p.sb || n.p.uv && n.p.uv.sb ? new Uint8Array(nd) : stops(n.p.uv ? { ...D, [n.t + '.bf']: D[n.t + '.bf'] * uvCount(n, D) } : D, n.t, nth[n.t], nd)) : null; Z.downDays[n.id] = 0; }); R.down = down;
  const isDown = (id, d) => (down[id] && down[id][d]) || (D._out && D._out.id === id && d >= D._out.from && d < D._out.from + D._out.len);
  // units between a raw tank and the next tank
  g.nodes.filter(n => n.t === 'raw').forEach(n => { const s = new Set(), w = i => { const m = N[i]; if (!m || m.t === 'raw' || m.t === 'tt' || m.t === 'sewer' || m.t === 'storm') return; if (isU(m.t)) s.add(i); outs(g, i, 'main').forEach(e => w(e.b)); }; w(nxt[n.id]); chain[n.id] = [...s]; s.forEach(i => fed.add(i)); st[n.id].lr = Z4; Z.trainDown[n.id] = 0; });
  // Losses. Tap water in a tank carries no share of rain, greywater or blackwater, so its share can always be told apart
  const tapIn = c => { if (!F.early) return 0; const x = 1 - c[5] - c[6] - c[7]; return x < 1e-9 ? 0 : Math.min(1, x); }, LV = D['loss.early'], LK = F.leak ? D['loss.leak'] : 0, tapC = zero(); tapC[4] = D['q.mains.tds'];
  const lose = (k, v, c, d) => { Z[k] += v; today[k] += v; const x = k === 'leak' ? 0 : v * tapIn(c); if (k === 'leak') Z.leakTap += v * tapIn(c); /* tap water leaking from a fixture would have leaked without the system too */ Z.tapLost += x; today.xtra += x; push(sewerId, v, c, d, false); };
  const wets = {}; tanks.forEach(t => { wets[t.id] = routesTo(g, t.id).some(s => s !== 'rain'); }); const backed = new Set(ends.filter(e => e.p.mains).flatMap(e => feeders[e.id])), every = k => Math.max(1, Math.round(D[k]));
  const cleans = {}; g.nodes.filter(n => n.t === 'raw').forEach(n => { cleans[n.id] = chain[n.id].some(i => !['uv', 'cl', 'oz', 'vortex'].includes(N[i].t)); });
  if (F.disinf) { compliance(D, g).forEach(p => { tgt[p.tt] = tgt[p.tt] ? tgt[p.tt].map((x, i) => Math.max(x, p.tgt[i])) : p.tgt; if (p.ids.some(i => N[i].t === 'cl')) Z.cl[p.tt] = []; }); g.nodes.filter(n => n.t === 'tt').forEach(n => { st[n.id].cl = 0; }); }

  const rate = (n, d, c) => rates[n.id] || (rates[n.id] = rate1(n, d, c)), rate1 = (n, d, c) => { const mo = D._worn ? n.p.mnt : (d % Math.max(1, Math.round(n.p.mnt * 30))) / 30, bio = F.temp && BIO.includes(n.t) ? waterTemp(D, B.cal.doy[d], c[5]) : null; return n.p.rem.map((r, i) => Math.max(0, 1 - Math.min(1, (bio != null && (i === 0 || i === 3) ? coldPass(1 - r, D.theta, bio) : 1 - r) * (1 + n.p.loss / 100 * mo) * (D._pass ?? 1)))); };
  const seen = {}, eqRate = (n, d, f, c) => {
    const bio = TANKS.includes(n.t), k = n.id; if (seen[k] && seen[k][0] === d && (bio || seen[k][1] === f)) return seen[k][2];
    // Living systems respond to the day's flow, so yesterday's is used. Filters respond to the flow right now.
    const y = bio ? d && R.unit[k].f[d - 1] > 0 ? R.unit[k].f[d - 1] : D['eq.ref'] * n.p.cap : hq(f), T = F.temp ? waterTemp(D, B.cal.doy[d], c[5]) : 20, mo = D._worn ? n.p.mnt : (d % Math.max(1, Math.round(n.p.mnt * 30))) / 30, w = (1 + n.p.loss / 100 * mo) * (D._pass ?? 1);
    const o = passEq(n, D, y / n.p.cap, T).map((p, i) => Math.max(0, 1 - Math.min(1, i === 5 && p >= 1 ? 1 : p * w))); seen[k] = [d, f, o]; return o; };
  const earned = (n, f, c, d) => { if (!F.disinf) return n.p.lr; if (n.t === 'uv') { const u = Math.max(0, D['uvt.clean'] - D['uvt.ntu'] * c[2]); Z.uvt[n.id] = Math.min(Z.uvt[n.id] ?? 100, u); return uvCredit(n.p, f, u, D['uvt.min']); } if (n.t === 'cl') { const T = F.temp ? waterTemp(D, B.cal.doy[d], c[5]) : 20, own = D['cl.tmin'] !== TMIN ? D['cl.tmin'] : 0; /* each CT has its own coldest temperature. A typed limit can only make it stricter */ return T < Math.max(RU.STD.limits.clT[n.p.set] ?? 10, own) ? Z4 : behind(g, n.id) ? n.p.lr : [...n.p.lr.slice(0, 3), 0]; } return n.p.lr; };
  // How much a block can accept today, and which unit limits it
  const accept = id => {
    const n = N[id];
    if (n.t === 'tt') return [Math.max(0, n.p.vol - st[id].v), null];
    if (n.t === 'mix') return accept(nxt[id]);
    if (n.t === 'split') return spl[id].reduce((m, e) => { if (!(e.pct > 0)) return m; const a = accept(e.b), v = a[0] / (e.pct / 100); return v < m[0] ? [v, a[1]] : m; }, [Infinity, null]);
    if (isU(n.t)) { if (today.dn.has(id)) return [0, null]; const a = accept(nxt[id]), mine = room(n), v = a[0] / n.p.rec; return mine < v ? [mine, id] : [v, a[1]]; }
    return [Infinity, null];
  };
  const push = (id, v, c, d, pre, z = zq) => {
    if (v <= 0) return 0; const n = N[id];
    if (n.t === 'raw') { const b = inbox[id]; if (F.disinf) b.lr = b.lr ? b.lr.map((x, i) => Math.min(x, z.lr[i])) : z.lr; b.c = mix(b.c, b.v, c, v); b.v += v; return 0; }
    if (n.t === 'tt') { const s = st[id]; if (F.disinf) { const T = tgt[id]; if (T && T.some((x, i) => z.lr[i] < x - 1e-9)) { today.div += v; Z.short[id] = Z.short[id] ? Z.short[id].map((x, i) => Math.min(x, z.lr[i])) : [...z.lr]; push(sewerId, v, c, d, pre); return 0; } s.cl = (s.cl * s.v + z.cl * v) / (s.v + v); } s.c = mix(s.c, s.v, c, v); s.v += v; today[id].in += v; return v; }
    if (n.t === 'sewer' || n.t === 'storm') { kg(n.t, v, c); sink[n.t] += v; today[n.t] += v; const y = n.t === 'sewer' ? sink.sewerBy : sink.stormBy; y[0] += v * c[5]; y[1] += v * c[6]; y[2] += v * c[7]; if (n.t === 'storm' && v * (c[6] + c[7]) > 1e-4) today.bad = true; return 0; }
    if (n.t === 'mix') return push(nxt[id], v, c, d, pre, z);
    if (n.t === 'split') return spl[id].reduce((a, e) => a + push(e.b, v * e.pct / 100, c, d, pre, z), 0);
    if (today.dn.has(id)) { today.lost += v; return push(wst[id] || sewerId, v, c, d, pre); }
    let f = v; const left = room(n);
    if (f > left + EPS) { const ex = f - left; f = left; const o = R.over[id]; if (o.last !== d) { o.days++; o.last = d; } R.ev[d][id] = 'cap'; o.need = Math.max(o.need, HR && fed.has(id) ? hq(usedh[id] + v) : used[id] + v); push(wst[id] || sewerId, ex, c, d, pre); }
    used[id] += f; if (HR) usedh[id] += f; R.unit[id].f[d] += f; if (!n.p.uv) { R.unit[id].kwh += f * n.p.kwh; R.kwh += f * n.p.kwh; } if (pre) today.pre.add(id);
    const k = F.eq ? eqRate(n, d, f, c) : rate(n, d, c), fl = floors[id], c2 = c.slice(), good = f * n.p.rec; for (let i = 0; i < 5; i++) { const x = c[i]; c2[i] = i < 4 && fl[i] ? Math.max(x * (1 - k[i]), Math.min(x, fl[i])) : x * (1 - k[i]); }
    // A membrane lets through the same small amount whatever arrives, as long as the water isn't too cloudy for it
    if ((n.t === 'mem' || n.t === 'uf') && c[2] <= D[n.t + '.in'] + 1e-9) c2[2] = Math.min(c[2], D[n.t + '.out'] * (D._pass ?? 1));
    // a certified packaged system is credited with the NSF/ANSI 350 average limits, no better
    if (n.p.pk && n.p.pk.n350) ['bod', 'tss', 'turb'].forEach((q, i) => { c2[i] = Math.min(c[i], D['lim.' + q + '.avg']); });
    if (!F.eq) c2[8] = Math.min(c[8] * (n.t === 'ro' ? 1 - k[3] : TANKS.includes(n.t) ? 1 - (D[n.t + '.nh'] || 0) : 1), c2[3]);
    watch(n, c, c2, d); if (BIO.includes(n.t)) { const b = R.unit[id].bod = R.unit[id].bod || [0, 0]; b[0] += f * c[0]; b[1] += f * c2[0]; }
    if (F.sludge) { if (BIO.includes(n.t) || n.t === 'pack') Z.kgBod += f * (c[0] - c2[0]) / 1000; Z.kgTss += f * (c[1] - c2[1]) / 1000; }
    let clOk = true; if (F.eq) {
      c2[8] = Math.min(c[8] * (1 - k[5]), c2[3]);
      if (n.t === 'cl') { const need = clNeed(n, D, c), mx = D['eq.clmax'], q = Z.clUse[id] = Z.clUse[id] || { kg: 0, days: 0, need: 0, v: 0 }; clOk = need <= mx + 1e-9; q.kg += Math.min(need, mx) * f / 1000; q.v += f; q.need = Math.max(q.need, need); if (clOk) { c2[3] = Math.max(0, c2[3] - c2[8]); c2[8] = 0; } else if (q.last !== d) { q.last = d; q.days++; } }
    }
    if (F.disinf) { const L = clOk ? earned(n, hq(f), c, d) : Z4; const was = ONCE.includes(n.t) && z.hist && z.hist[n.t] || [], now = [...was, { set: n.p.set, lr: L }], a = was.length ? joint(n.t, was) : Z4, b = was.length ? joint(n.t, now) : L.map(x => Math.min(6, x)); z = { lr: z.lr.map((x, i) => x + b[i] - a[i]), cl: n.t === 'cl' ? clOk ? W.RESID[n.p.set] || 1 : 0 : z.cl, hist: { ...z.hist, ...(ONCE.includes(n.t) ? { [n.t]: now } : {}) } }; }
    if (n.t === 'gac' && z.cl) z = { ...z, cl: 0 }; // carbon takes the chlorine out
    const ws = f - good > 0 ? n.t === 'ro' || (F.eq && !TANKS.includes(n.t)) ? c.map((x, i) => i < 5 || i === 8 ? Math.max(0, (x * f - c2[i] * good) / (f - good)) : x) : c : null; // what a filter or membrane holds back leaves in its waste water
    for (let i = 0; i < 5; i++) { const x = (f * c[i] - good * c2[i] - (ws ? (f - good) * ws[i] : 0)) / 1000; M[i !== 1 && i !== 2 && (n.t === 'cl' || n.t === 'oz' || TANKS.includes(n.t)) ? 'broken' : 'held'][i] += x; }
    if (ws) push(wst[id] || sewerId, f - good, ws, d, pre);
    return push(nxt[id], good, c2, d, pre, z);
  };
  // What the rules limit while treatment runs, noted for each unit on each day
  const CQ = R.cond = {}, LM = RU.STD.limits, watch = (n, c, c2, d) => {
    const mem = n.t === 'mbr' || n.t === 'mem' || n.t === 'uf' || n.t === 'ro', q = mem || n.t === 'uv' || n.t === 'cl' ? CQ[n.id] = CQ[n.id] || { day: -1, n: 0, sum: 0, turb: 0, turbDays: 0, uvt: 100, uvtDays: 0, in: 0, inDays: 0, ct: 0, ctDays: 0, nh: 0, nhDays: 0, T: 99, TDays: 0, days: 0 } : null; if (!q) return;
    if (q.day !== d) { shut(q); q.day = d; q.n = q.sum = 0; q.f = {}; q.days++; } const hit = k => { if (!q.f[k]) { q.f[k] = 1; q[k + 'Days']++; } };
    if (mem) { q.sum += c2[2]; q.n++; if (n.t !== 'mbr') { q.in = Math.max(q.in, c[2]); if (c[2] > D[n.t + '.in'] + 1e-6) hit('in'); } }
    if (n.t === 'uv') { const u = Math.max(0, D['uvt.clean'] - D['uvt.ntu'] * c[2]); q.uvt = Math.min(q.uvt, u); if (u < LM.uvt.min - 1e-6) hit('uvt'); }
    if (n.t === 'cl') { const T = waterTemp(D, B.cal.doy[d], c[5]); q.ct = Math.max(q.ct, c[2]); if (c[2] > LM.clTurb.max + 1e-6) hit('ct'); q.nh = Math.max(q.nh, c[8]); if (c[8] > LM.nh3.max + 1e-6) hit('nh'); q.T = Math.min(q.T, T); if (T < (LM.clT[n.p.set] ?? 10) - 1e-6) hit('T'); }
  };
  const M = R.mass = { in: [0, 0, 0, 0, 0], reuse: [0, 0, 0, 0, 0], sewer: [0, 0, 0, 0, 0], storm: [0, 0, 0, 0, 0], broken: [0, 0, 0, 0, 0], held: [0, 0, 0, 0, 0], err: 0 }, kg = (k, v, c) => { const a = M[k]; for (let i = 0; i < 5; i++) a[i] += v * c[i] / 1000; };
  // Everything that came in must be reused, drained, broken down, held back or still in a tank. Turbidity is a measure of cloudiness, not a weight, so it isn't balanced.
  const massCheck = () => { for (const i of [0, 1, 3, 4]) { let v = 0; for (const t of tanks) v += st[t.id].v * st[t.id].c[i]; M.err = Math.max(M.err, Math.abs(M.in[i] - M.reuse[i] - M.sewer[i] - M.storm[i] - M.broken[i] - M.held[i] - v / 1000) / Math.max(1e-3, M.in[i])); } };
  const sewerId = (g.nodes.find(n => n.t === 'sewer') || {}).id || '_s'; if (!N[sewerId]) N[sewerId] = { t: 'sewer' };

  if (px && F.disinf) for (const t in px.H.tt) { const use = ends.filter(e => feeders[e.id].includes(t) && e.k !== 'irrigation' && e.k !== 'cooling').reduce((a, e) => a + B.days.reduce((x, y) => x + y.dem[e.k], 0) / nd, 0); px.cl[t] = use > 0 ? Math.exp(D['cl.k'] * Math.min(3, px.H.tt[t].vol / use)) : 1; }
  // Values looked up once per run, because the hourly balance needs them many times
  const addq0 = s => W.P.map(p => D['q.' + s + '.' + p]).concat(s === 'rain' ? [1, 0, 0] : s === 'grey' ? [0, 1, 0] : [0, 0, 1], [D['q.' + s + '.tn'] * D['eq.nh.' + s]]);
  const addq = { rain: addq0('rain'), grey: addq0('grey'), black: addq0('black') }, floors = {}, LIM = ['bod', 'tss', 'turb'].map(p => D['lim.' + p + '.max'] + 1e-9), fk = {}; units.forEach(n => { floors[n.id] = [0, 1, 2, 3].map(i => F.floor ? D[n.t + '.floor.' + i] || 0 : 0); }); ends.forEach(e => fk[e.id] = feeders[e.id].map(t => t + e.id));
  // Hourly balance: day counts and overload checks use the whole day, so they mean the same as in the daily balance
  const dayEnd = (d, b, dd, made, draws) => {
    for (const e of ends) { const a = dd[e.id], r = R.end[e.id]; if (a.lack > 1e-6) { if (e.p.mains) r.mainsDays++; else r.unmetDays++; } else r.fullDays++; if (a.got > EPS) { r.drawDays++; ['bod', 'tss', 'turb'].forEach((p, i) => { if (a.ok[i]) r.okDays[p]++; }); } r.d.push([a.need, a.own, a.lack, a.c[0], a.c[1], a.c[2]]); }
    for (const id in made) {
      const u = made[id]._lim, n = N[id]; if (!u || used[u] < N[u].p.cap * .98 || st[id].v - n.p.min * n.p.vol < 1e-6) continue; let need = 0, sh = 0, mk = 0;
      for (const t in made[id]) if (t !== '_lim') { mk += made[id][t]; ends.forEach(e => { if (feeders[e.id].includes(t)) { need += (draws[t + e.id] || 0) + dd[e.id].lack; sh += dd[e.id].lack; } }); }
      need /= Math.max(1, b.fac); if (sh > 1e-6 && mk < need - 1e-6) { const o = R.over[u]; if (o.last !== d) { o.days++; o.last = d; } R.ev[d][u] = 'cap'; o.need = Math.max(o.need, need / N[u].p.rec); }
    }
  };
  for (let d = 0; d < nd; d++) {
    const b = B.days[d]; used = {}; inbox = {}; rates = {}; today = { sewer: 0, storm: 0, pre: new Set(), div: 0, lost: 0, dn: new Set(), wash: 0, dump: 0, leak: 0, top: 0, tap: 0, xtra: 0 }; units.forEach(n => { if (isDown(n.id, d)) { today.dn.add(n.id); Z.downDays[n.id]++; } });
    g.nodes.forEach(n => used[n.id] = 0); let s0 = 0;
    const kwh0 = R.kwh; tanks.forEach(t => { today[t.id] = { start: st[t.id].v, in: 0, out: 0, over: 0 }; inbox[t.id] = { v: 0, c: zero() }; s0 += st[t.id].v; });
    const dd = {}, upk = {}, vsum = {}, made = {}, draws = {}; if (HR) { ends.forEach(e => dd[e.id] = { need: 0, got: 0, lack: 0, own: 0, c: zero(), ok: [1, 1, 1] }); units.forEach(n => upk[n.id] = 0); tanks.forEach(t => { vsum[t.id] = 0; made[t.id] = {}; }); }
    let reuse = 0, mains = 0, unmet = 0, inflow = 0;
    for (let h = 0; h < H; h++) {
    const bh = HR ? HP.at(b, d, B.cal.dow[d], h) : b, was = HR ? { v: tanks.reduce((a, t) => a + st[t.id].v, 0), out: reuse + today.tap + today.sewer + today.storm, in: inflow + today.top + today.wash, flow: inflow, reuse, lack: mains + unmet, over: tanks.reduce((a, t) => a + today[t.id].over, 0) } : null;
    if (HR) { wh = win[h]; for (const n of units) usedh[n.id] = 0; if (h) for (const t of tanks) { const x = inbox[t.id]; if (x.v > 0) inbox[t.id] = { v: 0, c: zero() }; } }
    // 1-2. Supply end uses from water stored at the start of the day (or hour)
    if (F.early && LV > 0) for (const t of tanks) if (t.t === 'tt' && backed.has(t.id)) { const s = st[t.id], v = Math.min(1, LV) * t.p.vol - s.v; if (v > EPS) { s.c = mix(s.c, s.v, tapC, v); if (F.disinf) s.cl = (s.cl * s.v + D[t.p.redose ? 'cl.top' : 'cl.min'] * v) / (s.v + v); s.v += v; today[t.id].in += v; Z.top += v; today.top += v; kg('in', v, tapC); } }
    const mainsC = zero(); mainsC[4] = D['q.mains.tds']; const feed = { toilet: mainsC, laundry: mainsC }, draw = {}, own = {}, short = {};
    for (const e of ends) {
      let need = bh.dem[e.k]; const r = R.end[e.id]; if (F.cool && e.k === 'cooling' && need > 0) { const m = cycles(D, D['q.mains.tds']), k = cycles(D, coolTds), was = need; need = need * (m - 1) / m * k / (k - 1); Z.coolExtra += need - was; Z.cyc += k; Z.cycN++; } let got = 0, c = zero();
      for (const t of feeders[e.id]) { if (px && at(px.dTT, t, d)) { today.boost = true; continue; } const s = st[t], x = Math.min(s.v, need - got); if (x > EPS) { c = mix(c, got, s.c, x); s.v -= x; got += x; today[t].out += x; draw[t + e.id] = x; own[t + e.id] = x * (1 - tapIn(s.c)); if (LK) { const l = Math.min(s.v, x * LK); if (l > EPS) { s.v -= l; today[t].out += l; lose('leak', l, s.c, d); } } } }
      const tap = got * tapIn(c), net = got - tap, lack = Math.max(0, need - got) + tap; short[e.id] = lack; r.dem += need; r.reuse += net; reuse += net; if (tap) { today.tap += tap; Z.topUsed += tap; }
      if (e.p.mains) { r.mains += lack; mains += lack; if (!HR && lack > 1e-6) r.mainsDays++; } else { r.unmet += lack; unmet += lack; if (!HR && lack > 1e-6) r.unmetDays++; }
      if (HR) { const a = dd[e.id]; a.c = mix(a.c, a.got, c, got); a.need += need; a.got += got; a.own += net; a.lack += lack; if (got > EPS) for (let i = 0; i < 3; i++) if (c[i] > LIM[i]) a.ok[i] = 0; for (const k of fk[e.id]) if (own[k]) draws[k] = (draws[k] || 0) + own[k]; }
      else if (need - got < 1e-6) r.fullDays++;
      if (got > 0) kg('reuse', got, c); if (got > EPS) { if (!HR) r.drawDays++; for (let i = 0; i < c.length; i++) r.cv[i] += c[i] * net; for (let i = 0; i < 3; i++) r.by[i] += got * c[5 + i]; if (!HR) ['bod', 'tss', 'turb'].forEach((p, i) => { if (c[i] <= D['lim.' + p + '.max'] + 1e-9) r.okDays[p]++; }); }
      if (F.cool && e.k === 'cooling' && need > EPS) coolTds = mix(c, got, mainsC, need - got)[4];
      if (F.disinf && got > EPS) for (const t of feeders[e.id]) if (Z.cl[t] && draw[t + e.id] && st[t].cl < D['cl.min'] * (px ? px.cl[t] || 1 : 1) - 1e-9) { if ((Z.lowCl[t] = Z.lowCl[t] || { days: 0 }).last !== d) { Z.lowCl[t].days++; Z.lowCl[t].last = d; } }
      if (feed[e.k] && need > EPS) feed[e.k] = mix(c, got, mainsC, need - got);
      if (!HR) r.d.push([need, net, lack, c[0], c[1], c[2]]);
      if (px) { for (const t of feeders[e.id]) { const k = (draw[t + e.id] || 0) * (px.ke[t] && px.ke[t][e.id] || 0); R.kwh += k; Z.pumpKwh += k; } } else { R.kwh += got * PE; Z.pumpKwh += got * PE; }
    }
    // 3. New water, carrying whatever the reused supply already contained
    for (const s of srcs) {
      const v = bh[s.k]; let base = zero();
      if (s.k === 'grey') base = mix(mainsC, v - bh.dem.laundry, feed.laundry, bh.dem.laundry);
      if (s.k === 'black') base = mix(feed.toilet, bh.dem.toilet, mainsC, v - bh.dem.toilet);
      const c = addq[s.k].slice(); for (let i = 0; i < 5; i++) c[i] += base[i]; c[8] += base[8]; kg('in', v, c);
      srcTot[s.k] += v; inflow += v; for (let i = 0, a = qs[s.k]; i < a.length; i++) a[i] += c[i] * v; if (px && at(px.dSrc, s.id, d)) { today.lost += v; push(sewerId, v, c, d, true); } else push(nxt[s.id], v, c, d, true);
    }
    // 4. Fill, spill, then treat, working downstream
    for (const id of order) {
      const n = N[id]; if (n.t !== 'raw') continue; const s = st[id], bx = inbox[id], T = today[id], stopped = chain[id].some(i => today.dn.has(i)) || (px && at(px.dOut, id, d)); if (stopped && !h) Z.trainDown[id]++;
      if (F.disinf && bx.v > 0) s.lr = s.v <= n.p.min * n.p.vol + EPS ? bx.lr || Z4 : s.lr.map((x, i) => Math.min(x, (bx.lr || Z4)[i]));
      s.c = mix(s.c, s.v, bx.c, bx.v); s.v += bx.v; T.in += bx.v;
      const spill = () => { if (s.v > n.p.vol) { const ov = s.v - n.p.vol; T.over += ov; s.v = n.p.vol; const was = today.bad; today.bad = false; push(wst[id], ov, s.c, d, false); if (stopped) today.lost += ov; if (today.bad && R.ev[d][id] !== 'storm') { R.ev[d][id] = 'storm'; R.badStorm[id] = (R.badStorm[id] || 0) + 1; } today.bad = was; } };
      if (!HR) spill(); // over a whole day the tank fills before treatment catches up. Within an hour, treatment draws first.
      if (HR && !wh) { spill(); continue; } // treatment is not set to run this hour
      const avail = Math.max(0, s.v - n.p.min * n.p.vol), a = px && at(px.dOut, id, d) ? [0, null] : accept(nxt[id]), f = Math.min(avail, a[0]);
      const b4 = {}; for (const t of tanks) b4[t.id] = st[t.id].v;
      if (f > EPS) { s.v -= f; T.out += f; push(nxt[id], f, s.c, d, false, F.disinf ? { lr: s.lr, cl: 0 } : zq); if (F.wash && cleans[id]) { const w = f * D['loss.wash']; Z.wash += w; today.wash += w; today.xtra += w; kg('in', w, tapC); push(sewerId, w, tapC, d, false); } }
      if (HR) { spill(); for (const t of tanks) if (t.t === 'tt' && st[t.id].v - b4[t.id] > EPS) made[id][t.id] = (made[id][t.id] || 0) + st[t.id].v - b4[t.id]; if (a[1] && avail - f > 1e-9) made[id]._lim = a[1]; continue; }
      // A unit is overloaded when raw water is waiting, end uses ran short, and it can't make up what they need
      if (a[1] && avail - f > 1e-6) {
        const tt = tanks.filter(t => t.t === 'tt' && st[t.id].v - b4[t.id] > EPS); let need = 0, sh = 0, made = 0;
        tt.forEach(t => { made += st[t.id].v - b4[t.id]; ends.forEach(e => { if (feeders[e.id].includes(t.id)) { need += (own[t.id + e.id] || 0) + short[e.id]; sh += short[e.id]; } }); });
        need /= Math.max(1, b.fac); // a busy day that mains covers isn't an undersized unit
        if (sh > 1e-6 && made < need - 1e-6) { const o = R.over[a[1]]; if (o.last !== d) { o.days++; o.last = d; } R.ev[d][a[1]] = 'cap'; o.need = Math.max(o.need, need / N[a[1]].p.rec); }
      }
    }
    // Scheduled emptying, at the end of the day
    if (F.dump && h === H - 1) for (const t of tanks) { const n = every(t.t === 'raw' ? 'loss.draw' : 'loss.dtt'), s = st[t.id], v = s.v - (t.t === 'raw' ? t.p.min * t.p.vol : 0); if (wets[t.id] && (d + 1) % n === 0 && v > EPS) { s.v -= v; today[t.id].out += v; lose('dump', v, s.c, d); } }
    if (F.disinf) tanks.forEach(t => { if (t.t !== 'tt') return; const s = st[t.id]; s.cl *= Math.exp(-D['cl.k'] / H); if (t.p.redose && Z.cl[t.id]) s.cl = Math.max(s.cl, D['cl.top']); if (Z.cl[t.id] && h === H - 1) Z.cl[t.id].push(s.cl); });
    if (HR) {
      const i = d * 24 + h; let v = 0, ov = 0; for (const t of tanks) { const x = st[t.id].v; v += x; vsum[t.id] += x; hr.tank[t.id][i] = x; ov += today[t.id].over; } for (const n of units) upk[n.id] = Math.max(upk[n.id], usedh[n.id] / (wh || 1));
      hr.inflow[i] = inflow - was.flow; hr.reuse[i] = reuse - was.reuse; hr.mains[i] = mains + unmet - was.lack; hr.over[i] = ov - was.over;
      R.balErr = Math.max(R.balErr, Math.abs(inflow + today.top + today.wash - was.in - (reuse + today.tap + today.sewer + today.storm - was.out) - (v - was.v)) / Math.max(inflow + today.top + today.wash - was.in, was.v, 1e-3));
    }
    massCheck();
    }
    if (HR) dayEnd(d, b, dd, made, draws);
    Z.lost += today.lost; if (today.lost > 1e-6) Z.lostDays++; Z.div += today.div; if (today.div > 1e-6) Z.divDays++;
    for (const n of units) if (n.p.uv && !today.dn.has(n.id)) { const k = uvCount(n, D) * (n.p.uv.watts || 230) * .024; R.unit[n.id].kwh += k; R.kwh += k; } // lamps stay on all day
    if (px) { let k = px.kDay + today.sewer * px.kSew; tanks.forEach(t => { if (t.t === 'raw') k += today[t.id].in * (px.kIn[t.id] || 0) + today[t.id].out * (px.kOut[t.id] || 0); }); R.kwh += k; Z.pumpKwh += k; }
    // 5. Record, check peak flow, close the balance
    for (const id in R.unit) { const f = R.unit[id].f[d], pk = HR ? upk[id] : today.pre.has(id) ? f * D.pf / 24 : f / D.runh; if (pk > N[id].p.peak * 1.0001) { R.peak[id].days++; R.ev[d][id] = R.ev[d][id] || 'peak'; R.peak[id].need = Math.max(R.peak[id].need, pk); } }
    let s1 = 0;
    tanks.forEach(t => { const T = today[t.id], r = R.tank[t.id], v = st[t.id].v; s1 += v; r.start.push(T.start); r.in.push(T.in); r.out.push(T.out); r.over.push(T.over); r.end.push(v); r.hold.push(v > (t.t === 'raw' ? t.p.min * t.p.vol : 0) + 1e-6 ? (T.out > 1e-6 ? (HR ? vsum[t.id] / 24 : v) / T.out : 99) : 0); r.tds.push(st[t.id].c[4]); });
    const outv = reuse + today.tap + today.sewer + today.storm + (s1 - s0) - today.top - today.wash, err = Math.abs(inflow - outv) / Math.max(inflow, s0, 1e-3); R.balErr = Math.max(R.balErr, err);
    R.day.push({ mm: b.mm, rain: b.rain, grey: b.grey, black: b.black, inflow, reuse, mains, unmet, sewer: today.sewer, storm: today.storm, dS: s1 - s0, kwh: R.kwh - kwh0, lost: today.lost, div: today.div, dn: today.dn.size ? [...today.dn] : null, fac: b.fac, ...(F.wash || F.dump || F.leak || F.early ? { top: today.top, tap: today.tap, wash: today.wash, dump: today.dump, leak: today.leak, xtra: today.xtra } : {}) });
  }
  Object.assign(R, { sink, srcTot, stored: tanks.reduce((a, t) => a + st[t.id].v, 0), q: {} });
  for (const s in qs) R.q[s] = srcTot[s] > 0 ? qs[s].map(x => x / srcTot[s]) : null;
  R.storedBy = [0, 1, 2].map(i => tanks.reduce((a, t) => a + st[t.id].v * st[t.id].c[5 + i], 0));
  Z.area = floorArea(D, g) + (px ? px.X.area * (1 + D['sp.acc'] / 100) : 0); Z.areaOut = floorArea(D, g, true); Z.sludge = Z.kgBod * D['sl.y'] + Z.kgTss;
  R.warm = tankDays(D, B, nd);
  R.path = compliance(D, g); R.germ = germ(D, g); R.eco = economics(inp, D, g, R); R.checks = conditions(inp, D, g, R); germDays(D, g, R); R.issues = issues(inp, D, g, R);
  const has = s => R.issues.some(i => i.sev === s); R.verdict = has('fail') ? 'fail' : has('unver') ? 'unver' : R.issues.some(i => i.sev !== 'note') ? 'warn' : 'pass';
  return R;
}

// Days a year that stored water is likely to be warm enough for germs to grow well. A note, not a rule
function tankDays(D, B, nd) { let n = 0; for (let d = 0; d < Math.min(365, nd); d++) if (waterTemp(D, B.cal.doy[d]) > D['hold.t']) n++; return n; }

// True when the water has been through one of these units on every way in (all), or on any. stop: units that undo it. Tanks, mixers and splitters in between don't matter
const after = (g, id, types, any, stop = []) => { const N = byId(g), seen = new Set(), w = i => { if (seen.has(i)) return !stop.length; seen.add(i); const E = ins(g, i).filter(e => N[e.a]); if (!E.length) return false; const t = e => { const n = N[e.a]; return stop.includes(n.t) ? false : types.includes(n.t) ? true : n.t === 'src' ? false : w(n.id); }; return stop.length ? E.some(t) : E.every(t); }; return w(id); };
// True when a membrane or bioreactor comes before this unit. Chlorine earns a bacteria credit only then
const behind = (g, id) => { const N = byId(g), seen = new Set(), w = i => ins(g, i).some(e => { const n = N[e.a]; if (!n || seen.has(n.id)) return false; seen.add(n.id); return ['mbr', 'mem', 'uf'].includes(n.t) || (isU(n.t) && w(n.id)); }); return w(id); };
// Two UV or chlorine units in a row work as one bigger dose. The doses are added first, then credited once, so splitting a dose can't earn more
const ONCE = ['uv', 'cl'], joint = (t, L) => { const c = L.length < 2 ? Z4 : atSet(RU.STD.credits[t], L.reduce((a, x) => a + (x.set || 0), 0)); return [0, 1, 2, 3].map(i => { const s = L.reduce((a, x) => a + Math.min(6, x.lr[i]), 0); return L.length < 2 ? s : Math.min(s, Math.max(c[i], ...L.map(x => Math.min(6, x.lr[i])))); }); };
const credited = (g, us) => { const own = u => ({ set: u.p.set, lr: u.t === 'cl' && !behind(g, u.id) ? [...u.p.lr.slice(0, 3), 0] : u.p.lr }), P = us.filter(u => !ONCE.includes(u.t)).map(u => joint(u.t, [own(u)])); ONCE.forEach(t => { const L = us.filter(u => u.t === t).map(own); if (L.length) P.push(joint(t, L)); }); return [0, 1, 2, 3].map(i => P.reduce((a, x) => a + x[i], 0)); };
function compliance(D, g) {
  const N = byId(g), rs = routes(g), res = [];
  // sources that share a treated tank must all meet the strictest target
  const share = {}; rs.forEach(r => { const t = r.ids[r.ids.length - 2]; (share[t] = share[t] || new Set()).add(r.src); });
  const as = s => s === 'grey' && D._kg ? 'black' : s; // greywater holding kitchen water must meet the stricter target
  for (const r of rs) {
    const tt = r.ids[r.ids.length - 2], use = W.USES[N[r.end].k], us = r.ids.map(i => N[i]).filter(n => isU(n.t));
    const lr = credited(g, us);
    const srcs = [...new Set([...share[tt]].map(as))], tgt = [0, 1, 2, 3].map(i => Math.max(...srcs.map(s => D[`lrt.${s}.${use.io}.${i}`])));
    const worst = ['black', 'grey', 'rain'].find(s => srcs.includes(s));
    res.push({ ...r, tt, lr, tgt, ok: lr.every((x, i) => x >= tgt[i] - 1e-9), worst, mixed: share[tt].size > 1, notgt: !!use.notgt });
  }
  return res;
}

// Where a design can't meet its germ target: which germs, how far short, and the steps that would close the gap. Nothing here changes a target or a credit
const GN = { mem: 'a membrane filter', uf: 'ultrafiltration', mbr: 'a membrane bioreactor' };
function germ(D, g) {
  const N = byId(g), seen = new Set(), out = [];
  for (const p of compliance(D, g)) {
    if (p.ok || seen.has(p.tt + p.end + p.worst)) continue; seen.add(p.tt + p.end + p.worst); const us = p.ids.map(i => N[i]).filter(n => isU(n.t)), miss = p.tgt.map((t, i) => ({ i, have: +p.lr[i].toFixed(2), need: t, short: +(t - p.lr[i]).toFixed(2) })).filter(m => m.short > 1e-9);
    const st = RU.STD.credits, film = us.some(u => ['mbr', 'mem', 'uf'].includes(u.t)), low = (c, v) => c.map((x, i) => i === 3 && !v ? 0 : Math.min(6, x)), zero4 = [0, 0, 0, 0], M = [];
    // Each option: words, credit gained, whether it adds a membrane, and the unit it changes
    us.forEach(u => { if ((u.t === 'uv' || u.t === 'cl') && Array.isArray((st[u.t] || [])[0])) for (const [v, c] of st[u.t]) if (v > (u.p.set || 0)) { const vb = u.t !== 'cl' || behind(g, u.id); M.push({ k: u.id, w: u.t === 'uv' ? `raise the UV dose to ${v} mJ/cm²` : `raise the chlorine CT to ${v}`, add: low(c, vb).map((x, i) => Math.max(0, x - Math.min(6, i === 3 && !vb ? 0 : u.p.lr[i]))), n: 1 }); } });
    for (const t of ['mem', 'mbr']) if (!film && st[t]) M.push({ k: 'film', film: 1, w: 'add ' + GN[t], add: low(st[t], 1), n: 2 });
    if (!us.some(u => u.t === 'uv')) for (const [v, c] of st.uv) M.push({ k: 'uv', w: `add UV at ${v} mJ/cm²`, add: low(c, 1), n: 2 }); if (!us.some(u => u.t === 'cl')) for (const [v, c] of st.cl) M.push({ k: 'cl', cl: 1, w: `add chlorine at CT ${v}`, add: c, n: 2 });
    const clear = p.worst === 'rain' || us.some(u => ['mbr', 'mem', 'uf', 'media', 'pack'].includes(u.t)); // UV and chlorine only work in clear water
    const ok = S => { if (!clear && !S.some(s => s.film)) return false; const f = film || S.some(s => s.film), clHere = S.some(s => s.film) ? us.filter(u => u.t === 'cl' && !behind(g, u.id)) : []; return p.tgt.every((t, i) => p.lr[i] + S.reduce((a, s) => a + (i === 3 && s.cl && !f ? 0 : Math.min(6, s.add[i])), 0) + (i === 3 ? clHere.reduce((a, u) => a + Math.min(6, u.p.lr[3]), 0) : 0) >= t - 1e-9); };
    const sets = []; for (let a = 0; a < M.length; a++) { sets.push([M[a]]); for (let b = a + 1; b < M.length; b++) if (M[b].k !== M[a].k) { sets.push([M[a], M[b]]); for (let c = b + 1; c < M.length; c++) if (M[c].k !== M[a].k && M[c].k !== M[b].k) sets.push([M[a], M[b], M[c]]); } }
    const size = S => S.reduce((a, s) => a + s.n * 10 + s.add.reduce((x, y) => x + y, 0) / 10, 0), fix = [], had = new Set(); for (const S of sets.sort((a, b) => size(a) - size(b))) { const k = S.map(s => s.k).sort().join(); if (had.has(k) || [...had].some(h => h.split(',').every(x => k.split(',').includes(x))) || !ok(S)) continue; had.add(k); fix.push(S.map(s => s.w)); if (fix.length === 2) break; }
    out.push({ src: p.src, worst: p.worst, end: p.end, tt: p.tt, miss, fix });
  }
  return out;
}

// Adds what the run showed: whether anything was delivered, and designs that meet the target on paper but not from day to day
function germDays(D, g, R) {
  const N = byId(g), got = tt => Object.keys(R.end).filter(e => ins(g, e).some(x => x.a === tt)).reduce((a, e) => a + R.end[e].reuse, 0), on = !!(D._on && D._on.disinf); R.germ.forEach(x => { x.none = on && !(got(x.tt) > 1e-6); x.off = !on; });
  for (const tt in R.rz.short) { if (R.germ.some(x => x.tt === tt)) continue; const p = R.path.find(p => p.tt === tt), low = R.rz.short[tt]; if (!p) continue; const up = new Set(p.ids), fix = [...new Set(R.checks.filter(c => c.st === 'no' && up.has(c.node) && ['turb', 'uvt', 'dose', 'ct', 'nh3', 'clT'].includes(c.k)).map(c => c.fix.replace(/\.$/, '').replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase())))]; for (const id in R.rz.clUse) if (R.rz.clUse[id].days && up.has(id) && !fix.some(f => /biological/.test(f))) fix.push('add biological treatment before the chlorine, because ammonia is using it up');
    R.germ.push({ src: p.src, worst: p.worst, end: p.end, tt, day: true, days: R.rz.divDays, none: !(got(tt) > 1e-6), off: false, miss: p.tgt.map((t, i) => ({ i, have: +low[i].toFixed(2), need: t, short: +(t - low[i]).toFixed(2) })).filter(m => m.short > 1e-9), fix: fix.map(f => [f]) }); }
}

// Purchase price. A vendor quote holds for the size it was given for; other sizes adjust it by the cost per volume.
const sizeOf = n => n.t === 'raw' || n.t === 'tt' ? n.p.vol : n.p.cap;
const quoted = n => !!(n.p && n.p.quote && Math.abs(n.p.quote.at - sizeOf(n)) < 1e-6);
const capex = (n, D) => (n.p && n.p.sb && !n.p.uv && !n.p.quote ? 2 : 1) * capex1(n, D); // a standby unit is a second unit of the same size
const capex1 = (n, D) => { if (n.p && !n.p.quote && (n.p.tk || n.p.uv || n.t === 'pack' || n.p.vx)) return parts(n, D).total; const on = D._on && D._on.scale, x = D['scale.exp']; return n.p && n.p.quote ? (on ? n.p.quote.v * (sizeOf(n) / n.p.quote.at) ** (quoted(n) ? 0 : x) : Math.max(0, n.p.quote.v + n.p.c1 * (sizeOf(n) - n.p.quote.at))) : on ? scaled(n, x) : listPrice(n); };
const listPrice = n => n.t === 'raw' || n.t === 'tt' ? n.p.c0 + n.p.c1 * n.p.vol : isU(n.t) ? n.p.c0 + n.p.c1 * n.p.cap : 0;
// The size-dependent part follows cost = known cost x (size / known size)^exponent, with the library size as the known size
const refSize = n => isU(n.t) ? W.U[n.t].cap : 20;
const scaled = (n, x) => n.t === 'raw' || n.t === 'tt' || isU(n.t) ? n.p.c0 + n.p.c1 * refSize(n) * (sizeOf(n) / refSize(n)) ** x : 0;
// ---- standard products ----
const FT = .3048, foot = k => k.d ? k.d * k.d * FT * FT : (k.l || 0) * (k.w || 0) * FT * FT;
// How many UV units are needed: rated flow falls as the required dose rises and as the water gets less clear than the rating
const uvPer = (n, D) => { const u = n.p.uv; return u.gpm * u.dose / Math.max(1, n.p.set) * Math.min(1, absorb(u.uvt || 70) / absorb(D['uvt.min'])); };
const uvCount = (n, D) => Math.max(1, Math.ceil(n.p.peak * GAL / 60 / uvPer(n, D) - 1e-9));
const packEst = (cap, D) => (D['mbr.c0'] + D['mbr.c1'] * 20) * (cap / 20) ** .6;
// Cost of a product, split into its pieces. pub: the part that comes from a published price
function parts(n, D) {
  const p = n.p, o = [], add = (l, v, s) => { if (v > .5) o.push([l, v, s]); };
  if (p.tk) { const k = p.tk, T = C.TYPES[k.type] || {}, one = k.price != null ? k.price : k.gal * (T.est || 2), tank = one * k.n, s = k.price != null ? 'pub' : 'ph', area = foot(k) * k.n; add('Tank', tank, s); add('Delivery', k.del ?? tank * D['tk.del'], 'ph'); if (T.ug) add('Excavation', k.fnd ?? p.vol * D['tk.dig'], 'ph'); else add('Foundation', k.fnd ?? area * D['tk.fnd'], 'ph'); add('Installation', k.ins ?? tank * D['tk.ins'], 'ph'); }
  if (p.uv) { const c = uvCount(n, D) + (p.uv.sb ? 1 : 0), a = c * (p.uv.price ?? 5000); add('UV units', a, p.uv.price != null && !p.uv.ph ? 'pub' : 'ph'); add('Installation', a * D['uvx.ins'], 'ph'); }
  if (p.vx) { const a = p.vx.n * (p.vx.price ?? p.vx.roof * .2); add('Filters', a, p.vx.price != null ? 'pub' : 'ph'); add('Installation', a * D['uvx.ins'], 'ph'); }
  if (n.t === 'pack') { const k = p.pk && p.pk.price != null; add('Packaged system', k ? p.pk.price * p.pk.n : packEst(p.cap, D), k ? 'pub' : 'ph'); }
  return { list: o, total: o.reduce((a, x) => a + x[1], 0), pub: o.reduce((a, x) => a + (x[2] === 'pub' ? x[1] : 0), 0) };
}
const snap = (x, extra) => { const o = {}; ['id', 'type', 'name', 'gal', 'd', 'l', 'w', 'h', 'price', 'gpm', 'dose', 'uvt', 'watts', 'ph', 'roof', 'water', 'min', 'max', 'scale', 'cert', 'n350', 'inc', 'kwhY', 'note', 'src', 'chk'].forEach(k => { if (x[k] != null) o[k] = x[k]; }); return Object.assign(o, extra); };
// Smallest standard tank set that holds v m³ (or the largest that fits under it, with dir -1). Joins identical tanks when one isn't enough.
// room: clear height in metres, 0 for no limit. If nothing of this type is low enough, another type is used
function stdTank(type, v, dir = 1, room = 0) {
  const all = C.all('tank'), of = t => all.filter(x => x.type === t).sort((a, b) => a.gal - b.gal), low = L => room > 0 && !(C.TYPES[type] || {}).ug ? L.filter(x => x.h * FT <= room + 1e-6) : L, fits = low(of(type)), gal = v * GAL; let S = fits, best = null;
  if (!S.length || (dir > 0 && type === 'plastic' && S !== of(type) && Math.ceil(gal / S[S.length - 1].gal) > 4 && low(of('steel')).length)) S = ['steel', 'plastic', 'concrete', 'fga'].map(t => low(of(t))).find(L => L.length) || S; if (!S.length) S = of(type); if (!S.length) return null;
  if (dir < 0) { const one = S.filter(x => x.gal <= gal + 1).pop(); return snap(one || S[0], { n: one ? Math.max(1, Math.floor((gal + 1) / one.gal)) : 1 }); }
  for (let n = 1; n <= 60 && !best; n++) { const x = S.find(x => x.gal * n >= gal - 1); if (x) best = snap(x, { n }); } return best || snap(S[S.length - 1], { n: Math.min(999, Math.ceil(gal / S[S.length - 1].gal)) }); // more than anyone would join, and the checks say so
}
const setTank = (n, k) => { n.p.tk = k; n.p.vol = k.gal * k.n / GAL; return n; };
const autoType = v => v * GAL > 12000 ? 'steel' : 'plastic';
const setUV = (n, D, x) => { if (!x) { const c = C.LIST.filter(x => x.kind === 'uv' && x.ph).map(x => { const m = { p: { ...n.p, uv: x } }; return [uvCount(m, D) * x.price, x]; }).sort((a, b) => a[0] - b[0]); x = c[0][1]; } n.p.uv = snap(x, { sb: !!(n.p.uv && n.p.uv.sb) }); return n; };
const setPack = (n, x, flow) => { n.p.need = flow; if (!x) { delete n.p.pk; n.p.cap = round(flow); n.p.peak = round(flow / 20 * 1.25); return n; } const k = x.scale ? 1 : Math.max(1, Math.ceil(flow * GAL / x.max - 1e-9)); n.p.pk = snap(x, { n: k }); n.p.cap = x.scale ? Math.max(flow, (x.min || 0) / GAL) : x.max * k / GAL; n.p.peak = round(n.p.cap / 20 * 1.25); if (x.kwhY) n.p.kwh = x.kwhY / 365 / (x.max / GAL); return n; };
const packFits = (srcs, flow) => !srcs.some(s => s !== 'rain') ? [] : C.all('pack').filter(x => srcs.filter(s => s !== 'rain').every(s => x.water.split(',').includes(s)) && (x.scale ? flow * GAL >= (x.min || 0) * .5 && flow * GAL <= x.max : Math.ceil(flow * GAL / x.max) <= 6 && flow * GAL >= x.max * .15));
const setCap = (n, v, D) => { if (n.p.pk) setPack(n, n.p.pk, v); else { n.p.cap = v; if (n.t === 'pack') n.p.need = v; n.p.peak = round(v / D.runh * 1.25); } return n; };
// Has the catalog entry changed since this block was made?
const outdated = n => { const k = n.p && (n.p.tk || n.p.uv || n.p.pk || n.p.vx), c = k && C.get(k.id); return !!c && ['gal', 'd', 'l', 'w', 'h', 'price', 'gpm', 'dose', 'uvt', 'watts', 'roof', 'water', 'max', 'cert'].some(q => (c[q] ?? null) !== (k[q] ?? null)); };
const refresh = (n, D, inp) => { const p = n.p, k = p.tk || p.uv || p.pk || p.vx, c = C.get(k.id); if (p.tk) setTank(n, { ...snap(c, { n: k.n }), ...(k.del != null ? { del: k.del } : {}), ...(k.fnd != null ? { fnd: k.fnd } : {}), ...(k.ins != null ? { ins: k.ins } : {}) }); else if (p.uv) setUV(n, D, c); else if (p.pk) setPack(n, c, p.need || p.cap); else setVortex(n, inp.roof, c); return n; };
const setVortex = (n, roof, x) => { n.p.cap = round(Math.max(20, roof * .2)); n.p.peak = round(n.p.cap / 2); if (!x) { n.p.vx = { id: 'gen', name: 'Generic', roof: Math.round(roof * 10.7639), n: 1, src: 'Placeholder', chk: '2026-12-28' }; return n; } const f = roof * 10.7639; n.p.vx = snap(x, { n: Math.max(1, Math.ceil(f / x.roof - 1e-9)) }); return n; };
const outdoors = n => n.t === 'wet' || (n.p && n.p.tk && (C.TYPES[n.p.tk.type] || {}).ug);
const areaOf = (n, D) => (n.p && n.p.sb && !n.p.uv ? 2 : 1) * area1(n, D), area1 = (n, D) => n.p && n.p.tk ? foot(n.p.tk) * n.p.tk.n : n.t === 'raw' || n.t === 'tt' ? n.p.vol / Math.max(.5, D['sp.th']) : !isU(n.t) ? 0 : n.p.uv ? D['uv.a0'] * (uvCount(n, D) + (n.p.uv.sb ? 1 : 0)) : n.p.pk && n.p.pk.l ? foot(n.p.pk) * n.p.pk.n : D[n.t + '.a0'] + D[n.t + '.a1'] * n.p.cap;
const upkeepOf = (n, D) => (n.p && n.p.om || 0) + (n.p && n.p.uv ? uvCount(n, D) * D['uvx.kit'] : 0);
function floorArea(D, g, out) { return g.nodes.filter(n => !!outdoors(n) === !!out).reduce((a, n) => a + (n.p && (n.p.tk || n.p.uv || n.p.pk || n.p.sb) ? areaOf(n, D) : n.t === 'raw' || n.t === 'tt' ? n.p.vol / Math.max(.5, D['sp.th']) : isU(n.t) ? D[n.t + '.a0'] + D[n.t + '.a1'] * n.p.cap : 0), 0) * (1 + D['sp.acc'] / 100); }
// Yearly running costs apart from electricity and sludge. A total typed by the user replaces the lines for people, tests, chemicals and permits
function running(inp, D, g, R, T) {
  const o = [], add = (l, v, s, st) => { if (v > 0) o.push({ l, v, s, st }); }, k = 365 / R.nd, U = g.nodes.filter(n => isU(n.t)).length;
  add('Parts and service for treatment units and tanks', g.nodes.reduce((a, n) => a + upkeepOf(n, D), 0), 'Unit settings', 'ph'); add('Parts and service for pumps, valves and sensors', T ? T.om : 0, 'prices.js', 'ph');
  if (D.oper > 0 || !U) { add('Operator, testing and permits', D.oper, 'One yearly total', 'user'); return o; }
  if (T) add('Operator and maintenance hours', root.WRParts.schedule(inp, D, g).reduce((a, x) => a + x.cost, 0), 'Maintenance schedule × hourly labor', 'ph');
  const lab = g.nodes.some(n => n.t === 'tt' && routesTo(g, n.id).some(s => s !== 'rain')) ? 'up.lab' : 'up.labr'; add('Laboratory tests', D[lab], lab, lab === 'up.lab' ? 'src' : 'der'); add('Permit and reporting fees', D['up.permit'], 'up.permit', 'ph');
  let kg = 0; for (const n of g.nodes) if (n.t === 'cl') { const f = R.unit[n.id].f.reduce((a, b) => a + b, 0), c = R.rz.clUse[n.id]; kg += c ? c.kg : f * (D['eq.cln'] * .1 + D['eq.clb'] * 2 + (W.RESID[n.p.set] || 1)) / 1000; } add('Chlorine', kg * k * D['up.cl'], 'up.cl', 'ph'); return o;
}
function economics(inp, D, g, R) {
  const k = 365 / R.nd, cx = D._cap ?? 1, eq = g.nodes.reduce((a, n) => a + capex(n, D), 0) * cx, F = D._on || {}, spaceC = F.space ? R.rz.area * D['sp.cost'] : 0, T = R.px ? root.WRParts.takeoff(inp, D, g) : null, plumb = (T ? T.total : D.plumb) * cx, pipes = T && !T.lump ? (T.pipes || 0) * cx : 0, sys = eq + plumb - pipes, fee = { design: sys * D['fee.design'], comm: sys * D['fee.comm'] }; fee.cont = (eq + plumb + spaceC + fee.design + fee.comm) * D['fee.cont'];
  const build = eq + plumb + spaceC, capital = Math.max(0, build + fee.design + fee.comm + fee.cont - D.incent);
  // reused: water that replaced tap water at an end use. reuse: tap water saved, after what the system itself used
  const reused = (R.day.reduce((a, x) => a + x.reuse, 0) - R.rz.coolExtra) * k, reuse = reused - (R.rz.wash + R.rz.tapLost) * k, sludgeC = F.sludge ? R.rz.sludge * k * D['sl.c'] * (D._om ?? 1) : 0, energy = R.kwh * k, eCost = energy * D.rateE;
  const up0 = running(inp, D, g, R, T), upkeep = up0.reduce((a, x) => a + x.v, 0) * (D._om ?? 1);
  // sewer: without the system all wastewater goes to the sewer
  const cool = (R.rz.coolExtra || 0) * k, /* salty reused water makes a cooling tower drain more */ all = R.B.reduce((a, b) => a + b.grey + b.black, 0) * k, on = (R.srcTot.grey + R.srcTot.black) * k, sew1 = all - on + (R.sink.sewer - R.rz.leakTap) * k + cool, avoided = all - sew1; // tap water that leaks would have leaked without the system too
  const saveW = reuse * D.rateW, saveS = (inp.sewb === 'tap' ? reuse : avoided) * D.rateS, /* many utilities charge for sewer by the tap water meter, others by what really goes down the drain */ op = eCost + upkeep + sludgeC, net = saveW + saveS - op, r = D.disc / 100, L = Math.max(1, Math.round(D.life));
  let pv = 0, pvVol = 0, pvCost = capital, repl = 0, cum = 0, pb = null; const up = (k, y) => F.esc ? (1 + D['inc.' + k] / 100) ** y : 1, flows = [];
  for (let y = 1; y <= L; y++) { const f = (1 + r) ** -y; let rp = 0; g.nodes.forEach(n => { const c = capex(n, D); if (c && y < L && y % Math.max(1, Math.round(n.p.life)) === 0) rp += c * cx; }); if (T) T.items.forEach(x => { if (x.life && y < L && y % x.life === 0) rp += x.cost * cx; }); repl += rp; const opY = eCost * up('E', y) + (upkeep + sludgeC) * up('O', y), saveY = saveW * up('W', y) + saveS * up('S', y), nY = F.esc ? saveY - opY : net; if (pb == null && nY > 0 && cum + nY >= capital) pb = y - 1 + (capital - cum) / nY; cum += nY; flows.push({ y, save: saveY, op: opY, rp, f, net: nY }); pv += (nY - rp) * f; pvVol += reuse * f; pvCost += ((F.esc ? opY : op) + rp) * f; }
  if (F.esc && pb == null && flows[L - 1].net > 0) { let c = cum, y = L; while (y < 100) { y++; const n = saveW * up('W', y) + saveS * up('S', y) - eCost * up('E', y) - (upkeep + sludgeC) * up('O', y); if (n <= 0) break; if (c + n >= capital) { pb = y - 1 + (capital - c) / n; break; } c += n; } }
  const repY = repl / L;
  return { items: T, fee, build, pipes, run: up0, eq, capital, plumb, incent: D.incent, energy, eCost, upkeep, op, repl, repY, saveW, saveS, save: saveW + saveS, net, payback: F.esc ? pb : net > 0 && capital / net <= 100 ? capital / net : null, flows, sludgeC, spaceC, npv: pv - capital, unit: pvVol > 0 ? pvCost / pvVol : null, reused, reuse, avoided, life: L };
}

// Every limit the rules set for the treatment in this design. st: met, no (not met) or nc (can't be calculated here)
const shut = q => { if (q.n) { const a = q.sum / q.n; q.turb = Math.max(q.turb, a); if (a > RU.STD.limits.turb.max + 1e-6) q.turbDays++; q.n = q.sum = 0; } }; // ends a day: the cloudiness limit is a daily average
function conditions(inp, D, g, R) {
  const o = [], L = RU.STD.limits, f = (x, d) => x.toFixed(d), add = (n, k, item, limit, value, st, cite, days, fix) => o.push({ node: n.id, unit: label(n), k, item, limit, value, st, cite, days: days || 0, fix }), Q = R.cond, ct = root.WRParts && R.px ? root.WRParts.contact(inp, D, g) : {};
  for (const n of g.nodes) {
    const q = Q[n.id]; if (!q) continue; shut(q); const wet = routesTo(g, n.id).some(s => s !== 'rain');
    if (['mem', 'uf', 'ro'].includes(n.t)) add(n, 'in', 'Cloudiness going into the membrane', `at most ${D[n.t + '.in']} NTU`, `${f(q.in, 2)} NTU on the worst day`, q.inDays ? 'no' : 'met', 'Hydranautics data sheets', q.inDays, n.t === 'ro' ? 'Put ultrafiltration, a membrane filter or a membrane bioreactor before it.' : 'Add biological treatment or a media filter before it.');
    if (n.t === 'ro') { const ok = after(g, n.id, ['mem', 'uf', 'mbr'], 1), cl = after(g, n.id, ['cl'], 1, ['gac']); add(n, 'pre', 'Water going into reverse osmosis', 'filtered by a membrane first (silt density index of 5 or less)', ok ? 'Filtered by a membrane' : 'Not filtered by a membrane', ok ? 'met' : 'no', 'Hydranautics data sheets', ok ? 0 : R.nd, 'Put ultrafiltration, a membrane filter or a membrane bioreactor before it. Otherwise it clogs.'); if (cl) add(n, 'rocl', 'Chlorine going into reverse osmosis', 'below 0.1 mg/L', 'Chlorinated', 'no', 'Hydranautics data sheets', R.nd, 'Chlorine damages this membrane. Move chlorination after it, or put activated carbon between them.'); }
    if (n.t !== 'uv' && n.t !== 'cl') add(n, 'turb', 'Cloudiness after the membrane', `at most ${L.turb.max} NTU, as a daily average`, `${f(q.turb, 2)} NTU on the worst day`, q.turbDays ? 'no' : 'met', L.turb.cite, q.turbDays, n.t === 'mbr' ? 'Raise the membrane\'s cloudiness removal to what the manufacturer certifies, or choose a different membrane.' : n.t === 'ro' ? 'Put a membrane filter before it.' : 'The water going in is too cloudy for it. Add biological treatment or a media filter before it.');
    if (n.t === 'uv') {
      add(n, 'uvt', 'UV clarity of the water', `at least ${L.uvt.min}%`, `${f(q.uvt, 0)}% at worst`, q.uvtDays ? 'no' : 'met', L.uvt.cite, q.uvtDays, 'Filter the water better before the UV unit.');
      const pk = R.peak[n.id].days || R.over[n.id].days; add(n, 'dose', 'UV dose at peak flow', `at least ${n.p.set} mJ/cm²`, pk ? 'Flow goes above the rating' : 'Flow stays within the rating', pk ? 'no' : 'met', 'NBRC guidebook', pk, 'Raise the peak flow rating.');
    }
    if (n.t === 'cl') {
      add(n, 'ct', 'Cloudiness before chlorine', `at most ${L.clTurb.max} NTU`, `${f(q.ct, 2)} NTU at worst`, q.ctDays ? 'no' : 'met', L.clTurb.cite, q.ctDays, 'Filter the water better before chlorine.');
      add(n, 'nh3', 'Ammonia before chlorine', `at most ${L.nh3.max} mg/L`, `${f(q.nh, 2)} mg/L at worst`, q.nhDays ? 'no' : 'met', L.nh3.cite, q.nhDays, 'Ammonia uses up the chlorine. Add biological treatment that removes it.');
      add(n, 'ph', 'pH before chlorine', `${L.ph.min} to ${L.ph.max}`, 'Not modeled. Measure it', 'nc', L.ph.cite);
      add(n, 'clT', 'Water temperature for chlorine', `at least ${L.clT[n.p.set] ?? 10}°C`, `${f(q.T, 1)}°C in the coldest month`, q.TDays ? 'no' : 'met', L.clT.cite, q.TDays, 'Choose a higher chlorine CT, which works in colder water, or warm the equipment room.');
      const c = ct[n.id]; if (R.px) add(n, 'contact', 'Chlorine contact tank', `at least ${Math.round(c ? c.need : 0).toLocaleString('en-US')} gal for ${f(n.p.peak * 4.40287, 1)} gal/min`, c && c.gal ? `${Math.round(c.gal).toLocaleString('en-US')} gal` : 'Missing', c && c.gal >= c.need - 1 ? 'met' : 'no', L.contact.cite, 0, 'Add a chlorine contact tank after chlorination, or make it larger.'); else add(n, 'contact', 'Chlorine contact tank', '100 gal for each gal/min', 'Building details are off', 'nc', L.contact.cite);
    }
  }
  return o;
}
// What has been changed by hand in a way that affects whether germ removal can be trusted
function byHand(D, g) {
  const o = []; D._own.forEach(k => { const [, s, io, i] = k.split('.'); o.push(`${W.SN[s]} ${W.BUG[i]} target for ${io === 'in' ? 'indoor' : 'outdoor'} use set to ${D[k]} log`); });
  g.nodes.forEach(n => { if (!isU(n.t)) return; const c = CREDIT(n), up = [0, 1, 2, 3].filter(i => n.p.lr[i] > c[i] + 1e-9); if (up.length) o.push(`${label(n)}: ${up.map(i => `${W.BUG[i]} credit ${n.p.lr[i]} log instead of ${c[i]}`).join(', ')}`); });
  for (const [k, l, dir] of [['uvt.min', 'Lowest UV clarity allowed', -1], ['cl.tmin', 'Lowest temperature for chlorine credit', -1], ['cl.min', 'Chlorine to keep in stored water', -1], ['uvt.clean', '', 0]]) if (dir) { const r = W.ROWS.find(r => r.k === k); if (D[k] < r.v - 1e-9) o.push(`${l} lowered to ${D[k]}`); } return o;
}

// Values typed in that make treatment look better, or the water to treat look cleaner, than the filled-in ones
function byType(inp, D, g) {
  const o = [], V = k => (W.ROWS.find(r => r.k === k) || {}).v, has = s => inp.src[s];
  g.nodes.forEach(n => { if (!isU(n.t) || n.t === 'pack') return; const up = W.P.map((q, i) => [q, i]).filter(([, i]) => n.p.rem[i] > V(n.t + '.rem.' + i) + 1e-6); if (up.length) o.push(`${label(n)} removes ${up.map(([q, i]) => `${+(n.p.rem[i] * 100).toFixed(2)}% of ${/^[A-Z]{2}/.test(W.PL[q]) ? W.PL[q] : W.PL[q].toLowerCase()} instead of ${+(V(n.t + '.rem.' + i) * 100).toFixed(2)}%`).join(', ')}`); });
  for (const s of ['rain', 'grey', 'black']) if (has(s)) W.P.forEach(q => { const k = `q.${s}.${q}`, v = V(k); if (v > 0 && D[k] < v * .5) o.push(`${W.SN[s]} with ${W.PL[q].toLowerCase()} of ${D[k]} instead of ${v}`); });
  for (const q of ['bod', 'tss', 'turb']) for (const m of ['avg', 'max']) { const k = `lim.${q}.${m}`, v = V(k); if (v > 0 && D[k] > v + 1e-9) o.push(`limit for ${W.PL[q].toLowerCase()} raised to ${D[k]} from ${v}`); }
  for (const t of ['mem', 'uf', 'ro']) if (g.nodes.some(n => n.t === t)) for (const [s, w, up] of [['in', 'cloudiness allowed going into', 1], ['out', 'cloudiness left after', 0]]) { const k = `${t}.${s}`, v = V(k); if (v > 0 && (up ? D[k] > v + 1e-9 : D[k] < v - 1e-9)) o.push(`${w} ${W.U[t].n.toLowerCase()} set to ${D[k]} NTU instead of ${v}`); }
  return o;
}

function issues(inp, D, g, R) {
  const N = byId(g), I = [], add = (sev, code, id, days, msg, x) => I.push({ sev, code, node: id, days, msg, key: code + id, ...x }), lim = Math.min(3, D.capmargin) / 100 * R.nd;
  for (const id in R.unit) {
    const n = N[id], l = label(n), o = R.over[id], p = R.peak[id];
    if (o.days > lim) add('fail', 'cap', id, o.days, `${l} can't treat enough water. Raw water was waiting while end uses ran short, or more arrived than it can take.`);
    if (p.days > lim) add('fail', 'peak', id, p.days, `${l} sees peak flows above its rating.`);
  }
  for (const id in R.badStorm) add('fail', 'storm', id, R.badStorm[id], `${label(N[id])} spills untreated greywater or blackwater to the storm drain. It must go to a sewer.`);
  const wasteStorm = g.edges.filter(e => e.p === 'waste' && N[e.b].t === 'storm' && isU(N[e.a].t) && routesTo(g, e.a).some(s => s !== 'rain'));
  wasteStorm.forEach(e => add('fail', 'storm', e.a, R.unit[e.a].f.filter(x => x > 0).length, `${label(N[e.a])} sends greywater or blackwater waste to the storm drain. It must go to a sewer.`));
  for (const id in R.end) { const e = R.end[id]; if (e.unmetDays) add('fail', 'unmet', id, e.unmetDays, `${label(N[id])} ran short and has no mains backup.`); }
  const seen = {};
  const dem = Object.values(R.end).reduce((a, e) => a + e.dem, 0), got = Object.values(R.end).reduce((a, e) => a + e.reuse, 0);
  if (!(got > 1e-6)) add('fail', 'none', null, 0, R.germ.some(x => x.none) ? 'No water delivered: germ target not met. All of it goes to the sewer.' : 'No water is reused. Check that the sources produce water, the end uses need it and the water meets its targets.'); else if (got < .02 * dem) add('fail', 'none', null, 0, `Almost no water is reused: ${(got / dem * 100).toFixed(1)}% of what the end uses need.`);
  // Choices made on the Building screen that this design leaves out
  const fedBy = id => routesTo(g, id), used = new Set(R.path.map(p => p.src));
  g.nodes.filter(n => n.t === 'end' && R.end[n.id] && R.end[n.id].dem > 1e-6 && !fedBy(n.id).length).forEach(n => add('warn', 'unfed', n.id, 0, `${label(n)} isn't connected to any treated water, so it uses only mains water. Connect it, or turn it off on the Building screen.`));
  g.nodes.filter(n => n.t === 'src' && inp.src[n.k] && !used.has(n.k)).forEach(n => add('note', 'unused', n.id, 0, `${label(n)} goes straight to a drain in this design. Connect it, or turn it off on the Building screen.`));
  // Stored greywater and blackwater needs some chlorine left in it. Carbon takes chlorine out again
  const bare = {}; R.path.forEach(p => { if (p.worst === 'rain' || bare[p.tt]) return; let cl = false, pk = false; p.ids.forEach(i => { const t = N[i].t; if (t === 'cl') cl = true; if (t === 'gac') cl = false; if (t === 'pack') pk = true; }); if (!cl && !pk) bare[p.tt] = 1; });
  for (const t in bare) add('warn', 'nocl', t, 0, `No chlorine is left in ${label(N[t]).toLowerCase()}, so germs can grow back in the tank and pipes. Stored water should keep at least ${D['cl.min']} mg/L (NSF/ANSI 350). Add chlorination as the last treatment step.`);
  const dry = {}; R.path.forEach(p => { if (p.worst !== 'rain' || dry[p.tt] || p.ids.some(i => N[i].t === 'cl')) return; dry[p.tt] = 1; add('note', 'nocl', p.tt, 0, `${label(N[p.tt])} holds rainwater with no chlorine. That's allowed: ${p.ids.some(i => N[i].t === 'uv') ? 'UV meets the germ target as the water goes in, and ' : ''}the published chlorine target is for greywater and blackwater. UV leaves nothing behind in the water, though, so germs can slowly grow back in the tank and pipes. Clean the tank and flush the pipes regularly.`); });
  const typed = R.typed = byType(inp, D, g); if (typed.length) add('warn', 'typed', null, 0, `This result depends on treatment values that were typed in: ${typed.join('; ')}. Get test results or a manufacturer's guarantee for them.`);
  // Germs: a design with no removal at all fails, whatever targets were typed
  R.path.forEach(p => { const k = 'g' + p.tt + p.src; if (!seen[k] && (p.src !== 'rain' || W.USES[N[p.end].k].io === 'in') && !p.lr.some(x => x > 0)) { seen[k] = 1; add('fail', 'nogerm', p.tt, R.nd, `${W.SN[p.src]} reaches ${label(N[p.end]).toLowerCase()} with no germ removal credit at all. Add filtration and disinfection.`); } });
  const hand = R.hand = byHand(D, g); if (hand.length) add('unver', 'hand', null, 0, `Germ removal can't be verified, because safety values were changed by hand: ${hand.join('; ')}. A regulator would have to approve them.`);
  if (!R.px && g.nodes.some(n => isU(n.t))) add('unver', 'noparts', null, 0, 'Safety equipment wasn\'t checked, because building details are off. Turn them on to check backflow protection, sensors and alarms.');
  R.checks.filter(c => c.st === 'no').forEach(c => add('fail', 'cond', c.node, c.days, `${c.unit}: ${c.item.toLowerCase()} must be ${c.limit}, but it's ${c.value.replace(/^./, x => x.toLowerCase())} (${c.cite}). ${c.fix}`, { key: 'cond' + c.node + c.k, ck: c.k }));
  R.path.forEach(p => {
    const use = N[p.end], k = p.tt + p.end + p.src;
    if (!p.ok && !seen[k]) { seen[k] = 1; const miss = p.tgt.map((t, i) => p.lr[i] < t - 1e-9 ? `${W.BUG[i]} ${p.lr[i]} of ${t} log` : 0).filter(Boolean).join(', '); add('fail', 'path', p.tt, R.nd, `${W.SN[p.src]} to ${label(use).toLowerCase()} misses the germ removal target${p.notgt ? ' assumed for this use' : ''}: ${miss}.${p.mixed ? ' Water sources are mixed, so the strictest target applies.' : ''}`, { path: p }); }
  });
  for (const id in R.end) {
    const e = R.end[id]; if (!e.reuse) continue; const bad = [], days = {};
    ['bod', 'tss', 'turb'].forEach((q, i) => { const avg = e.cv[i] / e.reuse, over = e.drawDays - e.okDays[q]; if (avg > D['lim.' + q + '.avg'] + 1e-9 || over) { const A = D['lim.' + q + '.avg'], hi = avg > A + 1e-9; bad.push(hi ? `${W.PL[q]} averages ${avg < 10 || Math.round(avg) <= A ? avg.toFixed(Math.abs(avg - A) < .05 ? 2 : 1) : Math.round(avg)} against ${A}` : `${W.PL[q]} is above its limit for a single day, ${D['lim.' + q + '.max']}, on ${over} day${over === 1 ? '' : 's'}`); days[q] = over; } });
    if (bad.length) add('fail', 'qual', id, Math.max(...Object.values(days)) || e.drawDays, `Water reaching ${label(N[id]).toLowerCase()} misses the quality guideline: ${bad.join('; ')}.${bad.some(b => b.startsWith(W.PL.bod)) ? biggerBio(D, g, R, id) : ''}`, { q: 1 });
  }
  R.path.forEach(p => { if (p.notgt && !seen['v' + p.end]) { seen['v' + p.end] = 1; add('warn', 'notgt', p.end, 0, 'No published germ target covers cooling towers, so this design uses the indoor target. Cooling towers also need their own plan to control Legionella.'); } });
  g.nodes.filter(n => n.t === 'raw').forEach(n => { const rt = routesTo(g, n.id), wt = rt.includes('grey') ? 'greywater' : 'blackwater'; if (rt.some(s => s !== 'rain')) { const F = D._on || {}, soft = F.vary || F.down, h = R.tank[n.id].hold.filter((x, d) => x > D['hold.raw'] + (wt === 'greywater' && !rt.includes('black') ? .001 : .25) && !(R.day[d].dn && soft)).length; if (h > (soft ? .05 * R.nd : 0)) add('warn', 'hold', n.id, h, `${label(n)} holds ${wt} for more than about ${D['hold.raw'] === 1 ? 'a day' : D['hold.raw'] + ' days'}, so it can turn septic and smell.`); } });
  R.path.forEach(p => { const u = p.ids.map(i => N[i]), a = u.findIndex(n => n.t === 'uv'); if (a >= 0 && !seen['uv' + u[a].id] && u.slice(a).some(n => ['media', 'mem', 'mbr', 'uf', 'mbbr', 'ffb', 'biof', 'wet', 'cart'].includes(n.t))) { seen['uv' + u[a].id] = 1; add('warn', 'uv', u[a].id, 0, 'UV comes before filtration. Cloudy water blocks the light, so move UV after the filter.'); } });
  g.nodes.filter(n => n.t === 'tt').forEach(n => { const T = R.tank[n.id], out = T.out.reduce((a, b) => a + b, 0) / R.nd, av = T.end.reduce((a, b) => a + b, 0) / R.nd, h = out > 1e-6 ? av / out : 0; if (h > D['hold.tt']) add('warn', 'stale', n.id, 0, `${label(n)} holds treated water for about ${Math.round(h)} days on average. Chlorine fades and germs can regrow, so aim for ${D['hold.tt']} days or less.`); });
  // Months with few people: water sits in the tanks. Only looked at when occupancy by month was entered
  if (Array.isArray(inp.om)) { const MN = 'January February March April May June July August September October November December'.split(' '); g.nodes.filter(n => n.t === 'tt' || n.t === 'raw' && routesTo(g, n.id).some(s => s !== 'rain')).forEach(n => { const T = R.tank[n.id], lim = n.t === 'tt' ? D['hold.tt'] : Math.max(1, D['hold.raw']) * 1.5, long = [...Array(12).keys()].filter(m => { let v = 0, o = 0, k = 0; for (let d = 0; d < R.nd; d++) if (R.cal.m[d] === m) { v += Math.max(0, T.end[d] - T.low); o += T.out[d]; k++; } return byMonth(inp, m) < 1 && k && v / k > .02 * n.p.vol && (o <= 1e-9 || v / o > lim); }); if (long.length) add('warn', 'closure', n.id, 0, `Few people are there in ${long.map(m => MN[m]).join(', ').replace(/, ([^,]*)$/, ' and $1')}, so water sits in ${label(n).toLowerCase()} for more than ${+lim.toFixed(1)} days. Plan to empty and flush the tank and pipes, or to switch the system off, before the building closes and again before it reopens.`); }); }
  g.nodes.filter(n => n.t === 'tt').forEach(n => { const d = R.tank[n.id].tds.filter((x, i) => x > D['lim.tds'] && R.tank[n.id].end[i] > .001).length; if (d) add('warn', 'tds', n.id, d, `Dissolved salts in ${label(n).toLowerCase()} rise above ${D['lim.tds']} mg/L.`); });
  R.path.forEach(p => { const u = p.ids.map(i => N[i]), a = u.findIndex(n => n.t === 'cl'), b = u.findIndex(n => n.t === 'gac'); if (a >= 0 && b > a && !seen['gac' + u[b].id]) { seen['gac' + u[b].id] = 1; add('warn', 'carbon', u[b].id, 0, 'Activated carbon comes after chlorination, so it takes the chlorine back out. Move it before.'); } });
  g.nodes.forEach(n => { const p = n.p || {}; if (p.vx && p.vx.roof * p.vx.n * 1.001 < inp.roof * 10.7639) add('warn', 'roof', n.id, 0, `${label(n)} is rated for ${Math.round(p.vx.roof * p.vx.n).toLocaleString('en-US')} ft² of roof, but this roof is larger.`); if (p.tk && D._room > 0 && !outdoors(n) && p.tk.h * FT > D._room + 1e-6) add('fail', 'tall', n.id, 0, `${label(n)} is ${p.tk.h.toFixed(1)} ft tall and won't fit under the ${(D._room / FT).toFixed(1)} ft ${D['sp.room'] > 0 ? 'room height' : 'floor height'}. Choose lower tanks, or put the equipment outside.`); if (p.tk && p.tk.n > 60) add('fail', 'many', n.id, 0, `${label(n)} would take ${p.tk.n} joined tanks, because nothing larger fits the room. Use a taller room, put the tanks outside, or store less water.`); if (!p.tk && D._room > 0 && (n.t === 'raw' || n.t === 'tt')) { if (p.ht > D._room + 1e-6) add('fail', 'tall', n.id, 0, `${label(n)} is ${(p.ht / FT).toFixed(1)} ft tall and won't fit under the ${(D._room / FT).toFixed(1)} ft ${D['sp.room'] > 0 ? 'room height' : 'floor height'}. Choose lower tanks, or put the equipment outside.`); else if (!(p.ht > 0)) add('note', 'noht', n.id, 0, `${label(n)} has no height, so nothing checks that it fits under the ${(D._room / FT).toFixed(1)} ft ${D['sp.room'] > 0 ? 'room height' : 'floor height'}. Enter its height, or pick a standard tank.`); } });
  // Steps that only work on water that's already been cleaned
  g.nodes.forEach(n => { const wet = isU(n.t) && routesTo(g, n.id).some(s => s !== 'rain'); if (!wet) return; const solid = ['media', 'mem', 'uf', 'mbr', 'biof', 'wet', 'pack']; if (['gac', 'cart', 'oz'].includes(n.t) && !after(g, n.id, [...solid, 'mbbr', 'ffb'])) add('warn', 'first', n.id, 0, `${label(n)} gets untreated greywater or blackwater, which would clog it or use it up quickly. Put a filter or biological treatment before it.`); if (['mbbr', 'ffb'].includes(n.t)) { const q = outs(g, n.id, 'main').map(e => N[e.b])[0]; let m = q, seen = new Set(), ok = false; while (m && isU(m.t) && !seen.has(m.id)) { seen.add(m.id); if (solid.includes(m.t)) ok = true; m = N[(outs(g, m.id, 'main')[0] || {}).b]; } if (!ok) add('warn', 'first', n.id, 0, `${label(n)} makes loose solids, and nothing after it filters them out. Add a filter or membrane.`); } });
  if (R.px) for (const t in R.px.H.tt) { const h = R.px.H.tt[t]; if (h.zones > 1) add('note', 'zones', t, 0, `This building is tall enough to need ${h.zones} pressure zones for ${label(N[t]).toLowerCase()}, so that no fixture gets more than 80 psi. The cost allows for ${h.zones - 1} pressure-reducing valve station${h.zones > 2 ? 's' : ''} (rough allowance).`); const top = Math.max(h.psi, h.low || 0); if (top > D['pipe.psi'] + .5) add('fail', 'psi', t, 0, `${h.low > h.psi + 1 ? `The tank sits so high that the pipe to the lowest floor would hold about ${Math.round(top)} psi` : `The booster pump would push at about ${Math.round(top)} psi`}, above the ${Math.round(D['pipe.psi'])} psi rating of common supply pipe. ${h.low > h.psi + 1 ? 'Put a break tank part of the way down' : 'Put a second pump part of the way up'}, serve fewer floors, or use pipe with a higher rating and enter it under Values and sources.`); }
  if (R.px) root.WRParts.issues(inp, D, g, R, (sev, code, id, msg) => add(sev, code, id, 0, msg));
  const Z = R.rz, on = D._on || {};
  if (on.disinf) { for (const t in Z.lowCl) { const n = Z.lowCl[t].days; if (n > .01 * R.nd) add('warn', 'resid', t, n, `Chlorine in ${label(N[t]).toLowerCase()} fades below the ${D['cl.min']} mg/L that stored water should keep (NSF/ANSI 350).`); } if (Z.divDays && !R.path.some(p => !p.ok)) add('warn', 'divert', null, Z.divDays, 'Disinfection fell short of the pathogen target, so that water went to the sewer and mains was used.'); }
  for (const id in Z.clUse) { const q = Z.clUse[id]; if (q.days > .01 * R.nd) add(q.days > .1 * R.nd ? 'fail' : 'warn', 'nh3', id, q.days, `Ammonia and organic matter use up the chlorine in ${label(N[id]).toLowerCase()}. It needs up to ${q.need.toFixed(0)} mg/L but can give ${D['eq.clmax']}, so it earns no pathogen credit on those days. Add biological treatment before it, or a larger feed pump.`); }
  if (on.space && D['sp.have'] > 0 && Z.area > D['sp.have']) add('fail', 'space', null, 0, `The system needs about ${Math.round(Z.area)} m² of floor space (${Math.round(Z.area * 10.764)} ft²), but only ${Math.round(D['sp.have'])} m² (${Math.round(D['sp.have'] * 10.764)} ft²) is available.`);
  if (on.cool && Z.cycN && Z.cyc / Z.cycN < D['cool.warn']) add('warn', 'cycles', (g.nodes.find(n => n.t === 'end' && n.k === 'cooling') || {}).id, 0, `Salty reuse water limits the cooling tower to about ${(Z.cyc / Z.cycN).toFixed(1)} cycles, so it needs more makeup water.`);
  for (const id in R.unit) { const mx = Math.max(...R.unit[id].f); if (mx > 0 && N[id].t !== 'vortex' && N[id].p.cap > 3 * mx) add('warn', 'big', id, 0, `${label(N[id])} is more than three times larger than its busiest day needs.`); }
  return I;
}
// How much larger a bioreactor would have to be, from the same first-order equation the run uses
function biggerBio(D, g, R, end) {
  if (!(D._on && D._on.eq)) return ''; const N = byId(g), e = R.end[end], avg = e.cv[0] / e.reuse, lim = D['lim.bod.avg'], ids = [...new Set(R.path.filter(p => p.end === end).flatMap(p => p.ids))].filter(i => BIO.includes(N[i].t) && R.unit[i].bod && R.unit[i].bod[0] > 0); if (!ids.length || !(avg > lim)) return '';
  const id = ids[ids.length - 1], n = N[id], T = Math.max(1, D[n.t + '.tis']), b = R.unit[id].bod, p = b[1] / b[0], q = p * lim / avg * .97, k = (q ** (-1 / T) - 1) / (p ** (-1 / T) - 1), f = R.unit[id].f, load = f.reduce((a, x) => a + x, 0) / f.filter(x => x > 0).length / n.p.cap, big = Math.ceil(k * Math.max(.3, load) / load * 10 - 1e-9) / 10; if (!(k > 1) || !isFinite(k)) return ''; if (R.over[id] && R.over[id].days > 0) return ` ${label(n)} is too small: it can't keep up with the flow, so the water it does treat isn't cleaned enough.`; // no size is quoted here, because the flow it misses isn't in the average
  return load / big < .3 ? ` ${label(n)} is too small, but making it larger won't be enough by itself. Add another treatment step.` : ` ${label(n)} is too small for this water. It needs to be about ${big} times larger.`;
}
function routesTo(g, id) { const N = byId(g), s = new Set(), v = new Set(), w = i => { if (v.has(i)) return; v.add(i); if (N[i].t === 'src') s.add(N[i].k); ins(g, i).forEach(e => w(e.a)); }; w(id); return [...s]; }

// Fixes. Each is tested by rerunning the model before it is offered.
const clone = g => JSON.parse(JSON.stringify(g));
const round = x => { if (!(x > 0)) return x; const m = 10 ** (Math.floor(Math.log10(x)) - 1); return Math.ceil(x / m - 1e-9) * m; };
let uid = 1; const nid = g => { let i; do i = 'n' + uid++; while (g.nodes.some(n => n.id === i)); return i; };
function make(D, t, x, y, o) {
  const n = { t, x, y, p: {} };
  if (t === 'raw' || t === 'tt') n.p = { vol: 20, min: t === 'raw' ? D['tank.min'] : 0, c0: D['tank.c0'], c1: D['tank.c1'], om: D['tank.om'], life: D['tank.life'] };
  if (t === 'tt') n.p.redose = true;
  if (t === 'end') n.p = { mains: true };
  if (isU(t)) { const k = s => D[t + '.' + s]; n.p = { cap: k('cap'), rem: [0, 1, 2, 3, 4].map(i => k('rem.' + i)), lr: [0, 1, 2, 3].map(i => k('lr.' + i)), rec: k('rec'), kwh: k('kwh'), loss: k('loss'), mnt: k('mnt'), c0: k('c0'), c1: k('c1'), om: k('om'), life: k('life') }; if (t === 'uv') n.p.set = 80; if (t === 'cl') n.p.set = 10; if (t === 'pack') n.p.need = n.p.cap; }
  Object.assign(n.p, (o || {}).p); if (o) { const { p, ...r } = o; Object.assign(n, r); }
  if (isU(t) && !(o && o.p && o.p.peak)) n.p.peak = round(n.p.cap / D.runh * 1.25);
  if (!root.WREngine.legacy && !(o && o.plain)) { // new blocks start from standard sizes; designs made before the catalog keep their own numbers
    if (t === 'raw' || t === 'tt') { if (!(o && o.p && o.p.vol)) n.p.vol = 5000 / GAL; setTank(n, stdTank(autoType(n.p.vol), n.p.vol, 1, D._room)); }
    if (t === 'uv') { n.p.om = 400; setUV(n, D); }
  }
  delete n.plain;
  return n;
}
const preset = (t, set) => { return { set, lr: [...atSet(W.PRESET[t], set)] }; };

// Results split by year and by month, for multi-year rainfall
function yearly(R) {
  const n = R.nd, c = R.cal, full = {}, cnt = {}; for (let d = 0; d < n; d++) cnt[c.y[d]] = (cnt[c.y[d]] || 0) + 1;
  const len = y => c.dated ? (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365) : 365; let key = d => cnt[c.y[d]] === len(c.y[d]) ? (c.dated ? String(c.y[d]) : 'Year ' + c.y[d]) : null;
  if (c.dated && !Object.keys(cnt).some(y => cnt[y] === len(+y))) key = d => d < Math.floor(n / 365) * 365 ? '12 months from day ' + (Math.floor(d / 365) * 365 + 1) : null;
  for (let d = 0; d < n; d++) { const k = key(d); if (!k) continue; const y = full[k] = full[k] || { label: k, mm: 0, reuse: 0, dem: 0, mains: 0, empty: {} }, x = R.day[d]; y.mm += x.mm; y.reuse += x.reuse; y.mains += x.mains; for (const i in R.end) y.dem += R.end[i].d[d][0]; for (const i in R.tank) if (R.tank[i].end[d] <= R.tank[i].low + 1e-6) y.empty[i] = (y.empty[i] || 0) + 1; }
  const list = Object.values(full); if (!list.length) return null; const by = [...list].sort((a, b) => a.mm - b.mm), N = list.length, av = f => list.reduce((a, y) => a + f(y), 0) / N, avg = { label: 'Average', mm: av(y => y.mm), reuse: av(y => y.reuse), dem: av(y => y.dem), mains: av(y => y.mains), empty: {} };
  for (const i in R.tank) avg.empty[i] = av(y => y.empty[i] || 0); return { list, avg, dry: by[0], wet: by[N - 1] };
}
// Water used in each month of an average year, before any reuse
function useMonths(inp, D, csv) { const B = building(inp, { ...D, _on: { ...D._on, vary: false } }, csv), o = Array.from({ length: 12 }, () => ({ n: 0, indoor: 0, toilet: 0, irrigation: 0, cooling: 0 })); B.days.forEach((b, d) => { const m = o[B.cal.m[d]]; m.n++; m.toilet += b.dem.toilet; m.indoor += b.dem.toilet + b.bath + b.dem.laundry + b.kitchen; m.irrigation += b.dem.irrigation; m.cooling += b.dem.cooling; }); return o.map((m, i) => { const k = m.n ? ML[i] / m.n : 0; return { indoor: m.indoor * k, toilet: m.toilet * k, irrigation: m.irrigation * k, cooling: m.cooling * k }; }); }
function monthly(R) { const o = Array.from({ length: 12 }, () => ({ n: 0, reuse: 0, mains: 0, kwh: 0 })); R.day.forEach((x, d) => { const m = o[R.cal.m[d]]; m.n++; m.reuse += x.reuse; m.mains += x.mains + (x.xtra || 0); m.kwh += x.kwh; }); return o.map((m, i) => { const k = m.n ? ML[i] / m.n : 0; return { reuse: m.reuse * k, mains: m.mains * k, kwh: m.kwh * k }; }); }

function suggest(...a) { const s = suggestG(...a); let r; do r = s.next(); while (!r.done); return r.value; }
// The same search in steps, so a long rainfall record doesn't freeze the page
function* suggestG(is, inp, D, g, csv, base) {
  const test = (h, sev) => { if (precheck(inp, D, h).length) return false; const r = run(inp, D, h, csv); return !r.issues.some(i => i.key === is.key) && r.issues.filter(i => i.sev === 'fail').every(i => base.issues.some(j => j.key === i.key)); };
  const n = byId(g)[is.node], at = h => h.nodes.find(x => x.id === is.node);
  if (is.code === 'cap' || is.code === 'peak') {
    let v = n.p.cap; const tgt = is.code === 'cap' ? base.over[n.id].need * 1.02 : 0;
    for (let i = 0; i < 30; i++) {
      const h = clone(g), m = at(h);
      if (is.code === 'cap') { v = i ? v * 1.15 : Math.max(tgt, v * 1.05); const pk0 = m.p.peak; setCap(m, round(v), D); m.p.peak = Math.max(m.p.peak, pk0); }
      else m.p.peak = round(base.peak[n.id].need * (1.02 + i * .15));
      // the next unit in line may become the limit, so lift the rest of the chain to match
      if (is.code === 'cap') { const N = byId(h); let q = outs(h, m.id, 'main')[0]; while (q && isU(N[q.b].t)) { const z = N[q.b]; if (z.p.cap < m.p.cap) { z.p.cap = m.p.cap; z.p.peak = Math.max(z.p.peak, m.p.peak); } q = outs(h, z.id, 'main')[0]; } }
      if ((yield, test(h))) return { kind: is.code, val: is.code === 'cap' ? m.p.cap : m.p.peak, g: h };
    }
  }
  if (is.code === 'unmet') { const h = clone(g); at(h).p.mains = true; if ((yield, test(h))) return { kind: 'mains', g: h }; }
  if (is.code === 'storm') { const h = clone(g); let s = h.nodes.find(x => x.t === 'sewer'); if (!s) { s = { id: nid(h), t: 'sewer', x: n.x + 70, y: n.y + 168, p: {} }; h.nodes.push(s); } h.edges.find(e => e.a === n.id && e.p === 'waste').b = s.id; if ((yield, test(h))) return { kind: 'sewer', g: h }; }
  if (is.code === 'resid') { const h = clone(g); at(h).p.redose = true; if ((yield, test(h))) return { kind: 'redose', g: h }; }
  if (is.code === 'big') { const mx = Math.max(...base.unit[n.id].f); const h = clone(g), m = at(h); setCap(m, round(mx * 1.25), D); if ((yield, test(h))) return { kind: 'cap', val: m.p.cap, g: h }; }
  if (is.code === 'hold') { let v = n.p.vol; for (let i = 0; i < 25; i++) { v *= .88; const h = clone(g), m = at(h); if (m.p.tk) setTank(m, stdTank(m.p.tk.type, v, -1, D._room)); else m.p.vol = round(v); if ((yield, test(h))) return { kind: 'vol', val: m.p.vol, g: h }; } }
  if (is.code === 'uv') { const h = clone(g), nx = outs(h, n.id, 'main')[0], N = byId(h); let last = nx.b; const m = at(h); const ein = ins(h, n.id)[0]; while (N[last] && isU(N[last].t) && N[last].t !== 'cl') { const o = outs(h, last, 'main')[0]; if (!isU(N[o.b].t) || N[o.b].t === 'cl') { ein.b = nx.b; nx.b = o.b; o.b = n.id; const z = N[last], x = z.x; z.x = m.x; m.x = x; if ((yield, test(h))) return { kind: 'uvmove', g: h }; break; } last = o.b; } }
  if (is.code === 'tall') { const h = clone(g), m = at(h); if (!m) return null; setTank(m, stdTank(m.p.tk ? m.p.tk.type : autoType(m.p.vol), m.p.vol, 1, D._room)); if (m.p.tk.h * FT <= D._room + 1e-6 && (yield, test(h))) return { kind: 'tank', tk: m.p.tk, g: h }; }
  if (is.code === 'cond' && is.ck === 'clT') for (const [v] of RU.STD.credits.cl) if (v > n.p.set) { const h = clone(g); Object.assign(at(h).p, preset('cl', v)); if ((yield, test(h))) return { kind: 'ct', val: v, g: h }; }
  if (is.code === 'cond' && is.ck === 'pre') { const h = clone(g), m = at(h), e = ins(h, n.id)[0], N = byId(h), cap = m.p.cap, u = make(D, 'uf', Math.round((N[e.a].x + m.x) / 2), m.y, { p: { cap } }); u.id = nid(h); h.nodes.push(u); e.b = u.id; h.edges.push({ a: u.id, b: n.id, p: 'main' }); let s = h.nodes.find(x => x.t === 'sewer'); if (!s) { s = { id: nid(h), t: 'sewer', x: n.x + 70, y: n.y + 168, p: {} }; h.nodes.push(s); } h.edges.push({ a: u.id, b: s.id, p: 'waste' }); if (base.px && root.WRParts) root.WRParts.addAll(inp, D, h); if ((yield, test(h))) return { kind: 'uf', g: h }; }
  if (is.code === 'qual') { const ids = [...new Set(base.path.filter(p => p.end === is.node).flatMap(p => p.ids))].filter(i => BIO.includes(byId(g)[i].t)); if (ids.length) for (const m of [1.1, 1.2, 1.3, 1.5, 1.75, 2, 2.5]) { const h = clone(g), N = byId(h); ids.forEach(i => setCap(N[i], round(N[i].p.cap * m), D)); if ((yield, run(inp, D, h, csv).verdict !== 'fail')) return { kind: 'bio', mult: m, val: N[ids[0]].p.cap, g: h }; } }
  if (['path', 'qual'].includes(is.code)) {
    const p = is.path || base.path.find(q => q.end === is.node && true); if (!p) return null;
    const N0 = byId(g), a = p.ids.map(i => N0[i]), ti = a.findIndex(x => x.t === 'tt'); let ri = ti - 1; while (ri >= 0 && isU(a[ri].t)) ri--; if (ri < 0 || a[ri].t !== 'raw') return null;
    const raw = a[ri], tt = a[ti], mid = a.slice(ri + 1, ti), cap = round(Math.max(1, ...mid.map(u => u.p.cap), ...mid.map(u => Math.max(...base.unit[u.id].f))));
    const opts = [stdSeq(p.worst, D), ...(p.worst === 'black' ? [] : [stdSeq('black', D)])];
    for (const seq of opts) {
      const h = clone(g), ids = mid.map(u => u.id); h.nodes = h.nodes.filter(x => !ids.includes(x.id)); h.edges = h.edges.filter(e => !ids.includes(e.a) && !ids.includes(e.b) && !(e.a === raw.id && e.p === 'main'));
      let s = h.nodes.find(x => x.t === 'sewer'); if (!s) { s = { id: nid(h), t: 'sewer', x: raw.x + 270, y: raw.y + 168, p: {} }; h.nodes.push(s); }
      let prev = raw.id; seq.forEach(([t, set], i) => { const m = make(D, t, raw.x + (tt.x - raw.x) * (i + 1) / (seq.length + 1), raw.y, { p: { cap, ...(set ? preset(t, set) : {}) } }); m.id = nid(h); h.nodes.push(m); h.edges.push({ a: prev, b: m.id, p: 'main' }); if (m.p.rec < 1) h.edges.push({ a: m.id, b: s.id, p: 'waste' }); prev = m.id; });
      h.edges.push({ a: prev, b: tt.id, p: 'main' });
      if ((yield, test(h))) return { kind: 'train', seq: seq.map(([t]) => W.U[t].n), g: h };
    }
  }
  return null;
}

// Ready-made designs, sized from the building
function template(k, inp, D, csv) {
  const B = building(inp, { ...D, _on: { ...D._on, vary: false } }, csv).days, avg = f => B.reduce((a, b) => a + f(b), 0) / B.length, g = { nodes: [], edges: [] }, r = x => Math.max(1, round(x));
  const put = (t, x, y, o) => { const n = make(D, t, x, y, o); n.id = nid(g); g.nodes.push(n); return n; }, join = (a, b, p) => g.edges.push({ a: a.id, b: b.id, p: p || 'main' });
  const S = {}, E = {}; let y = 30; const on = s => Object.keys(inp.src).filter(k => inp.src[k]), uses = Object.keys(inp.use).filter(k => inp.use[k]);
  uses.forEach((u, i) => E[u] = put('end', 936, 20 + i * 150, { k: u }));
  on().forEach((s, i) => S[s] = put('src', 16, 30 + i * 290, { k: s }));
  if (k === 'blank') return g;
  const taken = new Set();
  const maxd = us => Math.max(.5, ...B.map(b => us.reduce((a, u) => a + b.dem[u], 0)));
  const chain = (srcs, us, seq, yy, names) => {
    if (!srcs.length) return null; us = us.filter(u => E[u] && !taken.has(u)); if (!us.length) return null; us.forEach(u => taken.add(u));
    const flow = srcs.reduce((a, s) => a + avg(b => b[s]), 0), wet = srcs.some(s => s !== 'rain'), dm = maxd(us), need = wet ? Math.min(dm, Math.max(...B.map(b => srcs.reduce((a, s) => a + b[s], 0)))) : dm;
    const rec = seq.reduce((a, [t]) => a * D[t + '.rec'], 1), raw = put('raw', 170, yy, { name: names + ' raw tank', p: { vol: r(wet ? need / rec * 1.08 : Math.max(5, flow * 30)) } });
    const sewer = put('sewer', 440, yy + 168); let prev = raw; srcs.forEach(s => join(S[s], raw)); join(raw, wet ? sewer : put('storm', 240, yy + 168), 'waste');
    seq.forEach(([t, set], i) => { const m = put(t, 323 + i * (seq.length < 3 ? 200 : 153), yy, { p: { cap: r(need / rec * 1.08), ...(set ? preset(t, set) : {}) } }); join(prev, m); if (m.p.rec < 1) join(m, sewer, 'waste'); prev = m; });
    const tt = put('tt', 783, yy, { name: names + ' treated tank', p: { vol: r(dm * 1.1) } }); join(prev, tt); us.forEach(u => join(tt, E[u])); return { raw, tt };
  };
  const A = stdSeq('black', D), C = stdSeq(D._kg ? 'black' : 'grey', D), F = stdSeq('rain', D), has = s => inp.src[s] ? [s] : [];
  if (k === 'separate') { // each source gets the uses it suits best. A use nobody took goes to a source that has none, or joins the first line
    const wet = S.grey || S.black, like = { grey: S.black ? ['laundry', 'cooling'] : ['toilet', 'laundry'], black: ['toilet', 'laundry', 'cooling'], rain: wet ? ['irrigation'] : ['irrigation', 'toilet', 'laundry', 'cooling'] }, ord = ['grey', 'black', 'rain'].filter(x => S[x]), get = {}, gone = new Set();
    ord.forEach(x => { get[x] = like[x].filter(u => E[u] && !gone.has(u)); get[x].forEach(u => gone.add(u)); }); uses.filter(u => !gone.has(u)).forEach(u => { const x = ord.find(x => !get[x].length) || ord[0]; if (x) get[x].push(u); });
    ord.forEach(x => chain([x], get[x], { grey: C, black: A, rain: F }[x], S[x].y, { grey: 'Grey', black: 'Black', rain: 'Rain' }[x]));
  }
  if (k === 'cascade') { const w = has('grey').concat(has('grey').length ? [] : has('black')); const c = w.length && chain(w, ['toilet', 'laundry', 'cooling'], w[0] === 'black' ? A : C, S[w[0]].y, w[0] === 'black' ? 'Black' : 'Grey'); const n = S.rain && chain(['rain'], ['irrigation', 'toilet', 'laundry'], F, S.rain.y, 'Rain'); if (c && n) { g.edges.find(e => e.a === n.raw.id && e.p === 'waste').b = c.raw.id; } }
  if (k === 'combined') chain(on(), uses, inp.src.black ? A : C, 140, 'Combined');
  // sources that no train used go straight to a drain
  Object.values(S).forEach(s => { if (!outs(g, s.id).length) join(s, put(s.k === 'rain' ? 'storm' : 'sewer', 170, s.y)); });
  g.nodes = g.nodes.filter(n => !(n.t === 'storm' || n.t === 'sewer') || ins(g, n.id).length); return g;
}
// A ready-made design, adjusted until it passes the simulator's own checks. why: what still fails if no such design exists
function ready(k, inp, D, csv) {
  const PT = root.WRParts, on = root.WRBld && root.WRBld.on(inp), eq = g => on && PT ? PT.equip(inp, D, g) : g; let g = eq(template(k, inp, D, csv)); if (k === 'blank' || precheck(inp, D, g).length) return { g, why: [] };
  const own = mmOf(csv), one = own && own.length > 800 ? { ...csv, mm: own.slice(0, 365), ...(csv.hr ? { hr: csv.hr.slice(0, 365) } : {}) } : csv; let best = null;
  const rank = R => R.issues.reduce((a, i) => a + (i.sev === 'fail' ? 1000 + i.days : ['hold', 'stale', 'big'].includes(i.code) ? 10 + i.days / 100 : 0), 0), chainOf = (h, id) => { const N = byId(h), o = []; let i = (outs(h, id, 'main')[0] || {}).b; while (N[i] && isU(N[i].t)) { o.push(N[i]); i = (outs(h, i, 'main')[0] || {}).b; } return [o, N[i]]; };
  const fitTank = (n, v, dir) => { if (n.p.tk) setTank(n, stdTank(n.p.tk.type, v, dir, D._room)); else n.p.vol = round(v); };
  for (let i = 0; i < 14; i++) {
    const R = run(inp, D, g, one), s = rank(R); if (!best || s < best.s) best = { s, g: clone(g), R }; if (!s) break; const h = clone(g), N = byId(h);
    for (const raw of h.nodes.filter(n => n.t === 'raw')) {
      const [U, tt] = chainOf(h, raw.id), bad = c => R.issues.find(x => x.code === c && (U.some(u => u.id === x.node) || x.node === raw.id || tt && x.node === tt.id)), cap = bad('cap') || bad('peak');
      if (cap && U.length) { const u = N[cap.node], need = Math.max(R.over[u.id] ? R.over[u.id].need * 1.03 : 0, u.p.cap * 1.12); U.forEach(x => { if (x.p.cap < need) setCap(x, round(need), D); }); }
      if (R.checks.some(c => c.k === 'clT' && c.st === 'no' && U.some(u => u.id === c.node))) U.filter(u => u.t === 'cl').forEach(u => { const n = RU.STD.credits.cl.find(x => x[0] > u.p.set); if (n) Object.assign(u.p, preset('cl', n[0])); });
      if (bad('hold')) fitTank(raw, raw.p.vol * .8, -1); if (tt && bad('stale')) fitTank(tt, tt.p.vol * .75, -1);
      if (bad('big') && !cap) U.forEach(x => { const m = Math.max(...R.unit[x.id].f); if (m > 0 && x.p.cap > 2.5 * m) setCap(x, round(m * 1.4), D); });
    }
    if (JSON.stringify(h) === JSON.stringify(g)) break; h.eq = g.eq; g = h;
  }
  const F = best.R.issues.filter(i => i.sev === 'fail'); return { g: best.g, why: F.map(i => i.msg), R: best.R };
}
// Water sources a ready-made design would leave going straight to a drain
const leaves = (k, inp, D, csv) => { const g = template(k, inp, D, csv), N = byId(g), used = new Set(routes(g).map(r => r.src)); return g.nodes.filter(n => n.t === 'src' && !used.has(n.k)).map(n => n.k); };
// Keep sources and end uses on the canvas in step with the Building screen
function sync(inp, D, g) {
  const keep = n => n.t === 'src' ? inp.src[n.k] : n.t === 'end' ? inp.use[n.k] : true;
  const had = new Set(g.nodes.filter(n => !keep(n)).map(n => n.id)); let h = clone(g);
  if (had.size) {
    const fed = n => n.t === 'src' || n.t === 'end' || routesTo(g, n.id).length === 0, was = new Set(h.nodes.filter(n => !fed(n)).map(n => n.id));
    h.nodes = h.nodes.filter(n => !had.has(n.id)); h.edges = h.edges.filter(e => !had.has(e.a) && !had.has(e.b));
    const dead = new Set(h.nodes.filter(n => was.has(n.id) && !routesTo(h, n.id).length).map(n => n.id));
    // a treated tank that lost its only end use has no purpose: remove its train back to the source
    h.nodes = h.nodes.filter(n => !dead.has(n.id)); h.edges = h.edges.filter(e => !dead.has(e.a) && !dead.has(e.b));
  }
  const free = x => { let y = 20; while (h.nodes.some(n => Math.abs(n.x - x) < 120 && Math.abs(n.y - y) < 148)) y += 20; return y; };
  for (const k in inp.src) if (inp.src[k] && !h.nodes.some(n => n.t === 'src' && n.k === k)) { const n = make(D, 'src', 16, free(16), { k }); n.id = nid(h); h.nodes.push(n); }
  for (const k in inp.use) if (inp.use[k] && !h.nodes.some(n => n.t === 'end' && n.k === k)) { const n = make(D, 'end', 936, free(936), { k }); n.id = nid(h); h.nodes.push(n); }
  return h;
}
const reaches = (g, a, b) => { const v = new Set(), w = i => i === b || (!v.has(i) && (v.add(i), outs(g, i).some(e => w(e.b)))); return w(a); };
root.WREngine = { leaves, byMonth, tower, roomOf, after, germ, here, sinkOf, cookOf, perPerson, useMonths, ready, regrade, stdSeq, conditions, byHand, kitchenOf, CREDIT, passEq, clNeed, patOf, hourly, hours, runoff: (i, D) => root.WRBld ? root.WRBld.runoff(i, D) : D.runoff, setCap, outdated, refresh, parts, uvPer, uvCount, stdTank, setTank, setUV, setPack, setVortex, packFits, autoType, areaOf, outdoors, upkeepOf, packEst, snap, GAL, features, rng, uvCredit, coldPass, waterTemp, cycles, pumpKwh, floorArea, variation, stops, economics, yearly, monthly, calendar, mmOf, quoted, sizeOf, suggestG, defaults, building, run, precheck, suggest, template, sync, make, preset, label, month, isU, capex, reaches, routesTo, clone, nid, round, ML };
})(typeof window === 'undefined' ? globalThis : window);
