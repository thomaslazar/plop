import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, outline, contacts, startMerge} from '../src/body.js';
import {feel, area, depth, random, createWorld, SEEDS, run, spawn, get, assertSound, buried, watch} from './shape.mjs';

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

// Seed, smallest and largest level, drops, most slimes at once. The two special ones once threw a neighbour of a merge;
// with the other feels they mean nothing, so those get a short round with big slimes instead, in which
// fewer find a match.
const SPECIAL = feel === 'now' ? [[36, 3, 7, 80, 30], [43, 0, 4, 80, 30]] : [[36, 3, 7, 40, Infinity]];
const ENOUGH = feel === 'now' ? 0.6 : 0.3;
const ROUNDS = [...SEEDS.map(seed => [seed, 0, 4, 100, Infinity]), ...SPECIAL];
for (const [seed, low, high, drops, most] of ROUNDS) {
  test(`merging everything that can merge stays sound, levels ${low} to ${high}, seed ${seed}`, () => {
    const world = createWorld(), next = random(seed);
    let merges = 0, before = [];
    const note = () => { before = world.bodies.filter(b => b.landed && !b.merge).map(b => ({b, vx: b.vx, vy: b.vy})); };
    // How many merge is chance: a round with few goes on a little longer, so that every seed checks enough of them.
    for (let i = 0; i < drops || merges <= ENOUGH * drops && i < 1.2 * drops; i++) {
      if (world.bodies.length < most) spawn(world, low + Math.floor(next() * (high - low + 1)), next() * JAR.w);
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
          if (level !== get(world, b)?.level || !startMerge(world, a, b, level < 8 ? level + 1 : null)) continue;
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
