// A settled pile stays as it is: slimes do not travel through it by squeezing between others.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, JAR, outline} from '../src/body.js';
import {area, random, run, spawn, pile, passes} from './shape.mjs';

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
  let count = 0;
  for (const seed of [1, 2]) {
    const world = createWorld(), next = random(seed), look = watchGaps(world, 0.65);
    let steps = 0;
    for (let i = 0; i < 40; i++) {
      spawn(world, Math.floor(next() * 5), next() * JAR.w);
      run(world, 0.3, () => { if (steps++ % 3 === 0) look(); });
    }
    count += look();
  }
  assert.ok(count < 8, `${count} times in 80 drops`);
});

for (const level of [0, 2, 4]) test(`level ${level} slips through a slightly narrow gap only`, () => {
  assert.ok(passes(level, 0.85, 0), 'a gap of 85%');
  assert.ok(!passes(level, 0.7, 0), 'a gap of 70%');
  assert.ok(!passes(level, 0.5, 3), 'a gap of 50% with three on top');
});

test('moulding is not travelling', () => {
  const {world} = pile(1, {rest: 5}), from = world.bodies.map(b => ({x: b.x, y: b.y}));
  // Wakes the whole pile.
  for (const b of world.bodies) { b.asleep = false; b.held = b.calm = 0; }
  world.quiet = 0;
  run(world, 5);
  world.bodies.forEach((b, i) => {
    const way = Math.hypot(b.x - from[i].x, b.y - from[i].y);
    assert.ok(way < 0.5 * b.r, `slime ${b.id} of level ${b.level} moves by ${way}`);
    const size = area(outline(b)) / (Math.PI * b.r * b.r);
    assert.ok(size > 0.85 && size < 1.1, `area ${size}`);
  });
});
