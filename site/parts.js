/* PARTS. Pumps, valves, sensors and controls that attach to the design, plus the checks, costs and written outputs made from them.
   A part belongs to a unit: on its inlet or outlet pipe, on the unit itself, or beside it. The process design never depends on parts. */
(function (root) {
const W = root.WRData, B = root.WRBld, E = () => root.WREngine, PH = 'Placeholder', BIO = W.BIO;
const isBio = n => BIO.includes(n.t), FILT = ['screen', 'media', 'mem', 'mbr', 'uf', 'cart', 'gac', 'ro', 'mbbr', 'ffb', 'biof', 'pack'];
// how: in = block on a pipe, sv = block beside a unit, sym = symbol on a pipe, bad = symbol on a unit. c: price each. om: yearly upkeep. ord: order along a pipe
const K = {
  tpump: { n: 'Transfer pump', d: 'Moves water from the raw tank through treatment', g: 'Pumps', how: 'in', tag: 'P', pump: 1, ord: 20, life: 12 },
  boost: { n: 'Booster pump set', d: 'Pressurizes treated water to the fixtures', g: 'Pumps', how: 'in', tag: 'P', pump: 1, ord: 10, life: 12 },
  lift: { n: 'Lift pump and sump', d: 'Raises drain water that can\'t flow by gravity', g: 'Pumps', how: 'in', tag: 'P', pump: 1, ord: 50, life: 10 },
  ptank: { n: 'Pressure tank', d: 'Stops the booster pump switching on and off. Holds minutes of water, not days', g: 'Tanks', how: 'sv', tag: 'HT', life: 12, area: .6 },
  dose: { n: 'Dosing pump and tank', d: 'Feeds chlorine, with a standby pump and spare supply', g: 'Pumps', how: 'sv', tag: 'DP', life: 8, area: 1, inc: 1, kwd: .5 },
  blow: { n: 'Blower', d: 'Supplies air to the bioreactor', g: 'Biological', how: 'sv', tag: 'B', life: 10, area: .8, inc: 1, kwd: 12 },
  aer: { n: 'Tank aerator', d: 'Blows air through a raw tank, so stored water doesn\'t turn septic and smell', g: 'Tanks', how: 'sv', tag: 'AE', life: 5, area: .2, by: 1, inc: 0 },
  mixp: { n: 'Mixing pump', d: 'Keeps solids from settling in a raw tank', g: 'Pumps', how: 'sv', tag: 'MX', life: 10, area: .2, by: 1 },
  eq: { n: 'Equalization tank', d: 'Smooths busy hours within the day. It doesn\'t carry water overnight', g: 'Tanks', how: 'in', tag: 'EQ', ord: 5, life: 25, area: 3 },
  ctank: { n: 'Chlorine contact tank', d: 'Holds water long enough for chlorine to kill germs', g: 'Tanks', how: 'in', tag: 'CT', ord: 5, life: 25 },
  sludge: { n: 'Sludge tank', d: 'Stores solids from the bioreactor before disposal', g: 'Tanks', how: 'sv', tag: 'ST', life: 25, area: 2 },
  ff: { n: 'First-flush diverter', d: 'Sends the first, dirtiest roof water away', g: 'Filters', how: 'in', tag: 'FD', ord: 10, life: 20 },
  lint: { n: 'Lint filter', d: 'Catches lint from washing machines', g: 'Filters', how: 'in', tag: 'LF', ord: 20, life: 10, area: .5 },
  grease: { n: 'Grease trap', d: 'Separates grease from kitchen water', g: 'Filters', how: 'in', tag: 'GT', ord: 10, life: 20, area: 2 },
  air: { n: 'Mains makeup, air gap', d: 'Tops up the treated tank through an open gap, so nothing can flow back', g: 'Valves and controls', how: 'sv', tag: 'AG', life: 20, area: .3 },
  panel: { n: 'Control panel', d: 'Runs the pumps, valves and alarms', g: 'Valves and controls', how: 'sv', free: 1, tag: 'CP', life: 15, area: 1 },
  psup: { n: 'Power supply', d: 'Feeds the equipment from the building', g: 'Valves and controls', how: 'sv', free: 1, tag: 'PS', life: 25, area: .5 },
  backup: { n: 'Backup power', d: 'Keeps alarms, the panel and the diversion valve working in a power cut', g: 'Valves and controls', how: 'sv', free: 1, tag: 'BP', life: 6, area: .5 },
  vdiv: { n: 'Diversion valve', d: 'Sends water that misses its target to the sewer', g: 'Valves and controls', how: 'sym', tag: 'V', ord: 40, life: 12 },
  vshut: { n: 'Shutoff valve', d: 'Isolates equipment for repair', g: 'Valves and controls', how: 'sym', tag: 'V', ord: 10, life: 20 },
  vchk: { n: 'Check valve', d: 'Stops water flowing backwards', g: 'Valves and controls', how: 'sym', tag: 'V', ord: 30, life: 15 },
  vsol: { n: 'Solenoid valve', d: 'Opens and closes on a signal', g: 'Valves and controls', how: 'sym', tag: 'V', ord: 25, life: 8 },
  vprv: { n: 'Pressure-reducing valve', d: 'Lowers pressure for the lower floors', g: 'Valves and controls', how: 'sym', tag: 'V', ord: 40, life: 12 },
  vbyp: { n: 'Bypass valve', d: 'Lets a unit be cleaned while its flow goes to the sewer', g: 'Valves and controls', how: 'bad', tag: 'V', life: 20 },
  vbf: { n: 'Backflow preventer', d: 'Protects the mains supply line', g: 'Valves and controls', how: 'bad', tag: 'BF', life: 15 },
  slev: { n: 'Level sensor', d: 'Tells pumps when a tank is full or empty', g: 'Valves and controls', how: 'bad', tag: 'LT', life: 10 },
  sflow: { n: 'Flow meter', d: 'Records treated volume', g: 'Valves and controls', how: 'sym', tag: 'FT', ord: 10, life: 12 },
  spres: { n: 'Pressure sensor', d: 'Controls the booster pump', g: 'Valves and controls', how: 'sym', tag: 'PT', ord: 30, life: 10 },
  sturb: { n: 'Turbidity sensor', d: 'Watches for cloudy water after the membrane', g: 'Valves and controls', how: 'sym', tag: 'AT', ord: 20, life: 8 },
  schl: { n: 'Chlorine sensor', d: 'Checks the free chlorine level', g: 'Valves and controls', how: 'sym', tag: 'AT', ord: 30, life: 8 },
  suv: { n: 'UV intensity sensor', d: 'Confirms the UV dose', g: 'Valves and controls', how: 'bad', tag: 'UT', life: 8, note: 'Class A UV units include one, so it adds no cost.' },
  sph: { n: 'pH sensor', d: 'Chlorine works less well at high pH', g: 'Valves and controls', how: 'sym', tag: 'AT', ord: 28, life: 4 },
  stemp: { n: 'Temperature sensor', d: 'Checks stored water stays cool', g: 'Valves and controls', how: 'bad', tag: 'TT', life: 10 },
  snh: { n: 'Ammonia analyzer', d: 'Checks ammonia before chlorine, because ammonia uses chlorine up', g: 'Valves and controls', how: 'sym', tag: 'AT', ord: 26, life: 8 },
  suvt: { n: 'UV clarity monitor', d: 'Checks that light can pass through the water', g: 'Valves and controls', how: 'bad', tag: 'AT', life: 8 },
  tap: { n: 'Sample tap', d: 'For taking water samples by hand', g: 'Valves and controls', how: 'sym', tag: 'SP', ord: 35, life: 20 },
  lab: { n: 'Purple pipe label', d: 'Marks the pipe as not for drinking', g: 'Valves and controls', how: 'sym', tag: 'PL', ord: 60, life: 25 }
};
for (const i in K) { const x = root.WRPrices.parts[i]; if (x) { K[i].c = x[0]; K[i].om = x[1]; } }
const NTAG = { raw: 'TK', tt: 'TK', uv: 'UV', cl: 'CL', split: 'X', mix: 'X', pack: 'PK', oz: 'OZ', ...Object.fromEntries(BIO.map(k => [k, 'BR'])) }, SENS = ['slev', 'sflow', 'spres', 'sturb', 'schl', 'suv', 'suvt', 'sph', 'snh', 'stemp'];
// Missing any of these makes a design fail: people could be exposed, or the system couldn't stop unsafe water
const SAFE = ['vbf', 'air', 'vdiv', 'sturb', 'schl', 'suv', 'suvt', 'snh', 'sph', 'stemp', 'dose', 'panel', 'backup', 'ctank', 'lab', 'sflow'];
const list = g => { const ids = new Set(g.nodes.map(n => n.id)); return (g.eq || []).filter(c => K[c.k] && (c.n == null || ids.has(c.n))); };
const onPort = (g, n, side) => list(g).filter(c => c.n === n && c.side === side).sort((a, b) => (K[a.k].ord || 0) - (K[b.k].ord || 0) || (a.id < b.id ? -1 : 1));
const node = (g, id) => g.nodes.find(n => n.id === id);
// Where a part may go. Returns the side it attaches to, or null
function fits(g, k, n, side) {
  const t = n && n.t, x = K[k]; if (x.free) return 'free'; if (!n) return null; const src = t === 'src' ? n.k : null;
  switch (k) {
    case 'tpump': return t === 'raw' ? 'out' : null; case 'boost': return t === 'tt' ? 'out' : null; case 'lift': return t === 'raw' || t === 'sewer' ? 'in' : null;
    case 'aer': case 'mixp': return t === 'raw' ? 'sv' : null; case 'ptank': case 'air': return t === 'tt' ? 'sv' : null; case 'dose': return t === 'cl' ? 'sv' : null; case 'blow': case 'sludge': return isBio(n) || t === 'pack' ? 'sv' : null;
    case 'ff': return src === 'rain' ? 'out' : null; case 'lint': case 'grease': return src === 'grey' || src === 'black' ? 'out' : null; case 'eq': return t === 'raw' ? 'out' : null;
    case 'ctank': return t === 'cl' ? 'out' : null; case 'snh': case 'sph': return t === 'end' || t === 'src' || t === 'sewer' || t === 'storm' || t === 'raw' ? null : t === 'tt' ? 'in' : 'out';
    case 'slev': return t === 'raw' || t === 'tt' ? 'on' : null; case 'suv': case 'suvt': return t === 'uv' ? 'on' : null; case 'stemp': case 'vbf': return t === 'tt' ? 'on' : null; case 'vbyp': return E().isU(t) ? 'on' : null;
  }
  if (t === 'sewer' || t === 'storm' || t === 'end') return null; return t === 'tt' && side === 'in' ? 'in' : 'out';
}
const WHERE = { tpump: 'the outlet of a raw tank', boost: 'the outlet of a treated tank', lift: 'the inlet of a raw tank or a sewer', ptank: 'a treated tank', aer: 'a raw tank', mixp: 'a raw tank', air: 'a treated tank', dose: 'a chlorination unit', blow: 'a bioreactor', sludge: 'a bioreactor', ff: 'the rainwater source', lint: 'the greywater source', ctank: 'the outlet of a chlorination unit', snh: 'the pipe before chlorination', sph: 'the pipe before chlorination', suvt: 'a UV unit', grease: 'the greywater source', eq: 'the outlet of a raw tank', slev: 'a tank', suv: 'a UV unit', stemp: 'a treated tank', vbf: 'a treated tank', vbyp: 'a treatment unit' };
function add(g, k, n, side) { const s = fits(g, k, n && node(g, n), side); if (!s) return null; g.eq = g.eq || []; let i = 1; while (g.eq.some(c => c.id === 'c' + i)) i++; const c = { id: 'c' + i, k, n: s === 'free' ? null : n, side: s, p: K[k].pump ? { sb: true } : K[k].inc ? { inc: true } : {} }; g.eq.push(c); tagAll(g); return c; }
function firstSpot(g, k) { if (K[k].free) return { n: null }; const tt = g.nodes.filter(n => fits(g, k, n)); const n = tt.find(n => !list(g).some(c => c.k === k && c.n === n.id)) || tt[0]; return n ? { n: n.id, side: ['sturb', 'schl', 'vdiv', 'sflow', 'tap', 'sph'].includes(k) && n.t === 'tt' ? 'in' : undefined } : null; }
// Tags are given once and never reused, so deleting a part leaves a gap
function tagAll(g) { g.seq = g.seq || {}; const next = p => p + '-' + (g.seq[p] = Math.max(100, g.seq[p] || 100) + 1); g.nodes.forEach(n => { if (!n.tag && (n.t === 'raw' || n.t === 'tt' || E().isU(n.t) || n.t === 'split' || n.t === 'mix')) n.tag = next(NTAG[n.t] || 'F'); }); (g.eq || []).forEach(c => { if (!c.tag) c.tag = next(K[c.k].tag); }); return g; }

// ---- what should be there ----
// req: needed (nothing flows without it), cited (a rule found and cited) or good (good practice)
function rules(inp, D, g, H) {
  H = H || B.hydro(inp, D, g); const P = list(g), has = (k, n) => P.some(c => c.k === k && (n === undefined || c.n === n)), o = [], N = id => node(g, id), L = E().label, add = (k, n, side, req, msg, cite, ok) => o.push({ k, n, side, req, msg, cite: cite || '', ok: ok != null ? ok : has(k, n === null ? undefined : n) }), nx = (id, s) => g.edges.filter(e => (s === 'in' ? e.b : e.a) === id);
  const mains = g.nodes.some(n => n.t === 'end' && n.p.mains), indoor = tt => nx(tt.id).some(e => N(e.b) && N(e.b).t === 'end' && W.USES[N(e.b).k].io === 'in');
  for (const n of g.nodes) {
    const l = L(n), low = l.toLowerCase();
    if (n.t === 'src' && nx(n.id).some(e => N(e.b) && N(e.b).t !== 'sewer' && N(e.b).t !== 'storm')) {
      if (n.k === 'rain' && !g.nodes.some(m => (m.t === 'vortex' || m.t === 'screen') && E().routesTo(g, m.id).includes('rain'))) add('ff', n.id, 'out', 'cited', 'Rainwater has nothing to keep leaves and debris out.', 'Plumbing codes for rainwater: debris excluder');
      if (n.k === 'grey' && W.usesOf(inp).some(u => D[u.type + '.wash'] > 0)) add('lint', n.id, 'out', 'good', 'Laundry water has no lint filter.'); if (n.k === E().kitchenOf(inp) && W.usesOf(inp).some(u => D[u.type + '.kitchen'] > 0)) add('grease', n.id, 'out', 'good', 'Kitchen water has no grease trap. Some local codes require one for commercial kitchens.');
    }
    if (n.t === 'raw' && nx(n.id).some(e => e.p === 'main')) {
      if (H.raw[n.id] && H.raw[n.id].need) add('lift', n.id, 'in', 'needed', `The inlet of ${low} is higher than the lowest drain, so water can't reach it by gravity.`); add('tpump', n.id, 'out', 'needed', `${l} has no pump to move water through treatment.`); add('vchk', n.id, 'out', 'good', `No check valve after ${low}, so treatment could drain back.`); add('vshut', n.id, 'out', 'good', `No shutoff valve after ${low}.`); add('slev', n.id, 'on', 'good', `${l} has no level sensor.`);
    }
    if (n.t === 'tt') {
      const rt = E().routesTo(g, n.id), U = up(g, n.id), seq = U.map(i => N(i).t); if (!rt.length) continue;
      add('boost', n.id, 'out', 'needed', `${l} has no booster pump to reach the fixtures.`); if (indoor(n) && mains) add('air', n.id, 'sv', 'cited', `Mains backup for ${low} has no air gap.`, 'NBRC guidebook: air gap where mains water joins'); if (mains) add('vbf', n.id, 'on', 'cited', `The mains line to ${low} has no backflow preventer, so drinking water isn't protected.`, 'Plumbing codes and the water supplier\'s cross-connection rules');
      add('vdiv', n.id, 'in', 'cited', `Nothing sends off-target water to the sewer before ${low}.`, 'NBRC guidebook: automatic diversion or shutdown'); add('sflow', n.id, 'in', 'cited', `No flow meter before ${low}, so treated volume can't be reported.`, 'NBRC guidebook, Table 4: flow');
      if (seq.some(t => ['mbr', 'mem', 'uf'].includes(t))) add('sturb', n.id, 'in', 'cited', `No turbidity sensor after the membrane feeding ${low}.`, 'NBRC guidebook, Table 4: turbidity'); if (seq.includes('cl')) add('schl', n.id, 'in', 'cited', `Chlorination before ${low} has no chlorine sensor.`, 'NBRC guidebook, Table 4: chlorine residual');
      add('stemp', n.id, 'on', seq.includes('cl') ? 'cited' : 'good', `${l} has no water temperature sensor.`, seq.includes('cl') ? 'EPA chlorine tables: colder water needs more chlorine' : ''); add('slev', n.id, 'on', 'good', `${l} has no level sensor.`); add('spres', n.id, 'out', 'good', `The booster pump for ${low} has no pressure sensor.`); add('ptank', n.id, 'sv', 'good', `The booster pump for ${low} has no pressure tank.`); add('lab', n.id, 'out', 'cited', `Pipes from ${low} aren't marked as non-potable.`, 'NBRC guidebook: purple pipe or other marking'); add('tap', n.id, 'in', 'good', `No sample tap before ${low}.`);
      const h = H.tt[n.id]; if (h && h.low > 80) add('vprv', n.id, 'out', 'cited', `Pressure at the lowest floor would be about ${Math.round(h.low)} psi, above the 80 psi limit.`, 'International Plumbing Code: 80 psi limit');
    }
    if (n.t === 'uv' && nx(n.id).length) add('suv', n.id, 'on', 'cited', `${l} has no UV intensity sensor.`, 'NBRC guidebook, Table 4: UV intensity'); if (n.t === 'uv' && nx(n.id).length) add('suvt', n.id, 'on', 'cited', `${l} has no UV clarity monitor.`, 'NBRC guidebook, Table 4: UV transmittance'); if (n.t === 'cl' && nx(n.id).length) { const pre = nx(n.id, 'in')[0], a = pre && N(pre.a); add('ctank', n.id, 'out', 'cited', `${l} has no contact tank, so chlorine has no time to work.`, 'Onsite system manual: 100 gal for each gal/min, unbaffled'); if (a) { add('snh', a.id, 'out', 'cited', `Nothing measures ammonia before ${low}.`, 'Onsite system manual: below 1 mg/L'); add('sph', a.id, 'out', 'cited', `Nothing measures pH before ${low}.`, 'EPA 2012 guidelines: pH 6 to 9'); } }
    if (n.t === 'cl' && nx(n.id).length) add('dose', n.id, 'sv', 'cited', `${l} has no dosing pump with standby supply.`, 'NBRC guidebook: dosing control'); if (isBio(n) && nx(n.id).length) add('blow', n.id, 'sv', 'good', `${l} has no blower.`);
    if (n.t === 'sewer' && H.sewer.need && nx(n.id, 'in').length) add('lift', n.id, 'in', 'needed', 'The sewer is higher than the equipment floor, so overflow and backwash need pumping.');
  }
  for (const n of g.nodes) if (FILT.includes(n.t) && n.t !== 'cart' && nx(n.id).length) add('vbyp', n.id, 'on', 'good', `${L(n)} has no bypass for cleaning.`);
  if (g.nodes.some(n => E().isU(n.t))) { add('panel', null, null, 'cited', 'There is no control panel or alarm.', 'NBRC guidebook: alarms and automatic shutdown'); add('psup', null, null, 'good', 'There is no power supply.'); add('backup', null, null, 'cited', 'There is no backup power, so alarms and the diversion valve stop in a power cut.', 'Good practice: alarms and diversion must work in a power cut'); }
  P.filter(c => K[c.k].pump && !c.p.sb).forEach(c => o.push({ k: c.k, id: c.id, sb: 1, req: 'good', msg: `${c.tag || K[c.k].n} has no standby pump, so its train stops when it breaks down.`, cite: '', ok: false }));
  o.forEach(x => { if (x.req === 'cited' && SAFE.includes(x.k)) x.safe = 1; }); return o;
}
const up = (g, id) => { const s = new Set(), w = i => g.edges.filter(e => e.b === i && e.p === 'main').forEach(e => { const n = node(g, e.a); if (n && E().isU(n.t) && !s.has(n.id)) { s.add(n.id); w(n.id); } else if (n && (n.t === 'mix' || n.t === 'split')) w(n.id); }); w(id); return [...s]; };
const missing = (inp, D, g, H) => rules(inp, D, g, H).filter(r => !r.ok);
const fixOne = (g, r) => { if (r.sb) { const c = g.eq.find(c => c.id === r.id); c.p.sb = true; return c; } return add(g, r.k, r.n, r.side); };
function addAll(inp, D, g) { const made = []; for (let i = 0; i < 3; i++) { const m = missing(inp, D, g); if (!m.length) break; m.forEach(r => { const c = fixOne(g, r); if (c) made.push(c); }); } return made; }
// A new design: remember its building, add the usual parts and give everything a tag
function equip(inp, D, g) { g.for = B.snapOf(inp); addAll(inp, D, g); return tagAll(g); }

// ---- sizes, power and cost ----
function size(inp, D, g, c, H) {
  const k = K[c.k], n = c.n && node(g, c.n), eff = Math.max(.05, D['pump.e']); let q = 0, h = 0, why = '';
  if (c.k === 'tpump') { const ch = g.edges.filter(e => e.a === c.n && e.p === 'main').map(e => node(g, e.b)).find(n => n && E().isU(n.t)); q = ch ? ch.p.cap / D.runh : 1; h = D['tp.h']; why = 'treatment capacity and run hours'; }
  if (c.k === 'boost' && H.tt[c.n]) { const x = H.tt[c.n]; q = x.q; h = x.head; why = `${H.b.fl} floor${H.b.fl > 1 ? 's' : ''}, ${B.LOC[H.b.loc].toLowerCase()} equipment${x.hard ? ', set by ' + x.hard.name.toLowerCase() : ''}`; }
  if (c.k === 'lift') { const d = n && n.t === 'raw' ? n.p.vol : Math.max(1, ...g.nodes.filter(n => n.t === 'raw').map(n => n.p.vol)); q = d / 24 * D.pf; h = n && n.t === 'raw' ? (H.raw[c.n] || {}).head || 3 : H.sewer.head; why = n && n.t === 'raw' ? 'tank inlet and lowest drain level' : 'sewer depth and equipment floor'; }
  const aq = q, ah = h; if (c.p.q != null) q = c.p.q; if (c.p.hd != null) h = c.p.hd; return { q, h, aq, ah, kw: q * h * B.KW / eff, why };
}
// Chlorine contact tanks: size needed (gallons) from the peak flow, and the standard tank chosen for it
const GAL = 264.172, needGal = n => n.p.peak * B.GPM * root.WRRules.STD.limits.contact.gal;
function contactTank(g, c, D) { const n = node(g, c.n); if (!n || !n.p.peak) return null; const need = needGal(n), k = E().stdTank('plastic', (c.p.vol != null ? c.p.vol : need / GAL), 1, D && D._room); return { need, tk: k, gal: c.p.vol != null ? c.p.vol * GAL : k.gal * k.n }; }
// Aerators and mixing pumps are sized by the tank. Air: 1.25 ft³ a minute for each 1,000 gal, the usual design standard for equalization tanks. Mixing: 0.02 hp for each 1,000 gal (Virginia sewage rules, 9VAC25-790-830)
const AER = { cfm: 80 / 28.3168, w: 71 }; function byTank(g, c) { const n = node(g, c.n), kgal = (n && n.p.vol || 0) * GAL / 1000; if (c.k === 'aer') { const k = Math.max(1, Math.ceil(1.25 * kgal / AER.cfm - 1e-9)); return { n: k, kw: k * AER.w / 1000, src: `Hiblow HP-80 air pump, $299 each (septicsolutions.com, December 2026). ${k} give at least 1.25 ft³ of air a minute for each 1,000 gal` }; } const hp = .02 * kgal; return { n: 1, kw: hp * .746, buy: Math.max(.5, hp), src: `Scaled from one published price: Liberty 1 hp sump set, $1,341.75. Runs at ${hp.toFixed(2)} hp, which is 0.02 hp for each 1,000 gal (Virginia sewage rules, 9VAC25-790-830)` }; }
const kwdOf = (g, c) => c.p.kwd != null ? c.p.kwd : K[c.k].by ? byTank(g, c).kw * 24 : K[c.k].kwd;
const contact = (inp, D, g) => { const o = {}; g.nodes.filter(n => n.t === 'cl').forEach(n => { const c = list(g).find(c => c.k === 'ctank' && c.n === n.id), z = c && contactTank(g, c, D); o[n.id] = { need: needGal(n), gal: z ? z.gal : 0 }; }); return o; };
function price(D, c, s, g) { const k = K[c.k]; if (c.p.quote) return c.p.quote.v; if (c.p.cost != null) return c.p.cost; if (c.k === 'ctank') { const z = contactTank(g, c, D); return z ? E().parts({ t: 'raw', p: { tk: z.tk, vol: z.gal / GAL } }, D).total : 0; } if (c.p.inc) return 0; if (k.by) { const b = byTank(g, c); return c.k === 'aer' ? b.n * k.c : k.c * b.buy ** .4; } if (!k.pump) return k.c; const m = (c.p.sb ? 2 : 1) * (c.p.sep && c.k === 'boost' ? 1.6 : 1), kw = Math.max(.2, s.kw); const PU = root.WRPrices.pumps; return m * (c.k === 'boost' ? PU.boost[0] * Math.max(.1, kw / .75) ** .4 : c.k === 'lift' ? PU.lift[0] * Math.max(.6, kw / .75) ** .4 : PU.tpump[0] * Math.max(.8, kw / .37) ** .4); }
const BASIS = { boost: ['der', root.WRPrices.pumps.boost[1]], lift: ['der', root.WRPrices.pumps.lift[1]] };
// Itemised cost of everything the old lump sum covered: pipes, pumps, valves, sensors, controls, wiring and labour
function takeoff(inp, D, g) {
  const b = B.est(inp), des = B.asFor(inp, g.for), H = B.hydro(inp, D, g), Hd = g.for ? B.hydro(des, D, g) : H, I = [], F = 1 / .3048, put = (gr, l, qty, cost, bs, src, x) => { if (cost > 0 || x) I.push({ g: gr, l, qty, cost, b: bs, src, ...x }); };
  const own = b.ex === 'old' && inp.bd.retro != null, old = b.ex === 'old' && !own ? D['pc.old'] : 1, MX = B.mixOf(inp), rSum = f => MX.reduce((a, u) => a + u.share * f(u.r), 0), r = { d: rSum(x => x.d), dd: rSum(x => x.dd), of: MX.map(u => u.r.of).join(' and '), der: MX.length > 1 || MX.some(u => u.r.der) }, sf = b.gfa * 10.7639 * b.share, P = list(g), ends = k => Object.values(H.tt).some(t => t.groups.some(x => x.name.includes(k))), note = old > 1 ? `, × ${D['pc.old']} for an existing building (placeholder)` : '';
  const ind = Object.values(H.tt).some(t => t.groups.some(x => x.wsfu != null)), grey = sepDrains(g);
  if (inp.bd.pipe === 'own') put('Pipes', 'Separate pipes, your own figure', '', inp.bd.pipeC || 0, 'user', 'Entered by you'); else if (inp.bd.pipe !== 'none') {
    if (own) put('Pipes', 'Retrofit work: opening walls and adding separate pipes', '', inp.bd.retro, 'user', 'Entered by you. Replaces the rough allowance for an existing building', 1);
    if (ind) put('Pipes', 'Purple supply pipes to fixtures', Math.round(sf).toLocaleString('en-US') + ' ft²', sf * r.d * old, old > 1 ? 'ph' : r.der ? 'der' : 'pub', `$${r.d.toFixed(2)} per ft² of floor, ${r.of}. ${B.STUDY}${note}`); if (grey) put('Pipes', 'Separate greywater drains', Math.round(sf).toLocaleString('en-US') + ' ft²', sf * (r.dd - r.d) * old, old > 1 ? 'ph' : 'der', `$${(r.dd - r.d).toFixed(2)} per ft², the difference between two building types in the same study${note}`);
    Object.values(H.tt).forEach(t => t.groups.filter(x => x.wsfu == null).forEach(x => put('Pipes', `${x.name} supply pipe, ${x.dia} in`, Math.round(x.len * F) + ' ft', x.len * F * (B.LF[x.dia] || 51 * parseFloat(x.id) / 1.61) * old, 'der', `Price per foot from the same study${note}`))); if (g.nodes.some(n => n.t === 'src' && n.k === 'rain' && B2(g, n))) put('Pipes', 'Roof drain connection', Math.round(b.far * F) + ' ft', b.far * F * 51 * 2 * old, 'ph', PH + note);
  }
  let eqp = 0, el = 0, om = 0, area = 0; const S = {}, Sn = {};
  P.forEach(c => { const k = K[c.k], s = k.pump ? size(des, D, g, c, Hd) : null; if (s) { S[c.id] = s; Sn[c.id] = size(inp, D, g, c, H); } const v = price(D, c, s, g); eqp += c.p.quote && c.p.quote.all ? 0 : v; if (k.pump || c.k === 'panel') el += v; om += c.p.inc ? 0 : c.p.om != null ? c.p.om : k.pump ? v * .03 + 50 : k.om; area += c.k === 'ctank' ? ctArea(g, c, D) : (k.pump ? (c.k === 'boost' ? 1.5 : .6) : k.area || 0) * (c.p.sb ? 1.4 : 1);
    const gr = k.pump ? 'Pumps' : SENS.includes(c.k) ? 'Sensors' : c.k[0] === 'v' || c.k === 'tap' || c.k === 'lab' ? 'Valves and fittings' : ['panel', 'psup', 'backup'].includes(c.k) ? 'Controls and power' : 'Other equipment', bs = c.p.quote ? ['quote', `Vendor quote${c.p.quote.by ? ', ' + c.p.quote.by : ''}`] : c.p.cost != null ? ['user', 'Entered by you'] : c.k === 'ctank' ? ['der', `Standard tank for ${Math.round(contactTank(g, c, D).need).toLocaleString('en-US')} gal of contact volume, with delivery, foundation and installation`] : c.k === 'suv' ? ['inc', 'NSF/ANSI 55 Class A units include one'] : c.p.inc ? ['inc', `Included in the ${E().label(node(g, c.n)).toLowerCase()} price`] : k.by ? [c.k === 'aer' ? 'pub' : 'der', byTank(g, c).src] : BASIS[c.k] || ['ph', PH]; put(gr, k.n + (c.p.sb ? ', duty and standby' : ''), 1, v, bs[0], bs[1], { id: c.id, tag: c.tag, k: c.k, life: k.life }); });
  // Tall buildings: one pressure-reducing valve is a part of its own. Every zone after the second needs another
  Object.values(H.tt).forEach(t => { const n = t.zones - 2; if (n > 0) { const v = n * K.vprv.c; eqp += v; om += n * K.vprv.om; put('Valves and fittings', `Pressure-reducing valves for ${n} more pressure zone${n > 1 ? 's' : ''}`, n, v, 'ph', `Placeholder allowance: $${K.vprv.c.toLocaleString('en-US')} for each valve. This building needs ${t.zones} zones of up to ${t.per} floors`, { life: K.vprv.life }); } });
  if (eqp) put('Labor', 'Installing pumps, valves and controls', '', eqp * D['pt.ins'], 'ph', PH); if (el) put('Electrical', 'Wiring and connections', '', el * D['pt.el'], 'ph', PH);
  const lump = !!inp.bd.lump, total = lump ? D.plumb : I.reduce((a, x) => a + x.cost, 0), by = {}; I.forEach(x => by[x.g] = (by[x.g] || 0) + x.cost); return { items: I, by, total, lump, own: I.reduce((a, x) => a + x.cost, 0), old: D.plumb, om, area, H, Hd, S, Sn, pub: lump ? 0 : I.filter(x => x.b === 'pub' || x.b === 'der').reduce((a, x) => a + x.cost, 0), quoted: lump ? 0 : I.filter(x => x.b === 'quote').reduce((a, x) => a + x.cost, 0), pipes: by.Pipes || 0 };
}
// Greywater needs its own drains unless every raw tank it flows into also takes blackwater. Then one drain can carry both.
const rawsOf = (g, id, s = new Set(), v = new Set()) => { g.edges.filter(e => e.a === id && e.p !== 'waste').forEach(e => { const n = node(g, e.b); if (!n || v.has(n.id)) return; v.add(n.id); if (n.t === 'raw') s.add(n.id); else rawsOf(g, n.id, s, v); }); return s; };
// What was charged before the hourly balance for greywater drains that this design doesn't need
const drainFix = (inp, D, g) => { if (!inp.bd || inp.bd.pipe === 'own' || inp.bd.pipe === 'none' || sepDrains(g) || !g.nodes.some(n => n.t === 'src' && n.k === 'grey' && B2(g, n))) return 0; const b = B.est(inp), x = B.mixOf(inp).reduce((a, u) => a + u.share * (u.r.dd - u.r.d), 0); return b.gfa * 10.7639 * b.share * x * (b.ex === 'old' && inp.bd.retro == null ? D['pc.old'] : 1); };
const ctArea = (g, c, D) => { const z = contactTank(g, c, D); return z ? E().areaOf({ t: 'raw', p: { tk: z.tk, vol: 1 } }, {}) : 0; };
const sepDrains = g => { const src = k => g.nodes.filter(n => n.t === 'src' && n.k === k && B2(g, n)), b = new Set(src('black').flatMap(n => [...rawsOf(g, n.id)])); return src('grey').some(n => { const r = [...rawsOf(g, n.id)]; return !r.length || r.some(i => !b.has(i)); }); };
const B2 = (g, n) => g.edges.some(e => e.a === n.id && node(g, e.b) && !['sewer', 'storm'].includes(node(g, e.b).t));
// What the daily simulation needs: energy per volume, stoppages and chlorine lost in the pipes
function ctx(inp, D, g, nd) {
  const X = takeoff(inp, D, g), P = list(g), F = D._on || {}, eff = Math.max(.05, D['pump.e']), o = { X, H: X.H, ke: {}, kIn: {}, kOut: {}, kSew: 0, kDay: 0, dTT: {}, dOut: {}, dSrc: {}, down: {}, cl: {} };
  for (const t in X.H.tt) { const x = X.H.tt[t], bp = P.find(c => c.k === 'boost' && c.n === t); o.ke[t] = {}; for (const e in x.kOwn) o.ke[t][e] = bp && bp.p.sep ? x.kOwn[e] : x.k; }
  P.forEach((c, i) => { const k = K[c.k]; if (c.p.kwd != null ? c.p.kwd : !c.p.inc && (k.kwd || k.by)) o.kDay += kwdOf(g, c); if (!k.pump) return; const s = X.Sn[c.id], ku = s.h * B.KW / eff, n = node(g, c.n), dn = F.down && !c.p.sb ? E().stops({ ...D, 'pmp.pm': D['pmp.pm'], 'pmp.bf': D['pmp.bf'], 'pmp.mttr': D['pmp.mttr'] }, 'pmp', c.tag || c.id, nd) : null;
    if (c.k === 'tpump') { o.kOut[c.n] = ku; if (dn) o.dOut[c.n] = dn; } if (c.k === 'boost' && dn) o.dTT[c.n] = dn; if (c.k === 'lift') { if (n.t === 'sewer') o.kSew = ku; else { o.kIn[c.n] = ku; if (dn) feeders(g, c.n).forEach(s => o.dSrc[s] = dn); } } if (dn) o.down[c.id] = dn; });
  return o;
}
const feeders = (g, id) => { const s = new Set(), seen = new Set(), w = i => { if (seen.has(i)) return; seen.add(i); g.edges.filter(e => e.b === i && e.p === 'main').forEach(e => { const n = node(g, e.a); if (!n) return; if (n.t === 'src') s.add(n.id); else if (n.t !== 'raw' && n.t !== 'tt') w(n.id); }); }; w(id); return [...s]; };

// ---- warnings for the results panel ----
function issues(inp, D, g, R, out) {
  const X = R.px.X, b = X.H.b, L = E().label, m = missing(inp, D, g, X.H), names = a => { const n = [...new Set(a.map(r => K[r.k].n.replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase())))]; return n.length < 2 ? n.join('') : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]; }, safe = m.filter(r => r.safe), run = m.filter(r => r.req === 'needed'), rest = m.filter(r => r.req === 'cited' && !r.safe);
  if (safe.length) out('fail', 'safety', null, `Safety equipment is missing: ${names(safe)}. ${safe.some(r => ['vbf', 'air'].includes(r.k)) ? 'Drinking water could be contaminated.' : 'Unsafe water could reach people without anyone knowing.'} Add ${safe.length > 1 ? 'them' : 'it'} before using this design.`);
  if (run.length) out('fail', 'parts', null, `The system can't run without: ${names(run)}.`); if (rest.length) out('warn', 'parts', null, `The plumbing code also asks for: ${names(rest)}.`);
  for (const c of list(g)) if (c.k === 'ctank' && D._room > 0) { const z = contactTank(g, c, D); if (z && z.tk && z.tk.h * .3048 > D._room + 1e-6) out('fail', 'tall', 'c:' + c.id, `${c.tag || 'The chlorine contact tank'} is ${z.tk.h.toFixed(1)} ft tall and won't fit under the ${(D._room / .3048).toFixed(1)} ft ${D['sp.room'] > 0 ? 'room' : 'floor'} height.`); }
  for (const c of list(g)) if (K[c.k].pump) { const a = X.S[c.id], n = X.Sn[c.id], ft = x => Math.round(x / .3048), gp = x => Math.round(x * B.GPM); if (n.ah > a.h * 1.02 + .01 || n.aq > a.q * 1.02 + .001) out('warn', 'pump', 'c:' + c.id, `${c.tag || K[c.k].n} is too small. It's sized for ${gp(a.q)} gal/min at ${ft(a.h)} ft, and the building needs ${gp(n.aq)} gal/min at ${ft(n.ah)} ft.`); }
  for (const n of g.nodes) {
    const k = n.p && n.p.tk, inside = !E().outdoors(n) && b.loc !== 'out', l = L(n);
    if (k) { const small = Math.min(k.d || Math.min(k.l, k.w), k.h) * .3048, kpa = k.h * .3048 * 9.81; if (inside && b.ex === 'old' && small > b.door) out('warn', 'door', n.id, `${l} is ${(small / .3048).toFixed(1)} ft across, too wide for the ${(b.door / .3048).toFixed(1)} ft door. Use smaller joined tanks or one assembled on site.`); if (inside && b.load > 0 && kpa > b.load) out('warn', 'load', n.id, `${l} weighs about ${Math.round(kpa * 20.885)} lb per ft² when full, more than the ${Math.round(b.load * 20.885)} lb per ft² the floor can carry. A structural engineer should check this.`); }
    if ((n.t === 'raw' || n.t === 'tt') && (b.loc === 'out' || n.t === 'wet') && !(k && k.type === 'fgu') && b.jan < 32) out('warn', 'freeze', n.id, `${l} is outdoors, and January nights in ${inp.city || 'this location'} average ${Math.round(b.jan)}°F. It needs heating or insulation.`);
    if ((isBio(n) || n.t === 'oz' || n.t === 'pack') && n.t !== 'wet' && b.loc !== 'out' && b.loc !== 'roof' && !b.vent) out('warn', 'vent', n.id, `${l} is in a closed room without ventilation. Gases can build up.`);
    if (n.p && n.p.pk && /^ep/.test(n.p.pk.id) && b.power !== '480/3') out('warn', 'power', n.id, `${n.p.pk.name} needs 480 V, three-phase power. This building has ${B.POWER[b.power]}.`);
  }
  if (/\/1$/.test(b.power)) for (const c of list(g)) if (K[c.k].pump && X.S[c.id].kw > 5.6) out('warn', 'power', 'c:' + c.id, `${c.tag} needs about ${(X.S[c.id].kw / .746).toFixed(0)} hp. Motors this size normally need three-phase power.`);
  if (b.ex === 'old' && X.pipes > 0) out('warn', 'retro', null, `This is an existing building. Separate pipes are about $${Math.round(X.pipes / 1000).toLocaleString('en-US')},000 here, and opening finished walls can cost far more. Get a plumber's quote early.`);
  if (g.nodes.some(n => n.t === 'src' && n.k === 'rain') && b.roofm === 'green') out('warn', 'green', null, 'Water from a planted roof is often brown, which weakens UV treatment. Test it before relying on UV.');
}

// ---- resize a design for a changed building ----
function needs(inp, D, g, r) {
  const days = E().building(inp, { ...D, _on: { ...D._on, vary: false } }).days, N = i => node(g, i), src = E().routesTo(g, r.id), avg = f => days.reduce((a, b) => a + f(b), 0) / days.length, wet = src.some(s => s !== 'rain'), S = new Set(), seen = new Set(), w = i => { if (seen.has(i)) return; seen.add(i); g.edges.filter(e => e.a === i && e.p === 'main').forEach(e => { const n = N(e.b); if (!n) return; if (n.t === 'end') S.add(n.k); else w(n.id); }); }; w(r.id);
  const dm = Math.max(.5, ...days.map(b => [...S].reduce((a, u) => a + b.dem[u], 0))), sup = Math.max(0, ...days.map(b => src.reduce((a, s) => a + b[s], 0)));
  return { need: wet ? Math.min(dm, sup) : dm, vol: wet ? Math.min(dm, sup) : avg(b => src.reduce((a, s) => a + b[s], 0)), dm };
}
function resize(inp, D, g) {
  const f = B.asFor(inp, g.for), h = E().clone(g), out = [], X = E(); const setV = (n, k) => { if (!(k > 0) || Math.abs(k - 1) < .005) return; const v = n.p.vol * k, a = n.p.vol; if (n.p.tk) X.setTank(n, X.stdTank(n.p.tk.type, v, 1, D._room)); else n.p.vol = X.round(v); if (Math.abs(a - n.p.vol) > 1e-9) out.push({ id: n.id, kind: 'vol', a, b: n.p.vol }); };
  h.nodes.filter(n => n.t === 'raw' || n.t === 'tt').forEach(n => { const A = needs(f, D, g, n), C = needs(inp, D, g, n); if (n.t === 'tt') return setV(n, C.dm / A.dm); setV(n, C.vol / Math.max(1e-6, A.vol)); const r = C.need / Math.max(1e-6, A.need); let i = (h.edges.find(e => e.a === n.id && e.p === 'main') || {}).b, m; while ((m = node(h, i)) && X.isU(m.t)) { if (Math.abs(r - 1) > .005) { const a = m.p.cap; X.setCap(m, X.round(m.p.cap * r), D); out.push({ id: m.id, kind: 'flow', a, b: m.p.cap }); } i = (h.edges.find(e => e.a === m.id && e.p === 'main') || {}).b; } });
  h.nodes.filter(n => n.t === 'vortex' && n.p.vx).forEach(n => { const k = n.p.vx; if (Math.abs(f.roof - inp.roof) > .1) X.setVortex(n, inp.roof, k.id === 'gen' ? null : k); });
  const H0 = B.hydro(f, D, g), H1 = B.hydro(inp, D, h); list(h).filter(c => K[c.k].pump).forEach(c => { const a = size(f, D, g, c, H0), b = size(inp, D, h, c, H1); if (Math.abs(a.h - b.h) > .1 || Math.abs(a.q - b.q) > .05) out.push({ c: c.id, kind: 'pump', a, b }); });
  h.for = B.snapOf(inp); return { g: h, changes: out };
}

// ---- written outputs ----
const nm = (g, k, n) => { const c = list(g).find(c => c.k === k && (n === undefined || c.n === n)); return c && c.tag; };
function howRuns(inp, D, g) {
  const L = E().label, o = [], S = x => o.push(x), tg = n => `${L(n)}${n.tag ? ` (${n.tag})` : ''}`; const cp = nm(g, 'panel');
  for (const n of g.nodes) {
    if (n.t === 'raw') { const p = nm(g, 'tpump', n.id), l = nm(g, 'slev', n.id), li = nm(g, 'lift', n.id), tt = down(g, n.id); if (li) S([`Collecting into ${L(n).toLowerCase()}`, `${li} starts when its sump fills and stops when it empties.`]); if (p) S([`Treating from ${L(n).toLowerCase()}`, `${p} starts when ${l || 'the level sensor'} shows enough water in ${tg(n)} and ${tt.map(tg).join(' and ') || 'the treated tank'} has room. It stops when the raw tank reaches its minimum level (${Math.round(n.p.min * 100)}%) or the treated tank is full. Extra water overflows to ${(x => !x ? 'the sewer' : x.t === 'raw' ? L(x).toLowerCase() : 'the ' + L(x).toLowerCase())(node(g, (g.edges.find(e => e.a === n.id && e.p === 'waste') || {}).b))}.`]); }
    if (n.t === 'tt') { const p = nm(g, 'boost', n.id), v = nm(g, 'vdiv', n.id), s = ['sturb', 'schl', 'sflow', 'suvt', 'snh', 'sph', 'stemp'].map(k => nm(g, k, n.id) || nm(g, k)).filter(Boolean), uv = up(g, n.id).map(i => nm(g, 'suv', i)).filter(Boolean), ag = nm(g, 'air', n.id); if (p) S([`Supplying from ${L(n).toLowerCase()}`, `${p} starts when ${nm(g, 'spres', n.id) || 'the pressure sensor'} reads low because a fixture opens, and stops when pressure is restored.${nm(g, 'ptank', n.id) ? ` ${nm(g, 'ptank', n.id)} covers very small draws.` : ''}`]); if (v) S([`Off-target water`, `${v} sends water to the sewer if ${[...uv, ...s].join(', ') || 'a sensor'} is outside its limit. Delivery must stop within 15 minutes of the alarm. The valve should move to the sewer position by itself if it loses power.`]); if (ag) S(['Mains backup', `When ${tg(n)} runs low, mains water enters through the air gap ${ag}. The two supplies never touch.`]); }
    if (n.t === 'uv') S(['UV', `${tg(n)} stays on. If ${nm(g, 'suv', n.id) || 'the UV sensor'} shows a low dose, ${n.p.uv && n.p.uv.sb ? 'the standby unit starts' : 'water is diverted to the sewer'}.`]); if (n.t === 'cl') S(['Chlorine', `${nm(g, 'dose', n.id) || 'The dosing pump'} adjusts the chlorine dose to flow and to the measured chlorine level.`]);
  }
  list(g).filter(c => K[c.k].pump && c.p.sb).length && S(['Standby pumps', 'Each pair swaps duty regularly. If the running pump fails, the other starts and an alarm sounds.']); if (cp) S(['Alarms', `${cp} raises an alarm for power loss, a tank that is too full or empty, a pump fault, low UV dose, low UV clarity, low chlorine, high ammonia or pH, or cloudy water.`]);
  S(['Power cut', `${nm(g, 'backup') ? nm(g, 'backup') + ' keeps the panel, alarms and diversion valve working.' : 'There is no backup power, so alarms would stop.'} Pumps and treatment stop. Toilets fed from the treated tank lose pressure until power returns${inp.bd.loc === 'roof' ? ', although roof tanks may still supply lower floors' : ''}.`]); return o;
}
const down = (g, id) => { const o = [], seen = new Set(), w = i => g.edges.filter(e => e.a === i && e.p === 'main').forEach(e => { if (seen.has(e.b)) return; seen.add(e.b); const n = node(g, e.b); if (!n) return; if (n.t === 'tt') o.push(n); else w(n.id); }); w(id); return o; };
// [task, times a year, hours each]
const TASK = { pump: ['Check pumps, listen and look for leaks', 12, .25], sens: ['Clean and calibrate sensors', 12, .5], schl: ['Check stored chlorine with a hand meter (weekly)', 52, .25], valve: ['Exercise valves and test the diversion valve', 4, .5], vbf: ['Backflow preventer test by a certified tester (yearly)', 1, 1], uv: ['Clean the UV sleeve and replace the lamp when due', 4, .5], cl: ['Refill chlorine', 26, .25], tank: ['Inspect tanks inside', 1, 2], bio: ['Check the bioreactor, air supply and sludge', 52, .5], mem: ['Clean membranes', 4, 3], filt: ['Clean or backwash filters', 12, .5], lint: ['Empty the lint filter, grease trap and first-flush diverter', 12, .5], alarm: ['Test alarms and backup power', 4, .5], rep: ['Prepare the monitoring report (quarterly here, or as the permit asks)', 4, 3], cross: ['Visual cross-connection inspection (yearly)', 1, 3] };
function schedule(inp, D, g) {
  const P = list(g), t = g.nodes.map(n => n.t), c = f => P.filter(x => f(x.k)).length, n = {}; n.pump = c(k => K[k].pump); n.sens = c(k => SENS.includes(k)); n.schl = t.includes('cl') ? 1 : 0; n.valve = c(k => /^v(div|shut|sol|prv|byp)$/.test(k)); n.vbf = c(k => k === 'vbf'); n.uv = t.filter(x => x === 'uv').length; n.cl = t.filter(x => x === 'cl').length; n.tank = t.filter(x => x === 'raw' || x === 'tt').length; n.bio = t.filter(x => BIO.includes(x)).length; n.mem = t.filter(x => ['mbr', 'mem', 'uf', 'ro'].includes(x)).length; n.filt = t.filter(x => ['media', 'cart', 'gac', 'screen', 'vortex'].includes(x)).length; n.lint = c(k => ['lint', 'grease', 'ff'].includes(k)); n.alarm = c(k => k === 'panel'); n.rep = 1; n.cross = 1;
  const many = { sens: .15, valve: .1, pump: .5 }; return Object.keys(TASK).filter(k => n[k]).map(k => { const [l, y, h] = TASK[k], H = y * h * (1 + (n[k] - 1) * (many[k] ?? 1)); return { l, y, h: H, cost: H * D['lab.h'] }; });
}
function electric(inp, D, g, X) { const o = []; list(g).forEach(c => { if (K[c.k].pump) o.push([c.tag, K[c.k].n, X.S[c.id].kw]); else if (c.k === 'panel') o.push([c.tag, K[c.k].n, .3]); else if ((K[c.k].kwd || K[c.k].by) && !c.p.inc) o.push([c.tag, K[c.k].n, kwdOf(g, c) / (K[c.k].by ? 24 : 20)]); }); g.nodes.filter(n => E().isU(n.t)).forEach(n => { const kw = n.p.uv ? E().uvCount(n, D) * (n.p.uv.watts || 230) / 1000 : n.p.cap * n.p.kwh / D.runh; if (kw > .001) o.push([n.tag || '', E().label(n), kw]); }); return o; }
const k0 = how => how === 'p:vdiv' ? 'Valve is in the design. Prove the timing at commissioning' : 'Included in the design';
// The plan reviewer's list. st: met, no, nc (not checked) or out (outside this tool)
function permit(inp, D, g, R) {
  const r = rules(inp, D, g), all = a => a.length ? a.every(x => x.ok) ? 'met' : 'no' : null, P = R.path, has = t => g.nodes.some(n => n.t === t), rows = [];
  for (const [l, cite, how, note, only] of root.WRRules.STD.review) {
    if (only && !has(only)) continue; let st = how, v = note || '';
    if (how === 'path') { st = !P.length ? 'no' : P.every(p => p.ok) ? R.hand.length ? 'nc' : 'met' : 'no'; v = st === 'nc' ? 'Values were changed by hand' : ''; }
    else if (how === 'uses') { const u = P.filter(p => p.notgt); st = u.length ? 'nc' : 'met'; v = u.length ? 'None covers cooling towers. The indoor target is used' : ''; }
    else if (how === 'resid') { if (!has('cl')) st = 'nc'; else { const low = Object.values(R.rz.lowCl).reduce((a, x) => Math.max(a, x.days), 0); st = !D._on.disinf ? 'nc' : low > .01 * R.nd ? 'no' : 'met'; v = st === 'nc' ? 'Turn on Realistic mode' : 'Estimated. Measure it weekly'; } if (!has('cl') && !P.some(p => p.src !== 'rain')) continue; }
    else if (how.startsWith('c:')) { const c = R.checks.filter(c => c.k === how.slice(2) || how === 'c:turb' && c.k === 'ct'); if (!c.length) continue; st = c.some(x => x.st === 'no') ? 'no' : c.some(x => x.st === 'nc') ? 'nc' : 'met'; v = c.map(x => x.value).filter((x, i, a) => a.indexOf(x) === i).join('; '); }
    else if (how.startsWith('p:')) { if (!R.px) st = 'nc'; else { const ks = how.slice(2).split(','), a = r.filter(x => ks.includes(x.k) && !x.sb), m = a.filter(x => !x.ok); st = all(a); if (!st) continue; v = m.length ? 'Missing: ' + [...new Set(m.map(x => K[x.k].n.replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase())))].join(', ') : k0(how); } }
    rows.push({ l, cite, st, v });
  }
  return rows;
}
root.WRParts = { byTank, SAFE, contact, contactTank, sepDrains, drainFix, K, SENS, WHERE, list, onPort, fits, add, firstSpot, tagAll, rules, missing, fixOne, addAll, equip, size, price, takeoff, ctx, issues, resize, howRuns, schedule, electric, permit, up };
})(typeof window === 'undefined' ? globalThis : window);
