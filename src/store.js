// 存在這支手機的瀏覽器裡，不傳出去。無痕模式或存滿時照樣能玩，只是不會記得。
import { valid } from './engine.js';
import { pack, unpack, validDay } from './daily.js';
const K = { game: 'guoku_game', ends: 'guoku_ends', opts: 'guoku_opts', daily: 'guoku_daily', days: 'guoku_days', vs: 'guoku_vs' };
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

export const loadGame = () => { const g = read(K.game); if (valid(g)) return g; if (g) write(K.game, null); return null; };
export const saveGame = (g) => write(K.game, g);
export const clearGame = () => write(K.game, null);
// 今日急件跟四年的那一局分開存，互不影響
export const loadDaily = () => { const g = read(K.daily); if (valid(g) && validDay(g)) return g; if (g) write(K.daily, null); return null; };
export const saveDaily = (g) => write(K.daily, g);
export const loadDays = () => { const a = read(K.days); return Array.isArray(a) ? a.filter((x) => x && typeof x.date === 'string' && Array.isArray(x.sq) && typeof x.id === 'string') : []; }; // 新的在前
export const addDay = (r) => write(K.days, [r, ...loadDays().filter((x) => x.date !== r.date)].slice(0, 60));
// 朋友傳來的成績，新的在前。存的是連結裡那一段，讀的時候再檢查一次
export const loadVs = () => { const a = read(K.vs); return Array.isArray(a) ? a.map((x) => (typeof x === 'string' ? unpack(x) : null)).filter(Boolean) : []; };
export const saveVs = (list) => write(K.vs, list.slice(0, 40).map((x) => pack(x, x.name)));
export const addVs = (f) => { const t = pack(f, f.name); return saveVs([f, ...loadVs().filter((x) => pack(x, x.name) !== t)]); };
export const loadEnds = () => { const e = read(K.ends); return e && typeof e === 'object' && !Array.isArray(e) ? e : {}; };
export const addEnd = (id) => { const e = loadEnds(); e[id] = (Number(e[id]) || 0) + 1; write(K.ends, e); return e; };
export const loadOpts = () => ({ sound: true, name: '', ...(read(K.opts) || {}) });
export const saveOpts = (o) => write(K.opts, o);
