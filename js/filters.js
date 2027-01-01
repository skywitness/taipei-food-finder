// 篩選邏輯。沒有任何畫面或網路程式，所以 tests/ 可以直接測。
// 每個條件的結果有三種：true 符合、false 不符合、null 是 Google 沒有這項資料。

export const DISTRICTS = ['中正區', '大同區', '中山區', '松山區', '大安區', '萬華區', '信義區', '士林區', '北投區', '內湖區', '南港區', '文山區'];

// 捷運站的大約位置，只用來當搜尋圓心。
export const STATIONS = [
  ['台北車站', 25.0478, 121.5170], ['中山', 25.0527, 121.5204], ['西門', 25.0421, 121.5083],
  ['東門（永康街）', 25.0339, 121.5287], ['古亭', 25.0264, 121.5229], ['公館', 25.0148, 121.5342],
  ['忠孝復興', 25.0416, 121.5439], ['忠孝敦化', 25.0415, 121.5511], ['信義安和', 25.0332, 121.5528],
  ['市政府', 25.0411, 121.5652], ['台北101/世貿', 25.0330, 121.5631], ['南京復興', 25.0520, 121.5440],
  ['行天宮', 25.0598, 121.5332], ['民權西路', 25.0627, 121.5193], ['松山', 25.0500, 121.5777],
  ['士林', 25.0935, 121.5262], ['石牌', 25.1146, 121.5156], ['北投', 25.1318, 121.4986],
  ['西湖', 25.0822, 121.5671], ['內湖', 25.0837, 121.5943], ['南港展覽館', 25.0553, 121.6175], ['木柵', 24.9982, 121.5731],
].map(([label, lat, lng]) => ({ label, lat, lng }));

// [畫面文字, 送給 Google 的搜尋字, Google 類型]。類型出自 Places API 的 Table A。
export const CUISINE_GROUPS = [
  ['台灣與中式', [
    ['台菜', '台菜餐廳', 'taiwanese_restaurant'], ['小吃', '台灣小吃', 'restaurant'], ['熱炒', '熱炒店', 'restaurant'],
    ['火鍋', '火鍋', 'hot_pot_restaurant'], ['牛肉麵', '牛肉麵', 'chinese_noodle_restaurant'], ['餃子小籠包', '小籠包 餃子', 'dumpling_restaurant'],
    ['港式飲茶', '港式飲茶', 'dim_sum_restaurant'], ['粵菜', '粵菜', 'cantonese_restaurant'], ['川菜', '川菜', 'chinese_restaurant'], ['其他中菜', '中式餐廳', 'chinese_restaurant'],
  ]],
  ['日韓', [
    ['日本料理', '日本料理', 'japanese_restaurant'], ['壽司', '壽司', 'sushi_restaurant'], ['拉麵', '拉麵', 'ramen_restaurant'],
    ['居酒屋', '居酒屋', 'japanese_izakaya_restaurant'], ['燒肉', '日式燒肉', 'yakiniku_restaurant'], ['串燒', '串燒', 'yakitori_restaurant'],
    ['炸豬排', '日式炸豬排', 'tonkatsu_restaurant'], ['日式咖哩', '日式咖哩', 'japanese_curry_restaurant'], ['韓式', '韓式料理', 'korean_restaurant'], ['韓式烤肉', '韓式烤肉', 'korean_barbecue_restaurant'],
  ]],
  ['東南亞與南亞', [
    ['泰式', '泰式料理', 'thai_restaurant'], ['越南', '越南料理', 'vietnamese_restaurant'], ['馬來西亞', '馬來西亞料理', 'malaysian_restaurant'],
    ['印尼', '印尼料理', 'indonesian_restaurant'], ['印度', '印度料理', 'indian_restaurant'],
  ]],
  ['西式', [
    ['義式', '義式餐廳', 'italian_restaurant'], ['披薩', '披薩', 'pizza_restaurant'], ['法式', '法式餐廳', 'french_restaurant'],
    ['美式', '美式餐廳', 'american_restaurant'], ['漢堡', '漢堡', 'hamburger_restaurant'], ['牛排', '牛排館', 'steak_house'],
    ['西班牙', '西班牙餐廳', 'spanish_restaurant'], ['墨西哥', '墨西哥餐廳', 'mexican_restaurant'], ['地中海', '地中海料理', 'mediterranean_restaurant'],
  ]],
  ['飲食需求與形式', [
    ['素食', '素食餐廳', 'vegetarian_restaurant'], ['純素', '純素 vegan 餐廳', 'vegan_restaurant'], ['清真', '清真 halal 餐廳', 'halal_restaurant'],
    ['海鮮', '海鮮餐廳', 'seafood_restaurant'], ['吃到飽', '吃到飽', 'buffet_restaurant'], ['高級餐廳', '高級餐廳 fine dining', 'fine_dining_restaurant'],
    ['早餐', '早餐店', 'breakfast_restaurant'], ['早午餐', '早午餐', 'brunch_restaurant'],
  ]],
  ['咖啡、甜點與酒', [
    ['咖啡', '咖啡廳', 'cafe'], ['甜點', '甜點店', 'dessert_shop'], ['冰品', '冰店', 'ice_cream_shop'], ['茶館', '茶館', 'tea_house'],
    ['麵包', '麵包店', 'bakery'], ['酒吧', '酒吧', 'bar'], ['餐酒館', '餐酒館', 'bistro'],
  ]],
];
export const CUISINES = Object.fromEntries(CUISINE_GROUPS.flatMap(([, list]) => list.map(([k, q, type]) => [k, { q, type }])));

const anyOf = (obj, keys) => {
  if (!obj) return undefined;
  const v = keys.map(k => obj[k]);
  if (v.includes(true)) return true;
  return v.every(x => x === false) ? false : undefined;
};
const field = k => p => p[k];
const pay = k => p => p.paymentOptions?.[k];
const access = k => p => p.accessibilityOptions?.[k];
const park = (...ks) => p => anyOf(p.parkingOptions, ks);

export const FEATURE_GROUPS = [
  ['用餐方式', [
    ['dineIn', '內用', field('dineIn')], ['takeout', '外帶', field('takeout')], ['delivery', '外送', field('delivery')],
    ['curbside', '路邊取餐', field('curbsidePickup')], ['reservable', '可訂位', field('reservable')],
  ]],
  ['供應餐點', [
    ['breakfast', '早餐', field('servesBreakfast')], ['brunch', '早午餐', field('servesBrunch')], ['lunch', '午餐', field('servesLunch')],
    ['dinner', '晚餐', field('servesDinner')], ['vegetarian', '素食選項', field('servesVegetarianFood')], ['dessert', '甜點', field('servesDessert')],
    ['coffee', '咖啡', field('servesCoffee')], ['beer', '啤酒', field('servesBeer')], ['wine', '葡萄酒', field('servesWine')], ['cocktails', '調酒', field('servesCocktails')],
  ]],
  ['場合與環境', [
    ['groups', '適合多人', field('goodForGroups')], ['children', '適合兒童', field('goodForChildren')], ['kidsMenu', '兒童餐', field('menuForChildren')],
    ['dogs', '可帶狗', field('allowsDogs')], ['outdoor', '戶外座位', field('outdoorSeating')], ['music', '現場音樂', field('liveMusic')],
    ['sports', '看球賽', field('goodForWatchingSports')], ['restroom', '有洗手間', field('restroom')],
  ]],
  ['付款', [
    ['credit', '收信用卡', pay('acceptsCreditCards')], ['debit', '收簽帳卡', pay('acceptsDebitCards')],
    ['nfc', '手機感應付款', pay('acceptsNfc')], ['cashOnly', '只收現金', pay('acceptsCashOnly')],
  ]],
  ['停車', [
    ['parking', '有停車位', park('freeParkingLot', 'paidParkingLot', 'freeStreetParking', 'paidStreetParking', 'freeGarageParking', 'paidGarageParking', 'valetParking')],
    ['freeParking', '免費停車', park('freeParkingLot', 'freeStreetParking', 'freeGarageParking')], ['valet', '代客停車', park('valetParking')],
  ]],
  ['無障礙', [
    ['wcEntrance', '無障礙入口', access('wheelchairAccessibleEntrance')], ['wcSeating', '無障礙座位', access('wheelchairAccessibleSeating')],
    ['wcRestroom', '無障礙洗手間', access('wheelchairAccessibleRestroom')], ['wcParking', '無障礙車位', access('wheelchairAccessibleParking')],
  ]],
];
export const FEATURES = Object.fromEntries(FEATURE_GROUPS.flatMap(([, list]) => list.map(([k, label, get]) => [k, { label, get }])));

export const LEVELS = [['PRICE_LEVEL_INEXPENSIVE', '$'], ['PRICE_LEVEL_MODERATE', '$$'], ['PRICE_LEVEL_EXPENSIVE', '$$$'], ['PRICE_LEVEL_VERY_EXPENSIVE', '$$$$']];
export const DAYS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

export const DEFAULTS = {
  where: 'district', districts: [], near: null, radius: 800, cuisines: [], kw: '', depth: 2,
  minRating: 0, minReviews: 0, maxReviews: 0, levels: [], budMin: '', budMax: '',
  time: 'any', day: 5, hm: '19:00', stay: 0, feat: {}, featMode: 'all', types: {}, notKw: '', unknown: 'show', sort: 'google',
};

// 三態合併：有 false 就是 false，否則有 null 就是 null。
export const all = list => list.includes(false) ? false : list.includes(null) ? null : true;
export const some = list => list.includes(true) ? true : list.includes(null) ? null : false;
const known = v => v === undefined || v === null ? null : v;

export function distance(a, b) {
  const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

const WEEK = 10080;
export const taipeiNow = (ms = Date.now()) => { const d = new Date(ms + 288e5); return d.getUTCDay() * 1440 + d.getUTCHours() * 60 + d.getUTCMinutes(); };

// 回傳 { open, left }；left 是還會開幾分鐘，24 小時營業是 Infinity。沒有資料時回傳 null。
export function openAt(p, weekMinute) {
  const periods = p.currentOpeningHours?.periods ?? p.regularOpeningHours?.periods;
  if (!periods) return null;
  let left = -1;
  for (const { open, close } of periods) {
    if (!open) continue;
    if (!close) return { open: true, left: Infinity };
    const at = x => x.day * 1440 + (x.hour ?? 0) * 60 + (x.minute ?? 0);
    const o = at({ day: 0, ...open }); let c = at({ day: 0, ...close });
    if (c <= o) c += WEEK;
    for (const t of [weekMinute, weekMinute + WEEK]) if (o <= t && t < c) left = Math.max(left, c - t);
  }
  return { open: left >= 0, left: Math.max(left, 0) };
}

export function wantedMinute(s, nowMinute) {
  if (s.time === 'now') return nowMinute;
  const [h, m] = (s.hm || '19:00').split(':').map(Number);
  return s.day * 1440 + h * 60 + m;
}

const twd = m => m && (!m.currencyCode || m.currencyCode === 'TWD') ? Number(m.units ?? 0) : null;
export function budget(p) {
  const lo = twd(p.priceRange?.startPrice), hi = twd(p.priceRange?.endPrice);
  return lo === null && hi === null ? null : { lo: lo ?? 0, hi: hi ?? Infinity };
}

export const districtOf = p => DISTRICTS.find(d => (p.formattedAddress || '').includes(d)) || '';
const words = s => (s || '').split(/[\s,，、]+/).filter(Boolean).map(w => w.toLowerCase());

// 回傳這家店對每一個已啟用條件的結果：[{ label, ok }]
export function check(p, s, nowMinute) {
  const out = [], add = (label, ok) => out.push({ label, ok });
  if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') add('營業中的店家', false);
  if (s.where === 'near' && s.near) add('距離', p.location ? distance(s.near, p.location) <= s.radius : null);
  if (s.where === 'district') {
    const a = p.formattedAddress;
    add('行政區', !a ? null : s.districts.length ? s.districts.some(d => a.includes(d)) && /[台臺]北市/.test(a) : /[台臺]北市/.test(a));
  }
  if (s.minRating) add('評分', p.rating == null ? null : p.rating >= s.minRating - 1e-9);
  if (s.minReviews) add('評論數', p.userRatingCount == null ? null : p.userRatingCount >= s.minReviews);
  if (s.maxReviews) add('評論數', p.userRatingCount == null ? null : p.userRatingCount <= s.maxReviews);
  if (s.levels.length) add('價位', !p.priceLevel || p.priceLevel === 'PRICE_LEVEL_UNSPECIFIED' ? null : s.levels.includes(p.priceLevel));
  const min = Number(s.budMin) || 0, max = Number(s.budMax) || 0;
  if (min || max) { const b = budget(p); add('每人預算', b && (!max || b.lo < max) && (!min || b.hi > min)); }
  if (s.time !== 'any') { const o = openAt(p, wantedMinute(s, nowMinute)); add('營業時間', o && o.open && o.left >= (s.stay || 0)); }
  const want = [], avoid = [];
  for (const [k, v] of Object.entries(s.feat)) if (FEATURES[k]) (v > 0 ? want : avoid).push(k);
  const val = k => known(FEATURES[k].get(p));
  if (s.featMode === 'any' && want.length > 1) add(want.map(k => FEATURES[k].label).join('或'), some(want.map(val)));
  else want.forEach(k => add(FEATURES[k].label, val(k)));
  avoid.forEach(k => { const v = val(k); add('不要' + FEATURES[k].label, v === null ? null : !v); });
  const only = Object.keys(s.types).filter(t => s.types[t] > 0), not = Object.keys(s.types).filter(t => s.types[t] < 0), type = p.typeLabel || '';
  if (only.length) add('店家類型', type ? only.includes(type) : null);
  if (not.length) add('店家類型', type ? !not.includes(type) : null);
  const bad = words(s.notKw), name = (p.name || '').toLowerCase();
  if (bad.length) add('排除的字', !bad.some(w => name.includes(w) || type.toLowerCase().includes(w)));
  return out;
}

export function judge(p, s, nowMinute) {
  const c = check(p, s, nowMinute);
  return { ok: all(c.map(x => x.ok)), missing: [...new Set(c.filter(x => x.ok === null).map(x => x.label))] };
}

// 評論少的店往 4.0 靠，避免 3 則評論的 5.0 排第一。
export const steady = p => p.rating == null ? 0 : (p.rating * (p.userRatingCount || 0) + 4 * 100) / ((p.userRatingCount || 0) + 100);

export function apply(places, s, nowMinute = taipeiNow()) {
  const yes = [], maybe = []; let no = 0;
  for (const p of places) {
    const j = judge(p, s, nowMinute);
    if (j.ok === false) no++; else (j.ok ? yes : maybe).push({ p, missing: j.missing });
  }
  const at = s.time === 'any' ? nowMinute : wantedMinute(s, nowMinute), num = v => v == null ? Infinity : v;
  const key = {
    google: null,
    steady: x => -steady(x), rating: x => -(x.rating ?? 0), reviews: x => -(x.userRatingCount ?? 0),
    cheap: x => { const b = budget(x); return b ? b.lo + (b.hi === Infinity ? 5000 : b.hi) : Infinity; },
    near: x => s.near && x.location ? distance(s.near, x.location) : Infinity,
    late: x => { const o = openAt(x, at); return o && o.open ? -o.left : Infinity; },
  }[s.sort];
  if (key) for (const l of [yes, maybe]) {
    const k = new Map(l.map(x => [x, num(key(x.p))]));
    l.sort((a, b) => k.get(a) === k.get(b) ? 0 : k.get(a) - k.get(b));
  }
  return { yes, maybe: s.unknown === 'hide' ? [] : maybe, hiddenUnknown: s.unknown === 'hide' ? maybe.length : 0, no };
}

// 已啟用的篩選數量，顯示在按鈕上。
export const activeCount = s => (s.minRating > 0) + (s.minReviews > 0) + (s.maxReviews > 0) + (s.levels.length > 0) + (!!s.budMin || !!s.budMax) + (s.time !== 'any') + Object.keys(s.feat).length + Object.keys(s.types).length + (words(s.notKw).length > 0);
