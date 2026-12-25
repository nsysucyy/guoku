// 今日急件：每天（台灣時間）一局，全部的人拿到同樣的爛攤子、同樣的籤。不用伺服器，日期直接算出來。
import { hash, newGame } from './engine.js';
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
