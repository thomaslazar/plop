// The feel the owner asked for after playing on a phone: slimes glide, shove, swing slowly and keep out of narrow gaps.
import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, RADII, STEP, createWorld, addBody, removeBody, step, outline, contacts, startMerge} from '../src/body.js';
import {box, random, seconds, run, spawn, get, pile} from './shape.mjs';

for (const level of [0, 1, 2, 3, 4]) test(`level ${level} dropped at the wall glides far and stops softly`, () => {
  const world = createWorld(), b = spawn(world, level, 0);
  let far = 0, fastest = 0, brake = 0, last = 0;
  run(world, 4, () => {
    far = Math.max(far, b.x);
    fastest = Math.max(fastest, b.vx);
    // Past the corner and free of the walls nothing may stop it at once.
    if (b.x > 80 && b.x < 200 && last > 0) brake = Math.max(brake, last - b.vx);
    last = b.vx;
  });
  assert.ok(far > (level < 4 ? 0.6 : 0.45) * JAR.w, `gets to ${far}`);
  assert.ok(brake < 0.25 * fastest, `slows by ${brake} in one step`);
  assert.ok(b.asleep);
});

// How far a slime from the wall shoves another that rests near the middle.
function shove(level, other) {
  const world = createWorld(), target = addBody(world, other, 150, JAR.h - RADII[other], 0);
  run(world, 1);
  const {x} = target;
  spawn(world, level, 0);
  run(world, 3);
  return target.x - x;
}
test('a slime from the wall shoves one of its size, a much bigger one much less', () => {
  for (const level of [1, 2, 3]) {
    const way = shove(level, level);
    assert.ok(way > RADII[level], `level ${level} moves by ${way}`);
  }
  assert.ok(shove(1, 7) < 0.3 * shove(1, 1), `${shove(1, 7)}`);
});

for (const level of [0, 2, 4, 6, 8]) test(`level ${level} swings slowly and for a while, then sleeps`, () => {
  const world = createWorld(), b = spawn(world, level, JAR.w / 2), ratios = [];
  while (!b.landed) step(world);
  run(world, 4, () => { const {w, h} = box(outline(b)); ratios.push(w / h); });
  const at = (from, to, pick) => {
    const part = ratios.slice(seconds(from), seconds(to));
    return {value: pick(...part), time: from + part.indexOf(pick(...part)) * STEP};
  };
  const wide = at(0, 0.3, Math.max), tall = at(0.2, 0.9, Math.min), again = at(0.6, 1.6, Math.max);
  assert.ok(wide.value > 1.5 && tall.value < 0.95 && again.value > 1.2, `${wide.value}, ${tall.value}, ${again.value}`);
  assert.ok(again.time - wide.time > 0.7 && again.time - wide.time < 1.5, `period ${again.time - wide.time} s`);
  assert.ok(b.asleep);
});

// Whether a slime gets through between two that nothing can move, `gap` of its diameter apart, with others on top.
function passes(level, gap, load) {
  const world = createWorld(), r = RADII[level], y = 230, off = RADII[7] + gap * r;
  const posts = [-off, off].map(x => {
    const b = addBody(world, 7, JAR.w / 2, y, 0);
    b.x += x;
    for (let i = 0; i < b.p.length; i += 2) b.p[i] += x;
    return {b, x: b.x, p: b.p.slice()};
  });
  const slime = addBody(world, level, JAR.w / 2, y - Math.sqrt((RADII[7] + r) ** 2 - off * off) - 2, 0);
  for (let i = 0; i < seconds(5); i++) {
    if (i && i % 60 === 0 && i <= 60 * load) spawn(world, 3, JAR.w / 2 + (i % 120 ? 6 : -6), 0);
    step(world);
    for (const {b, x, p} of posts) {
      b.p.set(p); b.v.fill(0);
      Object.assign(b, {x, y, vx: 0, vy: 0, wide: 0, lean: 0, wideWay: 0, leanWay: 0});
    }
    if (slime.y > y + r / 2) return true;
  }
  return false;
}
for (const level of [0, 1, 2, 3, 4]) test(`level ${level} slips through a slightly narrow gap only`, () => {
  assert.ok(passes(level, 0.85, 0), 'a gap of 85%');
  assert.ok(!passes(level, 0.7, 0), 'a gap of 70%');
  assert.ok(!passes(level, 0.5, 3), 'a gap of 50% with three on top');
});

// Smallest width of an outline in any direction.
function narrowest(p) {
  let least = Infinity;
  for (let k = 0; k < 24; k++) {
    const c = Math.cos(k * Math.PI / 24), s = Math.sin(k * Math.PI / 24);
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      const d = p[i] * c + p[i + 1] * s;
      low = Math.min(low, d); high = Math.max(high, d);
    }
    least = Math.min(least, high - low);
  }
  return least;
}
test('slimes at rest in a full jar keep a sturdy shape', () => {
  const shares = [1, 2, 3, 4].flatMap(seed => pile(seed, {count: 45}).world.bodies)
    .map(b => narrowest(outline(b)) / (2 * b.r)).sort((a, b) => a - b);
  const tenth = shares[Math.floor(shares.length / 10)];
  assert.ok(shares[0] > 0.6, `narrowest ${shares[0]}`);
  assert.ok(tenth > 0.8, `a tenth under ${tenth}`);
});

// In these games the pile once kept turning the skin of a slime round for ever, while its centre stood still.
const TURNING = [[511, 0.4], [531, 0.25], [618, 0.25]];  // seed and seconds between two drops
for (const [seed, gap] of TURNING) test(`a finished pile falls asleep, seed ${seed}`, () => {
  const world = createWorld(), next = random(seed);
  const merge = () => {
    for (const [a, b] of contacts(world)) {
      const level = get(world, a)?.level;
      if (level === get(world, b)?.level) startMerge(world, a, b, level < 8 ? level + 1 : null);
    }
  };
  for (let i = 0; i < 100; i++) {
    if (world.bodies.length >= 34) removeBody(world, world.bodies[0].id);
    spawn(world, Math.floor(next() * 5), next() * JAR.w);
    run(world, gap, merge);
  }
  run(world, 8, merge);  // chains may go on for some seconds
  assert.deepEqual(world.bodies.filter(b => !b.asleep).map(b => b.id), []);
});
