import test from 'node:test';
import assert from 'node:assert/strict';
import { stats } from '../tools/bots.mjs';

const N = 300;
const between = (x, lo, hi, what) => assert.ok(x >= lo && x <= hi, `${what} ${(x * 100).toFixed(1)}%，應該在 ${lo * 100}～${hi * 100}%`);

test('全部准、全部駁回都過不了關', () => {
  assert.ok(stats('yes', N).done < 0.05);
  assert.ok(stats('no', N).done < 0.05);
});
test('亂按很難做滿，但是玩得到第三年左右', () => {
  const s = stats('random', N);
  between(s.done, 0.01, 0.25, '亂按做滿');
  assert.ok(s.avgQ >= 9, `平均 ${s.avgQ} 季`);
});
test('新手大約三到六成做得滿', () => between(stats('casual', N).done, 0.28, 0.6, '新手做滿'));
test('認真玩多半做得滿，但不保證連任', () => {
  const s = stats('sense', N);
  between(s.done, 0.65, 0.92, '認真做滿');
  between(s.win, 0.25, 0.7, '認真連任');
});
