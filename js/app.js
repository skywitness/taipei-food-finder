import * as F from './filters.js';
import { GROUPS, CUISINES } from './cuisine.js';

const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const web = u => /^https?:\/\/[^\s]+$/i.test(u || '') ? u : '';
const local = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('tff2.' + k)); localStorage.setItem('tff2.' + k, JSON.stringify(v)); } catch { return null; } };

const S = { ...structuredClone(F.DEFAULTS), ...(local('state') || {}) };
let places = [], stations = [], counts = {}, view = 'list', shown = 40, current = [], saved = local('presets') || [];

const PRESETS = [
  ['衛生優等', { grade: 'top' }],
  ['現在吃宵夜', { time: 'now', stay: 60 }],
  ['週末早午餐', { time: 'at', day: 6, hm: '10:00', stay: 90 }],
  ['有素食', { feat: { veg: 1 } }],
  ['咖啡廳工作', { kinds: ['cafe'], feat: { wifi: 1 } }],
  ['輪椅友善', { feat: { wheel: 1 } }],
  ['不要連鎖店', { feat: { chain: -1 } }],
  ['捷運站旁', { mrt: 300 }],
];
const FILTER_KEYS = ['mrt', 'kinds', 'noCuisines', 'grade', 'time', 'day', 'hm', 'stay', 'feat', 'featMode', 'notKw'];
const clearFilters = () => FILTER_KEYS.forEach(k => { S[k] = structuredClone(F.DEFAULTS[k]); });

/* ---------- 畫條件 ---------- */
const chip = (data, text, on, extra = '') => `<button type="button" ${data} aria-pressed="${!!on}">${esc(text)}${extra}</button>`;
const tri = (attr, k, text, v, n) => `<button type="button" data-${attr}="${esc(k)}" aria-pressed="${v > 0}"${v < 0 ? ' class="no"' : ''} aria-label="${esc((v > 0 ? '要' : v < 0 ? '不要' : '') + text)}">${esc(text)}${n === undefined ? '' : `<small>${n.toLocaleString('en-US')}</small>`}</button>`;
$('day').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => `<option value="${d}">${F.DAYS[d]}</option>`).join('');
$('cuisines').innerHTML = GROUPS.map(([g], i) => `<details${i < 1 ? ' open' : ''}><summary>${g}<span></span></summary><div class="chips"></div></details>`).join('');
const VALUES = ['kw', 'radius', 'mrt', 'day', 'hm', 'stay', 'notKw', 'sort'], NUMERIC = ['radius', 'mrt', 'day', 'stay'];
const press = (attr, value) => document.querySelectorAll(`[data-${attr}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset[attr] === value));

function drawForm() {
  press('where', S.where); press('time', S.time); press('feat', S.featMode); press('unknown', S.unknown); press('grade', S.grade); press('view', view);
  $('districtBox').hidden = S.where !== 'district'; $('nearBox').hidden = S.where !== 'near';
  $('districts').innerHTML = F.DISTRICTS.map(d => chip(`data-d="${d}"`, d.replace('區', ''), S.districts.includes(d))).join('');
  [...$('cuisines').children].forEach((el, i) => {
    const list = GROUPS[i][1];
    el.querySelector('span').textContent = list.filter(([k]) => S.cuisines.includes(k)).map(c => c[1]).concat(list.filter(([k]) => S.noCuisines.includes(k)).map(c => '不要' + c[1])).join('、');
    el.querySelector('.chips').innerHTML = list.map(([k, t]) => tri('c', k, t, S.cuisines.includes(k) ? 1 : S.noCuisines.includes(k) ? -1 : 0, counts['c:' + k])).join('');
  });
  $('cuisineCount').textContent = S.cuisines.length + S.noCuisines.length ? `已選 ${S.cuisines.length + S.noCuisines.length} 種` : '不選就是全部';
  for (const id of VALUES) if (document.activeElement !== $(id) || $(id).tagName === 'SELECT') $(id).value = S[id];
  const i = stations.findIndex(s => s.label === S.near?.label); $('station').value = i >= 0 ? i : S.near ? 'me' : '';
  $('atBox').hidden = S.time !== 'at'; $('stayBox').hidden = S.time === 'any';
  $('kinds').innerHTML = F.KINDS.filter(([k]) => counts['k:' + k] || S.kinds.includes(k)).map(([k, t]) => chip(`data-k="${k}"`, t, S.kinds.includes(k), `<small>${(counts['k:' + k] || 0).toLocaleString('en-US')}</small>`)).join('');
  $('features').innerHTML = F.FEATURE_GROUPS.map(([g, list]) => [g, list.filter(([k]) => counts['f:' + k] || S.feat[k])]).filter(([, l]) => l.length)
    .map(([g, list]) => `<h4>${g}</h4><div class="chips">${list.map(([k, t]) => tri('f', k, t, S.feat[k] || 0, counts['f:' + k] || 0)).join('')}</div>`).join('');
  $('presets').innerHTML = PRESETS.map(([t], n) => chip(`data-p="${n}"`, t)).join('') + saved.map((p, n) => chip(`data-mine="${n}"`, p.name) + chip(`data-del="${n}" aria-label="刪除 ${esc(p.name)}"`, '刪除')).join('');
  const n = F.activeCount(S); $('openFilters').textContent = n ? `篩選（${n} 項）` : '篩選';
}

/* ---------- 畫結果 ---------- */
const clock = t => { t = ((t % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
function hoursText(p, now) {
  const at = S.time === 'at' ? F.wantedMinute(S, now) : now, o = F.openAt(p, at), when = S.time === 'at' ? `${F.DAYS[S.day]} ${S.hm}` : '現在';
  if (!o) return p.raw ? `<span class="mute">營業時間：${esc(p.raw)}</span>` : '<span class="mute">沒有營業時間資料</span>';
  if (!o.open) return `<span class="mute">${when}沒營業</span>`;
  return `<span class="open">${when}營業</span>${o.left === Infinity ? '，24 小時' : `，到 ${clock(at + o.left)}`}`;
}
const meters = m => m < 1000 ? `${Math.round(m / 10) * 10} 公尺` : `${(m / 1000).toFixed(1)} 公里`;
const google = p => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${p.name} 台北市${p.district}${p.addr || ''}`);
const kindOf = p => p.cuisine.length ? p.cuisine.map(c => CUISINES[c]).join('、') + (p.guess ? '（依店名判斷）' : '') : p.kind === 'other' ? '餐飲店' : F.KINDS.find(k => k[0] === p.kind)[1];

function card({ p, missing }, now) {
  const wanted = Object.keys(S.feat).filter(k => S.feat[k] > 0), skip = ['phone', 'web'];
  const tags = [...wanted, ...Object.keys(F.FEATURES).filter(k => !wanted.includes(k))].filter(k => p.feat[k] === true && !skip.includes(k)).slice(0, 7).map(k => F.FEATURES[k]);
  const tel = (p.tel || '').replace(/[^\d+]/g, ''), dist = S.where === 'near' && S.near && p.loc ? `距離 ${meters(F.distance(S.near, p.loc))}` : '', mrt = p.mrt ? `捷運${p.mrt.name}站 ${meters(p.mrt.m)}` : '';
  return `<li class="shop"><h4>${esc(p.name)}</h4>
    <p class="fig"><span>${esc(kindOf(p))}</span>${p.grade ? `<span class="grade">衛生評核 ${p.grade}</span>` : ''}</p>
    <p>${hoursText(p, now)}</p><p class="mute">${esc(p.district + (p.addr || ''))}</p>
    ${dist || mrt ? `<p class="mute">${esc([dist, mrt].filter(Boolean).join('，'))}</p>` : ''}
    ${tags.length ? `<p class="tags">${tags.join('、')}</p>` : ''}
    ${missing.length ? `<p class="miss">沒有標示：${missing.map(esc).join('、')}</p>` : ''}
    <div class="acts"><a href="${esc(google(p))}" target="_blank" rel="noopener">到 Google 地圖看評分</a>${tel ? `<a href="tel:${tel}">${esc(p.tel)}</a>` : ''}${web(p.web) ? `<a href="${esc(p.web)}" target="_blank" rel="noopener">網站</a>` : ''}</div></li>`;
}

function activeList() {
  const o = [], add = (k, t) => o.push(`<button type="button" data-off="${esc(k)}" aria-label="移除 ${esc(t)}">${esc(t)}</button>`);
  if (S.kw.trim()) add('kw', `「${S.kw.trim()}」`);
  if (S.where === 'district') S.districts.forEach(d => add('districts:' + d, d));
  if (S.where === 'near' && S.near) add('near', `${S.near.label} ${meters(S.radius)}內`);
  S.cuisines.forEach(c => add('cuisines:' + c, CUISINES[c])); S.noCuisines.forEach(c => add('noCuisines:' + c, '不要' + CUISINES[c]));
  if (S.grade !== 'any') add('grade', S.grade === 'top' ? '衛生評核優等' : '衛生評核有通過');
  if (S.time !== 'any') add('time', (S.time === 'now' ? '現在營業' : `${F.DAYS[S.day]} ${S.hm} 營業`) + (S.stay ? `，還開 ${S.stay / 60} 小時` : ''));
  S.kinds.forEach(k => add('kinds:' + k, F.KINDS.find(x => x[0] === k)[1]));
  if (S.mrt) add('mrt', `捷運站 ${S.mrt} 公尺內`);
  for (const [k, v] of Object.entries(S.feat)) if (F.FEATURES[k]) add('feat:' + k, (v < 0 ? '不要' : '') + F.FEATURES[k]);
  if (S.notKw.trim()) add('notKw', `排除「${S.notKw.trim()}」`);
  return o.join('');
}

function drawResults() {
  $('active').innerHTML = activeList();
  if (!places.length) return;
  const now = F.taipeiNow(), r = F.apply(places, S, now), total = r.yes.length + r.maybe.length, fmt = n => n.toLocaleString('en-US');
  current = r;
  $('count').textContent = `${fmt(r.yes.length)} 家符合`; $('toResults').textContent = `看 ${fmt(r.yes.length)} 家`; $('showResults').textContent = `看 ${fmt(r.yes.length)} 家符合的店`;
  const show = (list, room) => list.length ? `<ul>${list.slice(0, room).map(x => card(x, now)).join('')}</ul>` : '', left = Math.max(0, shown - r.yes.length);
  let html = `<p class="hint">從台北市 ${fmt(places.length)} 家裡篩出來。</p>`;
  if (S.where === 'near' && !S.near) html += '<p class="hint">選一個捷運站，或用你的位置，就能看附近。</p>';
  if (!r.yes.length) html += `<div class="empty"><b>沒有完全符合的店</b><p>${r.maybe.length ? '下面這些只差沒有標示的項目，可以打電話或到 Google 地圖確認。' : r.hiddenUnknown ? `有 ${fmt(r.hiddenUnknown)} 家因為資料沒標示而被隱藏，可以在篩選裡改成「另外列出」。` : '點上面的條件可以一項一項拿掉。'}</p></div>`;
  html += show(r.yes, shown);
  if (r.maybe.length) html += `<h3>可能符合，有資料沒標示（${fmt(r.maybe.length)} 家）</h3>` + (left ? show(r.maybe, left) : '<p class="hint">先看完上面符合的店，這些會接在後面。</p>');
  if (total > shown) html += `<button type="button" id="more" class="soft">再顯示 ${Math.min(40, total - shown)} 家</button>`;
  $('list').innerHTML = html;
  if (view === 'map') drawMap();
}
let timer; const soon = () => { clearTimeout(timer); timer = setTimeout(drawResults, 180); };
function redraw(typing) { local('state', S); drawForm(); if (typing === true) soon(); else drawResults(); }

/* ---------- 地圖 ---------- */
let map, layer, fitted = '';
function drawMap() {
  const L = window.L; if (!L) { $('map').innerHTML = '<p class="hint">地圖載入失敗，請重新整理。</p>'; return; }
  if (!map) {
    map = L.map($('map'), { preferCanvas: true }).setView([25.05, 121.54], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>' }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }
  map.invalidateSize(); layer.clearLayers();
  const dots = [...current.yes.map(x => [x, true]), ...current.maybe.map(x => [x, false])].filter(([x]) => x.p.loc).slice(0, 1500), box = [];
  for (const [x, sure] of dots.reverse()) {
    box.push([x.p.loc.lat, x.p.loc.lng]);
    L.circleMarker(box.at(-1), { radius: sure ? 8 : 6, weight: 2, color: '#fff', fillColor: sure ? '#d92b43' : '#8a6f75', fillOpacity: 0.95 }).addTo(layer)
      .bindPopup(() => `<b>${esc(x.p.name)}</b><br>${esc(kindOf(x.p))}<br>${hoursText(x.p, F.taipeiNow())}<br><a href="${esc(google(x.p))}" target="_blank" rel="noopener">到 Google 地圖看評分</a>`);
  }
  const k = JSON.stringify([S.where, S.districts, S.near, S.radius]);
  if (box.length && fitted !== k) { map.fitBounds(box, { padding: [24, 24], maxZoom: 17 }); fitted = k; }
}

/* ---------- 操作 ---------- */
const flip = (list, v) => list.includes(v) ? list.filter(x => x !== v) : [...list, v];
const cycle = (o, k) => { const v = o[k] || 0, n = { ...o }; if (v === 0) n[k] = 1; else if (v > 0) n[k] = -1; else delete n[k]; return n; };
const sheet = up => { $('filters').classList.toggle('up', up); document.body.classList.toggle('lock', up); $('openFilters').setAttribute('aria-expanded', up); $(up ? 'closeFilters' : 'openFilters').focus({ preventScroll: true }); };
// 重畫後按鈕是新的，把鍵盤焦點放回同一顆
const keepFocus = (b, fn) => { const attr = [...b.attributes].find(a => a.name.startsWith('data-')); fn(); if (attr) document.querySelector(`[${attr.name}="${CSS.escape(attr.value)}"]`)?.focus({ preventScroll: true }); };
const jump = () => $('results').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
const moved = () => { if (S.where === 'near' && S.near && S.sort === 'full') S.sort = 'near'; if ((S.where !== 'near' || !S.near) && S.sort === 'near') S.sort = 'full'; };

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  const act = d.where ? () => { S.where = d.where; moved(); } : d.d ? () => { S.districts = flip(S.districts, d.d); } : d.k ? () => { S.kinds = flip(S.kinds, d.k); }
    : d.c ? () => { const c = d.c; if (S.cuisines.includes(c)) { S.cuisines = flip(S.cuisines, c); S.noCuisines = [...S.noCuisines, c]; } else if (S.noCuisines.includes(c)) S.noCuisines = flip(S.noCuisines, c); else S.cuisines = [...S.cuisines, c]; }
    : d.time ? () => { S.time = d.time; if (d.time === 'any') S.stay = 0; } : d.feat ? () => { S.featMode = d.feat; } : d.unknown ? () => { S.unknown = d.unknown; } : d.grade ? () => { S.grade = d.grade; }
    : d.f ? () => { S.feat = cycle(S.feat, d.f); }
    : d.p ? () => { clearFilters(); Object.assign(S, structuredClone(PRESETS[d.p][1])); }
    : d.mine ? () => { clearFilters(); Object.assign(S, structuredClone(saved[d.mine].s)); }
    : d.del ? () => { saved.splice(d.del, 1); local('presets', saved); }
    : d.view ? () => { view = d.view; $('map').hidden = view !== 'map'; $('list').hidden = view === 'map'; }
    : d.off ? () => {
      const [k, sub] = d.off.split(/:(.*)/s);
      if (sub && Array.isArray(S[k])) S[k] = S[k].filter(x => x !== sub); else if (sub) { S[k] = { ...S[k] }; delete S[k][sub]; } else { S[k] = structuredClone(F.DEFAULTS[k]); if (k === 'time') S.stay = 0; if (k === 'near') moved(); }
    } : null;
  if (act) { shown = 40; return keepFocus(b, () => { act(); redraw(); }); }
  ({
    openFilters: () => sheet(true), closeFilters: () => sheet(false), showResults: () => { sheet(false); jump(); }, toResults: jump,
    reset: () => { clearFilters(); redraw(); }, more: () => { shown += 40; drawResults(); },
    savePreset: () => { const name = $('presetName').value.trim(); if (!name) { $('presetName').focus(); return; } saved = [...saved.filter(p => p.name !== name), { name, s: Object.fromEntries(FILTER_KEYS.map(k => [k, structuredClone(S[k])])) }]; local('presets', saved); $('presetName').value = ''; drawForm(); },
    locate: () => {
      if (!navigator.geolocation) { $('nearNote').textContent = '這個瀏覽器不能提供位置，請改選捷運站。'; return; }
      $('nearNote').textContent = '正在找你的位置…';
      navigator.geolocation.getCurrentPosition(p => { S.near = { label: '我的位置', lat: p.coords.latitude, lng: p.coords.longitude }; $('nearNote').textContent = '已用你的位置當中心，位置只留在這個瀏覽器。'; moved(); redraw(); },
        () => { $('nearNote').textContent = '拿不到位置，請改選捷運站。'; }, { timeout: 10000, maximumAge: 60000 });
    },
  })[b.id]?.();
});
$('query').addEventListener('submit', e => { e.preventDefault(); document.activeElement?.blur(); drawResults(); jump(); });
for (const id of VALUES) $(id).addEventListener($(id).tagName === 'SELECT' ? 'change' : 'input', () => { S[id] = NUMERIC.includes(id) ? Number($(id).value) : $(id).value; shown = 40; redraw(id === 'kw' || id === 'notKw'); });
$('station').addEventListener('change', () => { const v = $('station').value; if (v !== 'me') S.near = v === '' ? null : { ...stations[v] }; $('nearNote').textContent = ''; shown = 40; moved(); redraw(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('filters').classList.contains('up')) sheet(false); });

/* ---------- 載入 ---------- */
drawForm();
try {
  const r = await fetch('data/restaurants.json'); if (!r.ok) throw new Error(r.status);
  const d = await r.json(), bool = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, !!v]));
  stations = d.stations.map(([label, lat, lng]) => ({ label, lat, lng }));
  places = d.places.map(p => ({ ...p, feat: bool(p.feat), loc: p.lat ? { lat: p.lat, lng: p.lng } : null, mrt: p.mrt ? { name: d.stations[p.mrt[0]][0], m: p.mrt[1] } : null }));
  const add = k => { counts[k] = (counts[k] || 0) + 1; };
  for (const p of places) { add('k:' + p.kind); p.cuisine.forEach(c => add('c:' + c)); for (const k in p.feat) if (p.feat[k]) add('f:' + k); }
  $('station').innerHTML = '<option value="">選捷運站</option>' + stations.map((s, i) => `<option value="${i}">${esc(s.label)}</option>`).join('') + '<option value="me" hidden>我的位置</option>';
  $('mode').textContent = `台北市 ${places.length.toLocaleString('en-US')} 家真實店家，不用登入就能篩。`; $('osmDate').textContent = `${d.osmDate} 的資料`;
  redraw();
} catch (e) { console.error(e); $('count').textContent = '店家資料載入失敗'; $('list').innerHTML = '<p class="alert">請檢查網路，再重新整理一次。</p>'; }
setInterval(() => { if (S.time === 'now' && places.length) drawResults(); }, 60000);
