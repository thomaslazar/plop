import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, JAR, RADII, STEP, addBody, step, outline, contacts, startMerge} from '../src/body.js';
import {area, crosses, assertInside, run, get, assertSound, buried,
  watch} from './shape.mjs';

// Two slimes side by side on the floor, touching.
function pair(level, x = JAR.w / 2) {
  const world = createWorld(), r = RADII[level];
  const a = addBody(world, level, x - r - 1, JAR.h - r - 2, 0), b = addBody(world, level, x + r + 1, JAR.h - r - 2, 0);
  for (let i = 0; i < 240 && !contacts(world).length; i++) step(world);
  return {world, a, b};
}

for (const level of [0, 4, 8]) test(`two of level ${level} merge into one untangled ring`, () => {
  const {world, a, b} = pair(level), sum = area(outline(a)) + area(outline(b));
  assert.equal(startMerge(world, a.id, b.id, level + 1), true);
  let steps = 0, event, last = sum;
  while (!event && steps < 120) {
    [event] = step(world).filter(e => e.type === 'merged');
    steps++;
    assert.equal(world.bodies.length, 1);
    const p = outline(world.bodies[0]), size = area(p);
    assert.ok(!crosses(p), `crosses itself in step ${steps}`);
    assertInside(p);
    assert.ok(size < last * 1.04 && size > last * 0.85, `area jumps from ${last} to ${size} in step ${steps}`);
    last = size;
  }
  assert.ok(steps * STEP > 0.25 && steps * STEP < 0.35, `${steps * STEP} s`);
  const [m] = world.bodies, r = RADII[level + 1];
  assert.deepEqual([event.id, event.level, event.x, event.y], [m.id, level + 1, m.x, m.y]);
  assert.equal(m.level, level + 1);
  assert.equal(outline(m).length, 2 * (12 + 2 * (level + 1)));
  run(world, 2, () => assertSound(world));
  assert.ok(Math.abs(area(outline(m)) / (Math.PI * r * r) - 1) < 0.05);
});

test('a merge is refused for unknown and already merging slimes', () => {
  const world = createWorld();
  const [a, b, c] = [60, 120, 180].map(x => addBody(world, 4, x, 300, 0).id);
  assert.equal(startMerge(world, a, 99, 5), false);
  assert.equal(startMerge(world, a, a, 5), false);
  assert.equal(world.bodies.length, 3);
  assert.equal(startMerge(world, a, b, 5), true);
  assert.equal(startMerge(world, b, c, 5), false);
  assert.equal(startMerge(world, a, c, 5), false);
  assert.equal(world.bodies.length, 2);
});

test('three equal slimes give one merge', () => {
  const world = createWorld();
  for (const x of [80, 148, 216]) addBody(world, 4, x, JAR.h - 36, 0);
  let started = 0;
  const events = run(world, 2, () => {
    for (const [a, b] of contacts(world)) if (get(world, a)?.level === 4 && get(world, b)?.level === 4) {
      started += startMerge(world, a, b, 5);
    }
  });
  assert.equal(started, 1);
  assert.equal(events.filter(e => e.type === 'merged').length, 1);
  assert.deepEqual(world.bodies.map(b => b.level).sort(), [4, 5]);
});

test('a merge keeps the average speed, capped', () => {
  const world = createWorld(), a = addBody(world, 3, 100, 0, 100), b = addBody(world, 3, 150, 0, 200);
  startMerge(world, a.id, b.id, 4);
  assert.ok(Math.abs(world.bodies[0].vy - 150) < 1);
  const fast = createWorld(), c = addBody(fast, 3, 100, 0, 1500), d = addBody(fast, 3, 150, 0, 1500);
  startMerge(fast, c.id, d.id, 4);
  assert.ok(fast.bodies[0].vy < 700);
});

for (const [seed, level, count] of [[1, 2, 38], [2, 5, 32], [1, 8, 8]]) {
  test(`a merge of level ${level} under a pile throws nobody`, () => {
    const {world, a, b} = buried(seed, level, count);
    assert.ok(startMerge(world, a.id, b.id, level + 1));
    watch(world, a.id, 2);
    assert.equal(world.bodies.length, count + 1);
  });
}
