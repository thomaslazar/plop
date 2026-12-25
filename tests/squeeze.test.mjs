// A settled pile stays as it is: slimes do not travel through it by squeezing between others.
import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, createWorld} from '../src/body.js';
import {random, run, spawn} from './shape.mjs';

// Counts how often a slime moves through between two others that are less than `least` of its diameter apart.
function watchGaps(world, least) {
  let before = new Map(), count = 0;
  const side = (p, a, b) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  return () => {
    const now = new Map(world.bodies.filter(b => b.landed).map(b => [b, {x: b.x, y: b.y}]));
    const all = [...now.keys()].filter(b => before.has(b));
    for (const c of all) for (const a of all) for (const b of all) {
      if (a.id >= b.id || c === a || c === b) continue;
      const dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy);
      if (far - a.r - b.r > least * 2 * c.r) continue;
      if (side(c, a, b) * side(before.get(c), before.get(a), before.get(b)) >= 0) continue;
      // Between the two, not past the outside of one.
      const along = ((c.x - a.x) * dx + (c.y - a.y) * dy) / far;
      if (along > 0.3 * a.r && far - along > 0.3 * b.r) count++;
    }
    before = now;
    return count;
  };
}

test('hardly any slime squeezes through a narrow gap while a jar fills up', () => {
  let passes = 0;
  for (const seed of [1, 2, 3, 4]) {
    const world = createWorld(), next = random(seed), look = watchGaps(world, 0.65);
    let steps = 0;
    for (let i = 0; i < 40; i++) {
      spawn(world, Math.floor(next() * 5), next() * JAR.w);
      run(world, 0.3, () => { if (steps++ % 3 === 0) look(); });
    }
    passes += look();
  }
  assert.ok(passes < 15, `${passes} times in 160 drops`);
});
