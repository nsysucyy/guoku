import * as E from './engine.js';
import { SPEED } from './docs.js';
import { ENDINGS } from './endings.js';
import * as S from './store.js';
import { hemicycle, seatOrder } from './seats.js';
import { line } from './chart.js';
import { drawExtra } from './extra.js';
import * as D from './daily.js';
import { sound, stamp as thump, tick, gavel } from './sound.js';

const app = document.getElementById('app');
const live = document.getElementById('live');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let g = null; let opts = S.loadOpts(); sound.on = opts.sound;
const ui = { opened: 0, pick: null, deals: [], finalSeen: false, timer: 0 };

// ── 小工具 ──────────────────────────────
// 一律用文字節點，玩家輸入的名字不會變成 HTML
function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'); const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'on') for (const [e, f] of Object.entries(v)) el.addEventListener(e, f);
    else if (k === 'class') el.className += ' ' + v;
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}
const btn = (label, fn, cls = '', props = {}) => h('button.btn', { type: 'button', class: cls, on: { click: fn }, ...props }, label);
const say = (t) => { live.textContent = ''; setTimeout(() => { live.textContent = t; }, 30); };
const num = (n) => Math.round(n).toLocaleString('en-US');
const minus = (s) => String(s).replace('-', '−');
const FMT = {
  fund: (v) => `${minus(num(v))} 億`, cpi: (v) => `${v.toFixed(1)}%`, jobs: (v) => `${v.toFixed(1)}%`,
  fx: (v) => v.toFixed(1), mood: (v) => `${Math.round(v)}%`, votes: (v) => `${v} 席`,
};
const short = { ...FMT, fund: (v) => minus(num(v)), votes: (v) => String(v) };
const diff = (k, d) => (d > 0 ? '+' : '') + minus(k === 'fund' ? num(d) : k === 'mood' || k === 'votes' ? Math.round(d) : d.toFixed(1));
const NAME = { ...Object.fromEntries(Object.entries(E.STATS).map(([k, v]) => [k, v.name])), votes: '立院' };
const KEYS = ['fund', 'cpi', 'jobs', 'fx', 'mood', 'votes'];
const goodDir = (k) => (k === 'votes' ? 1 : E.STATS[k].good);
const nowStats = () => ({ ...g.s, votes: E.supportSeats(g) });
const danger = (k, v) => ({ fund: v <= 600, cpi: v >= 4.5, jobs: v >= 5, fx: v >= 35, mood: v <= 24, votes: v <= 41 })[k];
const when = (q) => `第 ${E.yearOf(q)} 年${E.seasonName(q)}`;
const nth = ['一', '二', '三', '四'];
const ABOUT = {
  fund: ['還能花的錢，包含還能借的額度。', '變成 0，政府就發不出薪水。'],
  cpi: ['東西比去年貴多少。2% 上下最舒服。', '到 6%，物價就會失控。'],
  jobs: ['想工作卻找不到的人，佔多少。', '到 6.5%，就是失業潮。'],
  fx: ['一美元換多少台幣。數字越大，台幣越不值錢，進口的東西越貴。', '到 37，大家就會搶著換美元。'],
  mood: ['滿意你的人佔多少。大選那天要過半。', '剩 12%，總統就會把你換掉。'],
  votes: ['現在推一個普通的案子，會有幾票。過半要 57 票。', '剩 33 席，連自己人都會投票倒閣。'],
};
const LIMIT = { fund: 0, cpi: 6, jobs: 6.5, fx: 37, mood: 12, votes: 33 };

// 把效果變成看得懂的小標籤
function chips(fx = {}, { recur, tax } = {}) {
  const out = []; const two = { mood: 4, cpi: 0.3, jobs: 0.3, own: 8, opp: 8, third: 8, ind: 8 };
  const add = (t, good) => out.push(h('span.chip', { class: good === undefined ? '' : good ? 'good' : 'bad' }, t));
  if (fx.fund) add(`國庫 ${diff('fund', fx.fund)}`, fx.fund > 0);
  if (recur) add(`每季 ${diff('fund', recur.fund)}`, recur.fund > 0);
  if (fx.tax) add(`每季 ${diff('fund', fx.tax * 70)}`, fx.tax > 0);
  for (const k of ['mood', 'cpi', 'jobs']) if (fx[k]) add(`${NAME[k]} ${(fx[k] > 0 ? '▲' : '▼').repeat(Math.abs(fx[k]) >= two[k] ? 2 : 1)}`, fx[k] * E.STATS[k].good > 0);
  if (fx.fx) add(fx.fx > 0 ? '台幣變薄' : '台幣變強', fx.fx < 0);
  for (const k of E.RELS) if (fx[k]) add(`${E.PARTY[k]} ${(fx[k] > 0 ? '▲' : '▼').repeat(Math.abs(fx[k]) >= two[k] ? 2 : 1)}`, fx[k] > 0);
  if (fx.dirt > 0) add('見不得光', false);
  return out;
}

// ── 桌面：上面一排數字 ─────────────────────
function statBar() {
  const s = nowStats();
  return h('header.desk-top', {},
    h('div.where', {},
      h('strong', {}, when(g.q)),
      h('span', {}, g.q >= E.QUARTERS ? '這季結束就是大選' : `離大選 ${E.QUARTERS - g.q} 季`),
      h('button.menu', { type: 'button', 'aria-label': '選單', on: { click: openMenu } }, '選單')),
    h('div.stats', { role: 'group', 'aria-label': '目前的數字，點一下看說明' }, KEYS.map((k) => h('button.stat', { type: 'button', 'data-k': k, class: danger(k, s[k]) ? 'danger' : '', 'aria-label': `${NAME[k]} ${FMT[k](s[k])}${danger(k, s[k]) ? '，快到底線了' : ''}`, on: { click: () => openStat(k) } },
      h('span.k', {}, NAME[k]), h('span.v', {}, short[k](s[k]))))));
}
function refreshStats(prev) {
  const s = nowStats();
  for (const k of KEYS) {
    const el = app.querySelector(`.stat[data-k=${k}]`); if (!el) continue;
    el.classList.toggle('danger', !!danger(k, s[k]));
    el.querySelector('.v').textContent = short[k](s[k]);
    const d = Number((s[k] - prev[k]).toFixed(1));
    if (d) { const f = h('span.delta', { class: d * goodDir(k) > 0 ? 'good' : 'bad' }, diff(k, d)); el.append(f); setTimeout(() => f.remove(), 1700); }
  }
}
function sideBoard() { // 電腦版右邊：席次和趨勢
  const v = E.countVotes(g);
  return h('aside.side', { 'aria-label': '目前情勢' },
    h('h2', {}, `立法院：現在有 ${v.total} 票`), hemicycle(v).el, partyList(v),
    h('p.small', {}, '過半要 57 票。點上面的數字看每一項的走勢。'));
}
const partyList = (v) => h('ul.parties', {}, seatOrder.map((p) => h('li', {}, h('i.dot', { class: 's-' + p }), `${E.PARTY[p]} `, h('b', {}, `${v[p]}`), `／${E.SEATS[p]}`)));

function screen(cls, ...kids) {
  clearTimeout(ui.timer);
  app.className = 'play ' + cls;
  app.replaceChildren(statBar(), h('main.work', {}, h('div.stage', {}, kids), sideBoard()));
  scrollTo(0, 0);
}
const save = () => (g.day ? S.saveDaily(g) : S.saveGame(g));
const baseOf = () => g.base || { ...E.START, votes: 56 }; // 接手時的數字
const spanOf = (n) => `${Math.floor(n / 4) ? `${Math.floor(n / 4)} 年` : ''}${n % 4 ? ` ${n % 4} 季` : ''}`.trim();
const resume = (x) => { g = x; ui.finalSeen = false; ui.pick = null; ui.deals = []; ui.opened = g.at > 0 || g.last ? g.q : 0; route(); };

// ── 首頁 ──────────────────────────────
function home() {
  const old = S.loadGame(); const ends = S.loadEnds(); const seen = ENDINGS.filter((e) => ends[e.id]).length;
  const name = h('input', { id: 'name', maxlength: 8, value: opts.name, placeholder: '你的名字', autocomplete: 'off', 'aria-label': '你的名字，可以不填' });
  const keep = (fn) => () => { opts.name = name.value.trim(); S.saveOpts(opts); fn(); }; const start = keep(newRun);
  const days = S.loadDays().length; const dare = S.loadVs().find((f) => !mine(f.date)); // 朋友下的戰帖，還沒做的
  app.className = 'home'; app.dataset.day = D.today();
  app.replaceChildren(h('main.cover', {},
    dare ? dareCard(dare, keep, name) : null,
    h('div.folder.red', {}, h('div.folder-tab', {}, '最速件'),
      h('article.paper.order', {},
        h('h1', {}, '國庫見底'),
        h('p.sub', {}, '當四年台灣行政院長'),
        h('p.kai', {}, '茲派 ', name, ' 為行政院院長，即日上任。'),
        old || seen || days ? null : h('p.kai', {}, '每季批四份公文，推一個案子，喬到立法院過半的 57 票。國庫不能空、物價不能飛、民調不能剩個位數。'), // 玩過的人不用再看一次，今日急件才看得到
        h('p.kai', {}, '四年後就是大選。'),
        h('div.seal', { 'aria-hidden': 'true' }, '總統', h('br'), '之印'))),
    h('div.go', {},
      old && !old.end ? btn(`繼續（${when(old.q)}）`, keep(() => resume(old)), 'primary') : null,
      btn(old && !old.end ? '重新上任' : '上任', old && !old.end ? () => confirmBox('要重新開始嗎？', '這一局的進度會不見。', '重新上任', start) : start, old && !old.end ? '' : 'primary'),
      h('button.link', { type: 'button', on: { click: openEnds } }, `看過的結局 ${seen}／${ENDINGS.length}`)),
    dare?.date === D.today() ? null : rushCard(keep, days),
    h('footer.foot', {}, h('p', {}, '四年約 20 分鐘。不用登入，進度存在這支裝置裡。'),
      h('p', {}, '人物、政黨和劇情都是虛構的；數字為了好玩調整過，不是真的預測。'),
      h('p', {}, h('a', { href: 'https://onlte.com/' }, 'onlte.com')))));
  scrollTo(0, 0);
}
// ── 今日急件：每天一局，大家拿到一樣的 ─────────────
const begin = (date) => { g = D.newDaily(date); ui.opened = 0; ui.finalSeen = false; ui.pick = null; ui.deals = []; save(); route(); };
const slip = (date, right, ...kids) => h('section.rush', { 'aria-label': '今日急件' }, h('div.rush-tab.kai', {}, '今日急件'),
  h('div.rush-body', {}, h('div.rush-no', {}, h('span', {}, `${D.short(date)}　第 ${D.numberOf(date)} 號`), right), kids));
function rushCard(keep, days) {
  const date = D.today(); const x = S.loadDaily(); const now = x?.day.date === date; const late = x && !now && !x.end; const rec = mine(date);
  const day = late ? x.day.date : date;
  const body = late ? [h('p', {}, `這件是 ${D.short(day)} 的，你做到${when(x.q)}。`), btn('把它做完', keep(() => resume(x)), 'primary'), rec ? null : btn('改接今天的', keep(() => begin(D.today())))]
    : rec ? [strip(rec.sq), h('p', {}, `你撐了 ${rec.n} 季，結局：${E.endingById(rec.id)?.name}。明天有新的一件。`), duelBtns(date), now ? btn('看今天的號外', keep(() => resume(x))) : null]
      : now ? [h('p', {}, `你做到${when(x.q)}，離大選 ${E.QUARTERS - x.q} 季。`), btn('繼續收拾', keep(() => resume(x)), 'primary')]
        : [h('p', {}, '前任走了，剩下兩年換你收拾。今天每個人拿到的公文都一樣，看誰撐得久。一天一次，約 10 分鐘。'), btn('接手', keep(() => begin(D.today())), 'primary')];
  return slip(day, days ? h('button.link', { type: 'button', on: { click: openDays } }, '我的紀錄') : null, h('h2.kai', {}, D.messOf(day).title), body);
}

// ── 跟朋友比：成績在連結 # 後面，點開先存起來，做完同一件就能並排看 ──────
const nameOf = (f) => f.name || '朋友';
const mine = (date) => { const r = S.loadDays().find((x) => x.date === date); if (r?.m) return r; const x = S.loadDaily(); return x?.end && x.day.date === date ? D.card(x) : r; };
const duelBtns = (date, cls = '') => { const me = mine(date); return me ? S.loadVs().filter((f) => f.date === date).map((f) => btn(`跟${nameOf(f)}比`, () => duel(me, f), cls)) : []; };
function dareCard(f, keep, name) {
  const x = S.loadDaily(); const busy = x && !x.end; const doing = busy && x.day.date === f.date; const who = nameOf(f);
  const alias = h('input', { maxlength: 8, value: opts.name, placeholder: '可以不填', autocomplete: 'off', on: { input: () => { name.value = alias.value; } } });
  const go = keep(() => (doing ? resume(x) : begin(f.date)));
  return slip(f.date, h('button.link', { type: 'button', on: { click: () => { S.saveVs(S.loadVs().filter((v) => v.date !== f.date)); home(); } } }, '先不比'),
    h('h2.kai', {}, f.n >= 8 ? `${who}撐滿了 8 季` : `${who}撐了 ${f.n} 季`),
    h('p', {}, `前任院長突然走人，留下的爛攤子是「${D.messOf(f.date).title}」。剩兩年換你收拾，你們的開局一樣，看誰撐得久。約 10 分鐘，不用登入。`),
    doing ? null : h('label.alias', {}, '你的名字', alias),
    btn(doing ? `繼續收拾（${when(x.q)}）` : '接手', busy && !doing ? () => confirmBox('手上那件還沒做完', `${D.short(x.day.date)} 那件你做到${when(x.q)}。接了這件，那件就不能繼續了。`, '接這件', go) : go, 'primary'));
}
function duel(me, f) {
  const who = nameOf(f); const v = D.judge(me, f, who); const good = (c) => E.endingById(c.id).good;
  const side = (c, o, i, cls) => { const x = c.m?.[i]; const out = i === c.n - 1 && !good(c) ? h('span.out', {}, '下台') : null;
    return h('td', { class: cls + (x !== undefined && !(o.m?.[i] >= x) ? ' hi' : '') }, x === undefined ? out : h('div.bar', { style: `--w:${x}%` }, h('b', {}, `${x}%`), out)); };
  const row = (a, k, b) => h('tr', {}, h('td.l', {}, a), h('th', { scope: 'row' }, k), h('td.r', {}, b));
  modal(`${D.short(f.date)} 的急件`, h('div.duel', {},
    h('p.duel-say', { class: v.win > 0 ? 'win' : v.win < 0 ? 'lose' : '' }, v.say),
    h('table', {}, h('thead', {}, h('tr', {}, h('th.l', { scope: 'col' }, '你'), h('td'), h('th.r', { scope: 'col' }, who))),
      h('tbody', {}, row(`${me.n} 季`, '撐了', `${f.n} 季`), row(E.endingById(me.id).name, '結局', E.endingById(f.id).name), me.fund === undefined ? null : row(FMT.fund(me.fund), '國庫', FMT.fund(f.fund))),
      me.m ? h('tbody.qs', {}, h('tr', {}, h('th', { colspan: 3, scope: 'colgroup' }, '每季結束時的民調')), Array.from({ length: Math.max(me.n, f.n) }, (_, i) => h('tr', { class: i % 4 ? '' : 'year' }, side(me, f, i, 'l'), h('th', { scope: 'row', 'aria-label': when(E.HALF + i) }, E.seasonName(E.HALF + i)), side(f, me, i, 'r')))) : null),
    h('p', {}, me.m ? '深色是那一季比較高的人。' : '這一局是舊紀錄，沒有存每一季的民調，只能比最後的結果。'),
    me.m ? btn(`把我的成績傳給${who}`, (ev) => send(dayText(me), ev.currentTarget, linkOf(me)), 'primary wide') : null));
  say(v.say);
}
const linkOf = (c) => `${SITE}#vs=${D.pack(c, opts.name)}`;
function arrive() { // 有人從成績連結進來
  if (!location.hash.startsWith('#vs=')) return null;
  const f = D.unpack(location.hash.slice(4)); history.replaceState(null, '', location.pathname);
  if (!f) return () => modal('連結打不開', h('p', {}, '這個成績連結不完整。請朋友再傳一次，或直接玩今天的急件。'));
  const me = mine(f.date);
  if (D.sameCard(me, f)) return () => modal('這是你自己的成績', h('p', {}, '把連結傳給朋友，朋友做完同一件，就能跟你比每一季。'));
  S.addVs(f);
  if (me) return () => duel(me, f);
  return app.className === 'home' || !app.className ? null : () => modal(`${nameOf(f)}的成績收到了`, h('p', {}, `先把手上這局做完。回首頁就看得到${nameOf(f)}的戰帖。`));
}
addEventListener('hashchange', () => { const show = arrive(); if (app.className === 'home') home(); show?.(); });
const SQ = { up: ['▲', '漲', '🟩'], flat: ['＝', '差不多', '🟨'], down: ['▼', '跌', '🟥'], none: ['', '沒做到', '⬜'] };
const strip = (sq) => h('div.strip', { role: 'img', 'aria-label': `每一季的民調：${sq.map((x) => SQ[x]?.[1] ?? '').join('、')}` }, sq.map((x) => h('i', { class: 'q-' + x }, SQ[x]?.[0] ?? '')));
function openDays() {
  modal('今日急件的紀錄', h('ul.ends.days', {}, S.loadDays().map((r) => h('li.got', {}, h('b', {}, `${D.short(r.date)}　撐了 ${r.n} 季`), strip(r.sq), h('span', {}, `${E.endingById(r.id)?.name ?? ''}，民調 ${FMT.mood(r.mood)}`), duelBtns(r.date)))));
}
const dayText = (c) => `國庫見底 今日急件 ${D.short(c.date)}\n前任留下：${D.messOf(c.date).title}\n我撐了 ${c.n} 季${c.n >= 8 ? '（做滿）' : ''}，結局：${E.endingById(c.id).name}\n${c.sq.map((x) => SQ[x][2]).join('')}\n點開連結，換你接手，做完可以跟我比：`;
document.addEventListener('visibilitychange', () => { if (!document.hidden && app.className === 'home' && app.dataset.day !== D.today()) home(); }); // 隔天再打開，換成新的一件

function newRun() {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  g = E.newGame(seed); ui.opened = 0; ui.finalSeen = false; ui.pick = null; ui.deals = []; save(); route();
}

// ── 每季開始：撕日曆 ──────────────────────
const YIJI = [['上任', '看前任的帳'], ['拜碼頭', '講真話'], ['巡視災區', '穿新鞋'], ['開會', '開會提早結束'], ['剪綵', '問這棟要做什麼用'], ['說明', '說明得太清楚'], ['道歉', '道歉時微笑'], ['吃便當', '被拍到吃牛排'], ['傾聽', '承諾'], ['握手', '算票'], ['站台', '喊錯名字'], ['投票', '看開票直播'], ['檢討', '檢討自己人'], ['修馬路', '挖馬路'], ['開支票', '算支票'], ['收拾抽屜', '回頭看民調']];
const MONTHS = ['一月到三月', '四月到六月', '七月到九月', '十月到十二月'];
function opening() {
  const n = g.news && E.newsById(g.news); const [yi, ji] = YIJI[g.q - 1];
  const go = () => { ui.opened = g.q; route(); };
  const items = [];
  if (g.day && g.q === g.from) {
    const m = D.messById(g.day.mess); const more = [...g.recur.map((r) => `${r.src}：每季 ${diff('fund', r.fund)}`), g.tax ? `減了稅：每季 ${diff('fund', g.tax * 70)}` : '', Math.abs(g.rate - 2) > 0.01 ? `央行利率 ${g.rate.toFixed(2)}%（平常 2%）` : '', g.dirt ? '有一件見不得光的事還沒爆' : ''].filter(Boolean);
    items.push(h('li.mess', {}, h('b', {}, m.title), h('p', {}, m.text), more.length ? h('div.chips', {}, more.map((t) => h('span.chip.bad', {}, t))) : null));
    items.push(h('li.brief', {}, h('b', {}, '你要做的事'), h('p', {}, '撐過八季，到大選那天。國庫不能空、民調不能剩個位數，票要湊到 57。上面六個數字，點一下就有說明。')));
  }
  if (g.q === 1) items.push(h('li.brief', {}, h('b', {}, '三件事先知道'), h('p', {}, '一、印章下面會寫這個決定馬上造成什麼。有些後果，幾季以後才會來。'), h('p', {}, '二、三個黨都不過半。要推案子，得先湊票。'), h('p', {}, '三、上面六個數字，點一下就有說明。')));
  if (n) items.push(h('li', {}, h('b', {}, n.head), h('p', {}, n.text), h('div.chips', {}, chips(n.fx))));
  for (const a of g.arrived || []) items.push(h('li.from-you', {}, h('b', {}, a.say), h('p', {}, `因為你之前批的「${a.src}」。`)));
  const red = g.q % 2 === 1;
  screen('opening',
    h('div.calendar', { class: red ? 'red' : 'green' },
      h('div.cal-top', {}, `第 ${E.yearOf(g.q)} 年`), h('div.cal-big', {}, E.seasonName(g.q)), h('div.cal-mid', {}, MONTHS[(g.q - 1) % 4]),
      h('dl.yiji', {}, h('div', {}, h('dt', {}, '宜'), h('dd', {}, yi)), h('div', {}, h('dt', {}, '忌'), h('dd', {}, ji)))),
    items.length ? h('section.news', {}, h('h2', {}, g.q === (g.from || 1) ? '祕書說' : '這季的新聞'), h('ul', {}, items)) : null,
    h('div.dock', {}, btn('批公文', go, 'primary wide')));
  app.querySelector('.dock .btn').focus({ preventScroll: true });
}

// ── 公文 ──────────────────────────────
const LONG = 5;
function docScreen() {
  const d = E.currentDoc(g); const done = g.last;
  const rows = d.opts.some((x) => x.label.length > LONG);
  const paper = h('article.paper', {},
    h('div.head', {}, h('span', {}, d.org), h('span', {}, `第${nth[g.at]}份，共四份`)),
    d.back ? h('p.again', {}, '你上次批「再研議」的那份，又送來了。') : null,
    h('h1.kai', {}, d.title), h('p.kai.body', {}, d.body),
    h('div.stamp-area', { 'aria-hidden': 'true' }));
  const dock = h('div.dock.stamps', { class: rows ? 'rows' : 'cols' });
  screen('docs', h('div.folder', { class: d.speed }, h('div.folder-tab', {}, SPEED[d.speed]), paper), dock);
  if (done) { putStamp(done.label, false); showResult(d, done, dock); return; }
  dock.append(...d.opts.map((x, i) => {
    const ok = E.canPick(g, d, x);
    const c = x.defer && !x.fx ? [h('span.chip', {}, ok ? '半年後再來' : d.back ? '已經拖過一次' : '沒時間拖了')] : chips(E.scale(x.fx, d.mult), { recur: x.recur });
    return h('button.stamp', { type: 'button', disabled: !ok, on: { click: () => press(d, i, dock) } }, h('span.face', {}, x.label), h('span.chips', {}, c.length ? c : h('span.chip', {}, '看不出來')));
  }));
}
function press(d, i, dock) {
  const before = nowStats(); const r = E.answer(g, i); if (!r) return;
  save(); thump(); putStamp(r.label, true); refreshStats(before); showResult(d, r, dock);
}
function putStamp(label, anim) {
  const area = app.querySelector('.stamp-area'); const long = label.length > 4;
  area.replaceChildren(h('div.mark', { class: (long ? 'long ' : '') + (anim && !calm() ? 'hit' : '') }, h('span', {}, label), h('small', {}, `${opts.name || '院長'}　${when(g.q)}`)));
}
function showResult(d, r, dock) {
  const last = g.at >= g.queue.length - 1;
  const note = h('div.note', {}, h('p.kai', {}, r.say));
  app.querySelector('.folder .paper').append(note);
  dock.className = 'dock';
  const next = btn(g.end ? '打開眼睛' : last ? '去開院會' : '下一份公文', () => { if (!g.end) E.nextDoc(g); save(); route(); }, 'primary wide');
  dock.replaceChildren(next); next.focus({ preventScroll: true });
  say(`${r.label}。${r.say}`);
  requestAnimationFrame(() => { const b = note.getBoundingClientRect(); const top = dock.getBoundingClientRect().top; if (b.bottom > top) scrollBy({ top: b.bottom - top + 14, behavior: calm() ? 'auto' : 'smooth' }); });
}

// ── 院會 ──────────────────────────────
function yuan() {
  if (g.vote) return voteScreen(false);
  const phone = h('section.phone', {}, h('div', {}, h('h2', {}, '打電話給央行總裁'), h('p', {}, g.banked ? g.banked.say : `利率現在是 ${g.rate.toFixed(2)}%。你不能命令他，只能「關心」。他覺得沒道理，就會讓報社知道。`)));
  if (!g.banked) phone.append(h('div.pair', {}, btn('請他升息', () => ring(1)), btn('請他降息', () => ring(-1))));
  const list = h('div.bills', { role: 'radiogroup', 'aria-label': '這季要推的案子' });
  const dock = h('div.dock');
  screen('yuan', h('section.agenda', {}, h('h1', {}, '院會：這季推哪個案子？'), list), phone, dock);
  const draw = () => {
    list.replaceChildren(...g.offer.map((id) => billCard(E.billById(id), draw)));
    const b = ui.pick && E.billById(ui.pick);
    dock.replaceChildren(b
      ? btn(b.vote ? '送立法院表決' : '簽字執行', () => push(b.id), 'primary wide')
      : btn('這季不推案子', () => push(null), 'wide'));
  };
  if (!g.offer.includes(ui.pick)) { ui.pick = null; ui.deals = []; }
  draw();
}
function ring(dir) { const before = nowStats(); const r = E.callBank(g, dir); if (!r) return; save(); const y = scrollY; yuan(); scrollTo(0, y); refreshStats(before); say(r.say); }
function billCard(b, draw) {
  const open = ui.pick === b.id;
  const head = h('button.bill-head', { type: 'button', role: 'radio', 'aria-checked': String(open), on: { click: () => { ui.pick = open ? null : b.id; ui.deals = []; draw(); app.querySelector(`[data-b=${b.id}] .bill-head`)?.focus({ preventScroll: true }); } } },
    h('span.bill-title', {}, b.title), h('span.bill-desc', {}, b.desc), h('span.chips', {}, chips(b.fx, { recur: b.recur })),
    h('span.need', {}, b.vote ? voteWord(E.countVotes(g, b, open ? ui.deals : []).total) : '不用表決，你簽字就算'));
  const card = h('div.bill', { class: open ? 'open' : '', 'data-b': b.id }, head);
  if (open && b.vote) {
    const v = E.countVotes(g, b, ui.deals);
    card.append(h('div.lobby', {}, hemicycle(v).el, partyList(v),
      h('p.small', {}, `現場可能有一兩票跑掉。要保險，最多可以用兩招：`),
      h('div.deals', {}, Object.entries(E.DEALS).map(([id, x]) => {
        const on = ui.deals.includes(id); const full = !on && ui.deals.length >= E.MAX_DEALS;
        return h('button.deal', { type: 'button', 'aria-pressed': String(on), disabled: full, on: { click: () => { ui.deals = on ? ui.deals.filter((y) => y !== id) : [...ui.deals, id]; draw(); app.querySelector(`[data-d=${id}]`)?.focus({ preventScroll: true }); } }, 'data-d': id },
          h('b', {}, x.name), h('span', {}, x.desc), h('span.chips', {}, chips(x.fx), h('span.chip.good', {}, `票 +${E.countVotes(g, b, [id]).total - E.countVotes(g, b, []).total}`)));
      }))));
  }
  return card;
}
const voteWord = (n) => (n >= E.MAJORITY ? `預估 ${n} 票，多 ${n - E.MAJORITY} 票` : `預估 ${n} 票，差 ${E.MAJORITY - n} 票`);
function push(id) {
  const before = nowStats(); const v = E.pushBill(g, id, ui.deals); if (!v) return;
  ui.before = before; ui.pick = null; ui.deals = []; save();
  if (id === null) { E.closeQuarter(g); save(); return route(); }
  voteScreen(true);
}
function voteScreen(anim) {
  const v = g.vote; if (v.id === null) { E.closeQuarter(g); save(); return route(); }
  const b = E.billById(v.id);
  const next = btn('看這季的結果', () => { E.closeQuarter(g); save(); route(); }, 'primary wide');
  const dock = h('div.dock', {}, next);
  if (v.noVote) {
    screen('vote', h('div.folder.white', {}, h('div.folder-tab', {}, '行政院令'), h('article.paper', {}, h('h1.kai', {}, b.title), h('p.kai.body', {}, v.say), h('div.stamp-area', { 'aria-hidden': 'true' }))), dock);
    putStamp('照辦', anim); if (anim) { thump(); refreshStats(ui.before); } say(v.say); next.focus({ preventScroll: true }); return;
  }
  const { el, seats } = hemicycle(v.votes, { lit: !anim || calm(), label: `贊成 ${v.votes.total} 票，過半要 57 票` });
  const count = h('div.count', {}, h('b', {}, '0'), h('span', {}, '票贊成，過半要 57'));
  const result = h('div.verdict', { class: v.pass ? 'pass' : 'fail' });
  const box = h('section.chamber', {}, h('h1', {}, b.title), el, count, partyList(v.votes), result);
  screen('vote', box, dock);
  const finish = () => {
    clearTimeout(ui.timer); seats.forEach((c) => c.classList.add('on')); count.firstChild.textContent = v.votes.total;
    count.classList.toggle('ok', v.pass);
    result.replaceChildren(h('strong', {}, v.pass ? '三讀通過' : `否決，差 ${E.MAJORITY - v.votes.total} 票`), h('p', {}, v.say));
    dock.replaceChildren(next); next.focus({ preventScroll: true });
    if (anim) { gavel(); refreshStats(ui.before); }
    say(`${v.pass ? '三讀通過' : '否決'}，${v.votes.total} 票。${v.say}`);
  };
  if (!anim || calm()) return finish();
  dock.replaceChildren(btn('直接看結果', finish, 'wide'));
  const order = seats.map((c) => [Math.random(), c]).sort((a, x) => a[0] - x[0]).map((x) => x[1]); let i = 0;
  const step = () => {
    if (i >= order.length) { ui.timer = setTimeout(finish, 350); return; }
    order[i++].classList.add('on'); count.firstChild.textContent = i; count.classList.toggle('ok', i >= E.MAJORITY); if (i % 3 === 0 || i === E.MAJORITY) tick();
    const left = order.length - i; ui.timer = setTimeout(step, left < 5 ? 260 : left < 12 ? 90 : 26); // 最後幾票慢慢開
  };
  ui.timer = setTimeout(step, 400);
}

// ── 季報 ──────────────────────────────
function report() {
  const r = g.report; const rows = KEYS.map((k) => {
    const d = Number((r.after[k] - r.before[k]).toFixed(1));
    const merged = []; for (const l of r.lines.filter((x) => x.k === k)) { const m = merged.find((x) => x.src === l.src); if (m) m.d = Number((m.d + l.d).toFixed(1)); else merged.push({ ...l }); }
    const why = merged.filter((x) => x.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
    const top = why.slice(0, why.length > 5 ? 4 : 5); const rest = why.slice(top.length);
    const li = (l) => h('li', {}, h('span', {}, l.src), h('b', { class: l.d * goodDir(k) > 0 ? 'good' : 'bad' }, diff(k, l.d)));
    return h('section.line', {},
      h('h2', {}, NAME[k], h('span.fromto', {}, `${short[k](r.before[k])} → `, h('b', {}, FMT[k](r.after[k]))), h('span.sum', { class: !d ? '' : d * goodDir(k) > 0 ? 'good' : 'bad' }, d ? diff(k, d) : '沒變')),
      top.length ? h('ul', {}, top.map(li)) : k === 'votes' && d ? h('p.small', {}, d > 0 ? '各黨對你的態度變好了。' : '各黨對你的態度變差了。') : null,
      rest.length ? h('details', {}, h('summary', {}, `還有 ${rest.length} 項`), h('ul', {}, rest.map(li))) : null);
  });
  const next = btn(g.end ? '然後' : `到${when(g.q + 1)}`, () => { if (g.end) { ui.finalSeen = true; } else { E.nextQuarter(g); save(); } route(); }, 'primary wide');
  screen('report', h('article.paper.sheet', {}, h('h1', {}, `${when(r.q)}的結果`),
    r.election ? h('div.election', {}, h('b', {}, `九合一選舉：安居黨拿下 ${r.election.won} 個縣市，總共 22 個`), h('p', {}, r.election.won >= 12 ? '大勝。今天晚上每個人都說是自己的功勞，包括你。' : r.election.won >= 8 ? '不好不壞。黨主席說「虛心檢討」，意思是不檢討。' : '大敗。黨主席辭職，下一個被點名的是你。')) : null,
    r.bank?.self ? h('p.bankline', {}, r.bank.say) : null, rows), h('div.dock', {}, next));
  next.focus({ preventScroll: true });
}

// ── 結局 ──────────────────────────────
function ending() {
  const e = E.endingOf(g); const first = !g.counted; const n = E.served(g); const day = g.day;
  const s = nowStats(); const st = baseOf();
  if (first) { S.addEnd(e.id); g.counted = true; save(); if (day) S.addDay(D.card(g)); }
  const ends = S.loadEnds();
  const full = spanOf(n);
  const who = opts.name || '你';
  app.className = 'ending';
  app.replaceChildren(h('main.press', {},
    h('article.extra', { class: e.good ? 'good-end' : '' },
      h('div.masthead', {}, h('strong', {}, '國庫日報'), h('span', {}, `${when(g.end.q)}　號外`)),
      h('div.front', {}, h('h1.vert.kai', {}, e.head),
        h('div.story', {}, h('p.lead', {}, `${who}${day ? '接手' : ''}當了 ${full}的行政院長`), h('p.kai', {}, e.text), h('p.endname', {}, `結局：${e.name}`))),
      h('table', {}, h('caption', {}, '離職時的成績單'), h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, day ? '接手' : '上任'), h('th', {}, '離職'))),
        h('tbody', {}, KEYS.map((k) => { const d = s[k] - st[k]; return h('tr', {}, h('th', { scope: 'row' }, NAME[k]), h('td', {}, FMT[k](st[k])), h('td', { class: Math.abs(d) < 0.05 ? '' : d * goodDir(k) > 0 ? 'good' : 'bad' }, FMT[k](s[k]))); }))),
      g.history.length > 1 ? h('div.twocharts', {}, h('figure', {}, h('figcaption', {}, '民調'), line([st.mood, ...g.history.map((x) => x.mood)], { fmt: FMT.mood, label: '民調', from: 0 })), h('figure', {}, h('figcaption', {}, '國庫'), line([st.fund, ...g.history.map((x) => x.fund)], { fmt: FMT.fund, label: '國庫', from: 0 }))) : null,
      h('p.tip-line', {}, e.tip)),
    day ? slip(day.date, null, h('h2.kai', {}, n >= 8 ? '8 季都撐完了' : `撐了 ${n} 季，還差 ${8 - n} 季`), strip(D.squares(g)),
      h('p.legend', {}, h('span', {}, '一格一季'), h('span', {}, '▲ 民調漲'), h('span', {}, '＝ 差不多'), h('span', {}, '▼ 跌')),
      duelBtns(day.date, 'primary'), h('p', {}, '朋友點開你的連結，做完同一件，就能跟你比每一季。'), btn('傳成績給朋友', (ev) => send(dayText(D.card(g)), ev.currentTarget, linkOf(D.card(g))), S.loadVs().some((f) => f.date === day.date) ? '' : 'primary')) : null,
    h('div.go', {}, btn('存成號外圖片', () => openExtra(e, full, s, st), 'primary'), day ? btn('當滿四年的院長', () => { g = null; home(); }) : btn('再當一次', () => { S.clearGame(); newRun(); }), day ? null : btn('用文字分享成績', (ev) => share(e, full, s, ev.currentTarget)), h('button.link', { type: 'button', on: { click: openEnds } }, `看過的結局 ${ENDINGS.filter((x) => ends[x.id]).length}／${ENDINGS.length}`), h('button.link', { type: 'button', on: { click: () => { if (!day) S.clearGame(); g = null; home(); } } }, '回首頁'))));
  scrollTo(0, 0); say(`${e.name}。${e.text}`);
}
const SITE = 'https://treasury.onlte.com/';
const share = (e, full, s, b) => send(`我當了${full}的行政院長。\n結局：${e.name}\n國庫 ${FMT.fund(s.fund)}、民調 ${FMT.mood(s.mood)}、立院 ${FMT.votes(s.votes)}`, b);
async function send(text, b, url = SITE) {
  try { if (navigator.share) { await navigator.share({ title: '國庫見底', text, url }); return; } } catch (err) { if (err?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); b.textContent = '已複製，可以貼給朋友'; } catch { b.textContent = '這個瀏覽器不能複製，請截圖'; }
}

async function openExtra(e, full, s, st) {
  const box = h('div.extra-box', {}, h('p', {}, '報社正在印……')); const d = modal('國庫日報號外', box); const name = `國庫日報號外-${e.name}.png`;
  try {
    const unit = (k, v) => FMT[k](v).replace(/ ?(億|席)$/, '');
    const cv = await drawExtra({ end: e, date: when(g.end.q), lead: `${opts.name || '這任'}院長${g.day ? '接手' : '做了'} ${full}`, right: g.day ? `今日急件 ${D.short(g.day.date)}` : '免費贈閱',
      rows: KEYS.map((k) => { const v = s[k] - st[k]; return { name: NAME[k], from: unit(k, st[k]), to: FMT[k](s[k]), good: Math.abs(v) < 0.05 ? undefined : v * goodDir(k) > 0 }; }) });
    const data = cv.toDataURL('image/png'); // 圖用 data 網址：通訊軟體裡的瀏覽器才能長按儲存
    const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png')); if (!blob) throw new Error('畫不出來');
    const link = URL.createObjectURL(blob); d.addEventListener('close', () => setTimeout(() => URL.revokeObjectURL(link), 60000)); // 下載用 blob 網址，檔名才會對
    const file = new File([blob], name, { type: 'image/png' }); const can = navigator.canShare?.({ files: [file] });
    const act = can ? btn('儲存或傳給朋友', () => navigator.share({ files: [file] }).catch(() => {}), 'primary wide') : h('a.btn.primary.wide', { href: link, download: name }, '下載圖片');
    if (!d.isConnected) return;
    box.replaceChildren(h('img', { src: data, width: cv.width, height: cv.height, alt: `國庫日報號外：${e.head}。${e.news}` }), act, h('p', {}, '也可以長按圖片儲存。圖片不會傳到網站。'));
    act.focus({ preventScroll: true }); say('號外印好了');
  } catch { box.replaceChildren(h('p', {}, '這個瀏覽器畫不出圖片，請直接截圖結局畫面。')); }
}

// ── 對話框 ──────────────────────────────
function modal(title, ...kids) {
  const back = document.activeElement;
  const d = h('dialog.sheet-box', { 'aria-label': title }, h('div.box-head', {}, h('h2', {}, title), h('button.close', { type: 'button', 'aria-label': '關閉', on: { click: () => d.close() } }, '關閉')), kids);
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { d.remove(); back?.isConnected && back.focus({ preventScroll: true }); });
  document.body.append(d); d.showModal(); return d;
}
function confirmBox(title, text, yes, fn) { const d = modal(title, h('p', {}, text), h('div.pair', {}, btn('取消', () => d.close()), btn(yes, () => { d.close(); fn(); }, 'primary'))); }
function openStat(k) {
  const s = nowStats(); const from = baseOf()[k]; const vals = [from, ...g.history.map((x) => x[k])];
  const live2 = vals.concat(Math.abs(vals[vals.length - 1] - s[k]) > 0.04 ? [s[k]] : []);
  const v = E.countVotes(g);
  modal(`${NAME[k]}　${FMT[k](s[k])}`, h('p', {}, ABOUT[k][0]), h('p.limit-text', {}, ABOUT[k][1]),
    k === 'votes' ? [hemicycle(v).el, partyList(v)] : null,
    live2.length > 1 ? line(live2, { fmt: FMT[k], label: NAME[k], limit: LIMIT[k], from: 0 }) : null,
    k === 'fund' && (g.recur.length || g.tax) ? h('div', {}, h('h3', {}, '每季固定進出'), h('ul.recur', {}, g.tax ? h('li', {}, h('span', {}, g.tax > 0 ? '加稅' : '減稅'), h('b', {}, diff('fund', g.tax * 70))) : null, h('li', {}, h('span', {}, '平常開銷比稅收多'), h('b', {}, '−45')), g.recur.map((r) => h('li', {}, h('span', {}, r.src), h('b', {}, diff('fund', r.fund)))))) : null);
}
function openEnds() {
  const ends = S.loadEnds();
  modal('看過的結局', h('ul.ends', {}, ENDINGS.map((e) => h('li', { class: ends[e.id] ? 'got' : '' }, h('b', {}, ends[e.id] ? e.name : '還沒看過'), h('span', {}, ends[e.id] ? e.head : e.good ? '做滿四年才看得到' : '沒做滿四年')))));
}
function openMenu() {
  const d = modal('選單',
    h('div.menu-list', {},
      btn(sound.on ? '關掉聲音' : '打開聲音', (e) => { sound.on = !sound.on; opts.sound = sound.on; S.saveOpts(opts); e.currentTarget.textContent = sound.on ? '關掉聲音' : '打開聲音'; if (sound.on) thump(); }),
      btn('看過的結局', () => { d.close(); openEnds(); }),
      btn('回首頁（進度會留著）', () => { d.close(); save(); home(); }),
      g.day ? null : btn('辭職，重新開始', () => { d.close(); confirmBox('要辭職嗎？', '這一局的進度會不見。', '辭職', () => { S.clearGame(); g = null; home(); }); })));
}

// ── 流程 ──────────────────────────────
function route() {
  if (!g) return home();
  if (g.phase === 'end') return g.report && g.report.q === g.end.q && !g.last && !ui.finalSeen && !g.counted ? report() : ending();
  if (g.phase === 'docs') return ui.opened !== g.q && g.at === 0 && !g.last ? opening() : docScreen();
  if (g.phase === 'yuan') return yuan();
  if (g.phase === 'report') return report();
  return home();
}
addEventListener('keydown', (e) => { // 電腦：按 1、2、3 蓋章
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.tagName === 'INPUT' || document.querySelector('dialog[open]')) return;
  const b = app.querySelectorAll('.stamp')[+e.key - 1]; if (b && !b.disabled) b.click();
});
const greet = arrive(); home(); greet?.();
