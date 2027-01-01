import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/filters.js';

const S = o => ({ ...structuredClone(F.DEFAULTS), ...o });
const P = o => ({ id: 'x', name: '測試店', formattedAddress: '106台灣台北市大安區某路1號', businessStatus: 'OPERATIONAL', location: { lat: 25.04, lng: 121.54 }, typeLabel: '拉麵店', ...o });
const at = (d, h, m = 0) => d * 1440 + h * 60 + m;
const ok = (p, s, now = at(5, 19)) => F.judge(P(p), S(s), now).ok;

test('沒有條件時，台北市的店都符合，新北市和歇業的店不符合', () => {
  assert.equal(ok({}, {}), true);
  assert.equal(ok({ formattedAddress: '220台灣新北市板橋區某路1號' }, {}), false);
  assert.equal(ok({ businessStatus: 'CLOSED_TEMPORARILY' }, {}), false);
});
test('行政區可以複選', () => {
  assert.equal(ok({}, { districts: ['信義區', '大安區'] }), true);
  assert.equal(ok({}, { districts: ['信義區'] }), false);
  // 台中也有大安區
  assert.equal(ok({ formattedAddress: '439台灣台中市大安區某路1號' }, { districts: ['大安區'] }), false);
});
test('評分和評論數，包含缺資料', () => {
  assert.equal(ok({ rating: 4.3 }, { minRating: 4.3 }), true);
  assert.equal(ok({ rating: 4.2 }, { minRating: 4.3 }), false);
  assert.equal(ok({}, { minRating: 4.3 }), null);
  assert.equal(ok({ userRatingCount: 80 }, { minReviews: 100 }), false);
  assert.equal(ok({ userRatingCount: 80 }, { maxReviews: 100 }), true);
});
test('預算用區間重疊判斷', () => {
  const r = (a, b) => ({ priceRange: { startPrice: { currencyCode: 'TWD', units: a }, ...(b && { endPrice: { currencyCode: 'TWD', units: b } }) } });
  assert.equal(ok(r('200', '400'), { budMax: '300' }), true);
  assert.equal(ok(r('400', '600'), { budMax: '400' }), false);
  assert.equal(ok(r('2000'), { budMin: '1500' }), true);
  assert.equal(ok(r('200', '400'), { budMin: '400' }), false);
  assert.equal(ok({}, { budMax: '300' }), null);
  assert.equal(ok({ priceRange: { startPrice: { currencyCode: 'USD', units: '10' } } }, { budMax: '300' }), null);
});
test('營業時間：跨午夜、跨週、中午休息、24 小時、公休', () => {
  const h = (...l) => ({ regularOpeningHours: { periods: l.map(([a, b]) => ({ open: { day: a[0], hour: a[1], minute: 0 }, ...(b && { close: { day: b[0], hour: b[1], minute: 0 } }) })) } });
  const fri = { time: 'at', day: 5, hm: '23:30' };
  assert.equal(ok(h([[5, 18], [6, 2]]), fri), true);
  assert.equal(ok(h([[5, 18], [6, 2]]), { ...fri, stay: 180 }), false);
  assert.equal(ok(h([[5, 18], [6, 2]]), { time: 'at', day: 6, hm: '01:00' }), true);
  assert.equal(ok(h([[6, 18], [0, 2]]), { time: 'at', day: 0, hm: '01:00' }), true);
  assert.equal(ok(h([[5, 11], [5, 14]], [[5, 17], [5, 21]]), { time: 'at', day: 5, hm: '15:00' }), false);
  assert.equal(ok(h([[5, 11], [5, 14]]), { time: 'at', day: 5, hm: '14:00' }), false);
  assert.equal(ok(h([[0, 0]]), { ...fri, stay: 180 }), true);
  assert.equal(ok({ regularOpeningHours: { periods: [] } }, fri), false);
  assert.equal(ok({}, fri), null);
});
test('現在營業看台北時間，當週特殊時段優先於平常時段', () => {
  assert.equal(F.taipeiNow(Date.UTC(2027, 0, 1, 11, 30)), at(5, 19, 30));
  assert.equal(F.taipeiNow(Date.UTC(2027, 0, 2, 17, 0)), at(0, 1));
  const p = { regularOpeningHours: { periods: [{ open: { day: 5, hour: 11 }, close: { day: 5, hour: 21 } }] }, currentOpeningHours: { periods: [] } };
  assert.equal(ok(p, { time: 'now' }), false);
});
test('特色：全部符合、任一符合、不要、沒標示', () => {
  const p = { dineIn: true, allowsDogs: false };
  assert.equal(ok(p, { feat: { dineIn: 1, dogs: 1 } }), false);
  assert.equal(ok(p, { feat: { dineIn: 1, dogs: 1 }, featMode: 'any' }), true);
  assert.equal(ok(p, { feat: { music: 1, dogs: 1 }, featMode: 'any' }), null);
  assert.equal(ok(p, { feat: { dogs: -1 } }), true);
  assert.equal(ok(p, { feat: { dineIn: -1 } }), false);
  assert.equal(ok(p, { feat: { dineIn: 1, music: -1 }, featMode: 'any' }), null);
});
test('停車由多個欄位合併', () => {
  assert.equal(ok({ parkingOptions: { paidParkingLot: true } }, { feat: { parking: 1 } }), true);
  assert.equal(ok({ parkingOptions: { paidParkingLot: true } }, { feat: { freeParking: 1 } }), null);
  assert.equal(ok({ parkingOptions: { freeParkingLot: false, freeStreetParking: false, freeGarageParking: false } }, { feat: { freeParking: 1 } }), false);
});
test('附近模式看實際距離', () => {
  const near = { lat: 25.0416, lng: 121.5439 };
  assert.ok(Math.abs(F.distance(near, { lat: 25.04, lng: 121.54 }) - 431) < 10);
  assert.equal(ok({}, { where: 'near', near, radius: 500 }), true);
  assert.equal(ok({}, { where: 'near', near, radius: 300 }), false);
});
test('類型與排除字', () => {
  assert.equal(ok({}, { types: { 拉麵店: 1 } }), true);
  assert.equal(ok({}, { types: { 拉麵店: -1 } }), false);
  assert.equal(ok({}, { notKw: '連鎖、測試' }), false);
});
test('apply 分組、隱藏不明、排序', () => {
  const list = [P({ id: 'a', rating: 5, userRatingCount: 3 }), P({ id: 'b', rating: 4.6, userRatingCount: 2000 }), P({ id: 'c' }), P({ id: 'd', rating: 3 })];
  const r = F.apply(list, S({ minRating: 4, sort: 'steady' }), 0);
  assert.deepEqual(r.yes.map(x => x.p.id), ['b', 'a']); assert.deepEqual(r.maybe.map(x => x.missing), [['評分']]); assert.equal(r.no, 1);
  assert.equal(F.apply(list, S({ minRating: 4, unknown: 'hide' }), 0).hiddenUnknown, 1);
});
