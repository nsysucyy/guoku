// 試玩機器人：用來看遊戲會不會太難或太簡單。node tools/bots.mjs [局數] [daily]
import * as E from '../src/engine.js';
import { MESSES } from '../src/messes.js';

function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
// 照常識估一下：這個改變對現在的情況是好是壞
export function worth(g, fx = {}, mult = 1) {
  const s = g.s; let v = 0;
  const left = E.QUARTERS - g.q + 1;
  const room = s.fund / (left * 60 + 200); // 錢夠不夠撐到最後
  for (const [k, raw] of Object.entries(E.scale(fx, mult) || {})) {
    if (k === 'fund') v += raw * (room > 2.2 ? 0.022 : room > 1.4 ? 0.035 : room > 0.8 ? 0.055 : 0.09);
    else if (k === 'tax') v += raw * 70 * Math.min(left, 8) * (room > 2.2 ? 0.004 : 0.012);
    else if (k === 'mood') v += raw * (s.mood < 30 ? 2.2 : s.mood < 45 ? 1.3 : 0.9);
    else if (k === 'cpi') v -= raw * (s.cpi > 3 ? 14 : 6);
    else if (k === 'jobs') v -= raw * (s.jobs > 4 ? 16 : 8);
    else if (k === 'fx') v -= raw * (s.fx > 34 ? 5 : 1.5);
    else if (k === 'own') v += raw * (g.rel.own < 60 ? 0.35 : 0.15);
    else if (k === 'third' || k === 'opp' || k === 'ind') v += raw * 0.1;
    else if (k === 'dirt') v -= raw * 6;
  }
  return v;
}
const recurCost = (g, r) => (r ? (r.fund * Math.min(r.q || 99, E.QUARTERS - g.q + 1)) * 0.02 : 0);

export const BOTS = {
  yes: { doc: () => 0, bill: () => null },
  no: { doc: (g, d) => { const i = d.opts.findIndex((x) => ['駁回', '不蓋', '不開放', '不漲', '不出', '不進場'].includes(x.label)); return i < 0 ? d.opts.length - 1 : i; }, bill: () => null },
  delay: { doc: (g, d) => { const i = d.opts.findIndex((x) => x.defer); return i >= 0 && E.canPick(g, d, d.opts[i]) ? i : 0; }, bill: () => null },
  random: { doc: (g, d, r) => Math.floor(r() * d.opts.length), bill: (g, r) => (r() < 0.7 ? { id: g.offer[Math.floor(r() * g.offer.length)], deals: [] } : null) },
  // 只看得到公文上寫的效果，看不到後續
  sense: {
    doc: (g, d) => {
      let best = 0, bv = -1e9;
      d.opts.forEach((x, i) => {
        if (!E.canPick(g, d, x)) return;
        const v = worth(g, x.fx, d.mult) + recurCost(g, x.recur) + (x.defer && !x.fx ? -1.5 : 0) + (x.end ? -1e6 : 0);
        if (v > bv) { bv = v; best = i; }
      });
      return best;
    },
    bill: (g) => {
      let best = null, bv = 0.5;
      for (const id of g.offer) {
        const b = E.billById(id);
        for (const deals of b.vote ? [[], ['third'], ['build'], ['boss'], ['tea'], ['third', 'boss']] : [[]]) {
          const n = b.vote ? E.countVotes(g, b, deals).total : 113;
          if (n < E.MAJORITY + 1) continue;
          let v = worth(g, b.fx) + recurCost(g, b.recur);
          for (const x of deals) v += worth(g, E.DEALS[x].fx) - 0.6;
          if (v > bv) { bv = v; best = { id, deals }; }
        }
      }
      return best;
    },
    bank: (g) => (g.s.cpi >= 2.9 || g.s.fx >= 33.5 ? 1 : g.s.jobs >= 4 && g.s.cpi <= 2.7 ? -1 : 0),
  },
};

// 新手：七成照常識、三成隨便按，不會喬票，也不打電話給央行
BOTS.casual = {
  doc: (g, d, r) => (r() < 0.7 ? BOTS.sense.doc(g, d) : Math.floor(r() * d.opts.length)),
  bill: (g, r) => { if (r() < 0.3) return { id: g.offer[Math.floor(r() * g.offer.length)], deals: [] }; const b = BOTS.sense.bill(g); return b && !b.deals.length ? b : null; },
};
// 故意把某個數字弄壞，看那種結局到不到得了
const wreck = (key) => {
  const bad = (g, fx = {}) => (fx[key] || 0) * 20 + (fx.fund || 0) * (g.s.fund < 900 ? 0.05 : 0.004) + (fx.mood || 0) * (g.s.mood < 28 ? 1.5 : 0.05) + (fx.own || 0) * 0.1 - (fx.dirt || 0) * 5;
  return {
    doc: (g, d) => d.opts.map((x, i) => [E.canPick(g, d, x) && !x.end ? bad(g, x.fx) : -1e9, i]).sort((a, b) => b[0] - a[0])[0][1],
    bill: (g) => { const c = g.offer.map((id) => [bad(g, E.billById(id).fx), id]).sort((a, b) => b[0] - a[0])[0]; return c[0] > 0 ? { id: c[1], deals: ['third', 'boss'] } : null; },
    bank: (g) => (key === 'jobs' ? 1 : -1),
  };
};
BOTS.wreckCpi = wreck('cpi'); BOTS.wreckJobs = wreck('jobs'); BOTS.wreckFx = wreck('fx');

export function run(name, seed, mess = null) {
  const bot = BOTS[name]; const r = rng(seed * 7919 + 13); const g = E.newGame(seed, mess);
  let guard = 0;
  while (!g.end && guard++ < 500) {
    if (g.phase === 'docs') {
      const d = E.currentDoc(g);
      let i = bot.doc(g, d, r);
      if (!E.answer(g, i)) { i = d.opts.findIndex((x) => E.canPick(g, d, x)); E.answer(g, i); }
      E.nextDoc(g);
    } else if (g.phase === 'yuan') {
      const dir = bot.bank?.(g); if (dir) E.callBank(g, dir);
      const b = bot.bill(g, r);
      E.pushBill(g, b ? b.id : null, b?.deals);
      E.closeQuarter(g);
    } else if (g.phase === 'report') E.nextQuarter(g);
  }
  if (!g.end) throw new Error('沒有結束 ' + name + seed);
  return g;
}
export function stats(name, n, mess = null) {
  const ends = {}; let done = 0, win = 0, q = 0; const sum = { fund: 0, mood: 0, cpi: 0, jobs: 0, fx: 0 };
  for (let i = 1; i <= n; i++) {
    const g = run(name, i * 101, mess);
    ends[g.end.id] = (ends[g.end.id] || 0) + 1;
    if (E.endingById(g.end.id).good) { done++; for (const k in sum) sum[k] += g.s[k]; }
    if (['reelect', 'miracle'].includes(g.end.id)) win++;
    q += g.end.q;
  }
  for (const k in sum) sum[k] = +(sum[k] / Math.max(1, done)).toFixed(1);
  return { done: done / n, win: win / n, avgQ: +(q / n).toFixed(1), ends, finished: sum };
}
if (process.argv[1]?.endsWith('bots.mjs')) {
  const n = +process.argv.find((x) => +x > 0) || 1000;
  if (process.argv.includes('daily')) { // 今日急件：每種爛攤子做滿兩年的比例
    console.log('爛攤子   ', ['yes', 'no', 'random', 'casual', 'sense'].map((x) => x.padStart(7)).join(''), '   認真玩平均做幾季、贏大選、結局');
    for (const m of MESSES) { const a = ['yes', 'no', 'random', 'casual', 'sense'].map((x) => stats(x, n, m)); const s = a[4]; console.log(m.id.padEnd(9), a.map((x) => `${Math.round(x.done * 100)}%`.padStart(7)).join(''), '  ', (s.avgQ - E.HALF + 1).toFixed(1), `${Math.round(s.win * 100)}%`, JSON.stringify(s.ends)); }
  } else for (const name of Object.keys(BOTS)) console.log(name.padEnd(7), JSON.stringify(stats(name, n)));
}
