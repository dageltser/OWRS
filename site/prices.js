/* PRICES. Every cost the simulator assumes, kept apart from the calculations. Change a number here, change its source, and set `at` to the date you checked it. */
(function (root) {
const PH = 'Placeholder: rough estimate, replace with a quote', AUS = 'https://www.austintexas.gov/sites/default/files/files/Water/Onsite%20Water%20Reuse%20System/PART_1_pg_1_15_Executive_Summary_and_System_Summary_by_Typology.pdf';
root.WRPrices = {
  at: '2026-12-29',
  // Separate plumbing, $ per square foot of floor: [purple supply pipes only, supply pipes and separate drains]. An average from one study, not a price
  pipes: {
    src: 'Austin Water Dual Plumbing Study (FGM Architects, March 2024), September 2023 prices', url: AUS,
    multifamily: [[3, 4.72, 7.61, 'suburban apartment and fourplex'], [7, 4.72, 8.51, 'suburban and mid-rise apartments'], [999, 2.7, 4.86, 'high-rise apartment', 1]], hotel: [[999, 1.92, 3.01, 'mid-rise and high-rise hotels']], office: [[7, .79, 1.42, 'mid-rise office', 1], [999, .41, .74, 'high-rise office', 1]],
    foot: { '¾': 27.41, '1': 34.24, '1¼': 44.6, '1½': 51.01 } // pipe plus insulation, $ per foot
  },
  // Treatment units: fixed price, price per m³/day of capacity, yearly parts and service, lifespan in years
  units: { screen: [2000, 40, 300, 10], media: [6000, 300, 900, 15], mem: [30000, 1500, 4000, 10], mbr: [80000, 3500, 9000, 15], uv: [8000, 150, 1200, 10], cl: [6000, 50, 1500, 10], vortex: [900, 0, 150, 20], cart: [800, 30, 600, 10], gac: [4000, 200, 1500, 15], uf: [30000, 1500, 4000, 10], ro: [25000, 900, 5000, 10], mbbr: [40000, 1800, 5000, 20], ffb: [35000, 1600, 4000, 20], biof: [12000, 2500, 1500, 15], wet: [15000, 2500, 2500, 25], oz: [20000, 300, 2500, 10], pack: [0, 0, 6000, 15] },
  unitSrc: PH,
  tank: [4000, 700, 300], // fixed price, price per m³, yearly upkeep
  // Pumps, valves, sensors and controls: [price each, yearly parts and service]
  parts: { ptank: [1500, 50], dose: [4500, 400], blow: [6000, 300], aer: [299, 80], mixp: [1342, 80], eq: [4000, 100], sludge: [3500, 100], ff: [900, 100], lint: [1200, 300], grease: [3500, 600], air: [1200, 50], panel: [18000, 500], psup: [3000, 0], backup: [2500, 100], vdiv: [1500, 60], vshut: [150, 0], vchk: [200, 0], vsol: [350, 20], vprv: [1200, 50], vbyp: [300, 0], vbf: [900, 200], slev: [600, 30], sflow: [1200, 50], spres: [400, 20], sturb: [3000, 300], schl: [3000, 500], suv: [0, 0], suvt: [6000, 500], snh: [12000, 1500], sph: [900, 200], stemp: [250, 20], tap: [100, 0], lab: [150, 0], ctank: [0, 100] },
  pumps: { boost: [8965, 'Scaled from one published price: Grundfos 1 hp set, $8,964.70 (fergusonhome.com, December 2026)'], lift: [1342, 'Scaled from one published price: Liberty 1 hp sump set, $1,341.75 (walmart.com, December 2026)'], tpump: [1500, PH] },
  // Added to the cost of the system, as a share. [value, source, status]
  fees: {
    design: [.25, 'Engineering, legal and administration at 25% of construction, as used for the Central Coast Blue recycled water project (Grover Beach) and for engineering and construction management on Pure Water Southern California (2025). Both are large public projects, so ask for a fee proposal', 'src'],
    comm: [.03, 'Placeholder: no published figure found for commissioning a building system. Ask the vendor and engineer', 'ph'],
    cont: [.3, 'Usual at feasibility stage: 30% in the East Waterway study under EPA cost guidance, and in FHWA guidance for early design', 'src']
  },
  // Yearly running costs that don't belong to one piece of equipment
  run: {
    lab: [10000, 'Washington State Department of Health, Small Business Economic Impact Statement (2026): at least $10,000 a year for laboratory testing. Used for greywater and blackwater', 'src', 'https://doh.wa.gov/sites/default/files/2026-08/SBEIS-OnsiteNonpotableWaterSystems.pdf'],
    labr: [3480, 'Derived for rainwater: 24 heterotrophic plate counts a year, monthly at two places (Washington WAC 246-275-500), at $25 each (San Francisco PUC lab fees, 2026-27), plus 12 sampling visits of 2 hours at $120 an hour (Guadalupe-Blanco River Authority lab fees). Ask a local lab', 'der', 'https://www.sfpuc.gov/sites/default/files/documents/WQD-LaboratoryFeeSchedule_FY26-27.pdf'],
    permit: [2000, 'Placeholder: yearly permit and reporting fees. Ask the local authority', 'ph'], chlorine: [6, 'Placeholder: price per kg of chlorine delivered as liquid bleach. Ask a chemical supplier', 'ph']
  },
  // Published projects to compare with. cap and om in dollars, gpd: capacity
  projects: [
    { n: 'California State Water Board estimate, greywater', cap: [3e5, 5e5], om: [2e4, 66e3], gpd: [5000, 15000], w: 'grey', note: 'Includes design fees, wiring and installation. Not separate pipes', url: 'https://www.waterboards.ca.gov/drinking_water/certlic/drinkingwater/docs/2025/isorappceia_otnwsregs.pdf', y: 2025 },
    { n: 'California State Water Board estimate, roof water', cap: [2e5, 3.5e5], om: [15e3, 4e4], gpd: [43200, 86400], w: 'rain', note: 'Includes design fees, wiring and installation. Not separate pipes', url: 'https://www.waterboards.ca.gov/drinking_water/certlic/drinkingwater/docs/2025/isorappceia_otnwsregs.pdf', y: 2025 },
    { n: 'Washington State estimate, greywater in a mixed-use tower', cap: [2.3e6, 2.3e6], gpd: [12000, 12000], w: 'grey', note: '520 residents and 590 workers. Includes distribution pipes', url: 'https://doh.wa.gov/sites/default/files/2026-08/SBEIS-OnsiteNonpotableWaterSystems.pdf', y: 2026 },
    { n: 'Washington State estimate, blackwater in a mixed-use tower', cap: [1.8e6, 1.8e6], gpd: [14000, 14000], w: 'black', note: '520 residents and 590 workers. Includes distribution pipes', url: 'https://doh.wa.gov/sites/default/files/2026-08/SBEIS-OnsiteNonpotableWaterSystems.pdf', y: 2026 },
    { n: 'Denver Water headquarters, rain and blackwater', cap: [1.83e6, 1.83e6], om: [127e3, 127e3], gpd: [7000, 7000], w: 'black', note: 'Built project', url: 'https://www.sfpuc.gov/sites/default/files/construction-and-contracts/design-guidelines/3.%20Case%20Studies%20Around%20the%20World_2021.pdf', y: 2021 },
    { n: '1 Bligh Street, Sydney, blackwater', cap: [7.8e5, 7.8e5], om: [65e3, 65e3], gpd: [26500, 26500], w: 'black', note: 'Built project', url: 'https://www.sfpuc.gov/sites/default/files/construction-and-contracts/design-guidelines/3.%20Case%20Studies%20Around%20the%20World_2021.pdf', y: 2021 }
  ]
};
})(typeof window === 'undefined' ? globalThis : window);
