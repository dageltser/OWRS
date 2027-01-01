/* PRODUCT CATALOG. Sizes, prices and ratings copied from the linked pages on the date shown. Blank (null) means not published.
   Lengths in feet, volumes in US gallons, flow in gallons per minute. Listing a product is not an endorsement. */
(function (root) {
const CHK = '2026-12-28', L = [], add = o => L.push({ price: null, chk: CHK, ...o });
const TYPES = {
  plastic: { n: 'Plastic, above ground', max: 12000, est: 1.5 }, steel: { n: 'Corrugated steel with liner', est: 1.1, estNote: 'Estimate from one supplier\'s published ranges for 20,000 to 70,000 gal steel tanks, plus 10%' },
  fga: { n: 'Fiberglass, above ground', est: 3 }, fgu: { n: 'Fiberglass, underground', ug: 1, est: 3.5 }, concrete: { n: 'Precast concrete', est: 1.25, estNote: 'Rough figure for larger concrete tanks from a University of Washington page. Old, so check it' }
};
const S1 = 'https://www.ntotank.com/snyder-vertical-water-tanks', S2 = 'https://cdn.shopify.com/s/files/1/0621/4788/7204/files/Brochure_Final_Print-ready_accent-min.pdf', S3 = 'https://tools.nov.com/Containment-Solutions/assets/aboveground-vertical-water-storage-tanks-(atnk-7003).pdf', S4 = 'https://www.nationalstoragetank.com/product-category/underground-fiberglass/rainwater-collection/', S5 = 'https://www.wilbertprecast.com/?p=2458';
const g = n => n.toLocaleString('en-US');
// gallons, diameter in, height in, price
[[300, 46, 48, 526], [500, 48, 73, 861], [1000, 72, 65, 1459], [1500, 86, 70, 1540], [2500, 96, 90, 2129], [3000, 102, 97, 2613], [5000, 102, 157, 5407], [6500, 120, 152, 7531], [8000, 120, 183, 9762], [10000, 142, 166.5, 14226], [12000, 142, 196.5, 18441]].forEach(([v, d, h, p]) => add({ id: 'pl' + v, kind: 'tank', type: 'plastic', name: g(v) + ' gal', gal: v, d: d / 12, h: h / 12, price: p, src: S1 }));
add({ id: 'pl5000l', kind: 'tank', type: 'plastic', name: '5,000 gal, low', gal: 5000, d: 142 / 12, h: 93 / 12, price: 4590, src: S1 });
// gallons, diameter ft, overall height ft
[[5981, 12, 8.92], [8957, 12, 12.47], [9346, 15, 9.18], [13458, 18, 9.45], [18317, 21, 9.71], [23925, 24, 9.97], [30280, 27, 9.74], [37382, 30, 9.47], [45233, 33, 10.27], [53830, 36, 10.54], [63176, 39, 10.76], [73269, 42, 10.72]].forEach(([v, d, h]) => add({ id: 'st' + v, kind: 'tank', type: 'steel', name: g(v) + ' gal', gal: v, d, h, src: S2 }));
[[1250, 6, 85 / 12], [1500, 6, 8.25], [2000, 6, 127 / 12], [3000, 8, 112 / 12], [4000, 8, 12], [5000, 10, 10.25], [6000, 10, 143 / 12], [8000, 10, 15.25], [10000, 12, 164 / 12], [12000, 12, 194 / 12], [16000, 12, 250 / 12], [20000, 15.5, 16.5]].forEach(([v, d, h]) => add({ id: 'fa' + v, kind: 'tank', type: 'fga', name: g(v) + ' gal', gal: v, d, h, src: S3 }));
// actual gallons, diameter ft, overall length ft
[[5132, 8, 14.75], [10396, 8, 28.75], [15312, 10, 27.75], [20012, 10, 35.75], [25887, 10, 45.75], [30800, 12, 463 / 12], [40089, 12, 595 / 12], [50223, 12, 739 / 12]].forEach(([v, d, l]) => add({ id: 'fu' + v, kind: 'tank', type: 'fgu', name: g(v) + ' gal', gal: v, l, w: d, h: d, src: S4 }));
[[5000, 6.125], [6000, 7.125], [7000, 8.125], [7500, 8.625], [8500, 9.625], [9200, 10.125]].forEach(([v, h]) => add({ id: 'co' + v, kind: 'tank', type: 'concrete', name: g(v) + ' gal', gal: v, l: 17, w: 10, h, src: S5 }));

// UV: rated flow at the rated dose, lowest clarity (UVT) for that rating
[[10, 3200, 120], [20, 3900, 160], [30, 5000, 230]].forEach(([q, p, w]) => add({ id: 'uvg' + q, kind: 'uv', name: `Generic, ${q} gpm`, gpm: q, dose: 40, uvt: 70, price: p, watts: w, ph: 1, cert: 'Assumes NSF/ANSI 55 Class A', src: 'Placeholder based on typical Class A units' }));
const LU = 'https://rcworst.com/collections/all-191', V = 'https://sfpuc.gov/sites/default/files/documents/SF_ONWS_Validated_UV_List_2023.pdf', E = 'https://espwaterproducts.com/collections/nsf-uv-systems', uv = (id, name, gpm, uvt, price, watts, src) => add({ id, kind: 'uv', name, gpm, dose: 40, uvt, price: price ?? null, watts: watts ?? null, cert: 'NSF/ANSI 55 Class A', src: src || V });
uv('lb021', 'Luminor LB6-021A', 1.6, 70, null, 14, LU); uv('lb031', 'Luminor LB6-031A', 2.2, 70, null, 20, LU); uv('lb061', 'Luminor LB6-061A', 3.4, 70, 1176.95, 30, 'https://www.prolampsales.com/products/luminor-lb6061a-blackcomb-uvc-water-purifier-34gpm-34inmnpt-inlet-outlet-nsfclassa'); uv('lb101', 'Luminor LB6-101A', 6.3, 70, null, 49, LU);
uv('vq10', 'Viqua PRO10', 10, 70, 3170.5, 120, E); uv('vq20', 'Viqua PRO20', 20, 70, 3837.75, 160, E); uv('vq30', 'Viqua PRO30', 30, 70, 5027.75, 230, E);
uv('hl15', 'UV Pure Hallett 15xs', 14.6, 75); uv('hl30', 'UV Pure Hallett 30', 27.4, 75); uv('lb401', 'Luminor LBH6-401A', 13, 70);
[['16C', 20], ['26C', 50], ['38C', 100], ['48C', 130]].forEach(([m, q]) => uv('asv' + m, 'Aqua Treatment ASV-' + m, q, 50));

// Rain vortex filters, sized by roof area (sq ft)
add({ id: 'vx150', kind: 'vortex', name: 'WISY WFF 150', roof: 5500, price: 854, src: 'https://rainwatermanagement.com/product/wisy-vortex-fine-filter-wff150/' });
add({ id: 'vx300', kind: 'vortex', name: 'WISY WFF 300', roof: 32290, src: 'https://www.rainwatermanagement.com/products/wisy-vortex-fine-filter-wff-300' });

// Packaged systems. min and max: gallons per day for one unit
const N = 'https://info.nsf.org/Certified/Wastewater/Listings.asp?Standard=350', pk = o => add({ kind: 'pack', ...o });
pk({ id: 'hl300', name: 'Hydraloop H300', water: 'grey', max: 52.8, cert: 'NSF/ANSI 350 Class R', n350: 1, inc: 'Greywater treatment and storage', kwhY: 220, note: 'The maker\'s own pages give up to 95 gal/day. The lower NSF listing is used.', src: N });
pk({ id: 'hl600', name: 'Hydraloop H600', water: 'grey', max: 190, cert: 'NSF/ANSI 350 Class R', n350: 1, inc: 'Greywater treatment, UV and storage, without membranes or chemicals', kwhY: 460, l: 800 / 304.8, w: 695 / 304.8, h: 2080 / 304.8, note: 'NSF lists 260 gal/day. The maker\'s current page gives 190, so that is used.', src: 'https://info.hydraloop.com/?p=9864' });
[['GW1800', 476], ['GW3600', 951], ['GW5400', 1427]].forEach(([m, q]) => pk({ id: 'al' + m, name: 'Intewa Aqualoop ' + m, water: 'grey', max: q, cert: 'NSF/ANSI 350 Class C', n350: 1, inc: 'Membrane bioreactor with filtration and fittings', src: N }));
[[140, 1321], [240, 2642], [340, 3963], [440, 5284], [540, 6605], [640, 7926]].forEach(([m, q]) => pk({ id: 'dh' + m, name: 'Dehoust GWtec ' + m, water: 'grey', max: q, cert: 'NSF/ANSI 350 Class C (maker\'s statement)', n350: 1, inc: 'Screening, bioreactor, ultrafiltration, UV and storage', note: 'The maker offers a version for sites with pathogen targets. Ask for its credits.', src: 'https://www.dehoust.com/en-US/Graywater' }));
[['0.5', 500], ['1.0', 1000], ['1.5', 1500]].forEach(([m, q]) => pk({ id: 'bb' + m, name: 'BioMicrobics BioBarrier MBR ' + m, water: 'grey,black', max: q, cert: 'NSF/ANSI 350 Class R, wastewater', n350: 1, inc: 'Membrane bioreactor', src: N }));
[['OW-15', 15000, 66], ['OW-30', 30000, 66], ['OW-45', 45000, 80], ['OW-60', 60000, 80]].forEach(([m, q, w]) => pk({ id: 'ep' + m, name: 'Epic Cleantec OneWater ' + m, water: 'grey', max: q, inc: 'Prefiltration, biological treatment, membrane filtration and disinfection', l: 100 / 12, w: w / 12, h: 7.5, src: 'https://epiccleantec.com/products/onewater-system' }));
pk({ id: 'wa', name: 'Wahaso greywater system', water: 'grey', min: 2000, max: 200000, scale: 1, cert: 'NSF/ANSI 350 and IAPMO IGC 324 (maker\'s statement)', n350: 1, inc: 'Settling, disk filter, media filter, carbon, and chlorine or UV', note: 'Sized by project. Model sizes aren\'t published.', src: 'https://wahaso.com/greywater-harvesting-systems/' });

const KEYS = ['id', 'kind', 'type', 'name', 'gal', 'd', 'l', 'w', 'h', 'price', 'gpm', 'dose', 'uvt', 'watts', 'roof', 'water', 'min', 'max', 'cert', 'n350', 'inc', 'kwhY', 'note', 'src', 'chk'];
root.WRCat = { LIST: L, TYPES, KEYS, user: [], all: k => L.concat(root.WRCat.user).filter(x => !k || x.kind === k), get: id => L.concat(root.WRCat.user).find(x => x.id === id) };
})(typeof window === 'undefined' ? globalThis : window);
