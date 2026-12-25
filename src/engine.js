// 遊戲規則。不碰畫面、不用 Date／Math.random：同一個種子＋同樣的選擇＝同樣的結果。
// 整局的狀態都在 g 裡，g 可以 JSON 存檔再讀回來。
import { DOCS } from './docs.js';
import { BILLS } from './bills.js';
import { ENDINGS } from './endings.js';
import { NEWS } from './news.js';

export const VERSION = 1;
export const QUARTERS = 16;
export const DOCS_PER_Q = 4;
export const SEATS = { own: 50, opp: 48, third: 11, ind: 4 };
export const MAJORITY = 57;
export const LIMIT = { fund: 0, cpi: 6, jobs: 6.5, fx: 37, mood: 12 }; // 碰到就結束
export const NOCONF = 33; // 支持掉到這裡，連自己人都會投不信任
export const PARTY = { own: '安居黨', opp: '興業黨', third: '新路黨', ind: '無黨籍' };
export const SEASON = ['春', '夏', '秋', '冬'];

// 六個一直看得到的數字。step＝最小單位，帳目都先取整到這個單位，所以加起來一定對得上。
export const STATS = {
  fund: { name: '國庫', unit: '億', step: 1, good: 1 },
  cpi: { name: '物價', unit: '%', step: 0.1, good: -1 },
  jobs: { name: '失業', unit: '%', step: 0.1, good: -1 },
  fx: { name: '台幣', unit: '', step: 0.1, good: -1 },
  mood: { name: '民調', unit: '%', step: 1, good: 1 },
};
export const START = { fund: 3200, cpi: 2.4, jobs: 3.6, fx: 31.5, mood: 50 };
export const RELS = ['own', 'opp', 'third', 'ind'];

const DOC = new Map(DOCS.map((d) => [d.id, d]));
const BILL = new Map(BILLS.map((b) => [b.id, b]));
export const docById = (id) => DOC.get(id);
export const billById = (id) => BILL.get(id);
export const newsById = (id) => NEWS.find((n) => n.id === id);
export const endingById = (id) => ENDINGS.find((e) => e.id === id);
export const endingOf = (g) => { const e = endingById(g.end.id); return g.from > 1 ? { ...e, ...e.half } : e; }; // 只做兩年的，有些話不一樣
export const served = (g) => g.end.q - (g.from || 1) + 1; // 做了幾季

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export function snap(key, x) {
  const step = STATS[key]?.step ?? 1;
  const n = Math.sign(x) * Math.round(Math.abs(x) / step + 1e-9) * step;
  return Number(n.toFixed(1)) || 0;
}
const seasonOf = (q) => (q - 1) % 4; // 0 春 1 夏 2 秋 3 冬
export const yearOf = (q) => Math.floor((q - 1) / 4) + 1;
export const seasonName = (q) => SEASON[seasonOf(q)];

// 籤：由「種子＋第幾季＋哪一件事」直接算出來，不是一條接一條的亂數。
// 所以兩個人拿同一個種子，就算選得不一樣，後面抽到的公文還是大多相同（今日急件、以後的雙人版都靠這個）。
export function hash(text, h = 0x811c9dc5) {
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
const roll = (g, tag) => (hash(`${g.seed}/${g.q}/${tag}`) + 0.5) / 4294967296;
// 每個候選各抽一支籤，最小的中；weight 越大越容易小。跟照比重抽一個的機率一樣，但是少一個候選不會影響別人的籤
function pick(g, tag, items, weight = () => 1) {
  const lot = (x) => -Math.log(roll(g, `${tag}:${x.id}`)) / weight(x);
  return items.map((x) => [lot(x), x]).reduce((a, b) => (b[0] < a[0] ? b : a))[1];
}

// mess：今日急件用，前任留下的爛攤子（src/messes.js）。從第 HALF 季接手，做剩下的兩年
export const HALF = 9;
export function newGame(seed, mess = null) {
  const from = mess ? HALF : 1;
  const g = {
    v: VERSION, seed: seed >>> 0, from, q: from, phase: 'docs',
    s: { ...START, ...mess?.s }, rel: { own: 76, opp: 22, third: 45, ind: 50, ...mess?.rel },
    rate: mess?.rate ?? 2, tax: mess?.tax ?? 0, dirt: mess?.dirt ?? 0, delays: 0,
    flags: {}, queue: [], at: 0, last: null,
    later: (mess?.later || []).map((l) => ({ q: from + l.in, src: l.src, doc: l.doc })),
    recur: (mess?.recur || []).map((r) => ({ src: r.src, fund: r.fund, left: r.q || 99 })),
    ledger: [], before: null, used: [], usedBills: [], seenNews: [], news: null, offer: [], banked: null,
    history: [], log: [], report: null, end: null,
  };
  g.base = { ...g.s, votes: supportSeats(g) }; // 接手時的數字，成績單拿來比
  openQuarter(g);
  return g;
}

// 一筆帳：把 fx 套進去，記下是誰造成的
export function apply(g, fx, src) {
  for (const [k, raw] of Object.entries(fx || {})) {
    if (k in STATS) {
      let d = snap(k, raw);
      const lo = k === 'mood' ? 0 : k === 'fund' ? -Infinity : 0;
      const hi = k === 'mood' ? 100 : Infinity;
      const to = Number(clamp(g.s[k] + d, lo, hi).toFixed(1));
      d = Number((to - g.s[k]).toFixed(1));
      if (!d) continue;
      g.s[k] = to;
      g.ledger.push({ k, d, src });
    } else if (RELS.includes(k)) {
      g.rel[k] = clamp(g.rel[k] + raw, 0, 100);
    } else if (k === 'dirt') g.dirt = Math.max(0, g.dirt + raw);
    else if (k === 'tax') g.tax += raw;
    else if (k === 'rate') g.rate = clamp(Number((g.rate + raw).toFixed(2)), 0.5, 5);
    else throw new Error('不認得的效果 ' + k);
  }
}

const ok = (g, d) => {
  if (d.follow || g.used.includes(d.id)) return false;
  if (d.season !== undefined && ![].concat(d.season).includes(seasonOf(g.q))) return false;
  if (d.from && g.q < d.from) return false;
  if (d.to && g.q > d.to) return false;
  if (d.flag && !g.flags[d.flag]) return false;
  if (d.noflag && g.flags[d.noflag]) return false;
  const w = d.when;
  if (w) {
    if (w.dirt && g.dirt < w.dirt) return false;
    for (const k of Object.keys(STATS)) {
      if (w[k + 'Min'] !== undefined && g.s[k] < w[k + 'Min']) return false;
      if (w[k + 'Max'] !== undefined && g.s[k] > w[k + 'Max']) return false;
    }
  }
  return true;
};

function openQuarter(g) {
  g.phase = 'docs'; g.at = 0; g.last = null; g.banked = null; g.report = null;
  g.ledger = []; g.before = { ...g.s, votes: supportSeats(g) };
  g.queue = [];
  // 1. 以前的決定找上門
  const due = g.later.filter((l) => l.q <= g.q);
  g.later = g.later.filter((l) => l.q > g.q);
  g.arrived = [];
  for (const l of due) {
    if (l.fx) { apply(g, l.fx, l.src); g.arrived.push({ src: l.src, say: l.say, k: Object.keys(l.fx) }); }
    // 一般公文如果已經批過，就不要再跑出來一次（退回再研議的除外）
    if (l.doc && (l.back || DOC.get(l.doc).follow || !g.used.includes(l.doc))) g.queue.push({ id: l.doc, mult: l.mult || 1, back: !!l.back });
  }
  const over = g.queue.splice(DOCS_PER_Q - 1); // 一季最多 3 份舊帳，多的順延
  for (const o of over) g.later.push({ q: g.q + 1, src: '', doc: o.id, mult: o.mult, back: o.back });
  // 外面的世界：第 2 季起，大約每兩季一次
  g.news = null;
  if (g.q > (g.from || 1) && roll(g, 'news') < 0.55) {
    const pool = NEWS.filter((n) => !g.seenNews.includes(n.id) && (n.season === undefined || n.season === seasonOf(g.q)));
    if (pool.length) { const n = pick(g, 'news', pool); g.news = n.id; g.seenNews.push(n.id); apply(g, n.fx, n.head); }
  }
  // 2. 固定會來的（例如選舉前）
  for (const d of DOCS) if (d.at === g.q && !g.used.includes(d.id) && ok(g, d) && g.queue.length < DOCS_PER_Q) g.queue.push({ id: d.id, mult: 1 });
  // 3. 其他用抽的；同一季不要兩份同部會，季節限定和看狀況的優先
  while (g.queue.length < DOCS_PER_Q) {
    const inQ = g.queue.map((x) => x.id);
    let pool = DOCS.filter((d) => d.at === undefined && ok(g, d) && !inQ.includes(d.id));
    const orgs = inQ.map((id) => DOC.get(id).org);
    const other = pool.filter((d) => !orgs.includes(d.org));
    if (other.length) pool = other;
    if (!pool.length) break;
    const d = pick(g, 'doc', pool, (x) => (x.w || 1) * (x.season !== undefined ? 2.5 : 1) * (x.when ? 2 : 1));
    g.queue.push({ id: d.id, mult: 1 });
  }
  for (const x of g.queue) if (!g.used.includes(x.id)) g.used.push(x.id);
  g.offer = drawBills(g);
}

export const currentDoc = (g) => {
  const x = g.queue[g.at];
  return x ? { ...DOC.get(x.id), mult: x.mult, back: x.back } : null;
};
export const scale = (fx, mult = 1) => {
  if (!fx || mult === 1 || !(fx.fund < 0)) return fx;
  return { ...fx, fund: Math.round((fx.fund * mult) / 5) * 5 };
};
export const canPick = (g, doc, opt) => !(opt.defer && (doc.back || g.q >= QUARTERS - 1 && !opt.fx));

// 批一份公文。i＝第幾個選項。回傳要給玩家看的結果。
export function answer(g, i) {
  if (g.phase !== 'docs' || g.last || g.end) return null;
  const doc = currentDoc(g);
  const opt = doc?.opts[i];
  if (!opt || !canPick(g, doc, opt)) return null;
  const mark = g.ledger.length;
  const fx = scale(opt.fx, doc.mult);
  apply(g, fx, doc.title);
  if (opt.set) g.flags[opt.set] = true;
  if (opt.recur) g.recur.push({ src: doc.title, fund: opt.recur.fund, left: opt.recur.q || 99 });
  if (opt.defer) {
    g.delays += 1;
    apply(g, { mood: -1 }, doc.title);
    if (!opt.fx) g.later.push({ q: g.q + 2, src: doc.title, doc: doc.id, mult: 1.3, back: true });
  }
  for (const l of [].concat(opt.later || [])) {
    if (l.p !== undefined && roll(g, `later:${doc.id}:${i}:${l.say || l.doc}`) >= l.p) continue;
    g.later.push({ q: g.q + l.in, src: doc.title, fx: l.fx, say: l.say, doc: l.doc });
  }
  g.last = { i, label: opt.label, say: opt.say, moves: g.ledger.slice(mark) };
  g.log.push([g.q, doc.id, i]);
  if (opt.end) finish(g, opt.end);
  return g.last;
}

export function nextDoc(g) {
  if (!g.last || g.end) return;
  g.last = null; g.at += 1;
  if (g.at >= g.queue.length) g.phase = 'yuan';
}

// ── 立法院 ──────────────────────────────
const share = (x) => clamp((x - 20) / 60, 0, 1);
export function countVotes(g, bill = null, deals = []) {
  const out = {};
  for (const p of RELS) {
    let x = g.rel[p] + (bill?.lean?.[p] || 0);
    for (const d of deals) x += DEALS[d].lean[p] || 0;
    out[p] = Math.round(SEATS[p] * share(x));
  }
  out.total = RELS.reduce((a, p) => a + out[p], 0);
  return out;
}
export const supportSeats = (g) => countVotes(g).total;

// 票不夠時可以「喬」。fx 在表決前就付出去，過不過都要付。
export const DEALS = {
  build: { name: '給地方建設款', who: '兩黨的地方立委', desc: '馬路、公園、活動中心，立委回去好交代', fx: { fund: -80 }, lean: { ind: 40, opp: 9 } },
  third: { name: '跟新路黨換條件', who: PARTY.third, desc: '他們會記得你欠一次', fx: {}, lean: { third: 28 }, owe: true },
  boss: { name: '請總統打電話', who: PARTY.own, desc: '黨內會歸隊，但媒體會說你靠總統', fx: { mood: -2 }, lean: { own: 14 } },
  tea: { name: '跟興業黨密室協商', who: PARTY.opp, desc: '自己人知道了會不高興', fx: { own: -8 }, lean: { opp: 16 } },
};
export const WEAR = 0.24;
export const MAX_DEALS = 2;

function drawBills(g) {
  const season = seasonOf(g.q);
  const can = (b) => !g.usedBills.includes(b.id) && !g.used.includes('b:' + b.id)
    && (!b.from || g.q >= b.from) && (!b.flag || g.flags[b.flag]) && (!b.noflag || !g.flags[b.noflag])
    && (b.season === undefined || [].concat(b.season).includes(season));
  const out = [];
  // 一定有一個跟錢有關（稅、公債、撙節），另外兩個隨機；要表決的至少兩個
  const kinds = [(b) => b.kind === 'money', (b) => b.vote && b.kind !== 'money', () => true];
  for (const f of kinds) {
    let pool = BILLS.filter((b) => can(b) && f(b) && !out.includes(b.id));
    if (!pool.length) pool = BILLS.filter((b) => can(b) && !out.includes(b.id));
    if (pool.length) out.push(pick(g, 'bill', pool).id);
  }
  return out;
}

export function pushBill(g, id, deals = []) {
  if (g.phase !== 'yuan' || g.vote || g.end) return null;
  if (id === null) { g.vote = { id: null }; return g.vote; }
  const bill = BILL.get(id);
  if (!bill || !g.offer.includes(id)) return null;
  deals = [...new Set(deals)].filter((d) => DEALS[d]).slice(0, MAX_DEALS);
  g.usedBills.push(id);
  if (!bill.vote) {
    apply(g, bill.fx, bill.title);
    afterBill(g, bill);
    g.vote = { id, pass: true, noVote: true, say: bill.say };
    return g.vote;
  }
  for (const d of deals) {
    apply(g, DEALS[d].fx, DEALS[d].name);
    if (DEALS[d].owe) g.later.push({ q: g.q + 1 + Math.floor(roll(g, 'owe') * 2), src: DEALS[d].name, doc: 'owe-third' });
  }
  const v = countVotes(g, bill, deals);
  const wob = Math.floor(roll(g, 'floor:' + id) * 5) - 2; // 臨場跑票 −2～+2
  const p = wob < 0 ? 'own' : 'opp';
  v[p] = clamp(v[p] + wob, 0, SEATS[p]);
  v.total = RELS.reduce((a, x) => a + v[x], 0);
  const pass = v.total >= MAJORITY;
  if (pass) { apply(g, bill.fx, bill.title); afterBill(g, bill); apply(g, { own: 2 }, ''); }
  else apply(g, { mood: -2, own: -3 }, bill.title + '（被否決）');
  g.vote = { id, pass, votes: v, deals, say: pass ? bill.say : bill.fail || '差了幾票。隔天的標題是「院長算不清楚票數」。' };
  return g.vote;
}
function afterBill(g, bill) {
  if (bill.set) g.flags[bill.set] = true;
  if (bill.recur) g.recur.push({ src: bill.title, fund: bill.recur.fund, left: bill.recur.q || 99 });
  for (const l of [].concat(bill.later || [])) {
    if (l.p !== undefined && roll(g, `later:${bill.id}:${l.say || l.doc}`) >= l.p) continue;
    g.later.push({ q: g.q + l.in, src: bill.title, fx: l.fx, say: l.say, doc: l.doc });
  }
}

// ── 央行 ──────────────────────────────
// 打電話給總裁。dir：1 升息、-1 降息。他覺得有道理才動，沒道理就讓媒體知道你打過。
export function callBank(g, dir) {
  if (g.phase !== 'yuan' || g.banked || g.end || (dir !== 1 && dir !== -1)) return null;
  const { cpi, jobs, fx } = g.s;
  const agree = dir > 0 ? cpi >= 2.8 || fx >= 33 : jobs >= 4 && cpi <= 2.7;
  if (agree) {
    apply(g, { rate: 0.25 * dir }, '');
    g.banked = { dir, agree, say: dir > 0 ? '總裁說他本來就打算升，叫你不要對外說是你打的電話。升一碼。' : '總裁嘆了一口氣，說理監事會已經在討論了。降一碼。' };
  } else {
    apply(g, { mood: -2 }, '打電話給央行');
    g.banked = {
      dir, agree,
      say: dir > 0
        ? '總裁說物價和匯率都還好，沒有理由升。隔天報紙寫「院長施壓央行」。'
        : '總裁說現在降息只會讓房價和物價更高。隔天報紙寫「院長施壓央行」。',
    };
  }
  return g.banked;
}

// ── 季末 ──────────────────────────────
export function closeQuarter(g) {
  if (g.phase !== 'yuan' || !g.vote || g.end) return null;
  const s = g.s;
  // 國庫
  apply(g, { fund: -45 }, '平常開銷比稅收多');
  if (g.tax) apply(g, { fund: g.tax * 70 }, g.tax > 0 ? '加稅後多收的稅' : '減稅後少收的稅');
  if (Math.abs(s.jobs - 3.6) >= 0.2) apply(g, { fund: -(s.jobs - 3.6) * 60 }, s.jobs > 3.6 ? '失業變多，稅收變少' : '大家有工作，稅收變多');
  if (s.fund < 900) apply(g, { fund: -30 }, '借太多，利息變重');
  for (const r of g.recur) { apply(g, { fund: r.fund }, r.src + '（每季）'); r.left -= 1; }
  g.recur = g.recur.filter((r) => r.left > 0);
  // 經濟自己會動
  const { cpi, jobs, fx, mood } = { ...s };
  apply(g, { fx: (31.5 - fx) * 0.12 }, fx > 31.5 ? '出口商把美元換回台幣' : '進口商買美元');
  apply(g, { fx: (cpi - 2.4) * 0.25 }, cpi > 2.4 ? '物價高，台幣變薄' : '物價穩，台幣站得住');
  apply(g, { fx: -(g.rate - 2) * 0.8 }, g.rate > 2 ? '利率變高，錢留在台灣' : '利率變低，錢往外跑');
  if (s.fund < 700) apply(g, { fx: 0.6 }, '外資擔心政府沒錢');
  apply(g, { cpi: (2 - cpi) * 0.14 }, cpi > 2 ? '物價慢慢回穩' : '物價慢慢回升');
  apply(g, { cpi: (fx - 31.5) * 0.08 }, fx > 31.5 ? '台幣變薄，進口變貴' : '台幣變強，進口變便宜');
  apply(g, { cpi: -(g.rate - 2) * 0.4 }, g.rate > 2 ? '升息壓住物價' : '降息推高物價');
  apply(g, { jobs: (3.6 - jobs) * 0.16 }, jobs > 3.6 ? '有人找到新工作' : '景氣熱過頭降溫');
  apply(g, { jobs: (g.rate - 2) * 0.3 }, g.rate > 2 ? '利率高，公司少請人' : '利率低，公司多請人');
  // 壞到一個程度，會自己越滾越大
  if (cpi >= 4) apply(g, { cpi: 0.3 }, '大家搶著先買起來放');
  if (jobs >= 4.8) apply(g, { jobs: 0.3 }, '倒一家，旁邊三家跟著倒');
  if (fx >= 35) apply(g, { fx: 0.6 }, '大家搶著換美元');
  if (cpi > 3) apply(g, { mood: -(cpi - 3) * 2 }, '東西變貴');
  if (jobs > 4) apply(g, { mood: -(jobs - 4) * 4 }, '找不到工作的人變多');
  if (g.rate > 2.2) apply(g, { mood: -(g.rate - 2) * 2 }, '房貸利息變重');
  // 民調會往 40 出頭掉：越紅越多人找你麻煩
  apply(g, { mood: mood > 42 ? -(mood - 42) * WEAR : mood < 34 ? 1.5 : 0 }, mood < 34 ? '罵久了，有人開始同情你' : '當久了就是會被嫌');
  // 各黨慢慢回到原本的態度；民調高，自己人就聽話
  const pull = (k, to, r) => { g.rel[k] = clamp(g.rel[k] + (to - g.rel[k]) * r, 0, 100); };
  pull('own', 74 + (s.mood - 45) * 0.45, 0.35);
  pull('opp', 20 + (s.mood - 45) * 0.2, 0.2);
  pull('third', 42 + (s.mood - 45) * 0.4, 0.2);
  pull('ind', 48 + (s.mood - 45) * 0.3, 0.2);
  // 央行自己也會動
  if (!g.banked) {
    if (cpi >= 3.4 && g.rate < 3.5) { apply(g, { rate: 0.25 }, ''); g.banked = { self: 1, say: '物價太高，央行自己升了一碼。' }; }
    else if (jobs >= 4.6 && cpi < 2.6 && g.rate > 1) { apply(g, { rate: -0.25 }, ''); g.banked = { self: -1, say: '失業太高，央行自己降了一碼。' }; }
    else if (g.rate > 2 && cpi < 2.4) { apply(g, { rate: -0.25 }, ''); g.banked = { self: -1, say: '物價穩了，央行降了一碼。' }; }
  }
  let election = null;
  if (g.q === 12) election = localElection(g);
  const after = { ...s, votes: supportSeats(g) };
  g.report = { q: g.q, before: g.before, after, lines: g.ledger.slice(), arrived: g.arrived, vote: g.vote, bank: g.banked, election };
  g.history.push({ q: g.q, ...after, rate: g.rate });
  g.vote = null; g.phase = 'report';
  checkEnd(g);
  return g.report;
}

function localElection(g) {
  const won = clamp(Math.round((g.s.mood - 20) * 0.32 + roll(g, 'local') * 3), 1, 20);
  if (won >= 12) apply(g, { mood: 4, own: 12 }, '九合一選舉大勝');
  else if (won >= 8) apply(g, { own: 3 }, '');
  else apply(g, { mood: -4, own: -14 }, '九合一選舉大敗');
  return { won, total: 22 };
}

function checkEnd(g) {
  const { fund, cpi, jobs, fx, mood } = g.s;
  if (fund <= 0) return finish(g, 'broke');
  if (cpi >= LIMIT.cpi) return finish(g, 'inflation');
  if (jobs >= LIMIT.jobs) return finish(g, 'layoffs');
  if (fx >= LIMIT.fx) return finish(g, 'currency');
  if (g.dirt >= 2 && roll(g, 'jail') < g.dirt * 0.05) return finish(g, 'jail');
  if (mood <= LIMIT.mood) return finish(g, 'fired');
  if (supportSeats(g) <= NOCONF) return finish(g, 'noconf');
  if (g.q >= QUARTERS) {
    if (g.delays >= (g.from > 1 ? 5 : 10)) return finish(g, 'delay');
    if (mood >= 55 && fund >= 1500 && cpi <= 3 && jobs <= 3.8) return finish(g, 'miracle');
    return finish(g, mood >= 50 ? 'reelect' : 'handover');
  }
  return null;
}
function finish(g, id) { g.end = { id, q: g.q }; g.phase = 'end'; }

export function nextQuarter(g) {
  if (g.phase !== 'report' || g.end) return;
  g.q += 1;
  openQuarter(g);
}

// 存檔能不能用：版本對、公文都還在
export function valid(g) {
  try {
    return g && g.v === VERSION && Number.isInteger(g.q) && g.q >= 1 && g.q <= QUARTERS
      && ['docs', 'yuan', 'report', 'end'].includes(g.phase)
      && Object.keys(STATS).every((k) => Number.isFinite(g.s[k]))
      && RELS.every((k) => Number.isFinite(g.rel[k]))
      && g.queue.every((x) => DOC.has(x.id)) && g.later.every((l) => !l.doc || DOC.has(l.doc))
      && g.offer.every((id) => BILL.has(id)) && (!g.news || !!newsById(g.news))
      && (g.phase !== 'docs' || g.at < g.queue.length)
      && (g.phase !== 'end' || !!endingById(g.end?.id)) && (g.phase !== 'report' || !!g.report);
  } catch { return false; }
}
