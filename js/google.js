// 和 Google 溝通的部分：Places API (New) 給精準欄位，Google 地圖 MCP 回答口語問題。
// 金鑰由使用者在設定裡輸入，不寫在程式碼裡。查回來的內容只留在記憶體，不存檔。
import { CUISINES } from './filters.js';

const PLACES = 'https://places.googleapis.com/v1/';
const MCP = 'https://mapstools.googleapis.com/mcp';
const TAIPEI = { rectangle: { low: { latitude: 24.960, longitude: 121.457 }, high: { latitude: 25.211, longitude: 121.666 } } };
export const MAX_REQUESTS = 12;

const FIELDS = ('id displayName formattedAddress location businessStatus primaryType primaryTypeDisplayName googleMapsUri rating userRatingCount priceLevel priceRange ' +
  'currentOpeningHours.periods regularOpeningHours.periods nationalPhoneNumber websiteUri accessibilityOptions paymentOptions parkingOptions ' +
  'dineIn takeout delivery curbsidePickup reservable servesBreakfast servesBrunch servesLunch servesDinner servesVegetarianFood servesDessert servesCoffee servesBeer servesWine servesCocktails ' +
  'goodForGroups goodForChildren menuForChildren allowsDogs outdoorSeating liveMusic goodForWatchingSports restroom').split(' ');
export const SEARCH_MASK = [...FIELDS.map(f => 'places.' + f), 'nextPageToken'].join(',');
export const DETAIL_MASK = FIELDS.join(',');

export const serverRating = s => Math.floor(s.minRating * 2 + 1e-9) / 2; // Google 會把 4.3 進位成 4.5，所以先往下取，再由網頁精準篩

export function near(center, radius) {
  const dLat = radius / 111320, dLng = radius / (111320 * Math.cos(center.lat * Math.PI / 180));
  return { rectangle: { low: { latitude: center.lat - dLat, longitude: center.lng - dLng }, high: { latitude: center.lat + dLat, longitude: center.lng + dLng } } };
}

// 一組條件拆成幾個 Google 查詢：每個地點 × 每種料理。
export function plan(s) {
  const spots = s.where === 'near' ? [null] : s.districts.length ? s.districts : [null];
  const foods = s.cuisines.filter(c => CUISINES[c]);
  const queries = [];
  for (const spot of spots) for (const food of foods.length ? foods : [null]) {
    const c = CUISINES[food];
    const body = {
      textQuery: [s.where === 'district' ? '台北市' + (spot || '') : '', (s.kw || '').trim(), c ? c.q : '餐廳'].filter(Boolean).join(' '),
      includedType: c ? c.type : 'restaurant', languageCode: 'zh-TW', regionCode: 'TW', pageSize: 20,
      locationRestriction: s.where === 'near' && s.near ? near(s.near, s.radius) : TAIPEI,
    };
    if (serverRating(s) > 0) body.minRating = serverRating(s);
    if (s.time === 'now') body.openNow = true;
    queries.push(body);
  }
  return queries;
}
export const planSize = s => plan(s).length * s.depth;

// 查詢條件變了就要重新問 Google；只是把篩選收緊則不用。
export const queryKey = s => JSON.stringify([s.where, s.where === 'near' ? [s.near, s.radius] : [...s.districts].sort(), [...s.cuisines].sort(), (s.kw || '').trim(), s.depth]);
export const isStale = (now, sent) => queryKey(now) !== queryKey(sent) || serverRating(now) < serverRating(sent) || (sent.time === 'now' && now.time !== 'now');

export function normalize(raw) {
  const { displayName, primaryTypeDisplayName, location, ...rest } = raw;
  return {
    ...rest, name: displayName?.text || '（沒有店名）', typeLabel: primaryTypeDisplayName?.text || '',
    location: location ? { lat: location.latitude, lng: location.longitude } : null,
  };
}

const REASONS = {
  API_KEY_INVALID: '金鑰無效，請到設定重新貼一次。',
  API_KEY_HTTP_REFERRER_BLOCKED: '金鑰的網站限制沒有包含這個網址，請到 Google Cloud 把它加進去。',
  API_KEY_SERVICE_BLOCKED: '金鑰的 API 限制沒有勾選這項服務。',
  SERVICE_DISABLED: '這個 Google 專案還沒啟用這項 API。',
  BILLING_DISABLED: '這個 Google 專案還沒啟用計費。',
  RATE_LIMIT_EXCEEDED: '已經到 Google 的用量上限，請晚點再試。',
};
export function explain(status, body) {
  const e = body?.error || {}, reason = (e.details || []).map(d => d.reason).find(r => r && REASONS[r]);
  if (reason) return REASONS[reason];
  const mcp = body?.result?.content?.map(c => c.text).join(' ') || ''; // MCP 把錯誤放在 result 裡
  if (/API key not valid/i.test(mcp)) return REASONS.API_KEY_INVALID;
  if (status === 429) return REASONS.RATE_LIMIT_EXCEEDED;
  return `Google 回覆錯誤（${status || '連線失敗'}）${e.message || mcp ? '：' + (e.message || mcp) : ''}`;
}

export class GoogleError extends Error {}
async function call(url, options, key) {
  let r;
  try { r = await fetch(url, { ...options, headers: { 'X-Goog-Api-Key': key, ...options.headers } }); }
  catch { throw new GoogleError('連不到 Google，請檢查網路。'); }
  const text = await r.text(); let body = null;
  try { body = JSON.parse(text); } catch {
    const line = text.split('\n').filter(l => l.startsWith('data:')).pop(); // MCP 也可能用事件串流回覆
    try { body = JSON.parse(line.slice(5)); } catch { /* 留給下面處理 */ }
  }
  if (!r.ok) throw new GoogleError(explain(r.status, body));
  if (!body) throw new GoogleError('看不懂 Google 的回覆。');
  return body;
}

// 逐頁查完所有組合。spend(kind) 在每次呼叫前執行，超過上限時丟出錯誤。
export async function search(s, key, spend, progress = () => {}) {
  const queries = plan(s), total = queries.length * s.depth;
  if (total > MAX_REQUESTS) throw new GoogleError(`這樣要查 ${total} 次，一次最多 ${MAX_REQUESTS} 次。請少選幾個地區或料理，或降低搜尋深度。`);
  const lists = queries.map(() => []); let error = null, done = 0, more = false;
  await Promise.all(queries.map(async (body, i) => {
    let token = '';
    for (let page = 0; page < s.depth && !error; page++) {
      try {
        spend('places');
        const res = await call(PLACES + 'places:searchText', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-FieldMask': SEARCH_MASK }, body: JSON.stringify(token ? { ...body, pageToken: token } : body) }, key);
        lists[i].push(...(res.places || []).map(normalize));
        token = res.nextPageToken; progress(++done);
        if (!token) break;
        if (page === s.depth - 1) more = true;
      } catch (e) { error ||= e; }
    }
  }));
  const seen = new Map(), longest = Math.max(0, ...lists.map(l => l.length));
  for (let rank = 0; rank < longest; rank++) for (const l of lists) if (l[rank] && !seen.has(l[rank].id)) seen.set(l[rank].id, l[rank]);
  if (error && !seen.size) throw error;
  return { places: [...seen.values()], error, more };
}

export async function details(ids, key, spend) {
  const got = await Promise.allSettled(ids.map(async id => {
    spend('places');
    return normalize(await call(`${PLACES}places/${encodeURIComponent(id)}?languageCode=zh-TW&regionCode=TW`, { headers: { 'X-Goog-FieldMask': DETAIL_MASK } }, key));
  }));
  const places = got.filter(g => g.status === 'fulfilled').map(g => g.value), error = got.find(g => g.status === 'rejected')?.reason || null;
  if (error && !places.length) throw error;
  return { places, error, more: false };
}

// Google 地圖 MCP 的 search_places：一句話進去，回來一段文字摘要和店家編號。
export async function ask(question, s, key, spend) {
  spend('mcp');
  const args = { textQuery: /[台臺]北/.test(question) ? question : '台北市 ' + question, languageCode: 'zh-TW', regionCode: 'TW', pageSize: 5 };
  if (s.where === 'near' && s.near) args.locationBias = { circle: { center: { latitude: s.near.lat, longitude: s.near.lng }, radiusMeters: s.radius } };
  const res = await call(MCP, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'search_places', arguments: args } }) }, key);
  return readMcp(res);
}
export function readMcp(res) {
  if (res.error) throw new GoogleError(`Google 地圖 MCP 回覆錯誤：${res.error.message || '未知原因'}`);
  const r = res.result || {}, text = (r.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
  if (r.isError) throw new GoogleError(`Google 地圖 MCP 回覆錯誤：${text || '未知原因'}`);
  let d = r.structuredContent;
  if (!d) try { d = JSON.parse(text); } catch { d = { summary: text }; }
  const places = (d.places || []).map(p => ({
    id: p.id || (p.place || '').replace('places/', ''),
    url: p.googleMapsLinks?.placeUrl || p.attribution?.url || '', title: p.attribution?.title || '',
  })).filter(p => p.id);
  return { summary: d.summary || '', places };
}

let mapsReady;
export function loadMaps(key) {
  return mapsReady ||= new Promise((resolve, reject) => {
    const fail = m => { mapsReady = null; reject(new GoogleError(m)); };
    window.gm_authFailure = () => { fail('地圖載入失敗，請確認金鑰有啟用 Maps JavaScript API。'); window.dispatchEvent(new Event('maps-auth-failed')); };
    window.__mapsLoaded = () => resolve(window.google.maps);
    const el = document.createElement('script');
    el.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=quarterly&loading=async&libraries=marker&language=zh-TW&region=TW&callback=__mapsLoaded`;
    el.onerror = () => { el.remove(); fail('連不到 Google 地圖。'); };
    document.head.append(el);
  });
}
