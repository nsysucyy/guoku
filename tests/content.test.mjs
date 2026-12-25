import test from 'node:test';
import assert from 'node:assert/strict';
import { DOCS, SPEED } from '../src/docs.js';
import { BILLS } from '../src/bills.js';
import { ENDINGS } from '../src/endings.js';
import { NEWS } from '../src/news.js';
import { columns, headline } from '../src/extra.js';
import { hasPhoto } from '../src/photo.js';
import { MESSES } from '../src/messes.js';
import { STATS, RELS, DEALS } from '../src/engine.js';

const KEYS = new Set([...Object.keys(STATS), ...RELS, 'dirt', 'tax', 'rate']);
const ids = new Set(DOCS.map((d) => d.id));
const checkFx = (fx, where) => { for (const [k, v] of Object.entries(fx || {})) { assert.ok(KEYS.has(k), `${where} ${k}`); assert.ok(Number.isFinite(v), `${where} ${k}=${v}`); } };
const checkLater = (later, where) => { for (const l of [].concat(later || [])) { assert.ok(l.in >= 1 && l.in <= 8, where); checkFx(l.fx, where); if (l.doc) assert.ok(ids.has(l.doc), `${where} → ${l.doc}`); if (l.fx) assert.ok(l.say, where + ' 要說發生什麼事'); } };

test('id 不重複', () => {
  for (const list of [DOCS, BILLS, ENDINGS, NEWS]) assert.equal(new Set(list.map((x) => x.id)).size, list.length);
});

test('公文：文字齊全、長度適合手機、選項的效果看得懂', () => {
  for (const d of DOCS) {
    assert.ok(SPEED[d.speed], d.id);
    assert.ok(d.title.length >= 4 && d.title.length <= 18, `${d.id} 標題 ${d.title.length}`);
    assert.ok(d.body.length >= 30 && d.body.length <= 120, `${d.id} 內文 ${d.body.length}`);
    assert.ok(d.opts.length >= 2 && d.opts.length <= 3, d.id);
    assert.equal(new Set(d.opts.map((o) => o.label)).size, d.opts.length, d.id);
    for (const o of d.opts) {
      assert.ok(o.label.length <= 12, `${d.id} ${o.label}`); assert.ok(o.say?.length >= 5, `${d.id} ${o.label}`);
      checkFx(o.fx, d.id); checkLater(o.later, d.id);
      if (o.recur) assert.ok(o.recur.fund, d.id);
    }
    assert.ok(d.opts.some((o) => !o.defer), d.id);
  }
});

test('後續公文都有人帶出來', () => {
  const text = JSON.stringify([DOCS, BILLS]) + JSON.stringify(Object.keys(DEALS)) + '"doc":"owe-third"';
  for (const d of DOCS.filter((x) => x.follow)) assert.ok(text.includes(`"doc":"${d.id}"`), d.id);
});

test('法案、新聞、結局', () => {
  for (const b of BILLS) {
    checkFx(b.fx, b.id); checkLater(b.later, b.id); assert.ok(b.title.length <= 18 && b.desc.length <= 60 && b.say, `${b.id} ${b.desc.length}`);
    if (b.vote) assert.deepEqual(Object.keys(b.lean).sort(), [...RELS].sort(), b.id);
  }
  for (const n of NEWS) { checkFx(n.fx, n.id); assert.ok(n.text.length <= 60, n.id); }
  for (const e of ENDINGS) assert.ok(e.text.length > 40 && e.tip, e.id);
});

test('沒有真實人名、政黨、民間公司，也沒有用到原作的東西', () => {
  const all = JSON.stringify([DOCS, BILLS, ENDINGS, NEWS, MESSES]);
  const ban = ['民進黨', '國民黨', '民眾黨', '時代力量', '親民黨', '新黨', '台聯', '基進', '藍綠', '藍營', '綠營', '白營', '賴清德', '蔡英文', '馬英九', '陳水扁', '李登輝', '柯文哲', '韓國瑜', '蘇貞昌', '卓榮泰', '朱立倫', '鄭麗文', '黃國昌', '侯友宜', '蔣萬安', '盧秀燕', '傅崐萁', '柯建銘', '台積電', '護國神山', '鴻海', '習近平', '川普', '臉書粉專「', 'Korzar', '科爾扎', 'Kvatograd', 'Menger'];
  for (const w of ban) assert.ok(!all.includes(w), w);
});

test('用台灣的說法，標點用全形', () => {
  const all = [...DOCS.flatMap((d) => [d.title, d.body, ...d.opts.map((o) => o.say)]), ...BILLS.flatMap((b) => [b.desc, b.say]), ...ENDINGS.flatMap((e) => [e.text, e.tip, e.news, e.photo]), ...NEWS.map((n) => n.text), ...MESSES.flatMap((m) => [m.title, m.text]), ...ENDINGS.filter((e) => e.half).flatMap((e) => Object.values(e.half))];
  for (const s of all) {
    assert.ok(!/[視视]頻|質量|信息|軟件|網絡|屏幕|支持率|通過率/.test(s), s);
    assert.ok(!/[\u4e00-\u9fff][,;:!?]/.test(s), s);
    assert.ok(!/[这说国长]/.test(s), '簡體字：' + s);
  }
});

test('號外圖片：每種結局都有照片，標題和報導排得下', () => {
  for (const e of [...ENDINGS, ...ENDINGS.filter((x) => x.half).map((x) => ({ ...x, ...x.half }))]) {
    assert.ok(hasPhoto(e.id), e.id); assert.equal(e.cut.replace('|', ''), e.head, e.id); assert.ok(headline(e.cut).size >= 90, `${e.id} 標題太小`);
    const cols = columns('　' + e.news, 9); assert.ok(cols.length <= 8, `${e.id} 報導 ${cols.length} 行`); assert.ok([...cols.at(-1)].length >= 4, `${e.id} 最後一行只剩「${cols.at(-1)}」`);
    for (const c of cols) { assert.ok([...c].length <= 10, `${e.id} ${c}`); assert.ok(!/^[，。、」？！：；]/.test(c), `${e.id} 標點在行首：${c}`); assert.ok(!/「$/.test(c), `${e.id} 上引號在行尾：${c}`); }
    assert.ok([...e.photo].length <= 17, `${e.id} 圖說 ${e.photo.length}`);
  }
});
