import * as F from './filters.js';
import * as G from './google.js';
import { sampleSearch, sampleAnswer, sampleDetails } from './sample.js';

const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const web = u => /^https?:\/\/[^\s]+$/i.test(u || '') ? u : '';
const PREVIEW = 'claude' in window || /(^|\.)claude(usercontent)?\.(ai|com)$/.test(location.hostname); // claude.ai 上的預覽頁不能連 Google

/* ---------- 存在瀏覽器裡的東西：條件、組合、金鑰、用量。店家資料不存。 ---------- */
const box = (store, k, v) => { try { if (v === undefined) return JSON.parse(store().getItem(k)); v === null ? store().removeItem(k) : store().setItem(k, JSON.stringify(v)); } catch { return null; } };
const local = (k, v) => box(() => localStorage, 'tff.' + k, v), session = (k, v) => box(() => sessionStorage, 'tff.' + k, v);

const S = { ...structuredClone(F.DEFAULTS), ...(local('state') || {}) };
let key = PREVIEW ? '' : session('key') || local('key') || '';
let found = null, sent = null, busy = false, view = 'list', shown = 40;
let saved = local('presets') || [];

// Google 的每日配額在美國太平洋時間午夜重算，用量也照這個日期記。
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
const usage = () => { const u = local('usage') || {}, d = today(); return { day: d, month: d.slice(0, 7), d: u.day === d ? u.d : {}, m: u.month === d.slice(0, 7) ? u.m : {} }; };
const cap = () => Number(local('cap')) || 90;
let counted = usage();
function spend(kind) {
  const u = usage();
  if (u.day === counted.day) for (const k of ['places', 'mcp', 'maps']) { u.d[k] = Math.max(u.d[k] || 0, counted.d[k] || 0); u.m[k] = Math.max(u.m[k] || 0, counted.m[k] || 0); }
  if ((u.d[kind] || 0) >= cap()) throw new G.GoogleError(`今天已經查了 ${cap()} 次，到了你設的上限。可以明天再查，或到設定調高。`);
  u.d[kind] = (u.d[kind] || 0) + 1; u.m[kind] = (u.m[kind] || 0) + 1; counted = u; local('usage', u);
}

/* ---------- 快速組合 ---------- */
const PRESETS = [
  ['家庭聚餐', { minRating: 4, feat: { groups: 1, children: 1, reservable: 1 } }],
  ['約會晚餐', { minRating: 4.3, minReviews: 100, time: 'at', day: 6, hm: '19:00', stay: 90, feat: { reservable: 1, dinner: 1, wine: 1 } }],
  ['現在吃宵夜', { time: 'now', stay: 60, minRating: 3.8 }],
  ['帶狗出門', { minRating: 4, feat: { dogs: 1 } }],
  ['平價高評價', { minRating: 4.3, minReviews: 300, budMax: '300' }],
  ['輪椅友善', { feat: { wcEntrance: 1, wcSeating: 1, wcRestroom: 1 } }],
  ['開車聚餐', { feat: { parking: 1, groups: 1 }, minRating: 4 }],
];
const FILTER_KEYS = ['minRating', 'minReviews', 'maxReviews', 'levels', 'budMin', 'budMax', 'time', 'day', 'hm', 'stay', 'feat', 'featMode', 'types', 'notKw'];
const clearFilters = () => FILTER_KEYS.forEach(k => { S[k] = structuredClone(F.DEFAULTS[k]); });

/* ---------- 一次性的選項 ---------- */
const chip = (data, text, on, cls = '') => `<button type="button" ${data} aria-pressed="${!!on}"${cls ? ` class="${cls}"` : ''}>${esc(text)}</button>`;
const tri = (attr, k, text, v) => `<button type="button" data-${attr}="${esc(k)}" aria-pressed="${v > 0}"${v < 0 ? ' class="no"' : ''} aria-label="${esc((v > 0 ? '要' : v < 0 ? '不要' : '') + text)}">${esc(text)}</button>`;
$('station').innerHTML = '<option value="">選捷運站</option>' + F.STATIONS.map((s, i) => `<option value="${i}">${esc(s.label)}</option>`).join('') + '<option value="me" hidden>我的位置</option>';
$('day').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => `<option value="${d}">${F.DAYS[d]}</option>`).join('');
$('cuisines').innerHTML = F.CUISINE_GROUPS.map(([g], i) => `<details${i < 1 ? ' open' : ''}><summary>${g}<span></span></summary><div class="chips"></div></details>`).join('');
$('origin').textContent = location.origin + '/*';

/* ---------- 畫條件 ---------- */
const VALUES = ['kw', 'depth', 'radius', 'minRating', 'minReviews', 'maxReviews', 'budMin', 'budMax', 'day', 'hm', 'stay', 'notKw', 'sort'];
const NUMERIC = ['depth', 'radius', 'minRating', 'minReviews', 'maxReviews', 'day', 'stay'];
const press = (attr, value) => document.querySelectorAll(`[data-${attr}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset[attr] === value));

function drawForm() {
  press('where', S.where); press('time', S.time); press('feat', S.featMode); press('unknown', S.unknown); press('view', view);
  $('districtBox').hidden = S.where !== 'district'; $('nearBox').hidden = S.where !== 'near';
  $('districts').innerHTML = F.DISTRICTS.map(d => chip(`data-d="${d}"`, d.replace('區', ''), S.districts.includes(d))).join('');
  [...$('cuisines').children].forEach((el, i) => {
    const list = F.CUISINE_GROUPS[i][1], on = list.filter(([k]) => S.cuisines.includes(k));
    el.querySelector('span').textContent = on.map(c => c[0]).join('、');
    el.querySelector('.chips').innerHTML = list.map(([k]) => chip(`data-c="${k}"`, k, S.cuisines.includes(k))).join('');
  });
  $('cuisineCount').textContent = S.cuisines.length ? `已選 ${S.cuisines.length} 種` : '不選就是全部';
  for (const id of VALUES) if (document.activeElement !== $(id) || $(id).tagName === 'SELECT') $(id).value = S[id];
  const i = F.STATIONS.findIndex(s => s.label === S.near?.label);
  $('station').value = i >= 0 ? i : S.near ? 'me' : '';
  $('ratingOut').textContent = S.minRating ? `${S.minRating.toFixed(1)} 以上` : '不限';
  $('atBox').hidden = S.time !== 'at'; $('stayBox').hidden = S.time === 'any';
  $('levels').innerHTML = F.LEVELS.map(([k, t]) => chip(`data-l="${k}"`, t, S.levels.includes(k))).join('');
  $('features').innerHTML = F.FEATURE_GROUPS.map(([g, list]) => `<h4>${g}</h4><div class="chips">${list.map(([k, t]) => tri('f', k, t, S.feat[k] || 0)).join('')}</div>`).join('');
  $('presets').innerHTML = PRESETS.map(([t], n) => chip(`data-p="${n}"`, t)).join('') + saved.map((p, n) => chip(`data-mine="${n}"`, p.name) + chip(`data-del="${n}" aria-label="刪除 ${esc(p.name)}"`, '刪除')).join('');
  const size = G.planSize(S), over = size > G.MAX_REQUESTS;
  $('cost').textContent = !key ? '' : over ? `這樣要查 ${size} 次，一次最多 ${G.MAX_REQUESTS} 次。請少選幾個地區或料理，或降低搜尋深度。` : `這次最多用 ${size} 次 Google 查詢，今天已用 ${usage().d.places || 0} 次。之後調整篩選不會再查。`;
  $('go').disabled = busy || (!!key && over) || (S.where === 'near' && !S.near);
  $('go').textContent = busy ? '搜尋中…' : '搜尋';
  const n = F.activeCount(S); $('openFilters').textContent = n ? `篩選（${n} 項）` : '篩選';
  $('mode').innerHTML = key ? '評分、預算、時段、店家特色，全部交叉著篩。' : '<b>示範資料</b> 這些不是真的餐廳。在設定放進 Google 金鑰，就會查真實店家。';
  $('source').innerHTML = key ? '店家資料：<span class="gm" translate="no">Google Maps</span>' : '目前顯示的店家都是編造的示範資料。';
}

/* ---------- 畫結果 ---------- */
const clock = t => { t = ((t % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
function hoursText(p, now) {
  const at = S.time === 'at' ? F.wantedMinute(S, now) : now, o = F.openAt(p, at), when = S.time === 'at' ? `${F.DAYS[S.day]} ${S.hm}` : '現在';
  if (!o) return '<span class="mute">沒有營業時間</span>';
  if (!o.open) return `<span class="mute">${when}沒營業</span>`;
  return `<span class="open">${when}營業</span>${o.left === Infinity ? '，24 小時' : `，到 ${clock(at + o.left)}`}`;
}
function priceText(p) {
  const b = F.budget(p), level = F.LEVELS.find(l => l[0] === p.priceLevel)?.[1];
  if (b) return b.hi === Infinity ? `每人 NT$${b.lo.toLocaleString('en-US')} 以上` : `每人 NT$${b.lo.toLocaleString('en-US')} 到 ${b.hi.toLocaleString('en-US')}`;
  return level ? `價位 ${level}` : '沒有價位資料';
}
const meters = m => m < 1000 ? `${Math.round(m / 10) * 10} 公尺` : `${(m / 1000).toFixed(1)} 公里`;

function card({ p, missing }, now) {
  const wanted = Object.keys(S.feat).filter(k => S.feat[k] > 0), all = Object.keys(F.FEATURES);
  const tags = [...wanted, ...all.filter(k => !wanted.includes(k))].filter(k => F.FEATURES[k].get(p) === true).slice(0, 7).map(k => F.FEATURES[k].label);
  const dist = S.where === 'near' && S.near && p.location ? '，' + meters(F.distance(S.near, p.location)) : '';
  const maps = web(p.googleMapsUri), site = web(p.websiteUri), tel = (p.nationalPhoneNumber || '').replace(/[^\d+]/g, '');
  return `<li class="shop"><h4>${esc(p.name)}</h4>
    <div class="fig">${p.rating == null ? '<span>還沒有評分</span>' : `<b>${p.rating.toFixed(1)}</b><span>${(p.userRatingCount || 0).toLocaleString('en-US')} 則評論</span>`}<span>${esc(p.typeLabel || '餐廳')}</span></div>
    <p>${priceText(p)}</p><p>${hoursText(p, now)}</p>
    <p class="mute">${esc((p.formattedAddress || '').replace(/^\d*\s*(台灣|臺灣)?/, '').replace(/^[台臺]北市/, '') || '沒有地址')}${dist}</p>
    ${tags.length ? `<p class="tags">${tags.join('、')}</p>` : ''}
    ${missing.length ? `<p class="miss">Google 沒標示：${missing.map(esc).join('、')}</p>` : ''}
    ${maps || tel || site ? `<div class="acts">${maps ? `<a href="${esc(maps)}" target="_blank" rel="noopener"><span>在 <span translate="no">Google Maps</span> 看</span></a>` : ''}${tel ? `<a href="tel:${tel}">${esc(p.nationalPhoneNumber)}</a>` : ''}${site ? `<a href="${esc(site)}" target="_blank" rel="noopener">官網</a>` : ''}</div>` : ''}</li>`;
}

function activeList() {
  const o = [], add = (k, t) => o.push(`<button type="button" data-off="${esc(k)}" aria-label="移除 ${esc(t)}">${esc(t)}</button>`);
  if (S.minRating) add('minRating', `${S.minRating.toFixed(1)} 分以上`);
  if (S.minReviews) add('minReviews', `至少 ${S.minReviews} 則評論`);
  if (S.maxReviews) add('maxReviews', `最多 ${S.maxReviews} 則評論`);
  if (S.levels.length) add('levels', F.LEVELS.filter(l => S.levels.includes(l[0])).map(l => l[1]).join('、'));
  if (S.budMin || S.budMax) add('bud', `每人 NT$${S.budMin || 0}${S.budMax ? ` 到 ${S.budMax}` : ' 以上'}`);
  if (S.time !== 'any') add('time', (S.time === 'now' ? '現在營業' : `${F.DAYS[S.day]} ${S.hm} 營業`) + (S.stay ? `，還開 ${S.stay / 60} 小時` : ''));
  for (const [k, v] of Object.entries(S.feat)) if (F.FEATURES[k]) add('feat:' + k, (v < 0 ? '不要' : '') + F.FEATURES[k].label);
  for (const [k, v] of Object.entries(S.types)) add('types:' + k, (v < 0 ? '不要' : '') + k);
  if (S.notKw.trim()) add('notKw', `排除「${S.notKw.trim()}」`);
  return o.join('');
}

let current = [];
function drawResults() {
  $('active').innerHTML = activeList();
  if (!found) { $('count').textContent = busy ? '正在問 Google…' : '按「搜尋」開始找'; $('list').innerHTML = ''; $('showResults').textContent = '完成'; $('typeBox').hidden = true; $('stale').hidden = true; return; }
  const now = F.taipeiNow(), r = F.apply(found.places, found.asked ? { ...S, where: 'any' } : S, now), total = r.yes.length + r.maybe.length;
  current = [...r.yes, ...r.maybe];
  $('stale').hidden = busy || found.asked || !G.isStale(S, sent);
  $('count').textContent = busy ? '正在問 Google…' : `${r.yes.length} 家符合`;
  $('showResults').textContent = `看 ${r.yes.length} 家符合的餐廳`;
  const types = new Map(); for (const p of found.places) if (p.typeLabel) types.set(p.typeLabel, (types.get(p.typeLabel) || 0) + 1);
  for (const t of Object.keys(S.types)) if (!types.has(t)) types.set(t, 0);
  $('typeBox').hidden = types.size < 2;
  $('types').innerHTML = [...types].sort((a, b) => b[1] - a[1]).map(([t, n]) => tri('t', t, `${t} ${n}`, S.types[t] || 0)).join('');
  const show = (list, room) => list.length ? `<ul>${list.slice(0, room).map(x => card(x, now)).join('')}</ul>` : '';
  const left = Math.max(0, shown - r.yes.length);
  let html = key ? `<p class="hint">從 ${found.places.length} 家裡篩出來，資料來自 <span class="gm" translate="no">Google Maps</span>。${found.more ? 'Google 那邊還有更多，可以加深搜尋或縮小地區。' : ''}</p>` : `<p class="hint">從 ${found.places.length} 家編造的示範店家裡篩出來。</p>`;
  if (!r.yes.length) html += `<div class="empty"><b>沒有完全符合的店</b><p>${!found.places.length ? 'Google 沒有找到店家，試試換地區、料理或關鍵字。' : r.maybe.length ? '下面這些只差 Google 沒標示的項目，可以打電話確認。' : r.hiddenUnknown ? `有 ${r.hiddenUnknown} 家因為 Google 沒標示而被隱藏，可以在篩選裡改成「另外列出」。` : '點上面的條件可以一項一項拿掉。'}</p></div>`;
  html += show(r.yes, shown);
  if (r.maybe.length && left) html += `<h3>可能符合，有資料沒標示（${r.maybe.length} 家）</h3>` + show(r.maybe, left);
  if (total > shown) html += `<button type="button" id="more" class="soft">再顯示 ${Math.min(40, total - shown)} 家</button>`;
  $('list').innerHTML = html;
  if (view === 'map') drawMap();
}
function redraw() { local('state', S); drawForm(); drawResults(); }

/* ---------- 地圖：Google 規定店家只能標在 Google 地圖上 ---------- */
let map, pins = [], info;
async function drawMap() {
  const el = $('map');
  if (!key) { el.innerHTML = '<p>地圖要有 Google 金鑰才能顯示。示範資料請看清單。</p>'; return; }
  try {
    if (!map) {
      el.innerHTML = '<p>正在載入地圖…</p>';
      const first = !window.google?.maps; if (first) spend('maps');
      const maps = await G.loadMaps(key); if (map) return;
      const { Map: GMap, InfoWindow } = await maps.importLibrary('maps'); el.innerHTML = '';
      map = new GMap(el, { center: { lat: 25.045, lng: 121.54 }, zoom: 13, mapId: 'DEMO_MAP_ID', gestureHandling: 'greedy', streetViewControl: false, mapTypeControl: false });
      info = new InfoWindow();
    }
    const { AdvancedMarkerElement } = await window.google.maps.importLibrary('marker'), bounds = new window.google.maps.LatLngBounds();
    pins.forEach(p => { p.map = null; }); pins = [];
    for (const { p } of current.slice(0, 120)) {
      if (!p.location) continue;
      const m = new AdvancedMarkerElement({ map, position: p.location, title: p.name });
      m.addListener('click', () => {
        const d = document.createElement('div'), b = document.createElement('b'), t = document.createElement('div');
        d.style.color = '#2b0f15'; b.textContent = p.name; t.textContent = `${p.rating == null ? '還沒有評分' : p.rating.toFixed(1) + ' 分'}，${priceText(p)}`; d.append(b, t);
        if (web(p.googleMapsUri)) { const a = document.createElement('a'); a.href = p.googleMapsUri; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '在 Google Maps 看'; d.append(a); }
        info.setContent(d); info.open({ map, anchor: m });
      });
      pins.push(m); bounds.extend(p.location);
    }
    if (pins.length) map.fitBounds(bounds, 40);
  } catch (e) { map = null; el.innerHTML = `<p>${esc(e.message)}</p>`; }
}
addEventListener('maps-auth-failed', () => { map = null; $('map').innerHTML = '<p>地圖載入失敗，請確認金鑰有啟用 Maps JavaScript API，網站限制也包含這個網址。</p>'; });

/* ---------- 搜尋與提問 ---------- */
const fail = m => { $('error').textContent = m || ''; $('error').hidden = !m; };
async function run(job, snapshot) {
  if (busy) return; busy = true; fail(''); redraw();
  try { const r = await job(); found = r; sent = snapshot; shown = 40; S.types = {}; if (r.error) fail('只查到一部分：' + r.error.message); }
  catch (e) { fail(e instanceof G.GoogleError ? e.message : '搜尋時出錯了，請再試一次。'); if (!(e instanceof G.GoogleError)) console.error(e); }
  busy = false; redraw();
}
const go = () => {
  if (S.where === 'near' && !S.near) { fail('先選捷運站，或用你的位置。'); return; }
  const snap = structuredClone(S);
  return run(() => key ? G.search(snap, key, spend, n => { $('count').textContent = `正在問 Google…已查 ${n} 次`; }) : Promise.resolve(sampleSearch(snap)), snap);
};
const jump = () => { if (innerWidth < 900 || $('results').getBoundingClientRect().top > innerHeight) $('results').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };

let answered = [];
async function askNow() {
  const q = $('question').value.trim(); if (!q) { $('question').focus(); return; }
  $('askGo').disabled = true; $('answer').innerHTML = '<p>正在問 Google 地圖…</p>';
  try {
    const live = key, a = live ? await G.ask(q, S, key, spend) : sampleAnswer(q); answered = a.places.map(p => p.id);
    const src = a.places.map(p => `<li>${web(p.url) ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title || '在 Google Maps 看')}</a>` : esc(p.title || '示範店家')}</li>`).join('');
    // 摘要裡的 [0] 對應第一個來源，改成從 1 開始，和下面的清單一致
    $('answer').innerHTML = `<p>${esc(a.summary || '沒有找到合適的答案，換個說法試試。').replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (_, n) => `[${n.split(',').map(x => +x + 1).join(', ')}]`)}</p>` +
      (src ? `<p class="hint">來源：${live ? '<span class="gm" translate="no">Google Maps</span>' : '示範資料'}</p><ol>${src}</ol><button type="button" id="useAnswer" class="soft">把這 ${answered.length} 家帶進篩選${live ? `（用 ${answered.length} 次查詢）` : ''}</button>` : '');
  } catch (e) { $('answer').innerHTML = `<p>${esc(e instanceof G.GoogleError ? e.message : '提問時出錯了，請再試一次。')}</p>`; }
  $('askGo').disabled = false; drawForm();
}

/* ---------- 操作 ---------- */
const flip = (list, v) => list.includes(v) ? list.filter(x => x !== v) : [...list, v];
const cycle = (o, k) => { const v = o[k] || 0, n = { ...o }; if (v === 0) n[k] = 1; else if (v > 0) n[k] = -1; else delete n[k]; return n; };
const sheet = up => { $('filters').classList.toggle('up', up); document.body.classList.toggle('lock', up); $('openFilters').setAttribute('aria-expanded', up); $(up ? 'closeFilters' : 'openFilters').focus({ preventScroll: true }); };
// 重畫後按鈕是新的，把鍵盤焦點放回同一顆
const keepFocus = (b, fn) => { const attr = [...b.attributes].find(a => a.name.startsWith('data-')); fn(); if (attr) document.querySelector(`[${attr.name}="${CSS.escape(attr.value)}"]`)?.focus({ preventScroll: true }); };

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  const act = d.where ? () => { S.where = d.where; if (d.where === 'near' && S.sort === 'google') S.sort = 'near'; if (d.where === 'district' && S.sort === 'near') S.sort = 'google'; }
    : d.d ? () => { S.districts = flip(S.districts, d.d); } : d.c ? () => { S.cuisines = flip(S.cuisines, d.c); } : d.l ? () => { S.levels = flip(S.levels, d.l); }
    : d.time ? () => { S.time = d.time; if (d.time === 'any') S.stay = 0; } : d.feat ? () => { S.featMode = d.feat; } : d.unknown ? () => { S.unknown = d.unknown; }
    : d.f ? () => { S.feat = cycle(S.feat, d.f); } : d.t ? () => { S.types = cycle(S.types, d.t); }
    : d.p ? () => { clearFilters(); Object.assign(S, structuredClone(PRESETS[d.p][1])); }
    : d.mine ? () => { clearFilters(); Object.assign(S, structuredClone(saved[d.mine].s)); }
    : d.del ? () => { saved.splice(d.del, 1); local('presets', saved); }
    : d.view ? () => { view = d.view; $('map').hidden = view !== 'map'; $('list').hidden = view === 'map'; }
    : d.off ? () => {
      const [k, sub] = d.off.split(/:(.*)/s);
      if (sub) { S[k] = { ...S[k] }; delete S[k][sub]; } else if (k === 'bud') S.budMin = S.budMax = ''; else { S[k] = structuredClone(F.DEFAULTS[k]); if (k === 'time') S.stay = 0; }
    } : null;
  if (act) return keepFocus(b, () => { act(); redraw(); });
  ({
    openFilters: () => sheet(true), closeFilters: () => sheet(false), showResults: () => { sheet(false); jump(); },
    reset: () => { clearFilters(); redraw(); }, again: go, more: () => { shown += 40; drawResults(); }, askGo: askNow,
    useAnswer: () => { const snap = structuredClone(S), ids = answered; run(async () => ({ ...(key ? await G.details(ids, key, spend) : sampleDetails(ids)), asked: true }), snap).then(jump); },
    savePreset: () => { const name = $('presetName').value.trim(); if (!name) { $('presetName').focus(); return; } saved = [...saved.filter(p => p.name !== name), { name, s: Object.fromEntries(FILTER_KEYS.filter(k => k !== 'types').map(k => [k, structuredClone(S[k])])) }]; local('presets', saved); $('presetName').value = ''; drawForm(); },
    locate: () => {
      if (!navigator.geolocation) { $('nearNote').textContent = '這個瀏覽器不能提供位置，請改選捷運站。'; return; }
      $('nearNote').textContent = '正在找你的位置…';
      navigator.geolocation.getCurrentPosition(p => { S.near = { label: '我的位置', lat: p.coords.latitude, lng: p.coords.longitude }; $('nearNote').textContent = '已用你的位置當中心。'; redraw(); },
        () => { $('nearNote').textContent = '拿不到位置，請改選捷運站。'; }, { timeout: 10000, maximumAge: 60000 });
    },
    openSettings: () => { drawSettings(); $('settings').showModal(); },
    saveKey: () => {
      const v = $('key').value.trim(); if (!v) { $('key').focus(); return; }
      if (!/^[\w-]{20,}$/.test(v)) { $('keyState').textContent = '這串看起來不像 Google 金鑰，請確認有完整複製。'; return; }
      key = v; $('key').value = ''; session('key', v); local('key', $('remember').checked ? v : null); found = sent = null; $('answer').innerHTML = ''; fail(''); drawSettings(); redraw();
    },
    clearKey: () => { key = ''; session('key', null); local('key', null); map = null; drawSettings(); go(); },
  })[b.id]?.();
});
$('query').addEventListener('submit', e => { e.preventDefault(); if (document.activeElement === $('question')) return askNow(); document.activeElement?.blur(); go()?.then(jump); });
for (const id of VALUES) $(id).addEventListener(id === 'sort' || $(id).tagName === 'SELECT' ? 'change' : 'input', () => { S[id] = NUMERIC.includes(id) ? Number($(id).value) : $(id).value; redraw(); });
$('station').addEventListener('change', () => { const v = $('station').value; if (v !== 'me') S.near = v === '' ? null : { ...F.STATIONS[v] }; $('nearNote').textContent = ''; redraw(); });
$('cap').addEventListener('change', () => { local('cap', Math.min(5000, Math.max(1, Math.round(Number($('cap').value)) || 90))); drawSettings(); drawForm(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('filters').classList.contains('up')) sheet(false); });

function drawSettings() {
  $('previewNote').hidden = !PREVIEW; $('keyBox').hidden = PREVIEW;
  $('keyState').textContent = key ? `正在使用結尾是 ${key.slice(-4)} 的金鑰${local('key') ? '，已記在這台裝置。' : '，關掉分頁就會忘記。'}` : '還沒有金鑰，現在看到的是示範資料。';
  $('clearKey').hidden = !key; $('remember').checked = !!local('key'); $('cap').value = cap();
  const u = usage(); $('usage').textContent = `今天：餐廳查詢 ${u.d.places || 0} 次、地圖 MCP ${u.d.mcp || 0} 次、載入地圖 ${u.d.maps || 0} 次。這個月餐廳查詢共 ${u.m.places || 0} 次。`;
}

if (!key) { found = sampleSearch(S); sent = structuredClone(S); }
redraw();
setInterval(() => { if (found && S.time === 'now' && !busy) drawResults(); }, 60000);
