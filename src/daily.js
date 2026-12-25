// 今日急件：每天（台灣時間）一局，全部的人拿到同樣的爛攤子、同樣的籤。不用伺服器，日期直接算出來。
import { endingById, hash, newGame, served } from './engine.js';
import { MESSES } from './messes.js';
export const FIRST = '2026-12-25'; // 第 1 號
export const today = (now = Date.now()) => new Date(now + 8 * 3600e3).toISOString().slice(0, 10);
export const numberOf = (date) => Math.round((Date.parse(date) - Date.parse(FIRST)) / 864e5) + 1;
export const short = (date) => date.slice(5).split('-').map(Number).join('/');
export const messById = (id) => MESSES.find((x) => x.id === id);
export function messOf(date) { // 每輪把全部的爛攤子洗一次牌，一輪之內不重複；換輪時也不會連兩天一樣
  const n = Math.max(0, numberOf(date) - 1); const len = MESSES.length;
  const order = (r) => MESSES.map((x) => [hash(`round${r}:${x.id}`), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const r = Math.floor(n / len); const list = order(r);
  if (r && list[0] === order(r - 1)[len - 1]) list.push(list.shift());
  return list[n % len];
}
export function newDaily(date = today()) {
  const mess = messOf(date); const g = newGame(hash('guoku ' + date), mess);
  g.day = { date, mess: mess.id }; return g;
}
export const validDay = (g) => !!(g?.day && /^\d{4}-\d\d-\d\d$/.test(g.day.date) && messById(g.day.mess) && g.from > 1 && Number.isFinite(g.base?.mood) && Array.isArray(g.history));
// 一季一格：民調漲、差不多、跌、沒做到
export function squares(g) {
  let prev = g.base.mood; const out = [];
  for (const x of g.history) { const d = x.mood - prev; out.push(d >= 2 ? 'up' : d <= -2 ? 'down' : 'flat'); prev = x.mood; }
  while (out.length < 8) out.push('none');
  return out;
}

// ── 跟朋友比 ──────────────────────────────
// 一張成績：n 撐了幾季、id 結局、m 每季結束時的民調、mood／fund 最後的數字
export const card = (g) => ({ date: g.day.date, n: served(g), id: g.end.id, m: g.history.map((x) => Math.round(x.mood)), mood: Math.round(g.s.mood), fund: Math.round(g.s.fund), sq: squares(g) });
const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const un64 = (s) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)));
// 成績放在網址 # 後面，不會傳到網站。誰都改得了，只拿來跟朋友玩，不要做成排行榜
export const pack = (c, name = '') => b64(JSON.stringify([1, c.date, c.n, c.id, c.m, c.mood, c.fund, name]));
export function unpack(text, now = today()) {
  try {
    if (text.length > 400) return null;
    const [v, date, n, id, m, mood, fund, name] = JSON.parse(un64(text)); const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
    if (v !== 1 || !/^\d{4}-\d\d-\d\d$/.test(date) || new Date(date).toISOString().slice(0, 10) !== date || date < FIRST || date > now) return null;
    if (!int(n, 1, 8) || !endingById(id) || !Array.isArray(m) || m.length > n || m.length < n - 1 || !m.every((x) => int(x, 0, 100)) || !int(mood, 0, 100) || !int(fund, -99999, 99999) || typeof name !== 'string') return null;
    if (endingById(id).good && n !== 8) return null;
    return { date, n, id, m, mood, fund, name: [...name.trim()].slice(0, 8).join('') };
  } catch { return null; }
}
export const sameCard = (a, b) => !!a && !!b && a.date === b.date && a.n === b.n && a.id === b.id && a.mood === b.mood && a.fund === b.fund;
// 誰贏：先比撐了幾季，一樣久再比最後的民調。win 1 我贏、-1 朋友贏、0 平手
export function judge(me, you, name) {
  const d = me.n - you.n; if (d) return { win: Math.sign(d), say: `${d > 0 ? '你' : name}多撐 ${Math.abs(d)} 季` };
  const p = me.mood - you.mood; if (p) return { win: Math.sign(p), say: `一樣久，${p > 0 ? '你' : name}的民調高 ${Math.abs(p)}%` };
  return { win: 0, say: '平手，連民調都一樣' };
}
