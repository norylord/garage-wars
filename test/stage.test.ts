import assert from 'node:assert/strict';
import { test } from 'node:test';
import { curve } from '../client/stage.ts';

test('кривая сценки проходит через ключи, стоит на месте без рывков и пропадает за краями', () => {
  const keys = [[0, 0, 5], [1, 10, 5], [3, 10, 5], [4, 0, 8]];
  for (const [t, ...at] of keys) assert.deepEqual(curve(keys, t!)!.map((v) => +v.toFixed(6)), at);
  for (let t = 1; t <= 3; t += 0.1) assert.deepEqual(curve(keys, t), [10, 5]);
  assert.equal(curve(keys, -0.1), null);
  assert.equal(curve(keys, 4.1), null);
});
