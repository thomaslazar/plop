// Slimes that touch cling to each other, but nothing hangs, and it can be switched off.
import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, RADII, STEP, createWorld, setSticky, addBody, step, outline, threads} from '../src/body.js';
import {run, pile, assertSound} from './shape.mjs';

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
test('nothing hangs in mid-air', () => {
  for (const level of [0, 2, 4]) for (const post of [3, 7]) {
    // Between two slimes that touch it on both sides and do not move, and under one.
    for (const places of [[[-1, 0], [1, 0]], [[0, -1]]]) {
      const world = createWorld(), y = 160, far = RADII[post] + RADII[level] + 0.5;
      const posts = places.map(([dx]) => addBody(world, post, JAR.w / 2, places.length > 1 ? y : y - far, 0));
      posts.forEach((b, i) => {
        for (let k = 0; k < b.p.length; k += 2) b.p[k] += places[i][0] * far;
        b.x += places[i][0] * far;
      });
      const hold = pin(...posts), b = addBody(world, level, JAR.w / 2, y, 0);
      // They may sink slowly, but they have to.
      run(world, 5, hold);
      assert.ok(b.y > y + 100, `level ${level} at posts of level ${post} only gets to ${b.y}`);
    }
  }
});

test('slimes that lie next to each other stay joined, also at rest', () => {
  const world = createWorld();
  for (const [level, x] of [[4, 60], [2, 115], [5, 180]]) addBody(world, level, x, JAR.h - RADII[level], 0);
  run(world, 10);
  assert.ok(world.quiet > 1, 'at rest');
  assert.deepEqual(threads(world).map(t => [t.strength, ...[t.a, t.b].sort()]), [[1, 1, 2], [1, 2, 3]]);
});
for (const [name, age, way] of [['long', 0, 60], ['old', 3, 20], ['long and too old at once', 3, 60]]) {
  test(`a bond that is too ${name} is gone`, () => {
    const world = createWorld();
    addBody(world, 2, 128, 0, 0); addBody(world, 2, 168, 0, 0);
    step(world);
    assert.equal(world.ties.length, 1);
    world.ties[0].apart = age;
    for (const [o, side] of [[world.bodies[0], -1], [world.bodies[1], 1]]) {
      o.x += side * way;
      for (let i = 0; i < o.p.length; i += 2) o.p[i] += side * way;
    }
    step(world);
    assert.deepEqual(threads(world), []);
  });
}

test('switching in a full jar wakes it, drops or forms the joins and throws nothing', () => {
  const {world} = pile(1);
  for (const on of [false, true, false, true]) {
    setSticky(world, on);
    assert.ok(world.bodies.every(b => !b.asleep));
    if (!on) assert.deepEqual(threads(world), []);
    for (let i = 0; i < 0.5 / STEP; i++) {
      step(world);
      assertSound(world);
      for (const b of world.bodies) assert.ok(Math.hypot(b.vx, b.vy) < 100, `slime ${b.id} moves at ${b.vx}, ${b.vy}`);
    }
    assert.equal(threads(world).length > 0, on);
  }
  run(world, 6);
  assert.ok(world.quiet > 1, 'at rest');
});

test('slimes that are not sticky let go at once', () => {
  const [far, near] = [false, true].map(sticky => {
    const world = createWorld(sticky), [a, b] = [115, 171].map(x => addBody(world, 3, x, JAR.h - 28, 0));
    run(world, 3);
    for (const [o, way] of [[a, -300], [b, 300]]) {
      o.v.forEach((_, i) => { if (i % 2 === 0) o.v[i] = way; });
      o.vx = way; o.asleep = false;
    }
    world.quiet = 0;
    run(world, 3);
    return b.x - a.x;
  });
  assert.ok(far > near + 10, `${far} apart, ${near} if sticky`);
});
