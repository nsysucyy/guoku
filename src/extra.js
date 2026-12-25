// 「國庫日報」號外：把結局畫成一張 1080×1350 的報紙頭版。直排、由右往左，跟老報紙一樣。圖只在玩家的手機上產生，不傳出去。
import { photo } from './photo.js';
export const W = 1080, H = 1350;
const INK = '#1d2433', RED = '#c3201f', PAPER = '#f2f3ee', SOFT = '#596273';
const KAI = "Kai, 'BiauKai', 'DFKai-SB', 'Kaiti TC', serif", UI = "'PingFang TC', 'Noto Sans TC', 'Microsoft JhengHei', system-ui, sans-serif";
// https://treasury.onlte.com 的 QR code（25×25，容錯 M；用 Python 的 segno 產生）
const QR = '1fdb47f 1052041 175ac5d 174eb5d 1755c5d 104bc41 1fd557f 7c00 13f8497 89eebe 1a732d9 6123af 1b4d241 191db12 1efcedf 12984ed 1151bf6 14316 1fd2951 105ab10 17573f0 1756ec3 174ea9f 10492f7 1fd3149'.split(' ').map((x) => parseInt(x, 16));

// 直排分行：標點不放在一行的開頭（掛在上一行底下），上引號不放在一行的最後
export function columns(text, per) {
  const out = []; let col = []; const tail = '，。、」？！：；';
  for (const ch of text) {
    if (col.length >= per) { // 滿了：標點可以多掛一個；再多就連前一個字一起搬到下一行
      let keep = 0; if (tail.includes(ch)) keep = col.length === per ? -1 : 2; else if (col[col.length - 1] === '「') keep = 1;
      if (keep >= 0) { const move = keep ? col.splice(-keep) : []; out.push(col.join('')); col = move; }
    }
    col.push(ch);
  }
  if (col.length) out.push(col.join(''));
  return out;
}
export function headline(cut, room = 600, max = 150) { // 兩行大標：放得下就讓第二行低一點，像老報紙
  const [a, b] = cut.split('|').map((x) => [...x]); const drop = a.length <= 4 && b.length < 4 ? 4 - b.length : 0;
  const size = Math.min(max, Math.floor(room / Math.max(a.length, b.length + drop)));
  return { a, b, drop, size };
}
function vtext(c, s, x, y, size, pitch = size) { // x 是這一行的中線
  c.textAlign = 'center'; c.textBaseline = 'middle';
  [...s].forEach((ch, i) => { const cy = y + pitch * (i + 0.5); if ('「」（）—…'.includes(ch)) { c.save(); c.translate(x, cy); c.rotate(Math.PI / 2); c.fillText(ch, 0, 0); c.restore(); } else c.fillText(ch, x, cy); });
}
const text = (c, s, x, y, font, color = INK, align = 'left') => { c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillText(s, x, y); };
function fit(c, s, max, size, make) { c.font = make(size); while (size > 20 && c.measureText(s).width > max) c.font = make(--size); return make(size); }
const rule = (c, x, y, w, h = 3, color = INK) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

// d：{ end, date, right, lead, rows: [{ name, from, to, good }] }，good 是 true／false／undefined（沒變）
export async function drawExtra(d) {
  try { await Promise.all([document.fonts.load('700 100px Kai', '國'), document.fonts.load('400 34px Kai', '國')]); } catch { /* 沒有這個字型就用手機自己的楷體 */ }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  c.fillStyle = PAPER; c.fillRect(0, 0, W, H);
  const L = 50, R = W - 50, top = 50, band = 600;

  // 報頭
  const mw = 156, mx = R - mw;
  c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(mx + 2.5, top + 2.5, mw - 5, band - 5); c.lineWidth = 1.5; c.strokeRect(mx + 10, top + 10, mw - 20, band - 20);
  c.fillStyle = INK; c.font = `700 112px ${KAI}`; vtext(c, '國庫日報', mx + mw / 2, top + 20, 112, 114);
  c.fillStyle = RED; c.fillRect(mx + 10, top + 486, mw - 20, 104); c.fillStyle = PAPER; c.font = `700 62px ${KAI}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('號外', mx + mw / 2, top + 540);

  // 大標：右邊先讀
  const t = headline(d.end.cut, band); const hx = mx - 24; c.fillStyle = RED; c.font = `700 ${t.size}px ${KAI}`;
  vtext(c, t.a.join(''), hx - t.size / 2, top, t.size); vtext(c, t.b.join(''), hx - t.size * 1.5 - 6, top + t.drop * t.size, t.size);

  // 照片和圖說
  const pw = Math.round(hx - t.size * 2 - 6 - 26 - L), ph = band - 46;
  photo(c, d.end.id, L, top, pw, ph, [29, 36, 51], [242, 243, 238]);
  text(c, d.end.photo, L, top + band - 8, fit(c, d.end.photo, pw, 27, (s) => `400 ${s}px ${UI}`), SOFT);

  // 中線：日期
  const fy = top + band + 22; rule(c, L, fy, R - L, 5); rule(c, L, fy + 50, R - L, 1.5);
  text(c, d.date, L, fy + 37, `700 27px ${UI}`); text(c, d.right || '免費贈閱', R, fy + 37, `400 27px ${UI}`, INK, 'right');

  // 報導
  const by = fy + 74, size = 39, pitch = 41, per = 9, gap = 58; const cols = columns('　' + d.end.news, per);
  c.fillStyle = INK; c.font = `400 ${size}px ${KAI}`; cols.forEach((s, i) => vtext(c, s, R - 22 - i * gap, by - 4, size, pitch));
  const bodyL = R - 22 - (cols.length - 1) * gap - 40;

  // 成績單
  const sw = bodyL - 18 - L, lead = fit(c, d.lead, sw, 30, (s) => `700 ${s}px ${UI}`); text(c, d.lead, L, by + 28, lead);
  rule(c, bodyL, by, 1.5, 372, '#9aa19a');
  d.rows.forEach((r, i) => {
    const y = by + 48 + i * 54; rule(c, L, y, sw, 1.5, '#b9bfb8');
    text(c, r.name, L, y + 39, `400 27px ${UI}`); text(c, r.to, L + sw, y + 40, `700 32px ${UI}`, r.good === false ? '#b3201f' : r.good ? '#11695a' : INK, 'right');
    c.font = `700 32px ${UI}`; const tw = c.measureText(r.to).width; text(c, `${r.from} →`, L + sw - tw - 14, y + 38, `400 23px ${UI}`, SOFT, 'right');
  });

  // 徵人廣告
  const ay = by + 402, ah = H - 50 - ay; c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(L + 2.5, ay + 2.5, R - L - 5, ah - 5);
  c.fillStyle = INK; c.fillRect(L, ay, ah, ah); c.fillStyle = PAPER; c.font = `700 ${Math.round(ah * 0.74)}px ${KAI}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('徵', L + ah / 2, ay + ah / 2 + 4);
  const ax = L + ah + 30; text(c, '行政院長一名', ax, ay + ah * 0.385, `700 54px ${KAI}`);
  text(c, '免經驗，會蓋章就好。做不做得滿四年看自己。', ax, ay + ah * 0.615, `400 24px ${UI}`); text(c, 'treasury.onlte.com', ax, ay + ah * 0.865, `700 34px ${UI}`, RED);
  const m = Math.floor((ah - 26) / 25), qs = m * 25, qx = R - 18 - qs, qy = Math.round(ay + (ah - qs) / 2); c.fillStyle = INK;
  QR.forEach((row, j) => { for (let i = 0; i < 25; i++) if ((row >> (24 - i)) & 1) c.fillRect(qx + i * m, qy + j * m, m, m); });
  return cv;
}
