// 篩選邏輯。沒有任何畫面或網路程式，所以 tests/ 可以直接測。
// 每個條件的結果有三種：true 符合、false 不符合、null 是資料沒有標示。

export const DISTRICTS = ['中正區', '大同區', '中山區', '松山區', '大安區', '萬華區', '信義區', '士林區', '北投區', '內湖區', '南港區', '文山區'];
export const KINDS = [['restaurant', '餐廳'], ['cafe', '咖啡廳'], ['fast_food', '速食與小吃'], ['bar', '酒吧'], ['food_court', '美食街'], ['ice_cream', '冰店'], ['other', '其他']];
export const DAYS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

export const FEATURE_GROUPS = [
  ['用餐方式', [['takeaway', '外帶'], ['delivery', '外送'], ['indoor', '店內座位'], ['outdoor', '戶外座位'], ['reserve', '可訂位'], ['drive', '得來速']]],
  ['飲食需求', [['veg', '有素食'], ['vegan', '有純素'], ['halal', '有清真']]],
  ['環境設備', [['wifi', '無線網路'], ['ac', '有冷氣'], ['nosmoke', '全面禁菸'], ['toilet', '有洗手間'], ['dog', '可帶狗'], ['diaper', '尿布台']]],
  ['付款', [['card', '收信用卡'], ['cash', '收現金'], ['mobile', '行動支付']]],
  ['無障礙', [['wheel', '輪椅可進入'], ['wheelwc', '無障礙洗手間']]],
  ['店家資訊', [['chain', '連鎖店'], ['phone', '有電話'], ['web', '有網站']]],
];
export const FEATURES = Object.fromEntries(FEATURE_GROUPS.flatMap(([, l]) => l));

export const DEFAULTS = {
  where: 'district', districts: [], near: null, radius: 800, mrt: 0, cuisines: [], noCuisines: [], kw: '', kinds: [], grade: 'any',
  time: 'any', day: 5, hm: '19:00', stay: 0, feat: {}, featMode: 'all', notKw: '', unknown: 'show', sort: 'full',
};

// 三態合併：有 false 就是 false，否則有 null 就是 null。
export const all = list => list.includes(false) ? false : list.includes(null) ? null : true;
export const some = list => list.includes(true) ? true : list.includes(null) ? null : false;

export function distance(a, b) {
  const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

const WEEK = 10080;
export const taipeiNow = (ms = Date.now()) => { const d = new Date(ms + 288e5); return d.getUTCDay() * 1440 + d.getUTCHours() * 60 + d.getUTCMinutes(); };

// 回傳 { open, left }；left 是還會開幾分鐘，整週都開是 Infinity。沒有資料時回傳 null。
export function openAt(p, weekMinute) {
  if (!p.hours) return null;
  if (p.hours.length === 1 && p.hours[0][1] - p.hours[0][0] >= WEEK) return { open: true, left: Infinity };
  let left = -1, t = weekMinute;
  const until = m => { let best = -1; for (const [o, c] of p.hours) for (const x of [m, m + WEEK]) if (o <= x && x < c) best = Math.max(best, c - x); return best; };
  // 24:00 接隔天 00:00 算連續營業
  for (let i = 0; i < 8; i++) { const more = until(t % WEEK); if (more < 0) break; left = Math.max(left, 0) + more; t += more; }
  return left < 0 ? { open: false, left: 0 } : { open: true, left: left >= WEEK ? Infinity : left };
}
export function wantedMinute(s, nowMinute) {
  if (s.time === 'now') return nowMinute;
  const [h, m] = (s.hm || '19:00').split(':').map(Number);
  return s.day * 1440 + h * 60 + m;
}

const words = s => (s || '').split(/[\s,，、]+/).filter(Boolean).map(w => w.toLowerCase().replace(/臺/g, '台'));
const text = p => p.find ??= [p.name, p.en, p.brand, p.addr, p.district].filter(Boolean).join(' ').toLowerCase().replace(/臺/g, '台');
export const feature = (p, k) => p.feat[k] ?? null;

// 回傳這家店對每一個已啟用條件的結果：[{ label, ok }]
export function check(p, s, nowMinute) {
  const out = [], add = (label, ok) => out.push({ label, ok });
  if (s.where === 'district' && s.districts.length) add('行政區', p.district ? s.districts.includes(p.district) : null);
  if (s.where === 'near' && s.near) add('位置', p.loc ? distance(s.near, p.loc) <= s.radius : null);
  if (s.mrt) add('離捷運站多遠', p.mrt ? p.mrt.m <= s.mrt : null);
  if (s.kinds.length) add('店型', s.kinds.includes(p.kind));
  if (s.cuisines.length) add('料理', p.cuisine.length ? p.cuisine.some(c => s.cuisines.includes(c)) : null);
  if (s.noCuisines.length) add('料理', p.cuisine.length ? !p.cuisine.some(c => s.noCuisines.includes(c)) : null);
  if (s.grade !== 'any') add('衛生評核', s.grade === 'top' ? p.grade === '優' : !!p.grade);
  const kw = words(s.kw); if (kw.length) add('關鍵字', kw.every(w => text(p).includes(w)));
  const bad = words(s.notKw); if (bad.length) add('排除的字', !bad.some(w => text(p).includes(w)));
  if (s.time !== 'any') { const o = openAt(p, wantedMinute(s, nowMinute)); add('營業時間', o && o.open && o.left >= (s.stay || 0)); }
  const want = [], avoid = [];
  for (const [k, v] of Object.entries(s.feat)) if (FEATURES[k]) (v > 0 ? want : avoid).push(k);
  if (s.featMode === 'any' && want.length > 1) add(want.map(k => FEATURES[k]).join('或'), some(want.map(k => feature(p, k))));
  else want.forEach(k => add(FEATURES[k], feature(p, k)));
  avoid.forEach(k => { const v = feature(p, k); add('不要' + FEATURES[k], v === null ? null : !v); });
  return out;
}
export function judge(p, s, nowMinute) {
  const c = check(p, s, nowMinute);
  return { ok: all(c.map(x => x.ok)), missing: [...new Set(c.filter(x => x.ok === null).map(x => x.label))] };
}

// 資料完整度：衛生評核、營業時間、電話、網站、料理、地址和其他標示越多越前面。
export const fullness = p => (p.grade === '優' ? 4 : p.grade ? 2 : 0) + (p.hours ? 3 : 0) + (p.feat.phone ? 2 : 0) + (p.feat.web ? 2 : 0) + (p.cuisine.length ? 2 : 0) + (p.addr ? 2 : 0) + Object.keys(p.feat).length * 0.2;

export function apply(places, s, nowMinute = taipeiNow()) {
  const yes = [], maybe = []; let no = 0;
  for (const p of places) {
    const j = judge(p, s, nowMinute);
    if (j.ok === false) no++; else (j.ok ? yes : maybe).push({ p, missing: j.missing });
  }
  const at = s.time === 'any' ? nowMinute : wantedMinute(s, nowMinute);
  const key = {
    full: x => -fullness(x), near: x => s.near && x.loc ? distance(s.near, x.loc) : Infinity, mrt: x => x.mrt ? x.mrt.m : Infinity,
    late: x => { const o = openAt(x, at); return o && o.open ? -o.left : Infinity; }, name: null,
  }[s.sort];
  for (const l of [yes, maybe]) {
    if (!key) { l.sort((a, b) => a.p.name.localeCompare(b.p.name, 'zh-Hant')); continue; }
    const k = new Map(l.map(x => [x, key(x.p)]));
    l.sort((a, b) => a.missing.length - b.missing.length || (k.get(a) === k.get(b) ? 0 : k.get(a) - k.get(b)));
  }
  return { yes, maybe: s.unknown === 'hide' ? [] : maybe, hiddenUnknown: s.unknown === 'hide' ? maybe.length : 0, no };
}

export const activeCount = s => (s.mrt > 0) + (s.kinds.length > 0) + (s.noCuisines.length > 0) + (s.grade !== 'any') + (s.time !== 'any') + Object.keys(s.feat).length + (words(s.notKw).length > 0);
