import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, JAR, removeBody, step, top} from '../src/body.js';
import {random, overlap, run, spawn, assertSound} from './shape.mjs';

for (const [seed, x, sticky] of [[1, 148, true], [6, 5, true], [1, 5, false]]) {
  test(`20 drops in 20 steps at ${x}, sticky ${sticky}`, () => {
    const world = createWorld(sticky), next = random(seed);
    for (let i = 0; i < 20; i++) {
      spawn(world, Math.floor(next() * 5), x);
      assert.ok(overlap(world) < 0.5, `overlap ${overlap(world)} after drop ${i}`);
      step(world);
    }
    assert.equal(world.bodies.length, 20);
    run(world, 5, () => assertSound(world, 5));
    assert.equal(world.bodies.length, 20);
    assertSound(world, 0.6);
  });
}

test('a pile above the rim still takes drops', () => {
  const world = createWorld(), next = random(1);
  for (let i = 0; i < 34; i++) {
    spawn(world, 2 + Math.floor(next() * 4), next() * JAR.w);
    run(world, 0.1, () => assertSound(world));
  }
  run(world, 4);
  assert.ok(Math.min(...world.bodies.map(top)) < -20, 'reaches above the rim');
  assertSound(world, 0.8);
  for (let x = 0; x <= JAR.w; x += 20) {
    const b = spawn(world, 3, x);
    assert.ok(overlap(world) < 1.01, `overlap ${overlap(world)}`);
    removeBody(world, b.id);
  }
});
