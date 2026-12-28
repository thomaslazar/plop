import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, JAR, RADII, step, outline, contacts, startMerge} from '../src/body.js';
import {area, depth, random, run, spawn, get, assertSound, buried, watch} from './shape.mjs';

test('a plop under a pile throws nobody', () => {
  const {world, a, b} = buried(1, 8, 10), plops = [];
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

// They are too wide to lie side by side: the second one comes down on the first and beside it.
for (const [x, small] of [[148, 0], [296, 12]]) test(`two of the biggest plop, ${small} small ones`, () => {
  const world = createWorld(), next = random(small + 1), biggest = RADII.length - 1;
  for (let i = 0; i < small; i++) { spawn(world, Math.floor(next() * 4), next() * JAR.w); run(world, 0.2); }
  const a = spawn(world, biggest, x);
  run(world, 2);
  const b = spawn(world, biggest, JAR.w - x), plops = [];
  let meet = false;
  for (let i = 0; i < 240 && !meet; i++) {
    step(world);
    meet = contacts(world).some(pair => pair.includes(a.id) && pair.includes(b.id));
  }
  assert.ok(meet && startMerge(world, a.id, b.id, null));
  watch(world, a.id, 2, events => plops.push(...events.filter(e => e.type === 'plop')));
  assert.deepEqual(plops.map(e => [e.id, e.level]), [[a.id, biggest]]);
  assert.equal(world.bodies.length, small);
});

// Seed, smallest and largest level, drops, sticky. The second one is a round with big slimes, in which fewer
// find a match.
const ROUNDS = [[1, 0, 4, 80, true], [36, 3, 7, 40, true], [1, 0, 4, 80, false]], ENOUGH = 0.3;
for (const [seed, low, high, drops, sticky] of ROUNDS) {
  test(`merging everything that can merge stays sound, levels ${low} to ${high}, sticky ${sticky}`, () => {
    const world = createWorld(sticky), next = random(seed);
    let merges = 0, before = [];
    const note = () => { before = world.bodies.filter(b => b.landed && !b.merge).map(b => ({b, vx: b.vx, vy: b.vy})); };
    for (let i = 0; i < drops; i++) {
      spawn(world, low + Math.floor(next() * (high - low + 1)), next() * JAR.w);
      note();
      run(world, 0.2, () => {
        assertSound(world, 6);
        for (const {b, vx, vy} of before) {
          if (b.merge || !world.bodies.includes(b) || Math.hypot(vx, vy) > 250) continue;
          const kick = Math.hypot(b.vx - vx, b.vy - vy);
          assert.ok(kick < 400, `slime ${b.id} of level ${b.level} is kicked by ${kick}`);
        }
        for (const [a, b] of contacts(world)) {
          const level = get(world, a)?.level;
          if (level !== get(world, b)?.level || !startMerge(world, a, b, level < 9 ? level + 1 : null)) continue;
          merges++;
          const p = outline(get(world, a));
          for (const o of world.bodies) if (o.id !== a) {
            const d = Math.max(depth(o.p, p), depth(p, o.p));
            assert.ok(d < 4, `the joined slime ${a} covers slime ${o.id} by ${d}`);
          }
        }
        note();
      });
    }
    assert.ok(merges > ENOUGH * drops, `${merges} merges`);
  });
}
