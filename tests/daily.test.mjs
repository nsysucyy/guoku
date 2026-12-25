import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import * as D from '../src/daily.js';
import { MESSES } from '../src/messes.js';
import { BOTS, run, stats } from '../tools/bots.mjs';
const dateAt = (i) => new Date(Date.parse(D.FIRST) + i * 864e5).toISOString().slice(0, 10);

test('用台灣時間換日，第 1 號是 12/25', () => {
  assert.equal(D.today(Date.parse('2026-12-25T15:59:59Z')), '2026-12-25'); assert.equal(D.today(Date.parse('2026-12-25T16:00:00Z')), '2026-12-26');
  assert.equal(D.numberOf('2026-12-25'), 1); assert.equal(D.numberOf('2027-01-01'), 8); assert.equal(D.short('2027-01-05'), '1/5');
});
test('同一天每個人都一樣，不同天不一樣', () => {
  assert.deepEqual(D.newDaily('2027-02-03'), D.newDaily('2027-02-03')); const a = D.newDaily('2027-02-03'), b = D.newDaily('2027-02-04');
  assert.notDeepEqual(a.queue, b.queue); assert.notEqual(a.seed, b.seed);
});
test('一輪裡面每種爛攤子各出現一次，也不會連兩天一樣', () => {
  const ids = Array.from({ length: MESSES.length * 30 }, (_, i) => D.messOf(dateAt(i)).id);
  for (let r = 0; r < 30; r++) assert.equal(new Set(ids.slice(r * MESSES.length, (r + 1) * MESSES.length)).size, MESSES.length);
  ids.forEach((x, i) => i && assert.notEqual(x, ids[i - 1], dateAt(i)));
  assert.ok(D.messById(D.messOf('2020-01-01').id), '手機日期不對也不能壞');
});
test('從第 3 年春天接手，最多做八季，存檔讀得回來', () => {
  for (let i = 0; i < 40; i++) {
    let g = D.newDaily(dateAt(i)); assert.equal(g.q, 9); assert.equal(g.queue.length, 4); assert.ok(E.valid(g) && D.validDay(g)); assert.equal(D.squares(g).length, 8);
    const bot = BOTS.sense;
    while (!g.end) { g = JSON.parse(JSON.stringify(g)); if (g.phase === 'docs') { E.answer(g, bot.doc(g, E.currentDoc(g))); E.nextDoc(g); } else if (g.phase === 'yuan') { const x = bot.bill(g); E.pushBill(g, x?.id ?? null, x?.deals); E.closeQuarter(g); } else E.nextQuarter(g); }
    const n = E.served(g); assert.ok(n >= 1 && n <= 8); assert.equal(D.squares(g).length, 8); assert.ok(E.valid(g) && D.validDay(g)); if (E.endingOf(g).good) assert.equal(n, 8);
    assert.ok(!/四年/.test(JSON.stringify([E.endingOf(g).head, E.endingOf(g).text, E.endingOf(g).news])), '只做兩年，不能說四年');
  }
});
test('玩法不同，同一季拿到的公文還是大多相同', () => {
  let same = 0, all = 0; const docs = (g) => { const q = {}; for (const [k, id] of g.log) (q[k] ??= new Set()).add(id); return q; };
  for (let i = 0; i < 60; i++) { const { seed } = D.newDaily(dateAt(i)); const m = D.messOf(dateAt(i)); const a = docs(run('sense', seed, m)), b = docs(run('casual', seed, m)); for (const q in a) if (b[q]) for (const x of a[q]) { all++; if (b[q].has(x)) same++; } }
  assert.ok(same / all > 0.85, `只有 ${(same / all * 100).toFixed(0)}% 相同`);
});
test('成績連結：打包再拆開一樣；改壞的、未來的、不合理的都不收', () => {
  for (let i = 0; i < 30; i++) {
    const date = dateAt(i); const g = run(['sense', 'casual', 'random', 'no'][i % 4], D.newDaily(date).seed, D.messOf(date)); g.day = { date, mess: D.messOf(date).id }; const c = D.card(g); const t = D.pack(c, ' 王小明👍 '); const { sq, ...rest } = c;
    assert.match(t, /^[\w-]+$/); assert.ok(t.length < 200); assert.deepEqual(D.unpack(t, dateAt(40)), { ...rest, name: '王小明👍' }); assert.equal(sq.length, 8); assert.equal(D.unpack(t, dateAt(i - 1)), null, '未來的');
    assert.ok(D.sameCard(c, D.unpack(t, dateAt(40))));
  }
  const ok = { date: '2026-12-25', n: 3, id: 'broke', m: [40, 30, 20], mood: 20, fund: -5 }; assert.ok(D.unpack(D.pack(ok), '2026-12-25'));
  for (const bad of [{ n: 9 }, { n: 0 }, { n: 2.5 }, { id: 'x' }, { id: 'reelect' }, { m: [1] }, { m: [40, 30, 200] }, { m: ['<b>', 1, 2] }, { mood: null }, { fund: 1e9 }, { date: '2026-02-31' }, { date: '2020-01-01' }, { date: 5 }]) assert.equal(D.unpack(D.pack({ ...ok, ...bad }), '2027-12-25'), null, JSON.stringify(bad));
  for (const bad of ['', 'xx', '%%%', 'a'.repeat(500)]) assert.equal(D.unpack(bad, '2027-12-25'), null);
});
test('誰贏：先比幾季，再比民調；換邊看結果相反', () => {
  const c = (n, mood) => ({ n, mood });
  assert.deepEqual(D.judge(c(5, 20), c(3, 60), '小明'), { win: 1, say: '你多撐 2 季' }); assert.deepEqual(D.judge(c(3, 60), c(5, 20), '小明'), { win: -1, say: '小明多撐 2 季' });
  assert.deepEqual(D.judge(c(8, 51), c(8, 55), '小明'), { win: -1, say: '一樣久，小明的民調高 4%' }); assert.equal(D.judge(c(8, 51), c(8, 51), '小明').win, 0);
});
test('每種爛攤子：文字放得下，難度合理，不會一上任就倒閣', () => {
  assert.equal(new Set(MESSES.map((m) => m.id)).size, MESSES.length);
  for (const m of MESSES) {
    assert.ok(m.title.length <= 16 && m.text.length >= 40 && m.text.length <= 90, `${m.id} ${m.title.length} ${m.text.length}`); assert.ok(E.newGame(1, m).base.votes >= 36, m.id);
    const s = stats('sense', 150, m).done, c = stats('casual', 150, m).done, r = stats('random', 150, m).done, y = stats('yes', 150, m).done;
    assert.ok(s >= 0.72, `${m.id} 認真 ${s}`); assert.ok(c >= 0.25 && c <= 0.8, `${m.id} 新手 ${c}`); assert.ok(r <= 0.4, `${m.id} 亂按 ${r}`); assert.ok(y <= 0.15, `${m.id} 全准 ${y}`);
  }
});
