import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, JAR, removeBody, contacts, startMerge} from '../src/body.js';
import {random, run, spawn, get} from './shape.mjs';

// In these games the pile once kept turning the skin of a slime round for ever, while its centre stood still.
// The numbers are seeds.
for (const [seed, sticky] of [[531, true], [618, true], [531, false]]) {
  test(`a finished pile falls asleep, seed ${seed}, sticky ${sticky}`, () => {
    const world = createWorld(sticky), next = random(seed);
    const merge = () => {
      for (const [a, b] of contacts(world)) {
        const level = get(world, a)?.level;
        if (level === get(world, b)?.level) startMerge(world, a, b, level < 9 ? level + 1 : null);
      }
    };
    for (let i = 0; i < 100; i++) {
      if (world.bodies.length >= 34) removeBody(world, world.bodies[0].id);
      spawn(world, Math.floor(next() * 5), next() * JAR.w);
      run(world, 0.25, merge);
    }
    run(world, 8, merge);  // chains may go on for some seconds
    assert.deepEqual(world.bodies.filter(b => !b.asleep).map(b => b.id), []);
  });
}
