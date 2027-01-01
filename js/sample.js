// 示範資料：全部由程式編造，不是真的餐廳。格式和 Places API 的回覆相同，用來試介面和篩選。
import { CUISINE_GROUPS, DISTRICTS, STATIONS, distance } from './filters.js';
import { normalize } from './google.js';

let seed = 20270101;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = a => a[Math.floor(rnd() * a.length)];
const maybe = (yes, unknown = 0.2) => rnd() < unknown ? undefined : rnd() < yes;
const CENTER = { 中正區: 0, 大同區: 13, 中山區: 1, 松山區: 14, 大安區: 7, 萬華區: 2, 信義區: 9, 士林區: 15, 北投區: 17, 內湖區: 19, 南港區: 20, 文山區: 21 };
const FOODS = CUISINE_GROUPS.flatMap(([, l]) => l);

function hours() {
  const kind = rnd();
  if (kind < 0.08) return undefined;
  if (kind < 0.12) return [{ open: { day: 0, hour: 0, minute: 0 } }];
  const off = rnd() < 0.5 ? Math.floor(rnd() * 7) : -1, late = rnd() < 0.25, split = rnd() < 0.45, out = [];
  for (let d = 0; d < 7; d++) {
    if (d === off) continue;
    const end = late ? { day: (d + 1) % 7, hour: 1, minute: 30 } : { day: d, hour: pick([20, 21, 22]), minute: pick([0, 30]) };
    if (split) out.push({ open: { day: d, hour: 11, minute: 30 }, close: { day: d, hour: 14, minute: 0 } }, { open: { day: d, hour: 17, minute: 0 }, close: end });
    else out.push({ open: { day: d, hour: late ? 17 : 11, minute: 0 }, close: end });
  }
  return out;
}

const RAW = [];
for (let i = 0; i < 240; i++) {
  const [label, , type] = FOODS[i % FOODS.length], district = DISTRICTS[(i * 5 + Math.floor(i / 12)) % 12], c = STATIONS[CENTER[district]];
  const level = Math.floor(rnd() ** 1.4 * 4), lo = [100, 300, 800, 1800][level], periods = hours(), bar = /酒|居酒屋|熱炒|串燒/.test(label);
  RAW.push({
    label, district,
    id: 'sample-' + i, displayName: { text: `示範${label} ${String(i + 1).padStart(3, '0')} 號` }, primaryType: type, primaryTypeDisplayName: { text: label },
    formattedAddress: `台北市${district}示範路 ${i + 1} 號（虛構）`, businessStatus: 'OPERATIONAL',
    location: { latitude: c.lat + (rnd() - 0.5) * 0.018, longitude: c.lng + (rnd() - 0.5) * 0.018 },
    rating: rnd() < 0.05 ? undefined : Math.round((3.4 + rnd() * 1.5) * 10) / 10, userRatingCount: Math.round(8 + rnd() ** 3 * 4000),
    priceLevel: rnd() < 0.25 ? undefined : ['PRICE_LEVEL_INEXPENSIVE', 'PRICE_LEVEL_MODERATE', 'PRICE_LEVEL_EXPENSIVE', 'PRICE_LEVEL_VERY_EXPENSIVE'][level],
    priceRange: rnd() < 0.2 ? undefined : { startPrice: { currencyCode: 'TWD', units: String(lo) }, endPrice: level === 3 ? undefined : { currencyCode: 'TWD', units: String(lo * 2) } },
    regularOpeningHours: periods && { periods },
    dineIn: maybe(0.95, 0.05), takeout: maybe(0.7), delivery: maybe(0.45), curbsidePickup: maybe(0.1, 0.5), reservable: maybe(level > 0 ? 0.8 : 0.25),
    servesBreakfast: maybe(/早/.test(label) ? 1 : 0.1), servesBrunch: maybe(/早|咖啡/.test(label) ? 0.9 : 0.1), servesLunch: maybe(0.85), servesDinner: maybe(0.9),
    servesVegetarianFood: maybe(/素/.test(label) ? 1 : 0.4, 0.3), servesDessert: maybe(0.45), servesCoffee: maybe(/咖啡|早/.test(label) ? 1 : 0.3),
    servesBeer: maybe(bar ? 1 : 0.5), servesWine: maybe(level > 1 ? 0.8 : 0.2), servesCocktails: maybe(bar ? 0.8 : 0.15),
    goodForGroups: maybe(0.6), goodForChildren: maybe(0.6), menuForChildren: maybe(0.2, 0.4), allowsDogs: maybe(0.25, 0.45), outdoorSeating: maybe(0.2), liveMusic: maybe(0.06),
    goodForWatchingSports: maybe(bar ? 0.4 : 0.05, 0.4), restroom: maybe(0.85),
    paymentOptions: { acceptsCreditCards: maybe(level > 0 ? 0.85 : 0.35), acceptsDebitCards: maybe(0.5), acceptsNfc: maybe(0.5), acceptsCashOnly: maybe(level > 0 ? 0.05 : 0.45) },
    parkingOptions: rnd() < 0.3 ? undefined : { freeParkingLot: rnd() < 0.08, paidParkingLot: rnd() < 0.4, freeStreetParking: rnd() < 0.08, paidStreetParking: rnd() < 0.5, valetParking: rnd() < 0.05, freeGarageParking: false, paidGarageParking: rnd() < 0.2 },
    accessibilityOptions: { wheelchairAccessibleEntrance: maybe(0.5), wheelchairAccessibleSeating: maybe(0.45), wheelchairAccessibleRestroom: maybe(0.3), wheelchairAccessibleParking: maybe(0.2) },
  });
}

export function sampleSearch(s) {
  const kw = (s.kw || '').trim();
  const list = RAW.filter(r => (!s.cuisines.length || s.cuisines.includes(r.label)) && (!kw || r.displayName.text.includes(kw)) &&
    (s.where === 'near' ? !s.near || distance(s.near, { lat: r.location.latitude, lng: r.location.longitude }) <= s.radius : !s.districts.length || s.districts.includes(r.district)));
  return { places: list.map(({ label, district, ...r }) => normalize(r)), error: null, more: false };
}
export const sampleAnswer = q => ({
  summary: `這是示範回答，不是真的餐廳。接上金鑰後，「${q}」會由 Google 地圖 MCP 回答，內容大致像這樣：${RAW[0].displayName.text}適合約會，可以訂位 [0]；${RAW[1].displayName.text}座位寬敞，適合多人聚餐 [1]。`,
  places: RAW.slice(0, 2).map(r => ({ id: r.id, url: '', title: r.displayName.text })),
});
export const sampleDetails = ids => ({ places: RAW.filter(r => ids.includes(r.id)).map(({ label, district, ...r }) => normalize(r)), error: null, more: false });
