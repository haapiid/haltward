import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../core/model.js';
import { replay, gaps } from '../backtest/replay.js';
const rows = (ps, step = 3600e3) => ps.map((p, i) => [i * step, p]);
test('a still price costs nothing', () => { assert.equal(replay(rows([100, 100, 100])).bot, 0); });
test('one jump agrees with the simulator', () => {
  for (const jump of [.08, -.08]) {
    const s = simulate({ jump }), x = [100, 100 * (1 + jump)];
    assert.ok(Math.abs(replay(rows(x), { rule: 'flat' }).bot - s.plain.bot) < 0.01);
    assert.ok(Math.abs(replay(rows(x)).bot - s.guard.bot) < 5);
  }
});
test('an auction carries over short candles', () => {
  const a = replay(rows([100, 105, 105, 105], 300e3)), b = replay(rows([100, 105]));
  assert.equal(a.auctions, 1); assert.equal(a.raisedSeconds, 600); assert.ok(Math.abs(a.bot - b.bot) < 1);
});
test('a late price removes the protection for one jump', () => {
  assert.ok(replay(rows([100, 105, 105]), { lag: 1 }).bot > replay(rows([100, 105, 105])).bot * 3);
});
test('gaps hold the last pool price and never look ahead', () => {
  const g = gaps([[2, 100], [5, 110]], [[1, 100], [3, 100], [4, 100], [5, 100]]);
  assert.deepEqual(g.map((x) => +x.gap.toFixed(3)), [0, 0, .1]);
});
