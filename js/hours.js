// 把 OpenStreetMap 的 opening_hours 轉成一週的分鐘區間 [[開, 關], …]，週日 00:00 是 0。
// 只處理常見寫法。看不懂就回傳 null，由網頁標成「沒有資料」，不猜。
const DAY = { Su: 0, Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6 };
const D = '(?:Su|Mo|Tu|We|Th|Fr|Sa)', DAYS = new RegExp(`^${D}(?:-${D})?(?:,(?:${D}(?:-${D})?|PH))*$`);
const clock = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t); if (!m || +m[1] > 30 || +m[2] > 59) return null; return +m[1] * 60 + +m[2]; };

function days(text) {
  const out = [];
  for (const part of text.split(',')) {
    if (part === 'PH') continue;
    const [a, b = a] = part.split('-').map(d => DAY[d]);
    for (let d = a; ; d = (d + 1) % 7) { out.push(d); if (d === b) break; }
  }
  return out;
}

export function parseHours(text) {
  const s = (text || '').trim().replace(/\s*([,;-])\s*/g, '$1').replace(/–/g, '-').replace(/[;,]$/, '');
  if (!s) return null;
  if (s === '24/7') return [[0, 10080]];
  const week = Array(7).fill(null); let known = false;
  for (const rule of s.split(';')) {
    if (!rule) continue;
    if (/^(PH|SH)(,(PH|SH))*( .*)?$/.test(rule)) continue; // 國定假日另有時間，一般週不受影響
    const cut = rule.search(/\s/), head = cut < 0 ? rule : rule.slice(0, cut), hasDays = DAYS.test(head);
    const which = hasDays ? days(head) : [0, 1, 2, 3, 4, 5, 6], rest = (hasDays ? (cut < 0 ? '' : rule.slice(cut + 1)) : rule).trim();
    if (!which.length) continue;
    if (/^(off|closed)$/i.test(rest)) { which.forEach(d => { week[d] = []; }); known = true; continue; }
    const spans = [];
    for (const t of (rest || '00:00-24:00').split(',')) {
      const [a, b, extra] = t.trim().split('-'), o = clock(a || ''); let c = clock((b || '').replace(/\+$/, ''));
      if (o === null || c === null || extra !== undefined) return null;
      if (c <= o) c += 1440;
      spans.push([o, c]);
    }
    which.forEach(d => { week[d] = spans; }); known = true;
  }
  if (!known) return null;
  return week.flatMap((spans, d) => (spans || []).map(([o, c]) => [d * 1440 + o, d * 1440 + c])).sort((a, b) => a[0] - b[0]);
}
