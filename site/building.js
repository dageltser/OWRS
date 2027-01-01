/* BUILDING LINK. Turns the building's shape into pump head, pipe sizes, gravity checks and pipe cost. Metric inside. */
(function (root) {
const W = root.WRData, PR = root.WRPrices.pipes, FT = .3048, PSI = .70307, GPM = 4.40287, KW = .002725; // PSI: metres of water per psi. KW: kWh to lift 1 m³ by 1 m
const LOC = { basement: 'Basement', ground: 'Ground floor', roof: 'Roof', out: 'Outside' }, ROOF = { membrane: ['Smooth membrane', null], metal: ['Metal', .95], shingle: ['Asphalt shingle', .85], gravel: ['Gravel', .8], green: ['Planted (green) roof', .35] };
const POWER = { '480/3': '480 V, three-phase', '208/3': '208 V, three-phase', '240/1': '240 V, single-phase', '120/1': '120 V, single-phase' };
// Average January low, °F, 1991-2020 normals. NOAA NCEI; New York from currentresults.com
// Peak demand from fixture units: [units, gpm with tank toilets, gpm with flush valves]
const HUNT = [[1, 3, 3], [2, 5, 6], [3, 6.5, 9], [4, 8, 12], [5, 9.4, 15], [6, 10.7, 17.4], [8, 12.8, 22.2], [10, 14.6, 27], [15, 17.5, 31], [20, 19.6, 35], [30, 23.3, 42], [40, 26.3, 46], [50, 29.1, 50], [60, 32, 54], [80, 38, 61.2], [100, 43.5, 67.5], [120, 48, 73], [140, 52.5, 77], [160, 57, 81], [180, 61, 85.5], [200, 65, 90], [250, 75, 101], [300, 85, 108], [400, 105, 127], [500, 124, 143], [750, 170, 177], [1000, 208, 208], [1250, 239, 239], [1500, 269, 269], [2000, 325, 325], [2500, 380, 380], [3000, 433, 433]];
const PIPE = [['¾', .824], ['1', 1.049], ['1¼', 1.38], ['1½', 1.61], ['2', 2.067], ['2½', 2.469], ['3', 3.068], ['4', 4.026], ['6', 6.065], ['8', 7.981]]; // nominal inches, Schedule 40 inside diameter
const on = inp => !!(inp.bd && inp.bd.on);
const gpm = (u, valve) => { if (!(u > 0)) return 0; const c = valve ? 2 : 1; if (u <= 1) return HUNT[0][c] * u; const i = HUNT.findIndex(r => r[0] >= u); if (i < 0) return HUNT[HUNT.length - 1][c] * u / 3000; const a = HUNT[i - 1], b = HUNT[i]; return a[c] + (b[c] - a[c]) * (u - a[0]) / (b[0] - a[0]); };
// Hazen-Williams, metres of head lost. q m³/h, len m, d inside diameter in inches
const friction = (q, len, d, C) => q > 0 ? 10.67 * len * (q / 3600) ** 1.852 / (C ** 1.852 * (d * .0254) ** 4.8704) : 0;
const speed = (q, d) => q / 3600 / (Math.PI / 4 * (d * .0254) ** 2);
const pipeFor = (q, vmax) => PIPE.find(p => speed(q, p[1]) <= vmax) || PIPE[PIPE.length - 1];
const head = (lift, psi, fric) => Math.max(0, lift + psi * PSI + fric);
const fresh = () => ({ on: true, ex: 'new', fl: 5, fh: 10 * FT, L: 62.5, W: 32, loc: 'basement', roofm: 'membrane', wc: 'tank', ct: 'roof', power: '480/3', vent: true });
// Starting values for a project that had no building details: keep its roof area and guess the rest
const adopt = inp => { const per = inp.type === 'office' ? 14 : 45, fl = Math.max(1, Math.min(60, Math.round(W.people(inp) / Math.max(1, (inp.roof || 1) / per)))), w = Math.sqrt(Math.max(1, inp.roof) / 2); return { ...fresh(), fl, L: 2 * w, W: w, roofU: true }; };
// Every building value, with estimates filled in. how[k] says whether the user entered it
function est(inp) {
  const b = inp.bd || {}, o = { ...fresh(), ...b }, how = {}, set = (k, v) => { how[k] = b[k] != null ? 'user' : 'est'; o[k] = b[k] != null ? b[k] : v; };
  o.fl = Math.max(1, Math.round(o.fl)); o.gfa = o.L * o.W * o.fl; const U = W.usesOf(inp), each = f => U.reduce((a, u) => a + f(W.kindOf(u), u.occ || 0, u), 0), code = n => { const s = n / 2; return n > 0 ? 2 * Math.ceil(s <= 50 ? s / 25 : 2 + (s - 50) / 50) : 0; }, occ = W.people(inp);
  set('lo', 1); set('hi', o.fl); o.hi = Math.min(o.fl, Math.max(1, Math.round(o.hi))); o.lo = Math.min(o.hi, Math.max(1, Math.round(o.lo)));
  set('toilets', Math.max(1, Math.round(each((t, n, u) => t === 'other' ? 0 : t === 'office' && W.isG(u.type) ? code(n) : n / (t === 'office' ? 20 : t === 'hotel' ? 1.7 : 2))))); set('washers', U.every(u => W.kindOf(u) === 'office' || u.type === 'other') ? 0 : Math.max(1, Math.round(each((t, n) => t === 'office' || t === 'other' ? 0 : n / (t === 'hotel' ? 40 : 2.5)))));
  set('stacks', Math.max(1, Math.round(o.toilets / o.fl / 2))); set('far', (o.L + o.W) / 2); set('drain', -.3); set('sewer', -2.4); set('ds', Math.max(1, Math.ceil((inp.roof || 0) / 230))); set('door', 1.83); set('load', o.loc === 'roof' ? 4.8 : 0);
  o.how = how; o.zEq = o.loc === 'basement' ? -o.fh : o.loc === 'roof' ? o.fl * o.fh : 0; o.zTop = (o.hi - 1) * o.fh + 2 * FT; o.zLow = (o.lo - 1) * o.fh + 2 * FT; o.jan = W.clim(inp).jan ?? 99; o.share = (o.hi - o.lo + 1) / o.fl; return o;
}
const runoff = (inp, D) => on(inp) && ROOF[inp.bd.roofm] && ROOF[inp.bd.roofm][1] != null ? ROOF[inp.bd.roofm][1] : D.runoff;
const tankZ = (n, b) => { const k = n.p && n.p.tk; return k && k.type === 'fgu' ? { bot: -1 - k.h * FT, inlet: -1 } : { bot: b.zEq, inlet: b.zEq + (k ? k.h * FT : 2) }; };
// Pressure zones: a fixture may get 80 psi at most (International Plumbing Code) and needs some at the top floor of its zone, so a zone can only be so many floors high. psi: pressure the pump itself makes
function zones(inn, H, b, z0, D) { const psi = H / PSI; if (!inn) return { zones: 1, psi }; const low = (H - (b.zLow - z0)) / PSI, per = Math.max(1, Math.floor(Math.max(1, 80 - inn.psi) * PSI / b.fh + 1e-9) + 1), n = b.hi - b.lo + 1; return { zones: low > 80 ? Math.max(2, Math.ceil(n / per)) : 1, per, psi }; }
function hydro(inp, D, g) {
  const b = est(inp), N = Object.fromEntries(g.nodes.map(n => [n.id, n])), out = { b, tt: {}, raw: {}, sewer: null }, valve = b.wc === 'valve', C = D['pipe.c'], fit = 1 + D['pipe.fit'], et = W.clim(inp).et[1];
  for (const n of g.nodes) if (n.t === 'tt') {
    const ends = g.edges.filter(e => e.a === n.id && e.p === 'main' && N[e.b] && N[e.b].t === 'end').map(e => N[e.b]), z0 = tankZ(n, b).bot, G = [], has = k => ends.filter(e => e.k === k), push = (name, ids, q, z, psi, run, wsfu) => {
      const len = run + Math.abs(z - z0), p = pipeFor(q, D['pipe.v']), fr = friction(q, len * fit, p[1], C); G.push({ name, ids, q, wsfu, lift: z - z0, psi, run, len, dia: p[0], id: p[1], v: speed(q, p[1]), fric: fr, head: head(z - z0, psi, fr) });
    };
    const t = has('toilet'), l = has('laundry');
    if (t.length || l.length) { const off = W.usesOf(inp).every(u => W.kindOf(u) === 'office' || u.type === 'other'), w = (t.length ? b.toilets * (valve ? off ? 10 : 6 : off ? 5 : 2.2) : 0) * b.share + (l.length ? b.washers * b.share : 0); push(t.length && l.length ? 'Toilets and laundry' : t.length ? 'Toilets' : 'Laundry', [...t, ...l].map(e => e.id), gpm(w, valve && t.length) / GPM, b.zTop, t.length ? D[valve ? 'psi.valve' : 'psi.tank'] : D['psi.wash'], b.far, w); }
    has('irrigation').forEach(e => push('Irrigation', [e.id], D.kc * et / D.irreff / 1000 * inp.garden / Math.max(1, D['irr.h']), 0, D['psi.irr'], b.far / 2 + Math.sqrt(Math.max(0, inp.garden)), null));
    has('cooling').forEach(e => push('Cooling tower', [e.id], (T => T.how === 'old' ? Math.max(D.coolpk, D['cool.ev'] || 0) / 24 * 2 : T.max != null ? T.max / 24 * 2 : T.hour)(root.WREngine.tower(inp, D)), b.ct === 'roof' ? b.fl * b.fh : 0, D['psi.cool'], b.far, null));
    const H = Math.max(0, ...G.map(x => x.head)), eff = Math.max(.05, D['pump.e']), irr = G.filter(x => x.name === 'Irrigation').reduce((a, x) => a + x.q, 0), rest = G.filter(x => x.name !== 'Irrigation').reduce((a, x) => a + x.q, 0), inn = G.find(x => x.wsfu != null);
    out.tt[n.id] = { groups: G, head: H, q: Math.max(irr, rest), ...zones(inn, H, b, z0, D), low: inn ? (H - (b.zLow - z0)) / PSI : 0, k: H * KW / eff, kOwn: Object.fromEntries(G.flatMap(x => x.ids.map(i => [i, x.head * KW / eff]))), vol: inn ? Math.PI / 4 * (inn.id * .0254) ** 2 * inn.len : 0, hard: G.find(x => x.head === H) };
  }
  // Does collected water fall to the tank by itself, and does waste fall to the sewer?
  for (const n of g.nodes) if (n.t === 'raw') { const z = tankZ(n, b), feeds = g.edges.filter(e => e.b === n.id && e.p === 'main'), src = root.WREngine.routesTo(g, n.id), wet = src.some(s => s !== 'rain'), top = wet ? b.drain : b.fl * b.fh; out.raw[n.id] = { need: feeds.length > 0 && z.inlet > top - .1, head: Math.max(0, z.inlet - top) + 1.5 + 1.5, wet, inlet: z.inlet, from: top }; }
  out.sewer = { need: b.sewer > b.zEq - .1 && g.nodes.some(n => n.t === 'sewer'), head: Math.max(0, b.sewer - b.zEq) + 1.5 + 1.5 }; return out;
}
// What the design was sized for, and what has changed since
const KEYS = [['occ', 'people', 'n'], ['roof', 'roof area', 'area'], ['garden', 'irrigated area', 'area'], ['type', 'building type'], ['more', 'other uses in the building'], ['gp', 'when people are there'], ['city', 'location']], BK = [['fl', 'floors', 'n'], ['fh', 'floor height', 'm'], ['L', 'length', 'm'], ['W', 'width', 'm'], ['loc', 'equipment location'], ['wc', 'toilet type'], ['hi', 'highest floor served', 'n'], ['lo', 'lowest floor served', 'n'], ['toilets', 'toilets', 'n'], ['far', 'distance to the farthest fixture', 'm'], ['ct', 'cooling tower location']];
const snapOf = inp => ({ ...Object.fromEntries(KEYS.map(([k]) => [k, inp[k]])), bd: { ...inp.bd } });
const asFor = (inp, f) => f ? { ...inp, ...f, bd: { ...inp.bd, ...f.bd } } : inp;
const changed = (inp, f) => { if (!f) return []; const o = []; KEYS.forEach(([k, l, u]) => { if (k === 'more' || k === 'gp' ? JSON.stringify(f[k] || []) !== JSON.stringify(inp[k] || []) : f[k] !== inp[k] && f[k] != null) o.push({ k, l, u, a: f[k], b: inp[k] }); }); const A = est(asFor(inp, f)), B = est(inp); BK.forEach(([k, l, u]) => { if (typeof A[k] === 'number' ? Math.abs(A[k] - B[k]) > 1e-9 : A[k] !== B[k]) if (!['toilets', 'far', 'hi', 'lo'].includes(k) || B.how[k] === 'user' || A.how[k] === 'user') o.push({ k, l, u, a: A[k], b: B[k] }); }); return o; };
// Published plumbing cost per floor area: [distribution only, distribution and separate drains]
const STUDY = PR.src, SURL = PR.url, LF = PR.foot;
// No plumbing study covers the type Other, so its pipes have no price until one is entered
const rateFor = (type, fl) => { if (!PR[type]) return { d: 0, dd: 0, of: 'no published price for this building type', der: true, none: true }; const x = PR[type].find(r => fl <= r[0]) || PR[type][PR[type].length - 1]; return { d: x[1], dd: x[2], of: x[3], der: !!x[4] }; };
// Pipe rates for each use, by its share of the floors. The other uses take the floors entered for them and the main use has the rest
const near = (r, u) => u.g ? { ...r, of: `${r.of}, the closest match for a building where people ${u.type === 'office' ? 'don\'t ' : ''}sleep` } : r;
const mixOf = inp => { const b = est(inp), m = (inp.more || []).map(u => ({ type: W.kindOf(u), g: W.isG(u.type), fl: Math.min(b.fl, Math.max(0, u.fl || 0)) })), rest = Math.max(0, b.fl - m.reduce((a, u) => a + u.fl, 0)); return [{ type: W.kindOf(inp), g: W.isG(inp.type), fl: rest }, ...m].filter(u => u.fl > 0).map(u => ({ ...u, share: u.fl / b.fl, r: near(rateFor(u.type, b.fl), u) })); };
const crowded = inp => { const b = est(inp), n = (inp.more || []).reduce((a, u) => a + (u.fl || 0), 0); return n > 0 && n >= b.fl; };
const odd = inp => { const b = est(inp), n = W.people(inp), a = b.gfa / Math.max(1, n), lim = { multifamily: [18, 110], office: [8, 60], hotel: [15, 120] }, G = W.usesOf(inp).some(u => W.isG(u.type)), U = W.usesOf(inp).filter(u => lim[u.type]), r = [Math.min(...U.map(u => lim[u.type][0])), Math.max(...U.map(u => lim[u.type][1]))]; if (G) { if (!on(inp) || !(n > 0) || W.usesOf(inp).some(u => W.gpMiss(u.gp).length)) return null; const h = W.usesOf(inp).every(u => u.gp.z), lo = h ? 18 : 4.6; return a < lo ? { a, few: false, h } : a > (h ? 110 : 100) ? { a, few: true, h } : null; } return !on(inp) || U.length < W.usesOf(inp).length || !(n > 0) ? null : a < r[0] ? { a, few: false } : a > r[1] ? { a, few: true } : null; };
// Costs the project still needs before its payback means anything
const gaps = inp => { const b = inp.bd || {}, o = []; if (!on(inp) || b.lump || b.pipe === 'none' || b.pipe === 'own') return o; if (b.ex === 'old' && b.retro == null) o.push('retro'); if (mixOf(inp).some(u => u.r.none)) o.push('pipes'); return o; };
root.WRBld = { gaps, FT, PSI, GPM, KW, LOC, ROOF, POWER, PIPE, HUNT, STUDY, SURL, LF, on, gpm, friction, speed, pipeFor, head, fresh, adopt, est, runoff, tankZ, hydro, snapOf, asFor, changed, rateFor, mixOf, crowded, odd };
})(typeof window === 'undefined' ? globalThis : window);
