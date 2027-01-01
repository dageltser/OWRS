/* DEFAULT DATA. Every value the simulator assumes lives here: [key, group, label, unit kind, value, source, status].
   status: reg = reuse criterion or water use limit, src = published source, der = derived from a source, ph = placeholder (rough estimate).
   Internal units are metric. The interface converts them. */
(function (root) {
if (typeof require !== 'undefined' && !root.WRRules) { require('./rules.js'); require('./prices.js'); }
const RL = root.WRRules, STD = RL.STD, PR = root.WRPrices;
const SRC = {
  epa: 'EPA dataset 10.23719/1517636, influent values',
  reu: 'Residential End Uses of Water v2 (2016), as summarised on Wikipedia',
  bench: 'EPA conservation planning benchmarks, Appendix B',
  ohio: 'Ohio State University Extension, AEX-420',
  es: 'watercalculator.org, ENERGY STAR washer',
  nsf: 'NSF/ANSI 350, Class C (multi-family and commercial)',
  ucla: 'Yu et al. (2013), Water Environment Research 85',
  ph: 'Placeholder: rough estimate, replace with project data'
};
const R = [];
const add = (k, g, l, u, v, s, st) => R.push({ k, g, l, u, v, s, st });

// Rainfall capture and climate
add('runoff', 'Rain capture', 'Runoff coefficient (share of rain captured)', 'frac', 0.85, SRC.ph, 'ph');
add('firstflush', 'Rain capture', 'First flush discarded each wet day', 'mm', 0.5, SRC.ph, 'ph');
// Fixtures by building type
const fx = {
  multifamily: [[5, 'Mid-range of 4-6. ' + SRC.bench, 'src'], [0.67, 'Derived: 12.4 showers a week for 2.65 people. ' + SRC.reu, 'der'], [1.5, 'Within range 0.5-3. ' + SRC.bench, 'src'], [0.35, 'Mid-range of 0.2-0.5. ' + SRC.bench, 'src'], [2, 'Within range 0.5-5. ' + SRC.bench, 'src'], [1, SRC.ph, 'ph'], [1, SRC.ph, 'ph']],
  office: [[3, SRC.ph, 'ph'], [0.03, SRC.ph, 'ph'], [0.5, SRC.ph, 'ph'], [0, SRC.ph, 'ph'], [0.3, SRC.ph, 'ph'], [1, SRC.ph, 'ph'], [0.1, SRC.ph, 'ph']],
  hotel: [[5, SRC.ph, 'ph'], [1, SRC.ph, 'ph'], [1.5, SRC.ph, 'ph'], [0.5, SRC.ph, 'ph'], [1.5, SRC.ph, 'ph'], [0.65, SRC.ph, 'ph'], [0.8, SRC.ph, 'ph']]
};
const fl = [['flush', 'Toilet flushes per person per day', 'n'], ['shower', 'Showers per person per day', 'n'], ['basin', 'Bathroom tap minutes per person per day', 'n'], ['wash', 'Laundry loads per person per day', 'n'], ['kitchen', 'Kitchen tap minutes per person per day', 'n'], ['wkday', 'Weekday occupancy (share present)', 'frac'], ['wkend', 'Weekend occupancy (share present)', 'frac']];
for (const t in fx) fx[t].forEach((f, i) => add(t + '.' + fl[i][0], 'Water use: ' + t, fl[i][1], fl[i][2], f[0], f[1], f[2]));
// A building type OWRS has no typical figures for. Every value must be entered, so the zeros here are never used on their own
const NEED = 'Needed: OWRS has no typical figure for this kind of building. Enter your own', OTHER = [['flush', 'Toilet flushes per person per day', 'n'], ['shower', 'Showers per person per day', 'n'], ['basin', 'Bathroom sink water per person per day', 'L'], ['wash', 'Laundry loads per person per day', 'n'], ['kitchen', 'Kitchen sink water per person per day', 'L'], ['days', 'Days open each week, starting Monday', 'n'], ['open', 'Opening hour (0 to 23)', 'n'], ['close', 'Closing hour (1 to 24)', 'n']];
for (const [k, l, u] of OTHER) add('other.' + k, 'Water use: other', l, u, 0, NEED, 'ph');
// A blank building: up to seven groups of people. Their values are worked out from the answers for each group (see fill below), so the zeros here are never used
const GT = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7'], isG = t => GT.includes(t);
for (const t of GT) for (const [k, l, u] of fl) add(t + '.' + k, 'Water use: group ' + t[1], l, u, k.startsWith('wk') ? 1 : 0, 'Filled in from the quick questions', 'der');
add('v.flush', 'Fixture volumes', 'Toilet flush volume', 'L', 6.06, SRC.ohio + ' (1.6 gal)', 'src');
add('v.shower', 'Fixture volumes', 'Shower volume', 'L', 59.8, SRC.reu + ' (15.8 gal)', 'src');
add('v.wash', 'Fixture volumes', 'Laundry load volume', 'L', 49.2, SRC.es + ' (13 gal)', 'src');
add('v.tap', 'Fixture volumes', 'Bathroom tap flow per minute, homes and hotels', 'L', 7.57, SRC.bench + ' (2.0 gal/min, low end)', 'src');
add('v.tapo', 'Fixture volumes', 'Bathroom tap flow per minute, offices', 'L', 1.89, 'US Department of Energy, FEMP: 0.5 gal/min is the limit for public restroom taps', 'src');
add('v.ktap', 'Fixture volumes', 'Kitchen tap flow per minute', 'L', 7.57, SRC.bench + ' (2.0 gal/min, low end)', 'src');
add('kc', 'Outdoor and cooling', 'Landscape water need (share of reference evapotranspiration)', 'frac', 0.6, SRC.ph, 'ph');
add('irreff', 'Outdoor and cooling', 'Irrigation efficiency', 'frac', 0.8, SRC.ph, 'ph');
add('coolpk', 'Outdoor and cooling', 'Cooling tower water, hottest month (0 = work it out from the tons)', 'flow', 0, 'Typed in, or worked out from the tower size', 'ph');
const BAC = 'Baltimore Aircoil formulas sheet: evaporation is about 3 gal/min for every 100 tons of cooling, which is 1.8 gal for each ton for an hour (read December 2026)';
add('cool.tons', 'Outdoor and cooling', 'Cooling tower size, tons (0 = estimate from floor area)', 'n', 0, 'Typed in, or estimated from floor area', 'ph');
add('cool.hrs', 'Outdoor and cooling', 'Hours a year at full load (0 = estimate from the nearest city)', 'n', 0, 'Typed in, or estimated from the nearest city', 'ph');
add('cool.sf', 'Outdoor and cooling', 'Floor area for each ton of cooling, ft² (used when tons aren\'t entered)', 'n', 400, 'Usual rule of thumb for offices, quoted in ASHRAE Journal, January 2012. Consulting-Specifying Engineer gives 250 to 450. Estimate only: use the tower\'s real size', 'der');
add('cool.evt', 'Outdoor and cooling', 'Water evaporated, gallons for each ton for an hour', 'n', 1.8, BAC, 'src');
// Hydraulics and margins
add('pf', 'Simulation settings', 'Peaking factor (peak hour vs average, where no raw tank evens out flow)', 'n', 2.5, SRC.ph, 'ph');
add('runh', 'Simulation settings', 'Hours per day that tank-fed treatment runs', 'n', 20, SRC.ph, 'ph');
add('ts.start', 'Hourly balance', 'Hour of the day treatment starts (0 to 23)', 'n', 6, SRC.ph, 'ph');
add('ts.rainh', 'Hourly balance', 'Hours a day of rain is spread over, when no hourly record is uploaded', 'n', 10, SRC.ph, 'ph');
add('ts.rain0', 'Hourly balance', 'Hour of the day that spread rain starts (0 to 23)', 'n', 6, SRC.ph, 'ph');
add('hold.raw', 'Simulation settings', 'Longest time to hold untreated greywater or blackwater, days', 'n', 1, 'Placeholder: common practice for untreated greywater', 'ph');
add('hold.tt', 'Simulation settings', 'Longest time to hold treated water, days', 'n', 5, 'Placeholder: rule of thumb. Chlorine fades and germs can regrow in stored water', 'ph');
add('hold.t', 'Simulation settings', 'Stored water temperature above which germs grow well (°C)', 'n', 25, 'CDC: Legionella grows best from 25 to 45°C (77 to 113°F). Good practice, not a limit', 'src');
add('capmargin', 'Simulation settings', 'Allowed share of days over capacity (up to 3%)', 'pct', 0, 'Project choice: zero by default', 'ph');
add('pumpE', 'Simulation settings', 'Energy to pump treated water to end uses', 'epv', 0.3, SRC.ph, 'ph');
// Economics
add('rateW', 'Economics', 'Water rate', 'rate', 4.0, SRC.ph, 'ph');
add('rateS', 'Economics', 'Sewer rate', 'rate', 4.5, SRC.ph, 'ph');
add('rateE', 'Economics', 'Electricity rate per kWh', 'usd2', 0.25, SRC.ph, 'ph');
add('disc', 'Economics', 'Discount rate, above inflation', 'pct', 4, SRC.ph, 'ph');
add('life', 'Economics', 'Project life in years', 'n', 25, SRC.ph, 'ph');
add('incent', 'Economics', 'Incentives and rebates', 'usd', 0, SRC.ph, 'ph');
add('plumb', 'Economics', 'Dual plumbing, controls and installation', 'usd', 60000, SRC.ph, 'ph');
add('oper', 'Economics', 'Your own yearly total for operator, testing and permits (0 = build it up)', 'usd', 15000, SRC.ph, 'ph');
for (const [k, l] of [['design', 'Design, engineering and permits, share of system cost'], ['comm', 'Commissioning, share of system cost'], ['cont', 'Contingency, share of everything above']]) add('fee.' + k, 'Economics', l, 'fpct', ...PR.fees[k]);
add('up.lab', 'Economics', 'Laboratory tests a year, greywater or blackwater', 'usd', ...PR.run.lab.slice(0, 3)); add('up.labr', 'Economics', 'Laboratory tests a year, rainwater only', 'usd', ...PR.run.labr.slice(0, 3)); add('up.permit', 'Economics', 'Permit and reporting fees a year', 'usd', ...PR.run.permit); add('up.cl', 'Economics', 'Chlorine, $ per kg', 'usd2', ...PR.run.chlorine);
add('tank.life', 'Economics', 'Tank lifespan in years', 'n', 30, SRC.ph, 'ph');
// Source water quality added by use: bod tss turb tn tds
const P = ['bod', 'tss', 'turb', 'tn', 'tds'], PL = { bod: 'BOD (organic matter)', tss: 'Suspended solids', turb: 'Turbidity (cloudiness)', tn: 'Nitrogen', tds: 'Dissolved salts (TDS)' }, PU = { bod: 'mgl', tss: 'mgl', turb: 'ntu', tn: 'mgl', tds: 'mgl' };
const q = {
  rain: [[5, 'ph'], [20, 'ph'], [10, 'ph'], [2, 'ph'], [20, 'ph']],
  grey: [[190, 'src', SRC.epa], [94, 'src', SRC.epa], [60, 'src', 'Within range 28-96 NTU. ' + SRC.ucla], [9, 'src', SRC.epa + ' (TKN + nitrate)'], [200, 'ph']],
  black: [[315, 'der', 'Derived: mixed wastewater minus greywater share. ' + SRC.epa], [410, 'der', 'Derived: mixed wastewater minus greywater share. ' + SRC.epa], [200, 'ph'], [75, 'der', 'Derived: mixed wastewater minus greywater share. ' + SRC.epa], [350, 'ph']]
};
const SN = { rain: 'Rainwater', grey: 'Greywater', black: 'Blackwater' };
for (const s in q) q[s].forEach((v, i) => add('q.' + s + '.' + P[i], 'Starting quality: ' + SN[s].toLowerCase(), PL[P[i]], PU[P[i]], v[0], v[2] || SRC.ph, v[1]));
add('q.mains.tds', 'Starting quality: mains', 'Dissolved salts in mains water', 'mgl', 250, SRC.ph, 'ph');
// Quality limits: NSF/ANSI 350 Class C. EPA's 2012 guidelines give the same averages for BOD and turbidity
[['bod', 10, 25], ['tss', 10, 30], ['turb', 2, 5]].forEach(([p, a, m]) => {
  add('lim.' + p + '.avg', 'Water quality criteria', PL[p] + ', average', PU[p], a, SRC.nsf + (p === 'tss' ? '' : '. EPA 2012 Guidelines for Water Reuse: ' + (p === 'bod' ? '10 mg/L' : '2 NTU average, 5 NTU at any time')), 'src');
  add('lim.' + p + '.max', 'Water quality criteria', PL[p] + ', any day', PU[p], m, SRC.nsf + (p === 'tss' ? '' : '. EPA 2012 Guidelines for Water Reuse: ' + (p === 'bod' ? '10 mg/L' : '2 NTU average, 5 NTU at any time')), 'src');
});
add('lim.tds', 'Water quality criteria', 'Salt warning level (TDS)', 'mgl', 1000, 'Placeholder. For irrigation, FAO gives 450 mg/L as free of limits and over 2,000 mg/L as severe', 'ph');
// Germ removal targets: the default set. A project can choose another published set (see local below)
const BUG = ['virus', 'Giardia', 'Cryptosporidium', 'bacteria'];
const lrtRow = (T, s, io, i) => ({ v: T[s][io][i], s: `${T.src}, ${T.tab}` + (T[s][io][i] ? '' : ' (no target set)'), st: 'reg' });
for (const s of ['black', 'grey', 'rain']) for (const io of ['in', 'out']) BUG.forEach((b, i) => { const x = lrtRow(STD.targets[STD.def], s, io, i); add('lrt.' + s + '.' + io + '.' + i, 'Germ removal targets', `${SN[s]}, ${io === 'in' ? 'indoor' : 'outdoor'} use: ${b}`, 'log', x.v, x.s, 'reg'); });

// Treatment units. rem: bod,tss,turb,tn,tds removal; lr: virus, giardia, crypto, bacteria log credits
const U = {
  screen: { n: 'Screen', d: 'Catches leaves, hair and lint', cap: 40, rem: [.05, .15, .05, 0, 0], lr: [0, 0, 0, 0], rec: .99, kwh: .02, loss: 5, mnt: 1 },
  media: { n: 'Media filter', d: 'Sand or similar bed that strains out solids', cap: 20, rem: [.3, .7, .85, .1, 0], lr: [0, 0, 0, 0], rec: .96, kwh: .1, loss: 5, mnt: 3 },
  mem: { n: 'Membrane filter', d: 'Very fine filter. Prepares water for UV and removes protozoa', cap: 20, rem: [.5, .97, .995, .1, 0], lr: STD.credits.mem, rec: .92, kwh: .4, loss: 5, mnt: 3 },
  mbr: { n: 'Membrane bioreactor', d: 'Bacteria digest organics, then a fine membrane filters the water', cap: 20, rem: [.98, .99, .997, .7, 0], lr: STD.credits.mbr, rec: .95, kwh: 1.8, loss: 5, mnt: 3 },
  uv: { n: 'UV disinfection', d: 'Ultraviolet light inactivates germs', cap: 20, rem: [0, 0, 0, 0, 0], lr: STD.credits.uv[1][1], rec: 1, kwh: .08, loss: 0, mnt: 12 },
  cl: { n: 'Chlorination', d: 'Chlorine kills viruses and protects stored water', cap: 20, rem: [0, 0, 0, 0, 0], lr: STD.credits.cl[1][1], rec: 1, kwh: .02, loss: 0, mnt: 1 },
  // Other options. Their germ removal depends on testing, so units without a credit above count as zero until you enter one that's been approved.
  vortex: { n: 'Rain vortex filter', d: 'Spins leaves and grit out of roof water before the tank. Sized by roof area', cap: 1000, rem: [.1, .3, .1, 0, 0], lr: [0, 0, 0, 0], rec: .95, kwh: 0, loss: 0, mnt: 3 },
  cart: { n: 'Cartridge filter', d: 'Replaceable fine filter', cap: 20, rem: [.05, .5, .4, 0, 0], lr: [0, 0, 0, 0], rec: 1, kwh: .02, loss: 10, mnt: 3 },
  gac: { n: 'Activated carbon', d: 'Removes odour, colour and chlorine', cap: 20, rem: [.5, .3, .3, .05, 0], lr: [0, 0, 0, 0], rec: .98, kwh: .05, loss: 5, mnt: 6 },
  uf: { n: 'Ultrafiltration', d: 'Very fine membrane that removes solids and bacteria', cap: 20, rem: [.5, .98, .995, .1, 0], lr: STD.credits.uf, rec: .92, kwh: .4, loss: 5, mnt: 3 },
  ro: { n: 'Reverse osmosis', d: 'Removes dissolved salts, leaving a salty reject stream', cap: 20, rem: [.95, .99, .99, .85, .97], lr: [0, 0, 0, 0], rec: .75, kwh: 1.5, loss: 5, mnt: 3 },
  mbbr: { n: 'Moving-bed bioreactor', d: 'Bacteria grow on floating plastic pieces. Needs a filter after it', cap: 20, rem: [.9, .3, .2, .5, 0], lr: [0, 0, 0, 0], rec: .98, kwh: 1, loss: 5, mnt: 6 },
  ffb: { n: 'Fixed-film bioreactor', d: 'Bacteria grow on fixed surfaces. Needs a filter after it', cap: 20, rem: [.85, .4, .3, .3, 0], lr: [0, 0, 0, 0], rec: .98, kwh: .5, loss: 5, mnt: 6 },
  biof: { n: 'Biofilter', d: 'Water trickles through a bed of natural or textile material', cap: 10, rem: [.9, .85, .8, .3, 0], lr: [0, 0, 0, 0], rec: .97, kwh: .2, loss: 5, mnt: 12 },
  wet: { n: 'Constructed wetland', d: 'Planted gravel bed outdoors. Slows down in cold weather', cap: 10, rem: [.85, .85, .8, .4, 0], lr: [0, 0, 0, 0], rec: .85, kwh: .1, loss: 0, mnt: 12 },
  oz: { n: 'Ozone', d: 'Strong oxidant that kills germs and removes colour', cap: 20, rem: [.1, 0, .2, 0, 0], lr: [0, 0, 0, 0], rec: 1, kwh: .3, loss: 0, mnt: 6 },
  pack: { n: 'Packaged system', d: 'A complete factory-built treatment system in one block', cap: 5, rem: [.98, .99, .997, .7, 0], lr: [0, 0, 0, 0], rec: .95, kwh: 1.8, loss: 0, mnt: 6 }
};
for (const t in U) { const [c0, c1, om, life] = PR.units[t]; Object.assign(U[t], { c0, c1, om, life }); }
// What studies and other regulators report. Shown for information, never counted toward the targets.
const LRS = 'Arden et al. (2024), Water Research X 23, Table 1 (EPA unit process database)';
const STUDY = { uf: ['virus 0.3 to 5.8 log', 'protozoa 4 log'], ro: ['virus 2.4 to 3.9 log', 'virus and protozoa 2 to 4 log'], oz: ['virus 0.2 to 5.6 log', 'virus 1 to 4 log, protozoa 0.25 to 3 log'], mbr: ['virus 1.1 to 8.7 log, protozoa 1.4 to 6 log', 'virus 1 to 1.5 log, protozoa 2 to 2.5 log'], uv: ['virus −0.4 to 5.8 log, protozoa 0.1 to 3.4 log', 'virus and protozoa 0.5 to 6 log'], cl: ['virus −0.4 to 6.5 log', 'virus 1 to 4 log, protozoa 0 to 3 log'] };
const BIO = ['mbr', 'mbbr', 'ffb', 'biof', 'wet'];
const lrSrc = Object.fromEntries(Object.entries(STD.creditSrc).map(([t, x]) => [t, [x, 'src']]));
for (const t in U) {
  const u = U[t], g = 'Unit: ' + u.n;
  add(t + '.cap', g, 'Daily capacity', 'flow', u.cap, SRC.ph, 'ph');
  u.rem.forEach((v, i) => add(t + '.rem.' + i, g, 'Removes ' + PL[P[i]], 'fpct', v, SRC.ph, 'ph'));
  u.lr.forEach((v, i) => add(t + '.lr.' + i, g, 'Log credit: ' + BUG[i], 'log', v, lrSrc[t] ? lrSrc[t][0] : 'No credit assumed', lrSrc[t] ? 'src' : 'ph'));
  add(t + '.rec', g, 'Water recovery', 'fpct', u.rec, SRC.ph, 'ph');
  add(t + '.kwh', g, 'Energy per volume treated', 'epv', u.kwh, SRC.ph, 'ph');
  add(t + '.loss', g, 'Extra contaminant pass-through per month since maintenance', 'pct', u.loss, SRC.ph, 'ph');
  add(t + '.mnt', g, 'Months between maintenance', 'n', u.mnt, SRC.ph, 'ph');
  add(t + '.c0', g, 'Purchase cost, fixed part', 'usd', u.c0, SRC.ph, 'ph');
  add(t + '.c1', g, 'Purchase cost per unit of daily capacity', 'cpv', u.c1, SRC.ph, 'ph');
  add(t + '.om', g, 'Annual upkeep', 'usd', u.om, SRC.ph, 'ph');
  add(t + '.life', g, 'Lifespan in years', 'n', u.life, SRC.ph, 'ph');
}
const MOUT = 'Hydranautics HYDRAcap 40 data sheet: below 0.1 NTU, tested with up to 50 NTU going in (read December 2026)', MIN = 'Hydranautics HYDRAcap 40 data sheet: at most 100 NTU going in (read December 2026)';
for (const t of ['mem', 'uf']) { add(t + '.out', 'Unit: ' + U[t].n, 'Cloudiness of the water coming out', 'ntu', .1, MOUT, 'src'); add(t + '.in', 'Unit: ' + U[t].n, 'Highest cloudiness allowed going in', 'ntu', 100, MIN, 'src'); }
add('ro.in', 'Unit: ' + U.ro.n, 'Highest cloudiness allowed going in', 'ntu', 1, 'Hydranautics ESPA and ESNA data sheets: at most 1.0 NTU going in, a silt density index of 5 or less, and less than 0.1 mg/L of chlorine (read December 2026)', 'src');
add('tank.c0', 'Unit: Tank', 'Purchase cost, fixed part', 'usd', PR.tank[0], SRC.ph, 'ph');
add('tank.c1', 'Unit: Tank', 'Purchase cost per unit of volume', 'cpv', PR.tank[1], SRC.ph, 'ph');
add('tank.om', 'Unit: Tank', 'Annual upkeep', 'usd', PR.tank[2], SRC.ph, 'ph');
add('tank.min', 'Unit: Tank', 'Minimum level kept', 'fpct', .05, SRC.ph, 'ph');

// UV doses and chlorine CT values to choose from, with the germ removal each earns
const PRESET = { uv: STD.credits.uv, cl: STD.credits.cl };
// ---- Realistic mode. Each row names the feature that uses it. ----
const FEAT = {
  down: ['Equipment downtime', 'Units stop for maintenance and breakdowns'], vary: ['Daily variation in water use', 'Some days use more water than others'],
  esc: ['Rising rates', 'Water, sewer, electricity and upkeep prices change over time'], scale: ['Economies of scale', 'Bigger equipment costs less per gallon'],
  floor: ['Lowest achievable quality', 'Each unit has a limit on how clean it can get the water'], temp: ['Water temperature', 'Biological treatment slows in cold water'],
  disinf: ['Daily disinfection checks', 'UV and chlorine credits are checked each day, and off-target water goes to the sewer'], pump: ['Pumping energy from height and pressure', 'Replaces the flat pumping figure'],
  sludge: ['Sludge disposal', 'Solids left over from treatment cost money to remove'], cool: ['Cooling tower salt limits', 'Salty water means more makeup water'], space: ['Floor space', 'Checks that the system fits'],
  eq: ['Treatment equations', 'Removal depends on flow and temperature, and ammonia uses up chlorine. Off uses fixed percentages'],
  wash: ['Filter cleaning with tap water', 'Tap water used to rinse and clean filters. Cleaning with the system\'s own water is already counted as water recovery'],
  dump: ['Regular tank dumping', 'Tanks are emptied to the sewer on a schedule to keep the water fresh'],
  leak: ['Leaks', 'Some treated water is lost to dripping fixtures and running toilets'],
  early: ['Tap water refills too early', 'Tap water keeps the treated tank partly full, which takes up room for reused water'],
  wide: ['Toilet use, rain and losses in the likely range', 'Varies them on their own, so the range is wider']
};
// The losses that can be switched on and off by themselves. Downtime is the fifth, and has been counted for longer
const LOSS = ['down', 'wash', 'dump', 'leak', 'early'];
// Added after projects already existed, so it's off unless a project turns it on
const LATER = ['eq', 'wash', 'dump', 'leak', 'early', 'wide'], featOn = (f, k) => LATER.includes(k) ? f[k] === true : f[k] !== false;
const zadd = (f, ...a) => { add(...a); R[R.length - 1].f = f; }, G = 'Realistic mode: ';
const TU = 'TU Delft OpenCourseWare, bacterial growth example (theta 1.07)', BF = 'Derived from Bluefield Research (2026): bills rose 207% and general prices 93% over 2000-2025, or about 1.8% a year above inflation';
const DT = { screen: [2, .5, 1], media: [3, .5, 2], mem: [4, 1, 3], mbr: [6, 1, 5], uv: [2, .5, 2], cl: [2, 1, 1], vortex: [1, 0, 1], cart: [2, .5, 1], gac: [2, .5, 2], uf: [4, 1, 3], ro: [6, 1, 4], mbbr: [4, .5, 4], ffb: [4, .5, 4], biof: [2, .3, 4], wet: [3, .2, 7], oz: [3, 1, 4], pack: [5, 1, 4] };
for (const t in DT) { const g = G + 'downtime'; zadd('down', t + '.pm', g, U[t].n + ': planned maintenance days a year', 'n', DT[t][0], SRC.ph, 'ph'); zadd('down', t + '.bf', g, U[t].n + ': breakdowns a year', 'n', DT[t][1], SRC.ph, 'ph'); zadd('down', t + '.mttr', g, U[t].n + ': days to repair', 'n', DT[t][2], SRC.ph, 'ph'); }
zadd('vary', 'vary.cv', G + 'daily water use', 'Typical day-to-day variation', 'pct', 15, SRC.ph, 'ph');
zadd('vary', 'vary.peak', G + 'daily water use', 'Peak day, as a multiple of the average', 'n', 1.5, SRC.ph, 'ph');
[['W', 'Water rate', 1.8, BF, 'der'], ['S', 'Sewer rate', 1.8, BF, 'der'], ['E', 'Electricity rate', 0, SRC.ph, 'ph'], ['O', 'Upkeep', 0, SRC.ph, 'ph']].forEach(([k, l, v, s, st]) => zadd('esc', 'inc.' + k, G + 'money', l + ': increase a year above inflation', 'pct', v, s, st));
zadd('scale', 'scale.exp', G + 'money', 'Cost exponent (1 = no economies of scale)', 'n', .6, 'Placeholder: the common six-tenths rule of thumb', 'ph');
const FL = { screen: [0, 0, 0, 0], media: [2, 3, .5, 0], mem: [2, 1, .1, 0], mbr: [3, 1, .2, 5], uv: [0, 0, 0, 0], cl: [0, 0, 0, 0] };
Object.assign(FL, { uf: [2, 1, .1, 0], ro: [1, .5, .1, 1], pack: [3, 1, .2, 5], gac: [2, 2, .5, 0], cart: [2, 2, .5, 0], mbbr: [8, 15, 5, 3], ffb: [8, 12, 4, 5], biof: [5, 5, 2, 5], wet: [5, 5, 2, 5] });
for (const t in FL) if (!['screen', 'uv', 'cl'].includes(t)) FL[t].forEach((v, i) => zadd('floor', t + '.floor.' + i, G + 'treatment', `${U[t].n}: lowest achievable ${PL[P[i]].toLowerCase()}`, PU[P[i]], v, SRC.ph, 'ph'));
zadd('temp', 'theta', G + 'treatment', 'Temperature factor for biological treatment (theta)', 'n', 1.07, TU, 'src');
zadd('temp', 'temp.rain', G + 'treatment', 'Rainwater temperature in the coldest month (°C)', 'n', 16.5, 'No climate data yet, so the greywater figure is used', 'ph'); zadd('temp', 'temp.rainh', G + 'treatment', 'Rainwater temperature in the warmest month (°C)', 'n', 28.2, 'No climate data yet, so the greywater figure is used', 'ph');
zadd('temp', 'temp.cold', G + 'treatment', 'Greywater and blackwater temperature in the coldest month (°C)', 'n', 18, SRC.ph, 'ph');
zadd('temp', 'temp.hot', G + 'treatment', 'Greywater and blackwater temperature in the warmest month (°C)', 'n', 25, SRC.ph, 'ph');
zadd('disinf', 'uvt.clean', G + 'treatment', 'UV clarity of perfectly clear water', 'pct', 80, SRC.ph, 'ph');
zadd('disinf', 'uvt.ntu', G + 'treatment', 'UV clarity lost per NTU of turbidity', 'pct', 3, SRC.ph, 'ph');
zadd('disinf', 'uvt.min', G + 'treatment', 'Lowest UV clarity allowed', 'pct', 65, 'NWRI UV guidelines: 65% after membrane filtration', 'reg');
zadd('disinf', 'cl.tmin', G + 'treatment', 'Lowest water temperature for chlorine credit (°C)', 'n', 5, 'EPA chlorine tables: CT 8 removes 4 log of virus at 5°C. CT 7 needs 10°C', 'reg');
zadd('disinf', 'cl.k', G + 'treatment', 'Chlorine lost in storage (rate per day)', 'n', 3.42, 'Kang et al. (2013), Korea: lowest measured rate for reclaimed water (6 mg/L, 5°C). Cleaner water may lose less', 'src');
zadd('disinf', 'cl.min', G + 'treatment', 'Free chlorine to keep in stored water', 'mgl', .5, 'NSF/ANSI 350: 0.5 to 2.5 mg/L in stored water', 'reg');
zadd('disinf', 'cl.top', G + 'treatment', 'Free chlorine kept by a tank top-up', 'mgl', 1, SRC.ph, 'ph');
// Treatment equations. Each one gives the library percentage at the reference load and temperature, then moves away from it.
const EQ = G + 'treatment equations';
zadd('eq', 'eq.ref', EQ, 'Share of capacity at which the listed removal percentages apply', 'fpct', .8, SRC.ph, 'ph');
zadd('eq', 'eq.thn', EQ, 'Temperature factor for ammonia removal (theta)', 'n', 1.098, 'Average of 1.086 to 1.109, ammonia-limited moving-bed reactor, PubMed 16842837 (read December 2026)', 'src');
zadd('eq', 'eq.m', EQ, 'How strongly slower flow helps sand and carbon filters (exponent)', 'n', .5, SRC.ph, 'ph');
zadd('eq', 'eq.ro', EQ, 'Reverse osmosis: extra salt passing per °C above 25°C', 'fpct', .06, 'Rule of thumb, WaterWorld, Factors That Impact Reverse Osmosis Filter Performance (read December 2026)', 'src');
zadd('eq', 'eq.cln', EQ, 'Chlorine used per weight of ammonia nitrogen', 'n', 7.6, 'EPA Guidance Manual, Alternative Disinfectants and Oxidants (1999), chapter 6: breakpoint at 7.6 to 1', 'src');
zadd('eq', 'eq.clb', EQ, 'Chlorine used per weight of BOD', 'n', .5, SRC.ph, 'ph');
zadd('eq', 'eq.clmax', EQ, 'Largest chlorine dose the feed pump can give', 'mgl', 20, SRC.ph, 'ph');
[['grey', .3], ['black', .7], ['rain', .5]].forEach(([s, v]) => zadd('eq', 'eq.nh.' + s, EQ, SN[s] + ': share of nitrogen that is ammonia', 'fpct', v, SRC.ph, 'ph'));
for (const [t, n, a] of [['mbr', 1, .99], ['mbbr', 2, .7], ['ffb', 2, .6], ['biof', 3, .8], ['wet', 3, .4], ['pack', 1, .99]]) { zadd('eq', t + '.tis', EQ, U[t].n + ': behaves like this many mixed tanks in a row', 'n', n, SRC.ph, 'ph'); zadd('eq', t + '.nh', EQ, U[t].n + ': ammonia removed at 20°C', 'fpct', a, t === 'mbr' || t === 'pack' ? 'Placeholder: set so a well-run unit leaves about 1 mg/L or less' : SRC.ph, 'ph'); }
zadd('pump', 'pump.h', G + 'energy', 'Building height', 'm', 27, SRC.ph, 'ph'); zadd('pump', 'pump.p', G + 'energy', 'Pressure needed at the top, as water height', 'm', 28, SRC.ph, 'ph'); zadd('pump', 'pump.l', G + 'energy', 'Pipe losses, as water height', 'm', 8, SRC.ph, 'ph'); zadd('pump', 'pump.e', G + 'energy', 'Pump efficiency', 'fpct', .6, SRC.ph, 'ph');
zadd('sludge', 'sl.y', G + 'sludge', 'Solids made per weight of BOD removed', 'n', .4, SRC.ph, 'ph'); zadd('sludge', 'sl.c', G + 'sludge', 'Disposal cost per kg of dry solids', 'usd2', .8, SRC.ph, 'ph');
zadd('cool', 'cool.ev', G + 'cooling tower', 'Earlier fixed evaporation, hottest month (0 = not used)', 'flow', 0, 'Only used by projects made before cooling water was worked out from the tower size', 'ph'); zadd('cool', 'cool.lim', G + 'cooling tower', 'Salt limit in the tower', 'mgl', 1500, SRC.ph, 'ph'); zadd('cool', 'cool.max', G + 'cooling tower', 'Most cycles allowed', 'n', 6, SRC.ph, 'ph'); zadd('cool', 'cool.warn', G + 'cooling tower', 'Warn below this many cycles', 'n', 3, SRC.ph, 'ph');
zadd('space', 'sp.have', G + 'floor space', 'Space available (0 = not checked)', 'area', 0, 'Project choice', 'ph'); zadd('space', 'sp.cost', G + 'floor space', 'One-time cost per floor area', 'cpa', 0, 'Project choice', 'ph'); zadd('space', 'sp.th', G + 'floor space', 'Tank height', 'm', 2.2, SRC.ph, 'ph'); zadd('space', 'sp.acc', G + 'floor space', 'Allowance for access around equipment', 'pct', 40, SRC.ph, 'ph');
const AR = { screen: [1.5, .02], media: [2, .08], mem: [4, .12], mbr: [8, .5], uv: [1.5, .02], cl: [2, .02], vortex: [1, 0], cart: [1, .01], gac: [2, .05], uf: [4, .12], ro: [5, .1], mbbr: [5, .4], ffb: [5, .5], biof: [4, 1.2], wet: [5, 8], oz: [4, .05], pack: [6, .4] };
for (const t in AR) { zadd('space', t + '.a0', G + 'floor space', U[t].n + ': fixed footprint', 'area', AR[t][0], SRC.ph, 'ph'); zadd('space', t + '.a1', G + 'floor space', U[t].n + ': extra m² per m³/day of capacity', 'n', AR[t][1], SRC.ph, 'ph'); }
// Losses seen in real systems. Off in projects made before they were added
const LG = G + 'losses';
zadd('wash', 'loss.wash', LG, 'Tap water used to clean filters, share of water treated', 'fpct', .02, 'Placeholder. One monitored UK building, whose filter was far too large, needed an estimated 408 m³ of tap water a year for backwash, about half of the water it collected. Castleton et al. (2014), read December 2026', 'ph');
zadd('dump', 'loss.draw', LG, 'Days between emptying raw greywater and blackwater tanks', 'n', 7, 'Placeholder. The International Plumbing Code limits storage of untreated greywater to 24 hours, which most designs meet by using it up. A system that empties its tank daily should use 1', 'ph');
zadd('dump', 'loss.dtt', LG, 'Days between emptying treated greywater and blackwater tanks', 'n', 30, 'Placeholder. Small home systems tested in 22 Ontario homes emptied their tank every 2 days (Journal of Water Reuse and Desalination 8.2, 2018), so use 2 for those', 'ph');
zadd('leak', 'loss.leak', LG, 'Treated water lost to leaks, share of water supplied', 'fpct', .06, 'EPA WaterSense at Work: leaks average more than 6% of a commercial building\'s water use (read December 2026). Assumes reused water leaks as much as other water', 'der');
zadd('early', 'loss.early', LG, 'Tap water keeps the treated tank at least this full', 'fpct', .16, 'Derived: one monitored Australian house kept 720 L in 4,400 L of rain tanks. Renew magazine, Two decades of monitoring (read December 2026). Ask what your system is set to', 'der');
// Uncertainty: low and high as multiples of the likely value
const RNG = { occ: ['Occupants', .8, 1.15], use: ['Water use per person', .85, 1.2], rate: ['Water, sewer and electricity rates', .9, 1.3], cap: ['Capital cost', .75, 1.5], om: ['Upkeep', .8, 1.5], pass: ['Contaminants passing through treatment', .5, 2], down: ['Equipment downtime', .5, 3] }, WIDE = { flush: ['Toilet water per person', .8, 1.2, 'Flushes range from 4 to 6 a day around the usual 5. ' + SRC.bench, 'src'], fold: ['Flush volume in an older building, when it isn\'t entered', .6, 1.4, SRC.ph, 'ph'], rain: ['Rain captured', .8, 1.1, SRC.ph, 'ph'], loss: ['Filter cleaning, tank dumping, leaks and early refills, each on its own', .3, 3, SRC.ph, 'ph'] };
for (const k in WIDE) for (const [i, w] of [[1, 'lo'], [2, 'hi']]) zadd('wide', 'rng.' + k + '.' + w, 'Uncertainty range', WIDE[k][0] + (i === 1 ? ': low' : ': high') + ', as a multiple of the likely value', 'n', WIDE[k][i], WIDE[k][3], WIDE[k][4]);
for (const k in RNG) { zadd('range', 'rng.' + k + '.lo', 'Uncertainty range', RNG[k][0] + ': low, as a multiple of the likely value', 'n', RNG[k][1], SRC.ph, 'ph'); zadd('range', 'rng.' + k + '.hi', 'Uncertainty range', RNG[k][0] + ': high, as a multiple of the likely value', 'n', RNG[k][2], SRC.ph, 'ph'); }
// Standard tanks and UV units: costs around the published price
[['tk.del', 'Delivery, share of tank price', 'fpct', .1], ['tk.fnd', 'Foundation per floor area', 'cpa', 160], ['tk.ins', 'Installation and pipework, share of tank price', 'fpct', .3], ['tk.dig', 'Excavation and backfill per tank volume (underground)', 'cpv', 90], ['uvx.ins', 'UV: installation, share of unit price', 'fpct', .3], ['uvx.kit', 'UV: lamp and sleeve replacement per unit a year', 'usd', 465]].forEach(([k, l, u, v]) => zadd('cat', k, 'Standard products', l, u, v, k === 'uvx.kit' ? 'Published price for one Viqua PRO30 lamp and sleeve kit, assumed yearly. espwaterproducts.com, December 2026' : SRC.ph, k === 'uvx.kit' ? 'src' : 'ph'));
zadd('cat', 'sp.room', 'Standard products', 'Room height for indoor tanks (0 = use the floor height)', 'm', 0, 'Project choice', 'ph');
// Building link: pumps, pipes and parts. Used only when building details are on
const CPC = 'Uniform Plumbing Code, read in its 2025 California edition, ', BL = 'Building: pumps and pipes', BC = 'Building: pipe and part costs';
[['pipe.c', 'Pipe smoothness (Hazen-Williams C)', 'n', 150, 'LADBS pipe sizing bulletin P/PC 2014-009, plastic pipe', 'src'], ['pipe.fit', 'Extra length allowed for fittings', 'fpct', .5, SRC.ph, 'ph'], ['pipe.v', 'Highest water speed (m/s)', 'n', 2.4, CPC + '§610.12.1: 8 ft/s, written for cold copper pipe', 'src'], ['psi.tank', 'Pressure wanted at a tank toilet (psi)', 'n', 25, 'At least 15 psi is required (' + CPC + '§1505.5). The extra 10 psi is a placeholder', 'der'], ['psi.valve', 'Pressure wanted at a flush-valve toilet (psi)', 'n', 35, 'At least 25 psi in the New York and Chicago codes. The extra 10 psi is a placeholder', 'der'], ['psi.wash', 'Pressure wanted at a washing machine (psi)', 'n', 20, SRC.ph, 'ph'], ['psi.irr', 'Pressure wanted at irrigation (psi)', 'n', 30, SRC.ph, 'ph'], ['psi.cool', 'Pressure wanted at the cooling tower (psi)', 'n', 15, SRC.ph, 'ph'], ['pipe.psi', 'Pressure rating of the supply pipe (psi)', 'n', 160, 'PEX pipe is rated 160 psi at 73°F (ASTM F876). The plumbing code asks for a higher rating wherever the pressure goes above 160 psi (International Plumbing Code 605.4). Enter your pipe\'s rating if it\'s higher', 'src'], ['irr.h', 'Hours a day irrigation runs', 'n', 8, SRC.ph, 'ph'], ['tp.h', 'Transfer pump head', 'm', 8, SRC.ph, 'ph'], ['pmp.pm', 'Pumps without standby: planned days stopped a year', 'n', 2, SRC.ph, 'ph'], ['pmp.bf', 'Pumps without standby: breakdowns a year', 'n', .3, SRC.ph, 'ph'], ['pmp.mttr', 'Pumps without standby: days to repair', 'n', 3, SRC.ph, 'ph']].forEach(([k, l, u, v, s, st]) => zadd('bld', k, BL, l, u, v, s, st));
[['pc.old', 'Existing building: pipe cost compared with new', 'n', 2, SRC.ph, 'ph'], ['pt.ins', 'Labor for parts, share of their price', 'fpct', .3, SRC.ph, 'ph'], ['pt.el', 'Wiring, share of pump and panel price', 'fpct', .15, SRC.ph, 'ph'], ['lab.h', 'Maintenance labor, $ per hour', 'usd', 75, SRC.ph, 'ph']].forEach(([k, l, u, v, s, st]) => zadd('bld', k, BC, l, u, v, s, st));
const RESID = STD.limits.clRes; // free chlorine by CT
// Projects made before addresses were typed named one of these cities. The data is kept only so those projects open with the same results. It isn't offered for new ones.
// d: wet days and mm: rainfall by month, 1991-2020. et: plant water demand in January and July, mm/day
const RAINSRC = 'currentresults.com, monthly averages 1991-2020 from US National Centers for Environmental Information';
const OLDCITY = {
  'San Francisco, CA': { ca: 1, d: [11, 11, 11, 7, 4, 2, 1, 1, 1, 4, 8, 12], mm: [112, 111, 80, 41, 18, 5, 0, 2, 3, 24, 66, 121], et: [1.2, 4.2] },
  'Los Angeles, CA': { ca: 1, d: [6, 6, 5, 3, 2, 1, 0, 0, 0, 2, 3, 6], mm: [84, 92, 57, 18, 8, 2, 1, 0, 3, 15, 20, 63], et: [1.9, 5.6] },
  'San Diego, CA': { ca: 1, d: [7, 7, 6, 4, 2, 1, 1, 0, 1, 2, 4, 6], mm: [50, 56, 37, 17, 7, 1, 2, 0, 3, 13, 20, 42], et: [1.9, 5] },
  'Austin, TX': { d: [8, 8, 9, 7, 9, 7, 5, 5, 7, 7, 7, 8], mm: [67, 48, 73, 61, 128, 93, 50, 70, 88, 99, 74, 69], et: [1.9, 6.6] },
  'Phoenix, AZ': { d: [4, 4, 3, 2, 1, 1, 4, 5, 3, 2, 2, 4], mm: [22, 22, 21, 6, 3, 1, 23, 24, 14, 14, 14, 19], et: [2, 8.2] },
  'Denver, CO': { d: [5, 6, 7, 8, 11, 8, 9, 9, 6, 5, 6, 5], mm: [12, 13, 28, 42, 58, 43, 54, 46, 38, 25, 18, 12], et: [1.1, 6.6] },
  'Seattle, WA': { d: [19, 16, 17, 15, 11, 9, 5, 5, 8, 14, 18, 18], mm: [147, 96, 106, 81, 48, 37, 15, 25, 41, 99, 160, 145], et: [.5, 5] },
  'Chicago, IL': { d: [12, 9, 11, 12, 12, 11, 10, 9, 8, 11, 10, 11], mm: [58, 54, 68, 105, 121, 115, 102, 104, 85, 98, 69, 59], et: [.5, 5.4] },
  'New York, NY': { d: [11, 10, 11, 11, 12, 11, 11, 10, 9, 10, 9, 11], mm: [92, 81, 109, 104, 101, 115, 117, 116, 109, 111, 91, 111], et: [.7, 5.2] },
  'Atlanta, GA': { d: [11, 10, 11, 9, 9, 11, 12, 10, 7, 7, 8, 11], mm: [117, 116, 119, 97, 90, 115, 121, 109, 97, 83, 101, 116], et: [1.2, 5.3] }
};
// ---- hourly patterns: relative water use in each hour, midnight first. Only the shape matters, because every pattern is scaled to the day's total. ----
const RES = 'ANSI/RESNET/ICC 301-2025, Table ', NRL = ', as published in NREL OpenStudio-HPXML (read December 2026)', WAC = 'Washington State Energy Code, WAC 51-11C, Table ', A89 = ', service hot water, from ASHRAE 90.1-1989 (read December 2026)';
const fixt = [.012, .006, .004, .005, .010, .034, .078, .086, .080, .067, .056, .047, .040, .035, .033, .031, .038, .051, .060, .060, .055, .048, .038, .026];
const cwash = [.009, .007, .004, .004, .007, .011, .022, .049, .073, .086, .084, .075, .067, .060, .049, .051, .050, .049, .049, .049, .049, .047, .032, .017];
const genw = [.023, .021, .021, .025, .027, .038, .044, .039, .037, .037, .034, .035, .035, .035, .039, .043, .051, .064, .065, .072, .073, .063, .045, .034];
const ofw = [5, 5, 5, 5, 5, 8, 7, 19, 35, 38, 39, 47, 57, 54, 34, 33, 44, 26, 21, 15, 17, 8, 5, 5], ofe = [4.5, 4.5, 4.5, 4.5, 4.5, 7.5, 5.5, 7.5, 9.5, 12.5, 11.5, 14.5, 13, 14, 10.5, 8, 9, 5.5, 5.5, 5.5, 5.5, 8, 4.5, 4.5];
const how = [20, 15, 15, 15, 20, 25, 50, 60, 55, 45, 40, 45, 40, 35, 30, 30, 30, 40, 55, 60, 50, 55, 45, 25], hoe = [22.5, 17.5, 17.5, 17.5, 20, 27.5, 45, 50, 50, 52.5, 47.5, 50, 45, 42.5, 35, 35, 32.5, 40, 52.5, 52.5, 45, 52.5, 40, 25];
const span = (a, b) => Array.from({ length: 24 }, (_, h) => h >= a && h < b ? 1 : 0), day = [0, 0, 0, 0, 0, 0, 0, 1, 2, 4, 6, 8, 9, 10, 10, 9, 8, 6, 4, 2, 1, 0, 0, 0];
const hp = (n, wd, we, src, st) => ({ n, wd, we, src, st }), HN = { shower: 'Showers', tap: 'Bathroom taps', toilet: 'Toilets', laundry: 'Laundry', kitchen: 'Kitchen', irrigation: 'Irrigation', cooling: 'Cooling tower' };
const outHP = { irrigation: hp(HN.irrigation, span(4, 8), span(4, 8), 'Placeholder: watering from 4 to 8 am', 'ph'), cooling: hp(HN.cooling, day, day, 'Placeholder: follows the heat of the day', 'ph') };
const RF = RES + 'C101.3(5), hot water fixtures' + NRL, OF = WAC + 'B103(5) Office' + A89 + '. Weekend is the average of Saturday and Sunday', HF = WAC + 'B103(3) Hotel/motel' + A89 + '. Weekend is the average of Saturday and Sunday';
const HPAT = {
  multifamily: { shower: hp(HN.shower, fixt, fixt, RF, 'der'), tap: hp(HN.tap, fixt, fixt, RF, 'der'), toilet: hp(HN.toilet, genw, genw, 'Placeholder: no toilet pattern found. Uses the general water use pattern in ' + RES + 'C101.3(5)' + NRL, 'ph'), laundry: hp(HN.laundry, cwash, cwash, RES + 'C101.3(1), clothes washer' + NRL, 'src'), kitchen: hp(HN.kitchen, fixt, fixt, RF, 'der'), ...outHP },
  office: { shower: hp(HN.shower, ofw, ofe, OF, 'der'), tap: hp(HN.tap, ofw, ofe, OF, 'der'), toilet: hp(HN.toilet, ofw, ofe, 'Placeholder: no toilet pattern found. Uses the hot water pattern in ' + OF, 'ph'), laundry: hp(HN.laundry, span(8, 17), span(8, 17), 'Placeholder: even from 8 am to 5 pm', 'ph'), kitchen: hp(HN.kitchen, ofw, ofe, OF, 'der'), ...outHP },
  other: Object.fromEntries(Object.keys(HN).map(k => [k, outHP[k] || hp(HN[k], null, null, 'Even through the opening hours you entered', 'user')])),
  hotel: { shower: hp(HN.shower, how, hoe, HF, 'der'), tap: hp(HN.tap, how, hoe, HF, 'der'), toilet: hp(HN.toilet, how, hoe, 'Placeholder: no toilet pattern found. Uses the hot water pattern in ' + HF, 'ph'), laundry: hp(HN.laundry, span(8, 17), span(8, 17), 'Placeholder: even from 8 am to 5 pm', 'ph'), kitchen: hp(HN.kitchen, how, hoe, HF, 'der'), ...outHP }
};
// ---- a blank building: what the quick questions fill in ----
// One group of people. a, b: hours they arrive and leave. all: there all day. dy: Monday to Sunday. z: do they sleep there? nm: a name
const blankGp = () => ({ a: null, b: null, dy: [0, 0, 0, 0, 0, 0, 0], z: null }), homeGp = () => ({ a: 0, b: 24, all: true, dy: [1, 1, 1, 1, 1, 1, 1], z: true });
const gpHrs = gp => !gp ? null : gp.all ? 24 : gp.a == null || gp.b == null ? null : ((gp.b - gp.a + 24) % 24) || 24, gpMiss = gp => gp ? [gpHrs(gp) == null && 't', !gp.dy.some(Boolean) && 'dy', gp.z == null && 'z'].filter(Boolean) : ['t', 'dy', 'z'];
// Homes and workplaces differ in taps, pipes and some water rates. Sleeping there decides which published figures fit
const kindOf = u => !isG(u.type) ? u.type : u.gp && u.gp.z === false ? 'office' : 'multifamily';
const FTE = 'US LEED counts 8 hours as one full-time person and divides longer or shorter stays by 8', ZERO = 'Placeholder: starts at zero because nobody sleeps there. Enter your own if there are any';
function fill(gp) {
  const o = {}, h = gpHrs(gp), set = (k, v, s, st) => { o[k] = { v: +v.toPrecision(3), s, st }; }; if (gpMiss(gp).length) return o;
  if (gp.z) { for (const [k] of fl) { const r = R.find(r => r.k === 'multifamily.' + k); set(k, r.v, r.s + (k === 'flush' ? '. Yearly averages for people at home, so the hours don\'t change it' : ''), r.st); } return o; }
  set('flush', 3 * h / 8, `Derived: 3 flushes in 8 hours, for ${h} hours. ${FTE}. Women 3 flushes, men 1 flush and 2 urinal uses, counted here as flushes (LEED reference guide defaults, read December 2026)`, 'der');
  set('basin', .75 * h / 8, `Derived: 3 uses of 15 seconds in 8 hours, for ${h} hours. ${FTE} (LEED reference guide defaults, read December 2026)`, 'der');
  for (const k of ['shower', 'wash', 'kitchen']) set(k, 0, ZERO, 'ph'); for (const k of ['wkday', 'wkend']) set(k, 1, 'Everyone counted is there on the days you chose. Lower it if some usually aren\'t', 'der'); return o;
}
// Hourly patterns from the same answers. The published working-day pattern is stretched over the hours entered
const WORK = ofw.slice(8, 17), inHrs = gp => Array.from({ length: 24 }, (_, h) => (h - gp.a + 24) % 24 < gpHrs(gp) ? 1 : 0);
const stretch = (a, n) => { const o = new Array(24).fill(0), k = WORK.length / n; for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < WORK.length; j++) s += WORK[j] * Math.max(0, Math.min((i + 1) * k, j + 1) - Math.max(i * k, j)); o[(a + i) % 24] = s; } return o; };
function gpat(gp, k) {
  const H = HPAT.multifamily[k]; if (outHP[k]) return outHP[k]; if (gpMiss(gp).length) return hp(HN[k], span(0, 24), span(0, 24), 'Answer the quick questions first', 'ph');
  const n = gpHrs(gp), m = inHrs(gp.all ? { ...gp, a: 0 } : gp); if (gp.z) { const a = H.wd.map((x, i) => x * m[i]), b = H.we.map((x, i) => x * m[i]); return n === 24 ? H : hp(HN[k], a, b, H.src + '. Kept to the hours you entered', H.st); }
  if (n >= 6 && n <= 12 && gp.a >= 5 && gp.a <= 11) { const x = stretch(gp.a, n); return hp(HN[k], x, x, (k === 'toilet' ? 'Placeholder: no measured toilet pattern was found. Uses' : 'Derived from') + ' the 8 am to 5 pm hot water pattern for offices, stretched over your hours. ' + OF, k === 'toilet' ? 'ph' : 'der'); }
  return hp(HN[k], m, m, 'Placeholder: spread evenly over the hours you entered, because no published pattern was found for these hours', 'ph');
}
const patFor = (u, k) => isG(u.type) ? gpat(u.gp, k) : HPAT[u.type][k];
// ---- values given a published source in December 2026 ----
// [key, value, source, status]. If the value changed, the old one is kept in OLDV so that earlier projects can go on using it.
const RD = ' (read December 2026)', LD = 'LEED reference guide defaults, as listed by open-exam-prep.com' + RD, LR = 'LEED default for residential occupants, as quoted on LEEDuser' + RD, HO = 'CoStar: US hotel room occupancy averaged 62.3% in 2025. Used for every day of the week', MS = 'Survey of full-scale plants, PNCWA 2019: typically under 2 mg/L BOD, 1 mg/L solids and 5 mg/L nitrogen', DG = 'Disinfection guidelines for satellite water recycling facilities, on the State Water Board website: ';
const E31 = 'EPA dataset 10.23719/1517636, Table S1: ', CB = ' (the State Water Board estimated $15,000 to $66,000 a year for all running costs of a rain or greywater system, 2025)';
const UPD = [
  ['office.flush', 3, 'Women 3 flushes. Men 1 flush and 2 urinal uses, counted here as flushes. ' + LD, 'der'], ['office.shower', .1, LD, 'src'], ['office.basin', .75, 'Derived: 3 uses of 15 seconds. ' + LD, 'der'], ['office.kitchen', .25, 'Derived: 1 use of 15 seconds. ' + LD, 'der'],
  ['hotel.flush', 5, LR + '. Assumes guests behave like residents', 'der'], ['hotel.shower', 1, LR + '. Assumes guests behave like residents', 'der'], ['hotel.wkday', .623, HO, 'der'], ['hotel.wkend', .623, HO, 'der'],
  ['disc', 4, 'Placeholder. The US Department of Energy uses 3% for federal projects (2025, NIST IR 85-3273-40). Private owners often need more, so enter your own', 'ph'],
  ['mbr.rem.0', .99, 'Derived: 190 mg/L greywater down to about 2 mg/L. ' + MS, 'der'], ['mbr.rem.1', .99, 'Derived: 94 mg/L greywater down to about 1 mg/L. ' + MS, 'der'], ['mbr.nh', .99, DG + 'ammonia below 1 mg/L at every plant studied in detail, and mostly below 0.1', 'der'],
  ['mbr.floor.0', 2, MS, 'src'], ['mbr.floor.1', 1, MS, 'src'], ['mbr.floor.2', .2, DG + 'below 0.2 NTU at most plants', 'src'], ['mbr.floor.3', 5, MS, 'src'],
  ['mbr.kwh', 1.8, 'Low end of 1.8 to 10 reported for small plants, Lo, McAdam and Judd, The cost of a small membrane bioreactor', 'src'], ['mbr.life', 15, 'Within the 5 to 20 years used by Lo, McAdam and Judd, The cost of a small membrane bioreactor', 'src'],
  ['temp.cold', 16.5, 'Average measured in household greywater in Groningen, Netherlands (Hernández Leal). Used as a cautious cold month', 'der'], ['temp.hot', 28.2, 'Top of the 21.6 to 28.2°C range for mixed greywater, LADWP graywater quality chart', 'src'],
  ['eq.nh.grey', .21, E31 + '1.9 of 9.1 mg/L', 'der'], ['eq.nh.black', .64, 'Derived: mixed wastewater (20 mg/L ammonia nitrogen) minus greywater share. ' + E31.slice(0, -2), 'der'],
  ['mbr.rem.2', .9992, 'Derived: a bioreactor must keep its water at or below 0.2 NTU (NBRC guidebook). This does so with source water of 200 NTU, between cleanings', 'der'], ['mem.rem.2', .9975, 'Derived: a membrane filter must keep its water at or below 0.2 NTU (EPA 2012 guidelines). This does so with greywater of 60 NTU, between cleanings', 'der'], ['mbr.nh', .998, DG + 'ammonia mostly below 0.1 mg/L. This gives about 0.1 mg/L from blackwater', 'der'],
  ['uvt.clean', 75, 'Middle of the 70 to 80% typical for wastewater effluents, Journal of Water Reuse and Desalination 14(1), 2024. A bioreactor pilot averaged 70% and another 65%, so ask for a measurement', 'src'],
  ['uv.rec', 1, 'UV makes no waste water', 'der'], ['cl.rec', 1, 'Dosing chlorine makes no waste water', 'der'], ['multifamily.wkday', 1, 'Use per person comes from yearly averages that already include time away', 'der'], ['multifamily.wkend', 1, 'Use per person comes from yearly averages that already include time away', 'der'],
  ['life', 25, 'Project choice. EPA\'s reuse calculator uses 30 years', 'ph'],
  ['oper', 0, 'Leave at 0 to build upkeep from operator hours, lab tests, chemicals and permits', 'ph'],
];
// Values that changed later. Projects made before it keep the old ones until the user switches
const OLD5 = { 'v.flush': 6.06, 'v.shower': 59.8, 'v.tap': 7.57, 'v.tapo': 7.57, 'v.ktap': 7.57, oper: 15000, 'fee.design': 0, 'fee.comm': 0, 'fee.cont': 0, 'uvt.clean': 80, 'mbr.nh': .99 };
// Changed again later. Only the ones a project uses are kept (see oldValues)
const OLD6 = { coolpk: 15, 'cool.ev': 12.5 }, OLD6R = { 'up.labr': 10000 };
const OLDV = {}, DV = 6; const SAFE5 = ['mbr.rem.2', 'mem.rem.2'];
for (const [k, v, s, st] of UPD) { const r = R.find(r => r.k === k); if (r.v !== v && !(k in OLD5) && !SAFE5.includes(k)) OLDV[k] = r.v; r.v = v; r.s = s; r.st = st; }
const EI = 'EIA Electric Power Annual, 2025 average for commercial customers in ', OLDKWH = { CA: ['California', 26.16], TX: ['Texas', 8.56], AZ: ['Arizona', 12.45], CO: ['Colorado', 12.37], WA: ['Washington', 10.97], IL: ['Illinois', 13.1], NY: ['New York', 20.97], GA: ['Georgia', 11.53] };
const OLDJAN = { 'San Francisco, CA': 46.6, 'Los Angeles, CA': 48.9, 'San Diego, CA': 50.3, 'Austin, TX': 41.8, 'Phoenix, AZ': 46, 'Denver, CO': 17.6, 'Seattle, WA': 37.7, 'Chicago, IL': 18.8, 'New York, NY': 28, 'Atlanta, GA': 35.6 };
// Turns an old project's city into project data. dv: the defaults version it was saved with
function oldLoc(city, dv) {
  const c = OLDCITY[city]; if (!c) return null; const v = {}, H = ' per 100 cubic feet'; if (dv >= 2) { const e = OLDKWH[city.slice(-2)]; v.rateE = { v: +(e[1] / 100).toFixed(4), s: EI + e[0], st: 'src' };
    if (city === 'San Francisco, CA') { v.rateW = { v: 4.2484, s: 'SFPUC Schedule W-1B, 2026-27: $12.03' + H, st: 'src', t: ['multifamily'] }; v.rateS = { v: 6.958, s: 'SFPUC Schedule A, 2026-27: $20.74' + H + ', at 95% of water used', st: 'src', t: ['multifamily'] }; }
    if (city === 'Los Angeles, CA') v.rateS = { v: 3.2912, s: 'LA Sanitation, from July 2026: $10.13' + H + ', at 92% of water used', st: 'src', t: ['office', 'hotel'] }; }
  return { name: city, state: city.slice(-2), ...(c.ca ? { ca: true } : {}), mm: [...c.mm], d: [...c.d], et: [...c.et], jan: OLDJAN[city], v, keep: true };
}
// Climate for the project's place. Without one, rain and plant water demand are zero
const NONE = { none: true, mm: new Array(12).fill(0), d: new Array(12).fill(0), et: [0, 0], jan: null }, clim = inp => { const l = inp && inp.loc; return !l ? NONE : l.mm && l.et ? l : { ...NONE, ...l, none: false, mm: l.mm || NONE.mm, d: l.d || NONE.d, et: l.et || NONE.et }; };
// Prices confirmed for this project. A rate confirmed for one building type isn't used for another
// Fixture flows by place and building age. [value, source, status]
const GPF = 3.78541, F28 = 'California limit for new toilets, 1.28 gal a flush (CALGreen 4.303)', FIX = {
  old: { 'v.flush': [2.6 * GPF, 'Average measured in homes: 2.6 gal a flush. Residential End Uses of Water v2 (2016)', 'src'], 'v.shower': [59.8, SRC.reu + ' (15.8 gal)', 'src'], 'v.tapo': [2.2 * GPF, 'US limit for taps since 1998: 2.2 gal/min', 'der'] },
  CA: { 'v.flush': [1.28 * GPF, F28, 'reg'], 'v.shower': [1.8 * 7.8 * GPF, 'Derived: California limit of 1.8 gal/min for new showerheads, for the average 7.8 minutes (Residential End Uses of Water v2)', 'der'], 'v.tap': [1.2 * GPF, 'California limit for new bathroom taps in homes, 1.2 gal/min (CALGreen 4.303)', 'reg'], 'v.ktap': [1.8 * GPF, 'California limit for new kitchen taps, 1.8 gal/min (CALGreen 4.303)', 'reg'], 'v.tapo': [.5 * GPF, 'Limit for public restroom taps, 0.5 gal/min', 'src'] },
  late: [1.6 * GPF, 'Toilets made after 1994: 1.6 gal a flush. ' + SRC.ohio, 'src'],
  TX: { 'v.flush': [1.28 * GPF, 'Texas limit for new toilets, 1.28 gal a flush (TCEQ)', 'reg'] }, US: { 'v.flush': [1.6 * GPF, 'US limit for new toilets, 1.6 gal a flush (Energy Policy Act of 1992)', 'reg'] }
};
function fixtures(inp) { const l = inp && inp.loc, s = l && (l.state || (l.ca ? 'CA' : '')), a = inp && inp.bd && inp.bd.ex === 'old' ? inp.bd.wcage === 'new' ? { ...FIX.old, 'v.flush': FIX.late } : FIX.old : FIX[s] || FIX.US, o = {}; for (const k in a) o[k] = { v: a[k][0], s: a[k][1], st: a[k][2] }; return o; }
// Rain arrives close to the temperature of the air, and never frozen
function rainT(l, o) {
  if (!l) return; const lo = 1, put = (k, v, s, st) => { o[k] = { v: Math.round(Math.max(lo, v) * 10) / 10, s, st }; };
  if (l.ta) { put('temp.rain', Math.min(...l.ta), 'Derived: average air temperature of the coldest month here (NOAA 1991-2020), and at least 1°C. A tank in a heated room may be warmer', 'der'); put('temp.rainh', Math.max(...l.ta), 'Derived: average air temperature of the warmest month here (NOAA 1991-2020)', 'der'); }
  else if (l.jan != null) put('temp.rain', (l.jan - 32) / 1.8, 'Derived: average January night here, and at least 1°C. Look the address up again to use whole-day averages', 'der');
}
// Hours a year a cooling plant runs at full load. ASHRAE 1120-TRP, offices open 8 to 5, middle of the published range: [city, lat, lon, hours]
const FLHS = 'ASHRAE research project 1120, full-load cooling hours for offices open 8 to 5, middle of the range', FLH = [['Atlanta', 33.7, -84.4, 710], ['Baltimore', 39.3, -76.6, 510], ['Bismarck', 46.8, -100.8, 200], ['Boston', 42.4, -71.1, 405], ['Charleston, WV', 38.3, -81.6, 500], ['Charlotte', 35.2, -80.8, 620], ['Chicago', 41.9, -87.6, 345], ['Dallas', 32.8, -96.8, 755], ['Detroit', 42.3, -83, 295], ['Fairbanks', 64.8, -147.7, 38], ['Great Falls', 47.5, -111.3, 175], ['Hilo', 19.7, -155.1, 1180], ['Houston', 29.8, -95.4, 835], ['Indianapolis', 39.8, -86.2, 470], ['Los Angeles', 34.1, -118.2, 760], ['Louisville', 38.3, -85.8, 570], ['Madison', 43.1, -89.4, 260], ['Memphis', 35.1, -90, 705], ['Miami', 25.8, -80.2, 1125], ['Minneapolis', 45, -93.3, 250], ['Montgomery', 32.4, -86.3, 770], ['Nashville', 36.2, -86.8, 630], ['New Orleans', 30, -90.1, 840], ['New York', 40.7, -74, 455], ['Omaha', 41.3, -95.9, 375], ['Phoenix', 33.4, -112.1, 865], ['Pittsburgh', 40.4, -80, 415], ['Portland, ME', 43.7, -70.3, 245], ['Richmond', 37.5, -77.4, 620], ['Sacramento', 38.6, -121.5, 725], ['Salt Lake City', 40.8, -111.9, 560], ['Seattle', 47.6, -122.3, 360], ['St. Louis', 38.6, -90.2, 470], ['Tampa', 28, -82.5, 945], ['Tulsa', 36.2, -96, 655]];
const CITY6 = { 'San Francisco': [37.8, -122.4], 'San Diego': [32.7, -117.2], Austin: [30.3, -97.7], Denver: [39.7, -105] };
// The published city nearest the project. Without a position, the middle of the list
function flh(inp) {
  const l = inp && inp.loc || {}, nm = String(l.city || l.name || inp && inp.city || ''), k = Object.keys(CITY6).find(c => nm.startsWith(c)), hit = FLH.find(c => nm.startsWith(c[0].split(',')[0])), at = l.lat != null && l.lon != null ? [l.lat, l.lon] : k ? CITY6[k] : hit ? [hit[1], hit[2]] : null;
  if (!at) return { h: 500, n: null, s: 'Placeholder: middle of the published range, because the project has no place yet' };
  const d = c => (c[1] - at[0]) ** 2 + ((c[2] - at[1]) * Math.cos(at[0] / 57.3)) ** 2, b = FLH.reduce((a, c) => d(c) < d(a) ? c : a); return { h: b[3], n: b[0], s: `${FLHS}. ${b[0]} is the nearest city listed` };
}
function local(inp) { const o = fixtures(inp), T = RL.targetsOf(inp); if (RL.setOf(inp) !== STD.def) for (const s of ['black', 'grey', 'rain']) for (const io of ['in', 'out']) BUG.forEach((b, i) => { o[`lrt.${s}.${io}.${i}`] = lrtRow(T, s, io, i); }); const v = inp && inp.loc && inp.loc.v || {}; for (const k in v) if (!v[k].t || v[k].t.includes(kindOf(inp))) o[k] = { v: v[k].v, s: v[k].s, st: v[k].st || 'src' }; rainT(inp && inp.loc, o); if (inp) for (const u of usesOf(inp)) if (isG(u.type)) { const f = fill(u.gp); for (const k in f) o[u.type + '.' + k] = f[k]; } return o; }
const oldValues = (inp, dv) => ({ ...(dv >= 2 ? {} : OLDV), ...(dv >= 5 ? {} : OLD5), ...(dv >= 6 || !inp || !inp.use ? {} : { ...(inp.use.cooling ? OLD6 : {}), ...(inp.src && inp.src.rain && !inp.src.grey && !inp.src.black ? OLD6R : {}) }) });
// What the State Water Board expects complete systems to cost, to compare designs with
const BENCH = {}; PR.projects.slice(0, 2).forEach(p => { BENCH[p.w] = { cap: p.cap, om: p.om, n: p.w === 'grey' ? 'greywater' : 'rainwater' }; });
// Everyone in the building, and each use in it. The first use is the main one
const usesOf = inp => [{ type: inp.type, occ: inp.occ, ...(inp.gp ? { gp: inp.gp } : {}), ...(inp.hp ? { hp: inp.hp } : {}) }, ...(inp.more || [])], uName = (u, many = true) => !isG(u.type) ? TYN[u.type] : u.gp && u.gp.nm || (many ? 'Group ' + u.type[1] : 'Building'), people = inp => usesOf(inp).reduce((a, u) => a + (u.occ || 0), 0), TYN = { multifamily: 'Apartments', office: 'Office', hotel: 'Hotel', other: 'Other' };
root.WRData = { flh, OLD6, SAFE5, fixtures, usesOf, people, TYN, GT, isG, blankGp, homeGp, gpHrs, gpMiss, kindOf, fill, patFor, uName, OTHER: OTHER.map(x => x[0]), LOSS, WIDE, OLDV, DV, local, oldValues, oldLoc, clim, BENCH, featOn, HPAT, HN, STUDY, LRS, BIO, FEAT, RNG, RESID, ROWS: R, P, PL, BUG, SN, U, PRESET, OLDCITY, RAINSRC, SRC,
  USES: { toilet: { n: 'Toilet flushing', io: 'in' }, laundry: { n: 'Laundry', io: 'in' }, irrigation: { n: 'Irrigation', io: 'out' }, cooling: { n: 'Cooling tower', io: 'in', notgt: 1 } } };
})(typeof window === 'undefined' ? globalThis : window);
