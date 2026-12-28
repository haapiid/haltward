import test from 'node:test';
import assert from 'node:assert/strict';
import { lastTime, newRows, parseCandles, summary } from '../recorder/store.js';
const T = 1798441200000;
test('back-fill continues after the last whole line', () => {
  assert.equal(lastTime(`${T},10\n${T + 6e4},11\n17984`), T + 6e4); assert.equal(lastTime(''), 0);
  assert.deepEqual(newRows([[T, 1], [T + 6e4, 2], [T + 12e4, 3]], T, T + 15e4), [[T + 6e4, 2]]);
  assert.deepEqual(parseCandles(`${T},10.5\nbroken\n`), [[T, 10.5]]);
});
test('coverage counts missing minutes', () => {
  const l = (n) => JSON.stringify({ t: T + n * 6e4 }), s = summary([`${l(0)}\n${l(1)}\n`, `${l(4)}\n{"t":17`]);
  assert.equal(s.count, 3); assert.equal(s.longestGap, 2); assert.equal(s.coverage, .6); assert.equal(summary([]).count, 0);
});
