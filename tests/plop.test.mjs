import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, createWorld, outline, contacts, startMerge} from '../src/body.js';
import {area, random, SEEDS, run, spawn, get, assertSound, buried, watch} from './shape.mjs';

for (const seed of SEEDS) test(`a plop under a pile throws nobody, seed ${seed}`, () => {
  const {world, a, b} = buried(seed, 8, 10), plops = [];
  assert.ok(startMerge(world, a.id, b.id, null));
  let size = 0, joined = 0;
  watch(world, a.id, 2, events => {
    plops.push(...events.filter(e => e.type === 'plop'));
    const big = get(world, a.id);
    if (big) { size = area(outline(big)); if (big.merge.step === 36) joined = size; }
  });
  assert.equal(plops.length, 1);
  assert.deepEqual([plops[0].id, plops[0].level], [a.id, 8]);
  assert.ok(plops[0].x > 50 && plops[0].x < 246 && plops[0].y > 150);
  assert.ok(size > 1.1 * joined, 'swells before it vanishes');
  assert.equal(world.bodies.length, 10);
});

for (const seed of SEEDS) test(`merging everything that can merge stays sound, seed ${seed}`, () => {
  const world = createWorld(), next = random(seed);
  let merges = 0;
  for (let i = 0; i < 100; i++) {
    spawn(world, Math.floor(next() * 5), next() * JAR.w);
    run(world, 0.2, () => {
      assertSound(world, 6);
      for (const [a, b] of contacts(world)) {
        const level = get(world, a)?.level;
        if (level === get(world, b)?.level) merges += startMerge(world, a, b, level < 8 ? level + 1 : null);
      }
    });
  }
  assert.ok(merges > 60, `${merges} merges`);
});
