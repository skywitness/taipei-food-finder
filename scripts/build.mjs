// 把原始公開資料整理成 data/restaurants.json。
// 用法：node scripts/build.mjs <原始資料夾> <輸出檔>
// 原始資料夾裡要有 food.jsonl、districts.jsonl、stations.jsonl（osmium 匯出）和 hygiene.csv（臺北市衛生局）。
import fs from 'node:fs';
import path from 'node:path';
import { parseHours } from '../js/hours.js';
import { classify } from '../js/cuisine.js';
import { DISTRICTS, distance } from '../js/filters.js';

const lines = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').map(l => l.replace(/^\x1e/, '')).filter(Boolean).map(l => JSON.parse(l)) : [];
const points = g => g.type === 'Point' ? [g.coordinates] : g.coordinates.flat(Infinity).reduce((a, v, i) => (i % 2 ? a[a.length - 1].push(v) : a.push([v]), a), []);
const centre = g => { const p = points(g), x = p.map(c => c[0]), y = p.map(c => c[1]); return { lat: (Math.min(...y) + Math.max(...y)) / 2, lng: (Math.min(...x) + Math.max(...x)) / 2 }; };
const ring = (r, x, y) => { let hit = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [c, d] = r[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) hit = !hit; } return hit; };
const inside = (g, p) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []).some(([out, ...holes]) => ring(out, p.lng, p.lat) && !holes.some(h => ring(h, p.lng, p.lat)));

export function parseCsv(textIn) {
  const text = textIn.replace(/^\uFEFF/, ''), rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += c; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.length > 1);
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] || '').trim()])));
}

const CN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const half = s => s.normalize('NFKC').replace(/臺/g, '台');
export const nameKey = s => half(s || '').toLowerCase().replace(/(股份|有限|公司|分公司|企業社|商行|\(.*?\)|[\s\-_·・.,'’&/|()【】「」])/g, '');
// 「台北市大安區信義路二段194號1樓」→「信義路2段194號」
export function addressKey(s) {
  const t = half(s || '').replace(/^\d{3,6}/, '').replace(/^(台灣|中華民國)/, '').replace(/^.*?[市縣]/, '').replace(/^.{1,3}[區鄉鎮]/, '').replace(/\s/g, '').replace(/[一二三四五六七八九十](?=段)/g, c => CN[c]).replace(/之/g, '-');
  const m = /^(.+?(?:路|街|大道)(?:\d+段)?(?:\d+巷)?(?:\d+弄)?)(\d+(?:-\d+)?)(?:號|$)/.exec(t.replace(/^.{1,4}里(?=.)/, ''));
  return m ? m[1] + m[2] + '號' : '';
}
const alike = (a, b) => { if (!a || !b) return false; if (a.includes(b) || b.includes(a)) return true; for (let i = 0; i + 3 <= a.length; i++) if (b.includes(a.slice(i, i + 3))) return true; return a.length >= 2 && a.slice(0, 2) === b.slice(0, 2); };

const yes = (v, ...extra) => v === undefined ? undefined : ['yes', 'only', 'limited', 'designated', 'required', 'recommended', ...extra].includes(v) ? 1 : ['no', 'none', 'separate'].includes(v) ? 0 : undefined;
function features(t) {
  const first = (...v) => v.find(x => x !== undefined), pay = Object.keys(t).filter(k => /^payment:(line_pay|apple_pay|google_pay|jkopay|easycard|contactless|icash|ipass|taiwan_pay|wechat|alipay)/.test(k) && t[k] === 'yes');
  const f = {
    takeaway: yes(t.takeaway), delivery: yes(t.delivery), indoor: first(t.takeaway === 'only' ? 0 : undefined, yes(t.indoor_seating)), outdoor: first(yes(t.outdoor_seating, 'terrace', 'sidewalk', 'garden', 'patio', 'pedestrian_zone', 'street', 'balcony', 'rooftop')),
    reserve: yes(t.reservation), drive: yes(t.drive_through), veg: first(yes(t['diet:vegetarian']), yes(t['diet:vegan']) ? 1 : undefined, /vegetarian|vegan/.test(t.cuisine || '') ? 1 : undefined), vegan: yes(t['diet:vegan']), halal: yes(t['diet:halal']),
    wifi: yes(t.internet_access, 'wlan', 'wifi'), ac: yes(t.air_conditioning), nosmoke: t.smoking === undefined ? undefined : t.smoking === 'no' ? 1 : 0, toilet: yes(t.toilets), dog: first(yes(t.dog, 'leashed'), yes(t.pets)), diaper: yes(t.changing_table),
    card: first(yes(t['payment:credit_cards']), yes(t['payment:cards']), yes(t['payment:visa'])), cash: yes(t['payment:cash']), mobile: pay.length ? 1 : undefined, wheel: yes(t.wheelchair), wheelwc: yes(t['toilets:wheelchair']),
  };
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined));
}
const KIND = { restaurant: 'restaurant', cafe: 'cafe', fast_food: 'fast_food', bar: 'bar', pub: 'bar', biergarten: 'bar', food_court: 'food_court', ice_cream: 'ice_cream' };
const osmId = id => id[0] === 'a' ? (Number(id.slice(1)) % 2 ? 'relation/' + (Number(id.slice(1)) - 1) / 2 : 'way/' + Number(id.slice(1)) / 2) : ({ n: 'node/', w: 'way/', r: 'relation/' })[id[0]] + id.slice(1);
const link = v => { const u = (v || '').split(';')[0].trim(); return /^https?:\/\/\S+$/i.test(u) ? u : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u) ? 'https://' + u : ''; };
const phone = v => (v || '').split(/[;,]/)[0].trim().replace(/^\+886[\s-]*0?/, '0').replace(/[\s()]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

export function build(dir) {
  const zones = lines(path.join(dir, 'districts.jsonl')).map(f => ({ name: (f.properties['name:zh-Hant'] || f.properties.name || '').trim(), g: f.geometry })).filter(z => DISTRICTS.includes(z.name));
  const stations = new Map();
  for (const f of lines(path.join(dir, 'stations.jsonl'))) {
    const t = f.properties, n = (t.name || '').replace(/臺/g, '台').replace(/^捷運/, '').replace(/站$/, '');
    if (!n || t.disused || !(t.station === 'subway' || t.subway === 'yes' || /捷運|Metro/i.test((t.network || '') + (t.operator || '')))) continue;
    stations.set(n + '|' + Math.round(centre(f.geometry).lat * 50), { name: n, ...centre(f.geometry) });
  }
  const mrt = [...stations.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')), seen = new Set(), out = [];
  for (const f of lines(path.join(dir, 'food.jsonl'))) {
    const t = f.properties, id = osmId(String(f.id)), name = (t['name:zh-Hant'] || t.name || t['name:zh'] || t.brand || '').trim();
    if (!name || seen.has(id) || !KIND[t.amenity]) continue;
    const loc = centre(f.geometry), district = zones.find(z => inside(z.g, loc))?.name;
    if (!district) continue; // 不在台北市
    seen.add(id);
    const street = t['addr:street'] ? t['addr:street'] + (t['addr:lane'] ? t['addr:lane'] + '巷' : '') + (t['addr:alley'] ? t['addr:alley'] + '弄' : '') + (t['addr:housenumber'] || '').replace(/號$/, '') + (t['addr:housenumber'] ? '號' : '') : '';
    const addr = half(t['addr:full'] || street).replace(/^\d{3,6}/, '').replace(/^.*?市/, '').replace(new RegExp('^' + district), '').trim();
    const cls = classify({ ...t, name }), near = mrt.map((s, i) => [i, Math.round(distance(loc, s))]).sort((a, b) => a[1] - b[1])[0];
    out.push({
      id, name, en: t['name:en'] && t['name:en'] !== name ? t['name:en'] : undefined, kind: KIND[t.amenity], brand: t.brand || t['brand:zh'] || undefined, cuisine: cls.list, guess: cls.guessed ? 1 : undefined,
      district, addr: addr || undefined, lat: +loc.lat.toFixed(5), lng: +loc.lng.toFixed(5), mrt: near && near[1] <= 3000 ? near : undefined,
      tel: phone(t.phone || t['contact:phone']) || undefined, web: link(t.website || t['contact:website'] || t['contact:facebook']) || undefined,
      hours: parseHours(t.opening_hours) || undefined, raw: t.opening_hours || undefined, feat: features(t),
    });
  }
  // 臺北市衛生局評核名單：地址相同而且店名相近，或同區只有一家同名，就併到同一家；其餘自成一筆
  const csv = path.join(dir, 'hygiene.csv'), list = fs.existsSync(csv) ? parseCsv(fs.readFileSync(csv, 'utf8')) : []; let merged = 0, alone = 0;
  const byAddr = new Map(), byName = new Map(); const push = (m, k, v) => k && (m.get(k) || m.set(k, []).get(k)).push(v);
  for (const p of out) { push(byAddr, p.district + addressKey(p.district + (p.addr || '')), p); push(byName, p.district + nameKey(p.name), p); }
  for (const r of list) {
    const name = r['業者名稱店名'], full = half(r['地址'] || ''), grade = r['評核結果'], district = DISTRICTS.find(d => full.includes(d));
    if (!name || !district || !/^[優良]$/.test(grade)) continue;
    const ak = addressKey(full), nk = nameKey(name), same = byName.get(district + nk);
    const hit = (ak && (byAddr.get(district + ak) || []).find(p => alike(nameKey(p.name), nk) || (p.brand && alike(nameKey(p.brand), nk)))) || (same?.length === 1 ? same[0] : null);
    const addr = full.replace(/^.*?市/, '').replace(new RegExp('^' + district), '');
    if (hit) { if (hit.grade !== '優') hit.grade = grade; hit.addr ||= addr; merged++; continue; }
    const cls = classify({ name }), p = { id: 'h/' + (r['食品業者登錄字號'] || alone), name: half(name), kind: 'other', cuisine: cls.list, guess: cls.guessed ? 1 : undefined, district, addr, grade, feat: {} };
    if (seen.has(p.id)) continue; seen.add(p.id); out.push(p); alone++;
    push(byAddr, district + ak, p);
  }
  // 連鎖：有標品牌，或同名的店有 3 家以上
  const head = p => nameKey(p.brand || p.name.split(/[\s\-－(（]/)[0]), n = new Map(); out.forEach(p => n.set(head(p), (n.get(head(p)) || 0) + 1));
  for (const p of out) { p.feat.chain = p.brand || n.get(head(p)) >= 3 ? 1 : 0; if (p.id[0] !== 'h') { p.feat.phone = p.tel ? 1 : 0; p.feat.web = p.web ? 1 : 0; } }
  out.sort((a, b) => a.id < b.id ? -1 : 1);
  const stamp = path.join(dir, 'osm_date.txt');
  return { osmDate: fs.existsSync(stamp) ? fs.readFileSync(stamp, 'utf8').trim().slice(0, 10) : '', stations: mrt.map(s => [s.name, +s.lat.toFixed(5), +s.lng.toFixed(5)]), places: out, stats: { osm: out.length - alone, hygiene: list.length, merged, alone } };
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const [dir, file] = process.argv.slice(2), d = build(dir);
  console.log(d.stats, '站', d.stations.length);
  if (d.stats.osm < 2000 || d.stats.hygiene < 500) throw new Error('資料比預期少很多，不覆蓋舊檔');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const { places, ...rest } = d;
  fs.writeFileSync(file, JSON.stringify(rest).slice(0, -1) + ',"places":[\n' + places.map(p => JSON.stringify(p)).join(',\n') + '\n]}\n');
  for (const k of ['hours', 'grade', 'tel', 'web', 'addr']) console.log(k, places.filter(p => p[k]).length);
  const f = {}; places.forEach(p => Object.entries(p.feat).forEach(([k, v]) => { (f[k] ||= [0, 0])[v]++; })); console.log('特色 [否, 是]', f);
}
