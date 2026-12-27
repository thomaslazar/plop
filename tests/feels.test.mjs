// What sets the four feels apart. That all of them are safe is checked by softer, sticky, both and their -games files.
import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, RADII, FEELS, createWorld, addBody, step, outline, threads} from '../src/body.js';
import {box, area, crosses, assertInside, random, run, spawn} from './shape.mjs';

const SOFT = ['softer', 'both'], CLINGING = ['sticky', 'both'];

test('there are four feels, and `now` is the usual one', () => {
  assert.deepEqual(Object.keys(FEELS), ['now', 'softer', 'sticky', 'both']);
  assert.equal(createWorld().feel, FEELS.now);
});

for (const feel of ['softer', 'sticky', 'both']) test(`${feel}: a slime stays inside and untangled everywhere`, () => {
  for (let level = 0; level < 10; level++) for (const x of [0, 30, 60, 100, JAR.w / 2, JAR.w]) {
    const world = createWorld(feel), b = spawn(world, level, x);
    run(world, 2.5, () => {
      assertInside(outline(b));
      assert.ok(!crosses(outline(b)), `level ${level} at ${x} crosses itself`);
    });
    run(world, 2);
    assert.ok(b.asleep);
    assert.ok(Math.abs(area(outline(b)) / (Math.PI * b.r * b.r) - 1) < 0.05);
  }
});

// Greatest width / height on landing, and that at rest.
function squash(feel, level) {
  const world = createWorld(feel), b = spawn(world, level, JAR.w / 2);
  const ratio = () => { const {w, h} = box(outline(b)); return w / h; };
  let most = 0;
  run(world, 5, () => { most = Math.max(most, ratio()); });
  return {most, rest: ratio()};
}
for (const feel of SOFT) test(`${feel}: slimes splash wider, rest as low domes, the big ones lowest`, () => {
  for (let level = 0; level < 10; level++) {
    const now = squash('now', level), soft = squash(feel, level);
    assert.ok(soft.most > now.most + 0.1, `level ${level} splashes to ${soft.most}, now ${now.most}`);
    assert.ok(soft.rest > now.rest + 0.12, `level ${level} rests at ${soft.rest}, now ${now.rest}`);
  }
  assert.ok(squash(feel, 6).rest > squash(feel, 0).rest);
});

// Middle one of the deepest dents of all slimes in full jars, share of the radius.
function dent(feel) {
  const dents = [];
  for (const seed of [1, 2, 3, 4]) {
    const world = createWorld(feel), next = random(seed);
    for (let i = 0; i < 45; i++) { spawn(world, Math.floor(next() * 5), next() * JAR.w); run(world, 0.15); }
    run(world, 4);
    for (const {p, x, y, r} of world.bodies) {
      let near = Infinity;
      for (let i = 0, h = p.length - 2; i < p.length; h = i, i += 2) {
        const dx = p[i] - p[h], dy = p[i + 1] - p[h + 1];
        near = Math.min(near, Math.abs(dx * (y - p[h + 1]) - dy * (x - p[h])) / Math.hypot(dx, dy));
      }
      dents.push(1 - near / r);
    }
  }
  return dents.sort((a, b) => a - b)[dents.length >> 1];
}
test('softer slimes dent each other deeper in a full jar', () => {
  const now = dent('now'), softer = dent('softer');
  assert.ok(softer > 1.15 * now, `${softer}, now ${now}`);
});

for (const feel of CLINGING) test(`${feel}: a small slime from the wall still glides to the middle`, () => {
  for (const level of [0, 1, 2]) {
    const world = createWorld(feel), b = spawn(world, level, 0);
    let far = 0;
    run(world, 4, () => { far = Math.max(far, b.x); });
    assert.ok(far > JAR.w / 2, `level ${level} gets to ${far}`);
  }
});

// Two slimes side by side with a third dropped between them, which drives them apart. How far, at most?
function driveApart(feel, each = () => {}) {
  const world = createWorld(feel), [a, b] = [90, 205].map(x => addBody(world, 5, x, JAR.h - RADII[5], 0));
  run(world, 3);
  spawn(world, 4, 148);
  let most = 0;
  run(world, 5, () => { most = Math.max(most, b.x - a.x); each(world); });
  return {world, most};
}
test('clinging slimes hold on to each other', () => {
  const now = driveApart('now').most;
  for (const feel of CLINGING) assert.ok(driveApart(feel).most < now - 10, `${driveApart(feel).most}, now ${now}`);
});
test('threads join slimes that have just parted, thin out and are soon gone', () => {
  for (const feel of ['now', 'softer']) driveApart(feel, world => assert.deepEqual(threads(world), []));
  for (const feel of CLINGING) {
    const age = new Map();
    let oldest = 0, seen = 0;
    const {world} = driveApart(feel, world => {
      const now = threads(world), pairs = now.map(({a, b}) => `${a} ${b}`);
      for (const pair of age.keys()) if (!pairs.includes(pair)) age.delete(pair);
      now.forEach(({ax, ay, bx, by, strength}, i) => {
        age.set(pairs[i], (age.get(pairs[i]) ?? 0) + 1);
        oldest = Math.max(oldest, age.get(pairs[i]));
        seen++;
        assert.ok(strength > 0 && strength < 1, `${strength}`);
        assert.ok(Math.hypot(ax - bx, ay - by) < 1.6 * RADII[4]);
      });
    });
    assert.ok(seen > 10 && oldest <= 37, `${feel}: ${seen} seen, the oldest ${oldest} steps`);
    assert.ok(world.bodies.every(b => b.asleep));
    assert.deepEqual(threads(world), []);
  }
});

// Holds slimes where they are, whatever happens.
function pin(...pinned) {
  const kept = pinned.map(b => ({b, x: b.x, y: b.y, p: outline(b).slice()}));
  return () => {
    for (const {b, x, y, p} of kept) {
      b.p.set(p); b.v.fill(0);
      Object.assign(b, {x, y, vx: 0, vy: 0, wide: 0, lean: 0, wideWay: 0, leanWay: 0});
    }
  };
}
for (const feel of CLINGING) test(`${feel}: nothing hangs in mid-air`, () => {
  for (const level of [0, 2, 4]) for (const post of [3, 7]) {
    // Between two slimes that touch it on both sides and do not move, and under one.
    for (const places of [[[-1, 0], [1, 0]], [[0, -1]]]) {
      const world = createWorld(feel), y = 160, far = RADII[post] + RADII[level] + 0.5;
      const posts = places.map(([dx]) => addBody(world, post, JAR.w / 2, places.length > 1 ? y : y - far, 0));
      posts.forEach((b, i) => {
        for (let k = 0; k < b.p.length; k += 2) b.p[k] += places[i][0] * far;
        b.x += places[i][0] * far;
      });
      const hold = pin(...posts), b = addBody(world, level, JAR.w / 2, y, 0);
      run(world, 1, hold);
      assert.ok(b.y > y + 100, `level ${level} at posts of level ${post} only gets to ${b.y}`);
    }
  }
});
for (const feel of CLINGING) test(`${feel}: a slime that jumps up does not take the pile along`, () => {
  const world = createWorld(feel);
  for (const x of [50, 110, 170, 230]) addBody(world, 3, x, JAR.h - RADII[3], 0);
  run(world, 3);
  const top = spawn(world, 5, 140);
  run(world, 4);
  const others = world.bodies.filter(b => b !== top), before = others.map(b => b.y);
  top.v.forEach((_, i) => { if (i % 2) top.v[i] = -400; });
  top.vy = -400; top.asleep = false; world.quiet = 0;
  let rise = 0;
  run(world, 1, () => others.forEach((b, i) => { rise = Math.max(rise, before[i] - b.y); }));
  assert.ok(rise < 8, `rises by ${rise}`);
});
