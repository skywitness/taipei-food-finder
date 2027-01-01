import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/filters.js';
import { parseHours } from '../js/hours.js';
import { classify, CUISINES } from '../js/cuisine.js';

const S = o => ({ ...structuredClone(F.DEFAULTS), ...o });
const P = o => ({ id: 'x', name: '測試店', kind: 'restaurant', district: '大安區', addr: '信義路1號', loc: { lat: 25.04, lng: 121.54 }, cuisine: ['ramen'], feat: {}, ...o });
const at = (d, h, m = 0) => d * 1440 + h * 60 + m;
const ok = (p, s, now = at(5, 19)) => F.judge(P(p), S(s), now).ok;

test('營業時間的常見寫法', () => {
  const on = (t, d, h, m) => F.openAt({ hours: parseHours(t) }, at(d, h, m));
  assert.equal(on('Mo-Fr 10:00-21:00; Sa-Su 09:00-21:00', 6, 9, 30).open, true);
  assert.equal(on('Mo-Fr 10:00-21:00; Sa-Su 09:00-21:00', 5, 9, 30).open, false);
  assert.equal(on('Mo-Th 11:30-14:00,16:30-21:00;Fr-Su 11:30-21:00', 2, 15).open, false);
  assert.equal(on('11:00-21:00', 0, 20).left, 60);
  assert.equal(on('11:00-21:00; We off', 3, 12).open, false);
  assert.equal(on('Tu-Su 17:00-02:00', 0, 1, 30).left, 30);
  assert.equal(on('Sa 18:00-02:00', 0, 1).open, true);
  assert.equal(on('24/7', 3, 3).left, Infinity); assert.equal(on('00:00-24:00', 3, 3).left, Infinity);
  assert.equal(on('Mo,We,Fr 09:00-12:00; PH off', 3, 10).open, true);
  for (const bad of ['', 'sunrise-sunset', '看心情', 'Mo-Fr 10:00', 'Mar-Oct 10:00-20:00']) assert.equal(parseHours(bad), null, bad);
});
test('營業時間條件', () => {
  const hours = parseHours('Mo-Su 17:00-02:00');
  assert.equal(ok({ hours }, { time: 'at', day: 5, hm: '23:30', stay: 120 }), true); assert.equal(ok({ hours }, { time: 'at', day: 5, hm: '23:30', stay: 180 }), false);
  assert.equal(ok({ hours }, { time: 'now' }, at(0, 12)), false); assert.equal(ok({}, { time: 'now' }), null);
  assert.equal(F.taipeiNow(Date.UTC(2027, 0, 2, 17, 0)), at(0, 1));
});
test('料理：照標籤，沒有標籤才看店名', () => {
  assert.deepEqual(classify({ cuisine: 'beef_noodle;dumpling', name: 'x' }), { list: ['beefnoodle', 'dumpling'], guessed: false });
  assert.deepEqual(classify({ name: '阿明麻辣火鍋' }), { list: ['hotpot'], guessed: true });
  assert.deepEqual(classify({ name: 'NOUVEAU' }), { list: [], guessed: false });
  assert.deepEqual(classify({ amenity: 'cafe', name: '小房子' }).list, ['coffee']);
  assert.ok(Object.keys(CUISINES).length > 25);
});
test('地點、距離、捷運', () => {
  const near = { lat: 25.0416, lng: 121.5439 };
  assert.equal(ok({}, { districts: ['信義區', '大安區'] }), true); assert.equal(ok({}, { districts: ['信義區'] }), false);
  assert.equal(ok({}, { where: 'near', near, radius: 500 }), true); assert.equal(ok({}, { where: 'near', near, radius: 300 }), false); assert.equal(ok({ loc: null }, { where: 'near', near }), null);
  assert.equal(ok({ mrt: { m: 250 } }, { mrt: 300 }), true); assert.equal(ok({ mrt: { m: 400 } }, { mrt: 300 }), false); assert.equal(ok({ mrt: null }, { mrt: 300 }), null);
});
test('料理要與不要、店型、衛生評核', () => {
  assert.equal(ok({}, { cuisines: ['ramen', 'sushi'] }), true); assert.equal(ok({}, { cuisines: ['sushi'] }), false); assert.equal(ok({ cuisine: [] }, { cuisines: ['sushi'] }), null);
  assert.equal(ok({}, { noCuisines: ['ramen'] }), false); assert.equal(ok({}, { kinds: ['cafe'] }), false);
  assert.equal(ok({ grade: '良' }, { grade: 'pass' }), true); assert.equal(ok({ grade: '良' }, { grade: 'top' }), false); assert.equal(ok({}, { grade: 'pass' }), false);
});
test('特色：全部符合、任一符合、不要、沒標示', () => {
  const p = { feat: { takeaway: true, dog: false } };
  assert.equal(ok(p, { feat: { takeaway: 1, dog: 1 } }), false); assert.equal(ok(p, { feat: { takeaway: 1, dog: 1 }, featMode: 'any' }), true);
  assert.equal(ok(p, { feat: { wifi: 1, dog: 1 }, featMode: 'any' }), null); assert.equal(ok(p, { feat: { dog: -1 } }), true); assert.equal(ok(p, { feat: { takeaway: -1 } }), false);
});
test('關鍵字不分臺和台，可以用多個字', () => {
  assert.equal(ok({ name: '臺一牛奶大王' }, { kw: '台一 信義路' }), true); assert.equal(ok({}, { kw: '拉麵' }), false); assert.equal(ok({}, { notKw: '測試' }), false);
});
test('分組、隱藏不明、排序', () => {
  const list = [P({ id: 'a', name: '乙' }), P({ id: 'b', name: '甲', grade: '優', feat: { wifi: true } }), P({ id: 'c', feat: { wifi: false } }), P({ id: 'd', feat: { wifi: true } })];
  const r = F.apply(list, S({ feat: { wifi: 1 } }), 0);
  assert.deepEqual(r.yes.map(x => x.p.id), ['b', 'd']); assert.deepEqual(r.maybe.map(x => x.missing), [['無線網路']]); assert.equal(r.no, 1);
  assert.equal(F.apply(list, S({ feat: { wifi: 1 }, unknown: 'hide' }), 0).hiddenUnknown, 1);
});
