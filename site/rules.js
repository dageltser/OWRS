/* REUSE CRITERIA. General water quality and safety criteria for onsite reuse, kept apart from the calculations so they can be updated without changing any code.
   They come from national guidance and standards, not from any one state. `at` is the date the sources were read. `rev` changes whenever a criterion changes. */
(function (root) {
const SRCS = [
  ['NBRC guidebook', 'National Blue Ribbon Commission for Onsite Non-potable Water Systems, A Guidebook for Developing and Implementing Regulations for Onsite Non-potable Water Systems', 'https://uswateralliance.org/wp-content/uploads/2023/09/NBRC-GUIDEBOOK-FOR-DEVELOPING-ONWS-REGULATIONS.pdf'],
  ['Onsite system manual', 'Onsite Non-Potable Water System Guidance Manual (project 4909)', 'https://watereuse.org/wp-content/uploads/2020/12/DRPT-4909.pdf'],
  ['EPA 2012 guidelines', 'US EPA, 2012 Guidelines for Water Reuse, Table 4-4', 'https://www.epa.gov/sites/default/files/2019-08/documents/2012-guidelines-water-reuse.pdf'],
  ['NSF/ANSI 350', 'NSF/ANSI 350, Class C (multi-family and commercial), as listed by EPA and NSF', 'https://www.epa.gov/sites/default/files/2015-06/documents/nsf_epa_webinar_ww_standards_03_2012_r1.pdf'],
  ['EPA risk framework', 'US EPA, Risk-Based Framework for Developing Microbial Treatment Targets for Water Reuse', 'https://www.epa.gov/waterreuse/risk-based-microbial-treatment-targets-water-reuse'],
  ['EPA research update', 'Enteric pathogen reduction targets for onsite non-potable water systems: a critical evaluation, Table 4', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10084472'],
  ['EPA chlorine tables', 'US EPA virus CT values for free chlorine, pH 6 to 9, as listed by Health Canada', 'https://www.canada.ca/en/health-canada/services/publications/healthy-living/guidelines-canadian-drinking-water-quality-guideline-technical-document-enteric-viruses/page-13-guidelines-canadian-drinking-water-quality-guideline-technical-document-enteric-viruses.html'],
  ['NWRI UV guidelines', 'National Water Research Institute, Ultraviolet Disinfection Guidelines for Drinking Water and Water Reuse, as summarized by the Water Environment Federation', 'https://www.accesswater.org/?id=-293990'],
  ['FAO irrigation guidelines', 'FAO Irrigation and Drainage Paper 29, as listed by WateReuse', 'https://www.watereuse.org/salinity-management/dw/dw_2a.html'],
  ['Plumbing codes', 'International Plumbing Code backflow rules, as summarized by the International Code Council', 'https://iccsafe.org/wp-content/uploads/24-23632_PMG_CodeNotes_Backflow_2021_FINAL_HIRES.pdf'],
  ['International Plumbing Code', 'International Plumbing Code, Chapter 6', 'https://codes.iccsafe.org/content/IPC2012/chapter-6-water-supply-and-distribution']
];
// Germ removal needed, as log reduction: [virus, Giardia, Cryptosporidium, bacteria]. 0 means the source sets no target.
// Where a source gives one figure for protozoa, it is used for both Giardia and Cryptosporidium.
const TARGETS = {
  nbrc: { n: 'National guidebook', src: 'NBRC guidebook', tab: 'Tables 1 and 2', d: 'Several states and cities base their rules on these. At most 1 infection for every 10,000 people a year.', black: { in: [8.5, 7, 7, 6], out: [8, 7, 7, 6] }, grey: { in: [6, 4.5, 4.5, 3.5], out: [5.5, 4.5, 4.5, 3.5] }, rain: { in: [0, 0, 0, 3.5], out: [0, 0, 0, 3.5] } },
  epa23: { n: 'EPA research update', src: 'EPA research update', tab: 'Table 4', d: 'Newer germ data, with the same infection limit. It sets no bacteria target, because meeting the other targets controls bacteria too.', black: { in: [8, 6.5, 6.5, 0], out: [7.5, 5.5, 5.5, 0] }, grey: { in: [6, 4.5, 4.5, 0], out: [5.5, 3.5, 3.5, 0] }, rain: { in: [0, 1.5, 1.5, 0], out: [0, 1, 1, 0] } },
  daly: { n: 'EPA risk framework, health burden', src: 'EPA risk framework', tab: 'target tables', d: 'Stricter for viruses. Based on the World Health Organization\'s limit for years of healthy life lost.', black: { in: [10, 5.5, 6.5, 5.5], out: [8.5, 5, 6.5, 5.5] }, grey: { in: [7.5, 3, 4, 3.5], out: [6.5, 2.5, 4, 3] }, rain: { in: [0, 1, 0, 3.5], out: [0, .5, 0, 3.5] } },
  infect: { n: 'EPA risk framework, infection', src: 'EPA risk framework', tab: 'target tables', d: 'The strictest set. At most 1 infection for every 10,000 people a year, with EPA\'s own germ data.', black: { in: [11.5, 6.5, 7, 7.5], out: [10.5, 6, 7, 7.5] }, grey: { in: [9, 4, 4.5, 5.5], out: [8.5, 3.5, 4.5, 5.5] }, rain: { in: [0, 2, 0, 5], out: [0, 1.5, 0, 5] } }
};
const STD = {
  id: 'GEN', name: 'General reuse criteria', at: '2026-12-29', rev: 'general-2026-12-29', def: 'nbrc', targets: TARGETS, sources: SRCS,
  // Germ removal each process earns: [virus, Giardia, Cryptosporidium, bacteria]. UV: validated dose in mJ/cm². Chlorine: CT in mg·min/L at 10°C or warmer
  credits: {
    mbr: [1.5, 2, 2, 4], mem: [0, 4, 4, 0], uf: [0, 4, 4, 0],
    uv: [[40, [2, 3, 3, 2], '40 mJ/cm²'], [80, [3.5, 6, 6, 3.5], '80 mJ/cm² (usual after a membrane)'], [100, [4.25, 6, 6, 4.25], '100 mJ/cm²'], [150, [6, 6, 6, 6], '150 mJ/cm²']],
    cl: [[7, [4, 0, 0, 4], 'CT 7'], [10, [4, 0, 0, 4], 'CT 10 (usual)'], [12, [4, 0, 0, 4], 'CT 12 (cold water)'], [16, [4, 0, 0, 4], 'CT 16 (cold water)']]
  },
  creditSrc: { mbr: 'NBRC guidebook, Table 3', mem: 'NBRC guidebook, Table 3. Needs a daily membrane integrity test', uf: 'NBRC guidebook, Table 3. Needs a daily membrane integrity test', uv: 'Onsite system manual, Table 17: validated dose', cl: 'EPA chlorine tables: 4 log of virus. Bacteria get the same credit only after a membrane (NBRC guidebook)' },
  // Limits the treatment must keep to while it runs
  limits: {
    turb: { max: .2, cite: 'EPA 2012 guidelines; NBRC guidebook' }, // after a membrane, as a daily average
    uvt: { min: 65, cite: 'NWRI UV guidelines' }, // UV clarity (transmittance), %
    clTurb: { max: 2, cite: 'EPA 2012 guidelines' }, nh3: { max: 1, cite: 'Onsite system manual' }, ph: { min: 6, max: 9, cite: 'EPA 2012 guidelines' },
    clT: { 7: 10, 10: 5, 12: 1, 16: 1, cite: 'EPA chlorine tables' }, // coldest water, °C, at which this CT still removes 4 log of virus
    clRes: { 7: 1, 10: 1, 12: 1.2, 16: 1.6, cite: 'EPA 2012 guidelines: at least 1 mg/L' }, // free chlorine, mg/L, by CT
    contact: { gal: 100, cite: 'Onsite system manual: baffling factor 0.1' }, // gallons of contact tank for each gallon a minute: CT ÷ (residual × 0.1)
    fixture: { min: .5, cite: 'NSF/ANSI 350: 0.5 to 2.5 mg/L in stored water' }
  },
  // General quality criteria by use. [measure, toilets and laundry, irrigation, cooling tower, source]. key: what the simulator can compare
  quality: [
    ['bod', 'BOD (organic matter)', '10 mg/L average, 25 maximum', '10 mg/L average, 25 maximum', '30 mg/L', 'NSF/ANSI 350; EPA 2012 guidelines'],
    ['tss', 'Suspended solids', '10 mg/L average, 30 maximum', '10 mg/L average, 30 maximum', '30 mg/L', 'NSF/ANSI 350; EPA 2012 guidelines'],
    ['turb', 'Turbidity (cloudiness)', '2 NTU average, 5 maximum', '2 NTU average, 5 maximum', 'None given', 'NSF/ANSI 350; EPA 2012 guidelines'],
    ['ecoli', 'E. coli', '2.2 per 100 mL average, 200 maximum', '2.2 per 100 mL average, 200 maximum', '200 per 100 mL (fecal coliform)', 'NSF/ANSI 350; EPA 2012 guidelines'],
    ['ph', 'pH', '6 to 9', '6 to 9', '6 to 9', 'NSF/ANSI 350; EPA 2012 guidelines'],
    ['cl', 'Chlorine after treatment', 'At least 1 mg/L', 'At least 1 mg/L', 'At least 1 mg/L', 'EPA 2012 guidelines'],
    ['tds', 'Dissolved salts (TDS)', 'None given', 'Under 450 mg/L: no limits. 450 to 2,000: some care. Over 2,000: severe', 'Set by the tower\'s water treatment', 'FAO irrigation guidelines'],
    ['sar', 'Sodium (SAR), sensitive plants', 'Not needed', 'Under 3: no limits. 3 to 9: some care. Over 9: high risk', 'Not needed', 'FAO irrigation guidelines'],
    ['boron', 'Boron, sensitive plants', 'Not needed', 'Under 0.7 mg/L: no limits. 0.7 to 3: some care. Over 3: high risk', 'Not needed', 'FAO irrigation guidelines']
  ],
  // What a plan reviewer usually looks for. how: a check the simulator makes, 'nc' (it can't be calculated here) or 'out' (outside this tool)
  review: [
    ['Germ removal meets the chosen targets', 'NBRC guidebook', 'path'], ['Every use has a published germ target', 'NBRC guidebook', 'uses'],
    ['UV reactor validated at the design dose', 'Onsite system manual', 'nc', 'Ask the manufacturer for the validation report', 'uv'], ['Bioreactor runs within its proven operating range', 'Onsite system manual', 'nc', 'Ask the manufacturer', 'mbr'],
    ['Water after the membrane is clear enough', 'EPA 2012 guidelines; NBRC guidebook', 'c:turb'], ['UV clarity is at least 65%', 'NWRI UV guidelines', 'c:uvt'], ['UV dose is reached at peak flow', 'NBRC guidebook', 'c:dose'], ['Ammonia before chlorine is 1 mg/L or less', 'Onsite system manual', 'c:nh3'], ['pH is between 6 and 9', 'EPA 2012 guidelines', 'c:ph'], ['Water is warm enough for chlorine to work', 'EPA chlorine tables', 'c:clT'], ['Chlorine contact tank is large enough', 'Onsite system manual', 'c:contact'],
    ['Stored water keeps at least 0.5 mg/L of chlorine', 'NSF/ANSI 350', 'resid'], ['E. coli in treated water', 'NSF/ANSI 350', 'nc', 'Take samples and have a lab test them'], ['Mains backup through an air gap', 'NBRC guidebook', 'p:air'], ['Off-target water is diverted automatically', 'NBRC guidebook', 'p:vdiv'], ['Backup power for diversion and alarms', 'Good practice', 'p:backup'], ['UV intensity monitoring', 'NBRC guidebook', 'p:suv'], ['Standby chlorine supply and dosing control', 'NBRC guidebook', 'p:dose'], ['Alarms and automatic shutdown', 'NBRC guidebook', 'p:panel'],
    ['Monitoring: turbidity, UV clarity, chlorine and flow, plus ammonia, pH and temperature for chlorine', 'NBRC guidebook', 'p:sturb,suvt,schl,snh,sph,stemp,sflow'], ['Pipes marked non-potable', 'NBRC guidebook', 'p:lab'],
    ['Approval from the local health or building department', 'NBRC guidebook', 'out'], ['Engineering report and plumbing permits', 'NBRC guidebook', 'out'], ['Operation and maintenance plan with a named operator', 'NBRC guidebook', 'out'], ['Monitoring reports, as often as the permit asks', 'NBRC guidebook', 'out'], ['Signs and valve tags', 'NBRC guidebook', 'out'], ['Cross-connection test before first use', 'NBRC guidebook', 'out'], ['Yearly backflow device test', 'Plumbing codes', 'out']
  ]
};
const setOf = inp => TARGETS[inp && inp.std] ? inp.std : STD.def, targetsOf = inp => TARGETS[setOf(inp)];
const linkOf = cite => (SRCS.find(s => String(cite).startsWith(s[0])) || [])[2] || '';
const old = (at, months) => (Date.now() - Date.parse(at)) / 2629800000 > months;
root.WRRules = { STD, setOf, targetsOf, linkOf, old };
})(typeof window === 'undefined' ? globalThis : window);
