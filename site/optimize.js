/* DESIGN TOOLS. Search for better sizes, and test which inputs matter most. Both work in steps so the page stays responsive. */
(function (root) {
const E = root.WREngine, fails = r => r.issues.filter(i => i.sev === 'fail');
// What can be resized: each raw tank, each treated tank, and the units between them as one group
function parts(g) {
  const N = Object.fromEntries(g.nodes.map(n => [n.id, n])), next = i => (g.edges.find(e => e.a === i && e.p === 'main') || {}).b, out = [], seen = new Set();
  g.nodes.filter(n => n.t === 'raw' || n.t === 'tt').forEach(n => out.push({ kind: 'vol', ids: [n.id], v: n.p.vol, raw: n.t === 'raw' }));
  g.nodes.filter(n => n.t === 'raw').forEach(n => { const ids = []; let i = next(n.id); while (N[i] && E.isU(N[i].t) && !seen.has(i)) { seen.add(i); ids.push(i); i = next(i); } if (ids.length) out.push({ kind: 'cap', ids, v: Math.max(...ids.map(i => N[i].p.cap)) }); });
  g.nodes.filter(n => E.isU(n.t) && !seen.has(n.id)).forEach(n => out.push({ kind: 'cap', ids: [n.id], v: n.p.cap }));
  return out;
}
// Tanks move between standard sizes unless custom sizes are allowed. A tank left at its current volume isn't touched.
function resize(g, p, v, D, custom) { const h = E.clone(g); h.nodes.forEach(n => { if (!p.ids.includes(n.id)) return; if (p.kind === 'vol') { if (Math.abs(n.p.vol - v) < 1e-9) return; if (custom) { n.p.vol = v; delete n.p.tk; } else E.setTank(n, E.stdTank(n.p.tk ? n.p.tk.type : E.autoType(v), v, 1, D._room)); } else E.setCap(n, v, D); }); return h; }
const val = (g, p) => { const n = g.nodes.filter(n => p.ids.includes(n.id)); return p.kind === 'vol' ? n[0].p.vol : Math.max(...n.map(n => n.p.cap)); };

// With the hourly balance selected, sizes are first searched with the daily balance, which is quick. The best few and the sizes around them are then checked hour by hour.
function* size(inp, D, g, csv, goal, budget, custom = !!E.legacy) {
  if (inp.ts !== 'hour') { const r = yield* search(inp, D, g, csv, goal, budget, custom); if (!r.none) r.ts = 'day'; return r; }
  const a = search({ ...inp, ts: 'day' }, D, g, csv, goal, budget, custom); let n; while (!(n = a.next()).done) yield n.value * .15;
  const day = n.value, b = search(inp, D, g, csv, goal, budget, custom, day.none ? [] : day.top); while (!(n = b.next()).done) yield .15 + n.value * .85;
  const r = n.value; r.ts = 'hour'; if (!r.none && !day.none) { const h = E.run(inp, D, day.g, csv); r.day = { g: day.g, sum: day.rec, hour: { ...brief(h) } }; r.tested += day.tested; } return r;
}
const brief = r => { let d = 0, u = 0, m = 0, o = 0; for (const i in r.end) { const e = r.end[i]; d += e.dem; u += e.reuse; m += e.mains + e.unmet; } for (const i in r.tank) o += r.tank[i].over.reduce((x, y) => x + y, 0); const k = 365 / r.nd; return { met: d ? u / d : 0, reuse: r.eco.reuse, over: o * k, mains: m * k, npv: r.eco.npv, capital: r.eco.capital, net: r.eco.net, payback: r.eco.payback, verdict: r.verdict, ok: !fails(r).length, why: fails(r).map(i => i.msg) }; };
// The same design with both time steps
function compare(inp, D, g, csv) { const a = E.run({ ...inp, ts: 'day' }, D, g, csv), b = E.run({ ...inp, ts: 'hour' }, D, g, csv), x = brief(a), y = brief(b), low = r => { let n = 0; for (const e of Object.values(r.end)) n = Math.max(n, e.mainsDays + e.unmetDays); return n; }; return { day: x, hour: y, diff: (y.met - x.met) * 100, big: Math.abs(y.met - x.met) > .05, shortDays: low(b), nd: b.nd, real: b.hr.real, rainy: g.nodes.some(n => n.t === 'src' && n.k === 'rain') }; }

// The same design with fixed removal percentages and with the treatment equations
function methods(inp, D, g, csv) { const one = eq => { const d = { ...D, _on: { ...D._on, eq } }, r = E.run(inp, d, g, csv), v = Object.values(r.end).reduce((a, e) => a + e.reuse, 0) || 1, av = i => Object.values(r.end).reduce((a, e) => a + e.cv[i], 0) / v, cl = Object.values(r.rz.clUse); return { ...brief(r), bod: av(0), tss: av(1), tn: av(3), tds: av(4), div: r.rz.divDays, clKg: cl.reduce((a, x) => a + x.kg, 0) * 365 / r.nd, clAvg: cl.length ? cl.reduce((a, x) => a + x.kg, 0) * 1000 / Math.max(1e-9, cl.reduce((a, x) => a + x.v, 0)) : null }; }; return { fix: one(false), eq: one(true) }; }
// Sensible mixes of water sources for this building, each with its own ready-made design. A first look, not a design. ov: values typed by the user
const MIXN = { rain: 'Rainwater', grey: 'Greywater', black: 'Blackwater' };
function* mixes(inp, ov, csv) {
  const wet = root.WRData.clim(inp).mm.some(x => x > 0) || !!csv, roof = inp.roof > 0 && wet, out = [['rain'], ['grey'], ['black'], ['grey', 'rain'], ['black', 'rain'], ['grey', 'black']].filter(s => roof || !s.includes('rain')), rows = [], cur = Object.keys(inp.src).filter(k => inp.src[k]).sort().join(), mm = E.mmOf(csv), one = csv && mm && mm.length > 800 ? { ...csv, mm: mm.slice(0, 365), ...(csv.hr ? { hr: csv.hr.slice(0, 365) } : {}) } : csv; let n = 0;
  for (const s of out) {
    const i = { ...E.clone(inp), src: { rain: s.includes('rain'), grey: s.includes('grey'), black: s.includes('black') } }, D = E.defaults(ov, i), ks = s.length > 1 ? ['separate', 'combined'] : ['separate']; let best = null;
    for (const k of ks) { if (E.leaves(k, i, D, one).length) continue; const z = E.ready(k, i, D, one), pre = E.precheck(i, D, z.g); yield (n += 1 / ks.length) / out.length; if (pre.length) continue; const R = z.R || E.run(i, D, z.g, one), r = { ...brief(R), k, g: z.g, src: i.src }; if (!best || r.ok > best.ok || r.ok === best.ok && r.npv > best.npv) best = r; }
    rows.push({ name: s.map((x, j) => j ? MIXN[x].toLowerCase() : MIXN[x]).join(' and ') + (best && s.length > 1 ? best.k === 'combined' ? ', treated together' : ', treated separately' : ''), now: [...s].sort().join() === cur, ...(best || { fail: 'No ready-made design connects every source to these uses.' }) });
  } return { rows };
}
function* search(inp, D, g, csv, goal, budget, custom, seeds = []) {
  const pre = E.precheck(inp, D, g); if (pre.length) return { none: true, why: pre.map(p => p.msg) };
  const cur = E.run(inp, D, g, csv), curOk = !fails(cur).length, had = new Set(cur.issues.map(i => i.key)), P = parts(g), memo = new Map(), wide = [.15, .3, .5, .75, 1.35, 2, 3.5, 6], steps = [wide, [.7, .85, 1.15, 1.4], [.9, 1.1]];
  if (!curOk) steps.push(wide, [.85, 1.15]);
  const raws = P.filter(p => p.raw), srcs = Object.keys(inp.src).filter(k => inp.src[k]), total = P.length * steps.reduce((a, s) => a + s.length, 0) + raws.length * 13 + (srcs.length > 1 ? srcs.length : 0); let done = 0;
  function* fix(list, h, r) { for (const i of list) { const s = E.suggestG(i, inp, D, h, csv, r); let n; do { n = s.next(); yield .01; } while (!n.done); if (n.value) return n.value.g; } return null; }
  // A bioreactor needs a steady flow, so the raw tank ahead of it holds at least a third of a day's design flow (Virginia sewage rules, 9VAC25-790-830)
  const NB = E.clone(g), buf = NB.nodes.filter(n => n.t === 'raw').map(r => { // every first bioreactor downstream, past splitters and mixers
    const U = new Set(), seen = new Set(), w = i => { if (seen.has(i)) return; seen.add(i); const m = NB.nodes.find(x => x.id === i); if (!m || ['raw', 'tt', 'end', 'sewer', 'storm'].includes(m.t)) return; if (root.WRData.BIO.includes(m.t)) { U.add(m.id); return; } NB.edges.filter(e => e.a === i && e.p === 'main').forEach(e => w(e.b)); };
    NB.edges.filter(e => e.a === r.id && e.p === 'main').forEach(e => w(e.b)); return U.size && [r.id, [...U]]; }).filter(Boolean), at = (h, i) => h.nodes.find(n => n.id === i), short = h => buf.reduce((a, [r, u]) => { const x = at(h, r), c = u.reduce((s, i) => s + ((at(h, i) || { p: { cap: 0 } }).p.cap || 0), 0); return x && c > 0 ? a + Math.max(0, c / 3 - x.p.vol) / c : a; }, 0), was = short(g);
  const score = r => {
    const f = fails(r), e = r.eco, fresh = curOk ? r.issues.filter(i => !had.has(i.key)).length : 0, over = goal === 'water' && e.capital > budget;
    if (f.length || fresh || over) return -1e15 - 1e9 * (f.length + fresh) - 1e6 * f.reduce((a, i) => a + i.days, 0) / r.nd - (over ? e.capital - budget : 0);
    return goal === 'npv' ? e.npv : goal === 'payback' ? (e.payback != null ? -e.payback : -1e9 + e.net) : e.reuse + e.npv * 1e-9;
  };
  const test = h => { const k = JSON.stringify(h.nodes.map(n => n.p && [n.p.vol, n.p.cap, n.p.tk && n.p.tk.id + n.p.tk.n])); if (!memo.has(k)) { const r = E.run(inp, D, h, csv), sh = short(h); memo.set(k, { g: h, s: sh > 1e-6 && (sh > was + 1e-9 || h !== g) ? Math.min(score(r), -1e15) - 1e12 * sh : score(r), buf: sh > 1e-6, sum: { reuse: r.eco.reuse, npv: r.eco.npv, capital: r.eco.capital, net: r.eco.net, payback: r.eco.payback, verdict: r.verdict, ok: !fails(r).length && !(sh > 1e-6) }, why: fails(r).map(i => i.msg) }); } return memo.get(k); };
  const start = test(g); let best = start; for (const h of seeds) { const c = test(h); if (c.s > best.s + 1e-9) best = c; yield 0; }
  // A failing design starts from its repaired version. Otherwise the search can settle on tiny tanks that pass by treating almost nothing.
  if (!curOk) { let h = g, r = cur; for (let i = 0; i < 6 && fails(r).length; i++) { const f = yield* fix(fails(r).filter(i => i.code === 'cap' || i.code === 'peak'), h, r); if (!f) break; h = f; r = E.run(inp, D, h, csv); } if (h !== g && !fails(r).length) best = test(h); }
  for (const mult of steps) for (const p of P) { const v0 = val(best.g, p), from = best; for (const m of mult) { const c = test(resize(from.g, p, p.kind === 'vol' && !custom ? v0 * m : E.round(v0 * m), D, custom)); if (c.s > best.s + 1e-9) best = c; yield ++done / total; } }
  const ok = best.s > -1e14;
  if (!ok) return { none: true, goal, budget, cur: start.sum, why: best.why.length ? best.why : goal === 'water' && best.sum.capital > budget ? [`The cheapest design tested costs more than the budget.`] : ['Every size tested caused a new warning.'], overBudget: best.sum.capital > budget };
  // Curves: one raw tank at a time, everything else at the recommended size
  const curves = []; for (const p of raws) {
    const a = val(g, p), b = val(best.g, p), lo = Math.min(a, b) / 4, hi = Math.max(a, b) * 4, vs = [...new Set([a, b, ...Array.from({ length: 11 }, (_, i) => E.round(lo * (hi / lo) ** (i / 10)))])].sort((x, y) => x - y), pts = [];
    for (const v0 of vs) { const h = v0 === a && a !== b ? (() => { const h = E.clone(best.g), n = h.nodes.find(n => n.id === p.ids[0]); n.p = E.clone(g).nodes.find(n => n.id === p.ids[0]).p; return h; })() : resize(best.g, p, v0, D, custom), v = val(h, p); if (pts.some(q => Math.abs(q.v - v) < 1e-9)) { yield Math.min(1, ++done / total); continue; } const c = test(h); pts.push({ v, reuse: c.sum.reuse, npv: c.sum.npv, ok: c.sum.ok }); yield Math.min(1, ++done / total); }
    pts.sort((x, y) => x.v - y.v); curves.push({ id: p.ids[0], cur: a, rec: b, pts });
  }
  // When no size pays back, smaller always looks better. So also find the smallest tanks that keep most of the water
  let keep = null; if (best.sum.npv < 0) { const A = [...memo.values()].filter(c => c.s > -1e14 && c.sum.ok), top = Math.max(...A.map(c => c.sum.reuse)), vol = c => c.g.nodes.reduce((a, n) => a + (n.t === 'raw' || n.t === 'tt' ? n.p.vol : 0), 0); const L = A.filter(c => c.sum.reuse >= .95 * top).sort((a, b) => vol(a) - vol(b) || b.s - a.s); if (L.length && top > 0) keep = { g: L[0].g, sum: L[0].sum, share: L[0].sum.reuse / top, vol: vol(L[0]), top, same: L[0] === best }; }
  // Would leaving a source out be better value?
  const drops = []; if (srcs.length > 1) for (const s of srcs) { const i2 = E.clone(inp); i2.src[s] = false; const h = E.sync(i2, D, best.g); if (!E.precheck(i2, D, h).length) { const r = E.run(i2, D, h, csv); if (!fails(r).length && r.eco.reuse > 0 && r.eco.npv > best.sum.npv + 1) drops.push({ s, npv: r.eco.npv, gain: r.eco.npv - best.sum.npv, reuse: r.eco.reuse }); } yield Math.min(1, ++done / total); }
  const changes = P.map(p => ({ ids: p.ids, kind: p.kind, a: val(g, p), b: val(best.g, p) })).filter(c => Math.abs(c.a - c.b) > 1e-9);
  return { keep, buf: buf.length > 0, goal, budget, g: best.g, cur: start.sum, rec: best.sum, changes, curves, drops: drops.sort((a, b) => b.npv - a.npv), top: [...memo.values()].filter(c => c.s > -1e14).sort((a, b) => b.s - a.s).slice(0, 6).map(c => c.g), tested: memo.size, same: !changes.length && JSON.stringify(best.g) === JSON.stringify(g), repaired: !curOk };
}

const INPUTS = [['rateW', 'Water rate'], ['rateS', 'Sewer rate'], ['rateE', 'Electricity rate'], ['_cap', 'Capital cost'], ['_om', 'Upkeep'], ['occ', 'Occupants'], ['_rain', 'Rainfall'], ['disc', 'Discount rate']];
function* sens(inp, D, g, csv, pct) {
  const base = E.run(inp, D, g, csv), rows = []; let done = 0;
  const at = (k, f) => { const d = { ...D }, i = E.clone(inp); let r = base; if (k === 'occ') { const c = crowd(i, f); i.occ = c.occ; if (c.more) i.more = c.more; } else d[k] = (k[0] === '_' ? 1 : D[k]) * f; if ((k === 'occ' || k === '_rain') && f !== 1) r = E.run(i, d, g, csv); const e = E.economics(i, d, g, r); return { npv: e.npv, payback: e.payback, fail: fails(r).length > 0 }; };
  for (const [k, l] of INPUTS) { const lo = at(k, 1 - pct / 100); yield ++done / 16; const hi = at(k, 1 + pct / 100); yield ++done / 16; rows.push({ k, l, lo, hi, d: Math.abs(hi.npv - lo.npv) }); }
  rows.sort((a, b) => b.d - a.d); return { pct, base: { npv: base.eco.npv, payback: base.eco.payback, fail: fails(base).length > 0 }, rows };
}
// ---- likely range: every uncertain input varied together ----
const tri = (u, a, b) => { a = Math.min(a, 1); b = Math.max(b, 1); if (b - a < 1e-9) return 1; const c = (1 - a) / (b - a); return u < c ? a + Math.sqrt(u * (b - a) * (1 - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - 1)); };
const pctl = (a, p) => { const s = [...a].sort((x, y) => x - y); if (!s.length) return null; const k = p * (s.length - 1), i = Math.floor(k), hi = s[Math.min(i + 1, s.length - 1)]; return s[i] === hi || !isFinite(hi) ? (k > i && !isFinite(hi) ? hi : s[i]) : s[i] + (hi - s[i]) * (k - i); };
// Share of the spread in y that goes with x, by rank
const ranks = a => { const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = []; for (let i = 0; i < o.length;) { let j = i; while (j < o.length && o[j][0] === o[i][0]) j++; for (let k = i; k < j; k++) r[o[k][1]] = (i + j - 1) / 2; i = j; } return r; };
const link2 = (x, y) => { const a = ranks(x), b = ranks(y), n = a.length, m = (n - 1) / 2; let p = 0, q = 0, s = 0; for (let i = 0; i < n; i++) { p += (a[i] - m) ** 2; q += (b[i] - m) ** 2; s += (a[i] - m) * (b[i] - m); } return p > 0 && q > 0 ? s * s / (p * q) : 0; };
// How water use was matched to readings, if it was. cal: { cov, err } while the match still holds
const known = cal => cal && ['total', 'reuse', 'mains'].includes(cal.cov) ? 'all' : cal && cal.cov === 'toilet' ? 'toilet' : null;
// Every input drawn for one case. In a whole-building match the total is held near the readings, but its split isn't
function draws(inp, D, r, cal) {
  const W = root.WRData, F = D._on || {}, k = known(cal), near = k ? Math.max(.05, Math.min(.5, cal.err || 0)) : 0, m = (k, u) => { const a = D['rng.' + k + '.lo'], b = D['rng.' + k + '.hi']; return tri(u, Math.min(a, b), Math.max(a, b)); }, u = {};
  for (const x of Object.keys(W.RNG)) { const v = r(); u[x] = k === 'all' && (x === 'use' || x === 'occ') ? x === 'use' ? tri(v, 1 - near, 1 + near) : 1 : m(x, v); }
  const old = inp.bd && inp.bd.on && inp.bd.ex === 'old' && inp.bd.wcage !== 'new' && !cal && !D._vf; u.flush = r(); u.flush = k === 'toilet' ? tri(u.flush, 1 - near, 1 + near) : m('flush', u.flush); const f2 = r(); if (old) u.fold = m('fold', f2); u.rain = m('rain', r()); for (const x of ['wash', 'dump', 'leak', 'early']) { const v = m('loss', r()); if (F[x]) u[x] = v; } if (!inp.src.rain) delete u.rain; if (!F.down) delete u.down;
  const types = W.usesOf(inp), P = types.reduce((a, t) => { const p = E.perPerson(D, t.type); a.t += p.toilet * t.occ; a.o += (p.all - p.toilet) * t.occ; return a; }, { t: 0, o: 0 }), fl = u.flush * (u.fold || 1), rest = k === 'all' && P.o > 0 ? Math.max(.1, (P.t + P.o - P.t * fl) / P.o) : 1, day = x => Math.max(1, x);
  const occ = k === 'toilet' ? 1 : u.occ, use = k === 'toilet' ? 1 : u.use; if (k === 'toilet') { delete u.occ; } if (k === 'all') delete u.occ;
  return { u, occ, d: { ...D, _use: use, _ot: rest * (k === 'toilet' ? u.use : 1), _fl: fl, _rc: u.rain ?? 1, _cap: u.cap, _om: u.om, _pass: u.pass, _down: u.down ?? 1, rateW: D.rateW * u.rate, rateS: D.rateS * u.rate, rateE: D.rateE * u.rate, ...(u.wash ? { 'loss.wash': Math.min(.5, D['loss.wash'] * u.wash) } : {}), ...(u.dump ? { 'loss.draw': day(D['loss.draw'] / u.dump), 'loss.dtt': day(D['loss.dtt'] / u.dump) } : {}), ...(u.leak ? { 'loss.leak': Math.min(.5, D['loss.leak'] * u.leak) } : {}), ...(u.early ? { 'loss.early': Math.min(.9, D['loss.early'] * u.early) } : {}) } };
}
function* range(inp, D, g, csv, want = 500, cal = null) {
  if (D._on && D._on.wide) return yield* rangeWide(inp, D, g, csv, want, cal);
  const nd = E.mmOf(csv) && E.mmOf(csv).length >= 365 ? E.mmOf(csv).length : 365, n = nd <= 1500 ? want : Math.max(60, Math.min(want, Math.round(want * 1500 / nd))), r = E.rng(31337), x = { reuse: [], npv: [], payback: [], cap: [], op: [] }; let pays = 0, ok = 0, both = 0, gain = 0; const why = {};
  const m = (k, u) => { const a = D['rng.' + k + '.lo'], b = D['rng.' + k + '.hi']; return tri(u, Math.min(a, b), Math.max(a, b)); };
  for (let i = 0; i < n; i++) {
    const u = Object.fromEntries(Object.keys(root.WRData.RNG).map(k => [k, m(k, r())])), d = { ...D, _use: u.use, _cap: u.cap, _om: u.om, _pass: u.pass, _down: u.down, rateW: D.rateW * u.rate, rateS: D.rateS * u.rate, rateE: D.rateE * u.rate }, q = E.run(crowd(inp, u.occ), d, g, csv), e = q.eco, good = q.verdict !== 'fail', p = e.payback != null && e.payback <= e.life;
    x.reuse.push(e.reuse); x.npv.push(e.npv); x.cap.push(e.capital); x.op.push(e.op); x.payback.push(e.payback ?? Infinity); if (!good) new Set(fails(q).map(f => f.code)).forEach(c => { why[c] = (why[c] || 0) + 1; }); if (p) pays++; if (good) ok++; if (p && good) both++; if (e.npv > 0) gain++; yield (i + 1) / n;
  }
  const o = { n, nd, pays: pays / n, ok: ok / n, both: both / n, gain: gain / n, why: Object.entries(why).sort((a, b) => b[1] - a[1]).map(([c, k]) => [c, k / n]) }; for (const k in x) o[k] = { lo: pctl(x[k], .1), mid: pctl(x[k], .5), hi: pctl(x[k], .9) }; return o;
}

const INW = { occ: 'Number of people', use: 'Water use per person', rate: 'Water, sewer and electricity rates', cap: 'Cost to build', om: 'Upkeep cost', pass: 'How well treatment works', down: 'Equipment downtime', flush: 'Toilet water per person', fold: 'Flush volume of the older toilets', rain: 'Rain captured', wash: 'Tap water used to clean filters', dump: 'How often tanks are emptied', leak: 'Leaks', early: 'Early tap water refills' };
// Low, likely and high. Likely is the main result. Low and high hold the middle 80% of cases
function* rangeWide(inp, D, g, csv, want, cal) {
  const nd = E.mmOf(csv) && E.mmOf(csv).length >= 365 ? E.mmOf(csv).length : 365, n = nd <= 1500 ? want : Math.max(60, Math.min(want, Math.round(want * 1500 / nd))), r = E.rng(31337), base = E.run(inp, D, g, csv), x = { reused: [], reuse: [], net: [], npv: [], payback: [], cap: [], op: [] }, X = {}; let pays = 0, ok = 0, both = 0, gain = 0, never = 0; const why = {};
  const put = (o, e) => { o.reused.push(e.reused); o.reuse.push(e.reuse); o.net.push(e.net); o.npv.push(e.npv); o.cap.push(e.capital); o.op.push(e.op); o.payback.push(e.payback ?? Infinity); };
  for (let i = 0; i < n; i++) {
    const { u, occ, d } = draws(inp, D, r, cal), q = E.run(crowd(inp, occ), d, g, csv), e = q.eco, good = q.verdict !== 'fail', p = e.payback != null && e.payback <= e.life; for (const k in u) (X[k] = X[k] || []).push(u[k]); put(x, e);
    if (!good) new Set(fails(q).map(f => f.code)).forEach(c => { why[c] = (why[c] || 0) + 1; }); if (e.payback == null) never++; if (p) pays++; if (good) ok++; if (p && good) both++; if (e.npv > 0) gain++; yield (i + 1) / n;
  }
  const b = {}; for (const k in x) b[k] = []; put(b, base.eco); const top = y => Object.keys(X).map(k => ({ k, l: INW[k], s: link2(X[k], y) })).filter(z => z.s > .01).sort((a, c) => c.s - a.s).slice(0, 3);
  const o = { wide: true, n, nd, never: never / n, pays: pays / n, ok: ok / n, both: both / n, gain: gain / n, cal: known(cal) ? cal.cov : null, top: { water: top(x.reused), money: top(x.net) }, why: Object.entries(why).sort((a, b) => b[1] - a[1]).map(([c, k]) => [c, k / n]) };
  for (const k in x) { const v = b[k][0]; o[k] = { lo: Math.min(pctl(x[k], .1), v), mid: v, hi: Math.max(pctl(x[k], .9), v) }; } return o;
}

// ---- stress test ----
function* stress(inp, D, g, csv) {
  const base = E.run(inp, D, g, csv), out = [], N = Object.fromEntries(g.nodes.map(n => [n.id, n])), total = 7; let done = 0;
  const sum = r => { let d = 0, u = 0, m = 0; for (const i in r.end) { d += r.end[i].dem; u += r.end[i].reuse; m += r.end[i].mains; } return { reuse: r.eco.reuse, met: d ? u / d : 0, mains: m }; };
  const add = (name, r, note) => out.push({ name, note, ok: r.verdict !== 'fail', why: fails(r).map(i => i.msg), ...sum(r) }), go = (d, i = inp, c = csv) => E.run(i, { ...D, ...d }, g, c);
  add('Normal conditions', base, ''); yield ++done / total;
  // The whole record is used here, even when one typical year is being simulated
  const all = csv && csv.full ? { mm: csv.full.mm, start: csv.full.start, ...(csv.full.hr ? { hr: csv.full.hr } : {}) } : csv, YS = []; if (all && all.start) { const t0 = Date.parse(all.start); for (let y = +all.start.slice(0, 4); ; y++) { const a = Math.round((Date.UTC(y, 0, 1) - t0) / 864e5), b = Math.round((Date.UTC(y + 1, 0, 1) - t0) / 864e5); if (b > all.mm.length) break; if (a >= 0) YS.push({ y, a, b, s: all.mm.slice(a, b).reduce((x, k) => x + k, 0) }); } } const dryY = YS.length > 1 ? YS.reduce((a, b) => b.s < a.s ? b : a) : null;
  if (!g.nodes.some(n => n.t === 'src' && n.k === 'rain') && !(inp.use && inp.use.irrigation)) out.push({ name: 'Driest year on record', skip: 'Rain doesn\'t affect this design.' });
  else if (dryY) add('Driest year on record', go({}, inp, { mm: all.mm.slice(dryY.a, dryY.b), start: dryY.y + '-01-01', ...(all.hr ? { hr: all.hr.slice(dryY.a, dryY.b) } : {}) }), `${dryY.y}, out of ${YS.length} full years, starting with near-empty tanks`); else out.push({ name: 'Driest year on record', skip: 'Needs several years of real rainfall. Look up the address, or upload a NOAA file on the Building screen.' });
  yield ++done / total;
  add('Full occupancy every day', go({ _full: 1 }), 'Everyone present, weekdays and weekends'); add('Half occupancy', go({}, crowd(inp, .5)), ''); yield ++done / total;
  // main unit: a bioreactor if there is one, otherwise the unit that treats the most
  const us = g.nodes.filter(n => E.isU(n.t)), vol = n => base.unit[n.id].f.reduce((a, b) => a + b, 0), main = us.filter(n => n.t === 'mbr').sort((a, b) => vol(b) - vol(a))[0] || us.sort((a, b) => vol(b) - vol(a))[0];
  if (main) {
    const f = base.unit[main.id].f; let best = -1, from = 0, s = 0; for (let d = 0; d < f.length; d++) { s += f[d]; if (d >= 7) s -= f[d - 7]; if (d >= 6 && s > best) { best = s; from = d - 6; } }
    const r = go({ _out: { id: main.id, from, len: 7 } }), w = [0, 1, 2, 3, 4, 5, 6].reduce((a, i) => { a.r += r.day[from + i].reuse; a.b += base.day[from + i].reuse; return a; }, { r: 0, b: 0 }); add(`${E.label(main)} down for 7 days`, r, `At the busiest week. Reuse that week falls ${w.b > 0 ? Math.round((1 - w.r / w.b) * 100) : 0}%`);
  } yield ++done / total;
  add('Equipment at the end of its maintenance cycle', go({ _worn: 1 }), 'Every unit fully worn, all year'); yield ++done / total;
  add('Coldest month, all year', D._on.temp ? go({ _cold: 1 }) : base, D._on.temp ? [['grey', 'black'].some(s => g.nodes.some(n => n.t === 'src' && n.k === s)) && `${D['temp.cold']}°C greywater`, g.nodes.some(n => n.t === 'src' && n.k === 'rain') && `${D['temp.rain']}°C rainwater`].filter(Boolean).join(', ') : 'Water temperature is turned off, so nothing changes'); yield ++done / total;
  add('Peak-day water use, every day', go({ _peak: 1 }), `${D['vary.peak']} times average use`); yield 1;
  // days of stored treated water behind the main unit
  let hold = null; if (main) { const seen = new Set(), tt = [], w = i => { if (seen.has(i)) return; seen.add(i); if (N[i].t === 'tt') tt.push(i); else g.edges.filter(e => e.a === i && e.p === 'main').forEach(e => w(e.b)); }; w(main.id); const use = tt.reduce((a, i) => a + base.tank[i].out.reduce((x, y) => x + y, 0), 0) / base.nd, have = tt.reduce((a, i) => a + base.tank[i].end.reduce((x, y) => x + y, 0), 0) / base.nd; if (use > 0) hold = have / use; }
  return { rows: out, hold, main: main && E.label(main) };
}

// ---- match a real building ----
const FIT = { occ: 'Occupants', use: 'Water use per person', runoff: 'Share of rain captured' }, USEK = ['flush', 'shower', 'basin', 'wash', 'kitchen'];
const crowd = (inp, f) => ({ ...inp, occ: inp.occ * f, ...(inp.more ? { more: inp.more.map(u => ({ ...u, occ: u.occ * f })) } : {}) });
const fitted = (inp, D, m) => { const d = { ...D }, i = crowd(inp, m.occ ?? 1); if (m.use != null) new Set(root.WRData.usesOf(inp).map(u => u.type)).forEach(t => USEK.forEach(k => { d[t + '.' + k] *= m.use; })); if (m.runoff != null) d.runoff = Math.min(1, d.runoff * m.runoff); return [i, d]; };
const miss = (R, meas, months) => { const s = E.monthly(R); let e = 0, t = 0; for (const k of ['reuse', 'mains']) for (const i of months) if (meas[k][i] != null) { e += Math.abs(s[i][k] - meas[k][i]); t += meas[k][i]; } return t > 0 ? e / t : null; };
function* fit(inp, D, g, csv, meas, months, vars) {
  const other = [...Array(12).keys()].filter(i => !months.includes(i)), ev = m => { const [i, d] = fitted(inp, D, m); return E.run(i, d, g, csv); }; let m = Object.fromEntries(vars.map(v => [v, 1])), R0 = ev(m), best = miss(R0, meas, months), done = 0; const before = { fit: best, test: miss(R0, meas, other) }, steps = [.25, .12, .06, .03, .015], total = steps.length * vars.length * 4; let bestR = R0;
  if (best == null) return { err: 'The months chosen for fitting have no measured water values.' };
  for (const st of steps) for (let rep = 0; rep < 2; rep++) for (const v of vars) for (const s of [-1, 1]) { const t = { ...m, [v]: Math.max(.3, Math.min(2, m[v] + s * st)) }, r = ev(t), e = miss(r, meas, months); if (e < best - 1e-6) { best = e; m = t; bestR = r; } yield Math.min(1, ++done / total); }
  return { m, months, before, after: { fit: best, test: miss(bestR, meas, other) } };
}
// ---- match a building's own bills or meter readings ----
// meas.cov says what the meter covers. Reused water and tap water refill need a working design, so they use fit() above. The rest only need the building.
const COVER = { total: 'Whole building', toilet: 'Toilets only', irrigation: 'Irrigation only', cooling: 'Cooling tower only', reuse: 'Reused water', mains: 'Tap water refill' };
const avg = a => a.reduce((x, y) => x + y, 0) / a.length, off = (M, sim, ms) => { const t = ms.reduce((a, i) => a + M[i], 0); return t > 0 ? ms.reduce((a, i) => a + Math.abs(sim[i] - M[i]), 0) / t : null; };
// Months far from the middle one. They're pointed out, never dropped
const unusual = M => { const v = M.filter(x => x != null).sort((a, b) => a - b), m = v.length ? v[Math.floor(v.length / 2)] : 0; return v.length < 4 || !(m > 0) ? [] : M.map((x, i) => x != null && (x > 3 * m || x < m / 3) ? i : -1).filter(i => i >= 0); };
function match(inp, D, csv, meas) {
  const W = root.WRData, cov = meas.cov, M = meas[cov] || [], ms = [...Array(12).keys()].filter(i => M[i] != null), inc = meas.inc || {}, notes = [], types = [...new Set(W.usesOf(inp).map(u => u.type))], bad = why => ({ why });
  if (ms.length < 3) return bad(ms.length ? `Only ${ms.length} month${ms.length > 1 ? 's have' : ' has'} a reading. At least 3 are needed.` : 'No readings have been entered.'); if (!(ms.reduce((a, i) => a + M[i], 0) > 0)) return bad('Every reading is zero.');
  if (D._ask) return bad('Answer the quick questions about who is in the building first.');
  if (D._need && D._need.length) return bad('Fill in the water use for the building type Other first.');
  const months = kc => E.useMonths(inp, { ...D, kc }, csv), U = months(D.kc), sum = (k, S = ms) => S.reduce((a, i) => a + U[i][k], 0), out = (cov === 'total' && inc.irrigation) || cov === 'irrigation';
  const NEED = { total: 'indoor', toilet: 'toilet', irrigation: 'irrigation', cooling: 'cooling' }[cov]; if (!(sum(NEED) > 0)) return bad({ indoor: 'OWRS estimates no indoor water use. Check the number of people.', toilet: 'OWRS estimates no toilet water use. Check the number of people.', irrigation: 'OWRS estimates no irrigation in these months. Check the irrigated area and the address.', cooling: 'OWRS estimates no cooling water in these months. Check the address.' }[NEED]);
  // Irrigation doesn't grow in step with plant demand, because rain covers part of it. So a set of levels is worked out once, then read between
  const STEP = .1, TOP = 30, can = cov === 'irrigation' || (out && ms.length >= 6 && sum('irrigation') > 0), T = can ? Array.from({ length: TOP + 1 }, (_, i) => months(D.kc * i * STEP).map(x => x.irrigation)) : null, irr = h => { if (!T) return U.map(x => out ? x.irrigation : 0); const p = Math.min(TOP, h / STEP), a = Math.floor(p), b = Math.min(TOP, a + 1); return T[a].map((v, i) => v + (T[b][i] - v) * (p - a)); };
  const oth = cov === 'total' && inc.other, cool = i => (cov === 'total' && inc.cooling ? U[i].cooling : 0) + (oth && inc.otherV > 0 ? inc.otherV * [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][i] : 0);
  const solve = S => {
    if (cov === 'toilet' || cov === 'cooling') { const f = S.reduce((a, i) => a + M[i], 0) / sum(NEED, S); return { f, sim: U.map(x => x[NEED] * f) }; }
    if (cov === 'irrigation') { let best = null; for (let h = 0; h <= 3.001; h += .02) { const I = irr(h), e = Math.abs(S.reduce((a, i) => a + I[i] - M[i], 0)); if (!best || e < best.e) best = { e, h, sim: I }; } return best; }
    let best = null; for (let h = can ? 0 : 1; h <= (can ? 3.001 : 1); h += .02) { const I = irr(h), rest = S.map(i => M[i] - I[i] - cool(i)), n = S.reduce((a, i) => a + U[i].indoor ** 2, 0), f = S.reduce((a, i, j) => a + rest[j] * U[i].indoor, 0) / n, e = S.reduce((a, i, j) => a + (rest[j] - f * U[i].indoor) ** 2, 0); if (f > 0 && (!best || e < best.e - 1e-9)) best = { e, h, f, sim: U.map((x, i) => x.indoor * f + I[i] + cool(i)) }; }
    return best;
  };
  const z = solve(ms); let spare = 0; if (z && oth && !(inc.otherV > 0) && z.f > 1) { /* nothing says how much the other uses take, so people keep their usual use and the rest is put down to them */ const I = irr(z.h); spare = ms.reduce((a, i) => a + Math.max(0, M[i] - I[i] - cool(i) - U[i].indoor), 0) / ms.length; z.f = 1; z.sim = U.map((x, i) => x.indoor + I[i] + cool(i) + spare); }
  if (!z) return bad(inc.cooling ? 'After taking out the cooling tower and irrigation, nothing is left for indoor use. Check whether the bill really covers them, or enter the cooling water use under Water use per person.' : 'After taking out irrigation, nothing is left for indoor use. Check whether the bill really covers irrigation, and the irrigated area.');
  const { f, h } = z, k = f != null ? f : h; if (f != null && (f < .1 || f > 10)) return bad(`These readings are ${f > 1 ? sigf(f) + ' times higher' : sigf(1 / f) + ' times lower'} than this building could be expected to use. Check the unit, the number of people and what the meter covers.`); if (cov === 'irrigation' && h > 2.97) return bad('These readings are more than three times what the irrigated area should need. Check the unit, the area and what the meter covers.'); if (cov === 'irrigation' && !(h > 0)) return bad('These readings are too low to match. Check the unit and what the meter covers.');
  if (f != null && (f > 2 || f < .5)) notes.push(`Water use changes a lot (× ${f.toFixed(2)}). Check the number of people and the unit before you use this.`);
  if (oth) notes.push(inc.otherV > 0 ? 'The other uses you entered are taken out first.' : spare > 0 ? `About ${Math.round(spare * 264.172 / 30.4).toLocaleString('en-US')} gal/day is more than the people here should use, so it's put down to the other uses on the meter. Water use per person isn't raised. Enter how much they use for a better match.` : 'The other uses on the meter didn\'t need any water to explain these readings.'); if (cov === 'total') notes.push('A whole-building bill doesn\'t show how much goes to toilets. OWRS changes every indoor use by the same share, so the split between them is still an estimate.'); if (cov === 'total' && inc.irrigation) notes.push(can ? h < .02 ? 'The readings show no summer rise, so irrigation falls to zero.' : h > 2.97 ? 'Irrigation reached the highest level tried. Check the irrigated area.' : '' : 'Fewer than 6 months, so the irrigation estimate is left as it was.'); if (cov === 'total' && inc.cooling) notes.push('Cooling tower water is taken out as OWRS estimates it. A separate meter would be better.');
  if (ms.length < 12) notes.push(`${12 - ms.length} month${ms.length < 11 ? 's have' : ' has'} no reading. The rest were used.`); const odd = unusual(M); if (odd.length && cov !== 'irrigation' && cov !== 'cooling') notes.push(`${odd.length > 1 ? odd.length + ' readings are' : '1 reading is'} far from the others. Check ${odd.length > 1 ? 'them' : 'it'}, or clear ${odd.length > 1 ? 'them' : 'it'} and match again.`);
  const set = {}, r4 = x => +x.toPrecision(5); if (cov === 'total') { types.forEach(t => USEK.forEach(k => { set[t + '.' + k] = r4(D[t + '.' + k] * f); })); if (can) set.kc = r4(D.kc * h); } if (cov === 'toilet') types.forEach(t => { set[t + '.flush'] = r4(D[t + '.flush'] * f); }); if (cov === 'irrigation') set.kc = r4(D.kc * h); if (cov === 'cooling') { const T = E.tower(inp, D), old = T.how === 'old' && D._on && D._on.cool, days = E.building({ ...inp, use: { ...inp.use, cooling: true } }, D, csv).days; if (old) set['cool.ev'] = r4(D['cool.ev'] * f); else set.coolpk = r4((T.max != null ? T.max : Math.max(...days.map(b => b.dem.cooling))) * f); }
  const base = U.map((x, i) => cov === 'total' ? x.indoor + (out ? x.irrigation : 0) + cool(i) : x[NEED]);
  // Each month predicted from the others, which is a fairer test than the match itself
  let loo = null; if (ms.length >= 4) { let e = 0; for (const i of ms) { const y = solve(ms.filter(x => x !== i)); if (!y) { e = null; break; } e += Math.abs(y.sim[i] - M[i]); } if (e != null) loo = e / ms.reduce((a, i) => a + M[i], 0); }
  // A match this loose, or looser than the starting estimate, isn't offered
  const e0 = off(M, base, ms), e1 = off(M, z.sim, ms), poor = e1 > .5 || e1 > e0 + .02;
  return { poor, cov, months: ms, f, h: can ? h : null, set, before: base, after: z.sim, err0: e0, err: e1, loo, odd, notes: notes.filter(Boolean) };
}
const sigf = x => +x.toPrecision(2);
root.WROpt = { mixes, COVER, match, unusual, methods, compare, brief, range, stress, fit, fitted, FIT, USEK, tri, size, sens, all: s => { let r; do r = s.next(); while (!r.done); return r.value; } };
})(typeof window === 'undefined' ? globalThis : window);
