import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/filters.js';
import * as G from '../js/google.js';
import { sampleSearch } from '../js/sample.js';

const S = o => ({ ...structuredClone(F.DEFAULTS), ...o });
const reply = (body, status = 200) => ({ ok: status < 400, status, text: async () => typeof body === 'string' ? body : JSON.stringify(body) });
const place = i => ({ id: 'p' + i, displayName: { text: '店' + i }, location: { latitude: 25, longitude: 121.5 }, formattedAddress: '台北市大安區' });

test('地區乘料理拆成多個查詢', () => {
  const q = G.plan(S({ districts: ['大安區', '信義區'], cuisines: ['拉麵', '壽司'], kw: '無菜單' }));
  assert.equal(q.length, 4); assert.equal(q[0].textQuery, '台北市大安區 無菜單 拉麵'); assert.equal(q[0].includedType, 'ramen_restaurant');
});
test('送給 Google 的評分往下取到 0.5，現在營業才送 openNow', () => {
  assert.equal(G.plan(S({ minRating: 4.3 }))[0].minRating, 4); assert.equal(G.plan(S({ minRating: 4.5 }))[0].minRating, 4.5);
  assert.equal(G.plan(S({}))[0].minRating, undefined); assert.equal(G.plan(S({ time: 'now' }))[0].openNow, true); assert.equal(G.plan(S({ time: 'at' }))[0].openNow, undefined);
});
test('只有放寬或換查詢條件才需要重查', () => {
  const sent = S({ minRating: 4 });
  assert.equal(G.isStale(S({ minRating: 4.4, feat: { dogs: 1 } }), sent), false);
  assert.equal(G.isStale(S({ minRating: 3 }), sent), true);
  assert.equal(G.isStale(S({ minRating: 4, districts: ['大安區'] }), sent), true);
  assert.equal(G.isStale(S({}), S({ time: 'now' })), true);
});
test('逐頁查詢、合併重複、金鑰放在標頭', async () => {
  const calls = []; let spent = 0;
  globalThis.fetch = async (url, o) => { const b = JSON.parse(o.body); calls.push({ url, o, b }); return reply(b.pageToken ? { places: [place(2), place(3)] } : { places: [place(1), place(2)], nextPageToken: 't' }); };
  const r = await G.search(S({ depth: 3 }), 'KEY', () => spent++);
  assert.deepEqual(r.places.map(p => p.id), ['p1', 'p2', 'p3']); assert.equal(spent, 2); assert.equal(r.more, false);
  assert.equal(calls[0].o.headers['X-Goog-Api-Key'], 'KEY'); assert.ok(!calls[0].url.includes('KEY')); assert.ok(calls[0].o.headers['X-Goog-FieldMask'].endsWith('nextPageToken'));
  const { pageToken, ...rest } = calls[1].b; assert.equal(pageToken, 't'); assert.deepEqual(rest, calls[0].b);
});
test('一次搜尋超過上限就不送出', async () => {
  globalThis.fetch = () => assert.fail('不該呼叫');
  await assert.rejects(G.search(S({ districts: F.DISTRICTS, depth: 2 }), 'K', () => {}), /一次最多 12 次/);
});
test('到每日上限時停止，已查到的保留', async () => {
  let n = 0; globalThis.fetch = async () => reply({ places: [place(n)], nextPageToken: 't' });
  const r = await G.search(S({ depth: 3 }), 'K', () => { if (++n > 1) throw new G.GoogleError('上限'); });
  assert.equal(r.places.length, 1); assert.equal(r.error.message, '上限');
});
test('Google 的錯誤翻成看得懂的話', async () => {
  const err = reason => ({ error: { message: 'x', details: [{ reason }] } });
  assert.match(G.explain(400, err('API_KEY_INVALID')), /金鑰無效/); assert.match(G.explain(403, err('API_KEY_HTTP_REFERRER_BLOCKED')), /網站限制/); assert.match(G.explain(429, {}), /用量上限/);
  // 這是 2027-01-01 用無效金鑰實際呼叫 MCP 得到的回覆
  const mcp = { id: 1, jsonrpc: '2.0', result: { content: [{ text: 'API key not valid. Please pass a valid API key.', type: 'text' }], isError: true } };
  assert.match(G.explain(400, mcp), /金鑰無效/);
  globalThis.fetch = async () => { throw new TypeError('x'); };
  await assert.rejects(G.search(S({ depth: 1 }), 'K', () => {}), /連不到 Google/);
});
test('MCP 回覆：結構化、文字 JSON、事件串流', async () => {
  const d = { summary: '推薦 [0]', places: [{ place: 'places/abc', googleMapsLinks: { placeUrl: 'https://maps.google.com/?cid=1' }, attribution: { title: 'A 店' } }] };
  const want = { summary: '推薦 [0]', places: [{ id: 'abc', url: 'https://maps.google.com/?cid=1', title: 'A 店' }] };
  assert.deepEqual(G.readMcp({ result: { structuredContent: d } }), want);
  assert.deepEqual(G.readMcp({ result: { content: [{ type: 'text', text: JSON.stringify(d) }] } }), want);
  globalThis.fetch = async (u, o) => { const b = JSON.parse(o.body); assert.equal(b.params.arguments.textQuery, '台北市 約會餐廳'); return reply('event: message\ndata: ' + JSON.stringify({ result: { structuredContent: d } }) + '\n\n'); };
  assert.deepEqual(await G.ask('約會餐廳', S({}), 'K', () => {}), want);
});
test('示範資料明確標示，而且每種條件都篩得到東西', () => {
  const { places } = sampleSearch(S({}));
  assert.equal(places.length, 240); assert.ok(places.every(p => p.name.startsWith('示範') && p.formattedAddress.includes('虛構') && !p.googleMapsUri));
  for (const k of Object.keys(F.FEATURES)) for (const v of [1, -1]) assert.ok(F.apply(places, S({ feat: { [k]: v } }), 6900).yes.length > 0, k + v);
});
