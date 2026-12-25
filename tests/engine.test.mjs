import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import { DOCS } from '../src/docs.js';
import { ENDINGS } from '../src/endings.js';
import { run, BOTS } from '../tools/bots.mjs';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.051, `${msg}: ${a} ≠ ${b}`);
function toYuan(g, pick = 0) {
  while (g.phase === 'docs' && !g.end) {
    if (!E.answer(g, pick)) E.answer(g, 0);
    E.nextDoc(g);
  }
}

test('立法院一共 113 席，過半是 57', () => {
  assert.equal(Object.values(E.SEATS).reduce((a, b) => a + b), 113);
  assert.equal(E.MAJORITY, 57);
  for (const n of Object.values(E.SEATS)) assert.ok(n < 57);
});

test('季報每一筆加起來，剛好等於數字的變化', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const g = E.newGame(seed);
    while (!g.end) {
      toYuan(g, seed % 3);
      if (g.end) break;
      E.callBank(g, seed % 2 ? 1 : -1);
      E.pushBill(g, g.offer[seed % g.offer.length], ['third', 'boss']);
      const r = E.closeQuarter(g);
      for (const k of Object.keys(E.STATS)) {
        const sum = r.lines.filter((l) => l.k === k).reduce((a, l) => a + l.d, 0);
        near(r.before[k] + sum, r.after[k], `seed ${seed} q${r.q} ${k}`);
        assert.ok(r.lines.every((l) => l.src || !(l.k in E.STATS)), '每一筆都要講得出原因');
      }
      if (!g.end) E.nextQuarter(g);
    }
  }
});

test('同樣的種子和選擇，結果一樣；中途存檔再讀也一樣', () => {
  for (const seed of [3, 77, 4242]) {
    const a = run('sense', seed), b = run('sense', seed);
    assert.deepEqual(a, b);
    let g = E.newGame(seed);
    const bot = BOTS.sense;
    while (!g.end) {
      g = JSON.parse(JSON.stringify(g));
      assert.ok(E.valid(g), '存檔要能讀回來');
      if (g.phase === 'docs') { const d = E.currentDoc(g); E.answer(g, bot.doc(g, d)); g = JSON.parse(JSON.stringify(g)); E.nextDoc(g); }
      else if (g.phase === 'yuan') { const dir = bot.bank(g); if (dir) E.callBank(g, dir); const x = bot.bill(g); E.pushBill(g, x?.id ?? null, x?.deals); g = JSON.parse(JSON.stringify(g)); E.closeQuarter(g); }
      else E.nextQuarter(g);
    }
    assert.deepEqual(g.end, a.end);
    assert.deepEqual(g.s, a.s);
  }
});

test('印章連點只算一次', () => {
  const g = E.newGame(5);
  const first = E.answer(g, 0);
  const after = JSON.stringify(g);
  assert.ok(first);
  assert.equal(E.answer(g, 1), null);
  assert.equal(JSON.stringify(g), after);
});

test('表決、打電話、結算也不能重複按', () => {
  const g = E.newGame(5); toYuan(g);
  E.callBank(g, 1);
  assert.equal(E.callBank(g, 1), null);
  assert.ok(E.pushBill(g, g.offer[0]));
  assert.equal(E.pushBill(g, g.offer[1]), null);
  assert.ok(E.closeQuarter(g));
  assert.equal(E.closeQuarter(g), null);
});

test('再研議的公文兩季後回來、比較貴，而且不能再研議一次', () => {
  let checked = 0;
  for (let seed = 1; seed < 80 && checked < 5; seed++) {
    const g = E.newGame(seed);
    const i = g.queue.findIndex((x) => E.docById(x.id).opts.some((o) => o.defer && !o.fx));
    if (i < 0) continue;
    const id = g.queue[i].id;
    while (g.phase === 'docs') {
      const d = E.currentDoc(g);
      const w = d.opts.findIndex((o) => o.defer && !o.fx);
      E.answer(g, d.id === id ? w : 0); E.nextDoc(g);
    }
    for (let n = 0; n < 2; n++) { E.pushBill(g, null); E.closeQuarter(g); E.nextQuarter(g); if (n === 0) toYuan(g); }
    const back = g.queue.find((x) => x.id === id);
    assert.ok(back?.back, `seed ${seed} ${id} 要回來`);
    assert.equal(back.mult, 1.3);
    while (E.currentDoc(g).id !== id) { E.answer(g, 0); E.nextDoc(g); }
    const d = E.currentDoc(g);
    assert.equal(E.answer(g, d.opts.findIndex((o) => o.defer)), null);
    checked++;
  }
  assert.ok(checked >= 3);
});

test('最後兩季不能用再研議逃避，遊戲一定會結束', () => {
  for (let seed = 1; seed <= 100; seed++) assert.ok(run('delay', seed).end);
});

test('每一種結局都到得了', () => {
  const seen = new Set();
  for (const name of ['yes', 'no', 'delay', 'random', 'sense', 'casual', 'wreckCpi', 'wreckJobs', 'wreckFx']) {
    for (let i = 1; i <= 200; i++) seen.add(run(name, i * 101).end.id);
  }
  assert.deepEqual(ENDINGS.map((e) => e.id).filter((id) => !seen.has(id)), []);
});

test('壞掉的存檔會被認出來', () => {
  const good = E.newGame(9);
  assert.ok(E.valid(good));
  for (const bad of [null, {}, 'x', 5, [], { ...good, v: 0 }, { ...good, q: 99 }, { ...good, s: {} }, { ...good, queue: [{ id: '沒有這份' }] }, { ...good, at: 9 }, { ...good, phase: 'end', end: null }, { ...good, rel: null }]) assert.ok(!E.valid(bad));
});

test('喬票：花了代價票會變多，最多兩招', () => {
  const g = E.newGame(11); toYuan(g);
  const b = { lean: {} };
  const base = E.countVotes(g, b).total;
  for (const d of Object.keys(E.DEALS)) assert.ok(E.countVotes(g, b, [d]).total >= base, d);
  assert.ok(E.countVotes(g, b, ['third', 'build']).total > base);
});

test('每季都有四份公文、三個案子，同一局不會重複', () => {
  for (let seed = 1; seed <= 80; seed++) {
    const g = E.newGame(seed); const seen = new Set();
    const bot = BOTS.sense;
    while (!g.end) {
      if (g.phase === 'docs' && g.at === 0 && !g.last) {
        assert.equal(g.queue.length, 4, `seed ${seed} q${g.q}`);
        assert.equal(g.offer.length, 3); assert.equal(new Set(g.offer).size, 3);
        for (const x of g.queue) { if (!x.back && !DOCS.find((d) => d.id === x.id).follow) { assert.ok(!seen.has(x.id), x.id); seen.add(x.id); } }
      }
      if (g.phase === 'docs') { E.answer(g, bot.doc(g, E.currentDoc(g))); E.nextDoc(g); }
      else if (g.phase === 'yuan') { const x = bot.bill(g); E.pushBill(g, x?.id ?? null, x?.deals); E.closeQuarter(g); }
      else E.nextQuarter(g);
    }
  }
});
