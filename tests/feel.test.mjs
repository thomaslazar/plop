// Slimes keep out of narrow gaps and are never pressed thin.
import test from 'node:test';
import assert from 'node:assert/strict';
import {outline} from '../src/body.js';
import {pile, passes} from './shape.mjs';

for (const level of [0, 1, 2, 3, 4]) test(`level ${level} slips through a slightly narrow gap only`, () => {
  assert.ok(passes(level, 0.85, 0), 'a gap of 85%');
  assert.ok(!passes(level, 0.7, 0), 'a gap of 70%');
  assert.ok(!passes(level, 0.5, 3), 'a gap of 50% with three on top');
});

// Smallest width of an outline in any direction.
function narrowest(p) {
  let least = Infinity;
  for (let k = 0; k < 24; k++) {
    const c = Math.cos(k * Math.PI / 24), s = Math.sin(k * Math.PI / 24);
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      const d = p[i] * c + p[i + 1] * s;
      low = Math.min(low, d); high = Math.max(high, d);
    }
    least = Math.min(least, high - low);
  }
  return least;
}
test('slimes at rest in a full jar keep a sturdy shape', () => {
  const shares = [1, 2, 3, 4].flatMap(seed => pile(seed, {count: 45}).world.bodies)
    .map(b => narrowest(outline(b)) / (2 * b.r)).sort((a, b) => a - b);
  const tenth = shares[Math.floor(shares.length / 10)];
  assert.ok(shares[0] > 0.6, `narrowest ${shares[0]}`);
  assert.ok(tenth > 0.8, `a tenth under ${tenth}`);
});
