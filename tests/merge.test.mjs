import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, RADII, STEP, addBody, step, outline, centre, contacts, startMerge} from '../src/body.js';
import {box, area, crosses, assertInside, createWorld, widest, SEEDS, run, get, assertSound, buried,
  watch} from './shape.mjs';

// Two slimes side by side on the floor, touching.
function pair(level, x = JAR.w / 2) {
  const world = createWorld(), r = RADII[level];
  const a = addBody(world, level, x - r - 1, JAR.h - r - 2, 0), b = addBody(world, level, x + r + 1, JAR.h - r - 2, 0);
  for (let i = 0; i < 240 && !contacts(world).length; i++) step(world);
  return {world, a, b};
}

for (let level = 0; level < 9; level++) test(`two of level ${level} merge into one untangled ring`, () => {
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
  const {w, h} = box(outline(m));
  assert.ok(w / h > 1.03 && w / h < widest, `rest shape ${w / h}`);
});

test('a merge starts with a neck that fills in', () => {
  const {world, a, b} = pair(4);
  startMerge(world, a.id, b.id, 5);
  // Height of the outline on the line through its centre.
  const neck = () => {
    const [m] = world.bodies, p = outline(m), ys = [];
    for (let i = 0, h = p.length - 2; i < p.length; h = i, i += 2) {
      if (p[h] > m.x !== p[i] > m.x) ys.push(p[h + 1] + (m.x - p[h]) / (p[i] - p[h]) * (p[i + 1] - p[h + 1]));
    }
    return Math.max(...ys) - Math.min(...ys);
  };
  const sizes = [neck()];
  run(world, 0.25, () => sizes.push(neck()));
  assert.ok(sizes[0] < 35, `starts at ${sizes[0]}`);
  assert.ok(sizes[6] < 60, `${sizes[6]} after 6 steps`);
  assert.ok(sizes.at(-1) > 65, `ends at ${sizes.at(-1)}`);
  for (let i = 1; i < 20; i++) assert.ok(sizes[i] > sizes[i - 1] - 0.5, `shrinks in step ${i}`);
});

test('the two centres of a merge start in place and meet', () => {
  const {world, a, b} = pair(4), from = [centre(a), centre(b)];
  startMerge(world, a.id, b.id, 5);
  const [m] = world.bodies;
  const far = (x, y, c) => Math.hypot(x - c.x, y - c.y);
  assert.ok(far(m.merge.ax, m.merge.ay, from[0]) < 1 && far(m.merge.bx, m.merge.by, from[1]) < 1);
  let gap = Infinity;
  while (m.merge) {
    const {ax, ay, bx, by} = m.merge, now = Math.hypot(ax - bx, ay - by);
    assert.ok(now < gap + 0.5 && (gap === Infinity || now > gap - 8), `gap from ${gap} to ${now}`);
    gap = now;
    step(world);
  }
  assert.ok(gap < 2, `gap ${gap}`);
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

for (const seed of SEEDS) for (const [level, count] of [[2, 38], [5, 32], [7, 14], [8, 8]]) {
  test(`a merge of level ${level} under a pile throws nobody, seed ${seed}`, () => {
    const {world, a, b} = buried(seed, level, count);
    assert.ok(startMerge(world, a.id, b.id, level + 1));
    watch(world, a.id, 2);
    assert.equal(world.bodies.length, count + 1);
  });
}
