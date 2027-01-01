import test from 'node:test';
import assert from 'node:assert/strict';
import { build, parseCsv, addressKey, nameKey } from '../scripts/build.mjs';

const d = build(new URL('./fixture/', import.meta.url).pathname), by = Object.fromEntries(d.places.map(p => [p.name, p]));

test('地址和店名的比對鍵', () => {
  assert.equal(addressKey('106臺北市大安區信義路二段194號1樓'), '信義路2段194號'); assert.equal(addressKey('臺北市松山區敦化北路340之10號2樓'), '敦化北路340-10號');
  assert.equal(addressKey('台北市永康街7巷2號1樓'), '永康街7巷2號'); assert.equal(addressKey('大安區'), ''); assert.equal(nameKey('麥當勞 - 台北北安'), '麥當勞台北北安');
});
test('CSV 有引號、逗號和 BOM 也能讀', () => assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, ""y""",2\r\n'), [{ a: 'x, "y"', b: '2' }]));
test('只留台北市的店，並補上行政區和最近捷運站', () => {
  assert.ok(!by['測試界外店']); assert.equal(by['東門鵝肉攤'].district, '大安區'); assert.deepEqual(d.stations.map(s => s[0]), ['東門']); assert.equal(by['東門鵝肉攤'].mrt[1], 136);
});
test('欄位整理', () => {
  assert.equal(by['老張牛肉麵'].tel, '02-2396-0927'); assert.equal(by['老張牛肉麵'].addr, '愛國東路105號'); assert.equal(by['大安森林食堂'].feat.takeaway, 1); assert.equal(by['鼎泰豐'].feat.wheel, 0); assert.equal(by['測試咖啡館'].feat.wifi, 1); assert.equal(by['測試咖啡館'].id, 'way/95');
});
test('衛生評核併到同地址的店，其餘自成一筆', () => {
  assert.equal(by['鼎泰豐'].grade, '良'); assert.ok(!by['測試用鼎泰豐']); assert.equal(by['麥當勞-長春'].grade, '優'); assert.deepEqual(d.stats, { osm: 7, hygiene: 3, merged: 1, alone: 2 });
});
