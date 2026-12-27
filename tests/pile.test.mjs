import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, RADII, TOUCH, addBody, removeBody, step, outline, centre, contacts, startMerge, spawnY, landingY}
  from '../src/body.js';
import {area, overlap, distance, sharedEdge, createWorld, SEEDS, run, pile, assertSound} from './shape.mjs';

for (const seed of SEEDS) test(`40 slimes come to rest without tangling, seed ${seed}`, () => {
  const {world, events} = pile(seed, {each: w => assertSound(w)});
  assert.equal(world.bodies.length, 40);
  assert.equal(events.filter(e => e.type === 'land').length, 40);
  assertSound(world, 0.6);
  const still = world.bodies.map(b => outline(b).slice());
  let moved = 0;
  run(world, 1, () => world.bodies.forEach((b, i) => outline(b).forEach((v, k) => {
    moved = Math.max(moved, Math.abs(v - still[i][k]));
  })));
  assert.ok(moved < 0.1, `moved ${moved} at rest`);
  for (const b of world.bodies) {
    const a = area(outline(b)) / (Math.PI * RADII[b.level] ** 2);
    assert.ok(a > 0.85 && a < 1.1, `area ${a}`);
  }
});

for (const seed of SEEDS) test(`slimes of all sizes pile up soundly, seed ${seed}`, () => {
  const {world} = pile(seed, {count: 16, levels: 10, rest: 5, each: w => assertSound(w, 6)});
  assertSound(world, 0.8);
});

test('the same drops give the same pile, bit for bit', () => {
  const play = () => {
    const {world, events} = pile(7, {rest: 1});
    const [a, b] = contacts(world)[0];
    startMerge(world, a, b, 5);
    events.push(...run(world, 1));
    return {events, pairs: contacts(world), p: world.bodies.map(b => [...outline(b)])};
  };
  assert.deepStrictEqual(play(), play());
});

test('landing on a landed slime counts, touching in the air does not', () => {
  const world = createWorld(), low = addBody(world, 4, 150, -100, 0), high = addBody(world, 4, 150, -175, 400);
  let touched = false, events;
  while (!low.landed) {
    events = step(world);
    if (contacts(world).length) touched = true;
    if (!low.landed) assert.deepEqual(events, []);
  }
  assert.ok(touched);
  events.push(...run(world, 1));
  assert.deepEqual(events.map(e => [e.type, e.id]), [['land', low.id], ['land', high.id]]);
  assert.ok(high.landed);
});

test('a resting slime wakes when its support vanishes', () => {
  const world = createWorld();
  for (const x of [60, 148, 236]) addBody(world, 5, x, JAR.h - 43, 0);
  run(world, 2);
  const above = addBody(world, 3, 104, 200, 0);
  run(world, 3);
  const y = centre(above).y;
  run(world, 0.5);
  assert.equal(centre(above).y, y);
  assert.ok(y < JAR.h - 60, `rests on top, at ${y}`);
  removeBody(world, world.bodies[0].id);
  run(world, 1);
  assert.ok(centre(above).y > y + 20);
});

test('a resting slime wakes when it is hit', () => {
  const world = createWorld(), low = addBody(world, 4, 150, 300, 0);
  run(world, 3);
  const p = outline(low).slice();
  addBody(world, 4, 150, 0, 600);
  run(world, 0.4);
  assert.ok(outline(low).some((v, i) => Math.abs(v - p[i]) > 2));
});

test('contacts lists touching pairs, closest first', () => {
  const world = createWorld();
  assert.deepEqual(contacts(world), []);
  const a = addBody(world, 3, 60, 200, 0), b = addBody(world, 3, 114, 200, 0), c = addBody(world, 3, 166, 200, 0);
  addBody(world, 0, 270, 200, 0);
  assert.deepEqual(contacts(world), [[b.id, c.id], [a.id, b.id]]);
  assert.ok(startMerge(world, b.id, c.id, 4));
  assert.deepEqual(contacts(world), []);
});

for (const small of [0, 2, 4]) test(`large and small share an edge without gap or overlap, level ${small}`, () => {
  // Two large ones fill the width, the small one is pressed into the dip between them.
  const world = createWorld(), r = RADII[8], x = JAR.w / 2;
  const big = addBody(world, 8, x - r, JAR.h - r, 0);
  addBody(world, 8, x + r, JAR.h - r, 0);
  const s = addBody(world, small, x, JAR.h - 2 * r - RADII[small], 0);
  addBody(world, 6, x, JAR.h - 2 * r - 2 * RADII[small] - RADII[6], 0);
  run(world, 4);
  assert.ok(contacts(world).some(pair => pair.includes(big.id) && pair.includes(s.id)), `${contacts(world)}`);
  assert.ok(overlap(world) < 0.6, `overlap ${overlap(world)}`);
  const {length, gap} = sharedEdge(outline(s), outline(big), TOUCH);
  assert.ok(length > RADII[small] / 2, `shared edge of ${length}`);
  assert.ok(gap < 2, `gap ${gap}`);
});

test('a new slime starts at a fixed height, or above whatever is in the way', () => {
  const world = createWorld(), free = spawnY(world, 2, 100);
  assert.ok(free + RADII[2] < 0 && free + RADII[2] > -12);
  addBody(world, 4, 100, -20, 0);
  assert.equal(spawnY(world, 2, 200), free);
  const y = spawnY(world, 2, 110), b = addBody(world, 2, 110, y, 0);
  assert.ok(y < free);
  assert.equal(overlap(world), 0);
  assert.ok(Math.hypot(110 - 100, y + 20) < 35 + 22 + 4, 'just above it');
  assert.equal(centre(b).y, y);
});

test('the landing place in an empty jar is on the floor or in its rounded corner', () => {
  const world = createWorld(), c = JAR.corner;
  for (const level of [0, 2, 4]) {
    const y = landingY(world, level, JAR.w / 2), r = JAR.h - y;
    assert.ok(r >= RADII[level] && r < RADII[level] + 1, `floor at ${r}`);
    for (const x of [0, 40, JAR.w]) {
      const at = Math.min(Math.max(x, r), JAR.w - r), dx = Math.max(0, c - at, at - JAR.w + c);
      const reach = Math.hypot(dx, landingY(world, level, x) - (JAR.h - c)) + r;
      assert.ok(Math.abs(reach - c) < 1e-6, `level ${level} at ${x} reaches ${reach}`);
    }
  }
});

test('the landing place is where a round slime coming down first touches the pile', () => {
  let touched = 0;
  for (const seed of [1, 2]) {
    const {world} = pile(seed, {count: 20, rest: 1});
    for (const level of [0, 2, 4]) for (let x = 40; x <= JAR.w - 40; x += 6) {
      const y = landingY(world, level, x), r = JAR.h - landingY(createWorld(), level, JAR.w / 2);
      const gap = at => Math.min(...world.bodies.map(b => distance(x, at, outline(b)))) - r;
      for (let at = spawnY(world, level, x); at < y; at += 3) assert.ok(gap(at) > -1e-6, `touches before, at ${at}`);
      if (y === landingY(createWorld(), level, x)) continue;
      assert.ok(Math.abs(gap(y)) < 1e-6, `gap ${gap(y)}`);
      touched++;
    }
  }
  assert.ok(touched > 100);
});
