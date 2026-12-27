// Slimes that lie together mould to each other and stay that way. The limits lie between the numbers of version 0.1.3,
// in which they kept their form, and those of now.
import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, RADII, FEELS, createWorld, addBody, removeBody, step, outline} from '../src/body.js';
import {box, area, distance, sharedEdge, random, run, spawn} from './shape.mjs';

function row(feel, ...slimes) {
  const world = createWorld(feel);
  for (const [level, x] of slimes) addBody(world, level, x, JAR.h - RADII[level], 0);
  return world;
}
function jar(feel, seed) {
  const world = createWorld(feel), next = random(seed);
  for (let i = 0; i < 40; i++) { spawn(world, Math.floor(next() * 5), next() * JAR.w); run(world, 0.15); }
  run(world, 5);
  return world;
}
// Whether x, y is inside an outline.
function covers(p, x, y) {
  let odd = false;
  for (let i = 0, h = p.length - 2; i < p.length; h = i, i += 2) {
    if (p[h + 1] > y !== p[i + 1] > y
      && x < p[h] + (y - p[h + 1]) / (p[i + 1] - p[h + 1]) * (p[i] - p[h])) odd = !odd;
  }
  return odd;
}
// Share of the room under the surface of the pile that no slime fills.
function empty(world) {
  const slimes = world.bodies.map(b => ({p: outline(b), ...box(outline(b))})), c = JAR.corner;
  let room = 0, free = 0;
  for (let x = 1; x < JAR.w; x += 2) for (let y = -80, under = false; y < JAR.h; y += 2) {
    const dx = Math.max(c - x, x - JAR.w + c), dy = y - JAR.h + c;
    if (dx > 0 && dy > 0 && dx * dx + dy * dy > c * c) continue;
    const full = slimes.some(({p, l, r, t, b}) => x > l && x < r && y > t && y < b && covers(p, x, y));
    under ||= full;
    if (under) room++;
    if (under && !full) free++;
  }
  return free / room;
}
// Share of all skins that lies against another slime.
function against(world) {
  let all = 0, shared = 0;
  for (const a of world.bodies) {
    const p = outline(a), others = world.bodies.filter(b => b !== a);
    for (let i = 0; i < p.length; i += 2) {
      all++;
      if (others.some(b => Math.hypot(a.x - b.x, a.y - b.y) < 1.5 * (a.r + b.r)
        && distance(p[i], p[i + 1], outline(b)) < 1.5)) shared++;
    }
  }
  return shared / all;
}

for (const feel of Object.keys(FEELS)) {
  test(`${feel}: two neighbours on the floor press together`, () => {
    for (const [a, b, gap] of [[4, 3, 2], [4, 3, 8], [5, 6, 4], [1, 2, 3], [2, 5, 2]]) {
      const far = RADII[a] + RADII[b] + gap, world = row(feel, [a, 148 - far / 2], [b, 148 + far / 2]);
      run(world, 5);
      const [p, q] = world.bodies.map(outline), {length} = sharedEdge(p, q, 1.5), r = Math.min(RADII[a], RADII[b]);
      assert.ok(length > 0.75 * r, `levels ${a} and ${b} share ${(length / r).toFixed(2)} of the smaller radius`);
      assert.ok(world.quiet > 1, 'at rest');
    }
  });
  test(`${feel}: a full jar has few gaps and long shared edges`, () => {
    const jars = [1, 2, 3, 4].map(seed => jar(feel, seed)), mean = f => jars.reduce((sum, w) => sum + f(w), 0) / 4;
    assert.ok(mean(empty) < 0.031, `${mean(empty)} is empty`);
    assert.ok(mean(against) > 0.7, `${mean(against)} is shared`);
  });
  test(`${feel}: a slime left alone slowly goes back to its dome`, () => {
    const world = row(feel, [5, 60], [5, 148], [5, 236]), alone = row(feel, [5, 60]);
    run(world, 5); run(alone, 5);
    const [a, b] = world.bodies, ratio = p => box(p).w / box(p).h, dome = ratio(outline(alone.bodies[0]));
    // How far the skin is from being as wide on the left as on the right, share of the radius.
    const lopsided = () => {
      const {l, r} = box(outline(a));
      return Math.abs((l + r) / 2 - a.x) / a.r;
    };
    const before = outline(a).slice(), moved = () => Math.max(...outline(a).map((v, i) => Math.abs(v - before[i])));
    removeBody(world, b.id);
    run(world, 0.2);
    const early = moved();
    run(world, 4);
    assert.ok(early < 0.7 * moved(), `${early} at once, ${moved()} in all`);
    assert.ok(a.asleep && lopsided() < 0.05, `lopsided by ${lopsided()}`);
    assert.ok(Math.abs(ratio(outline(a)) - dome) < 0.12, `${ratio(outline(a))}, dome ${dome}`);
  });
  test(`${feel}: moulding is not travelling`, () => {
    for (const seed of [1, 2, 3]) {
      const world = jar(feel, seed), from = world.bodies.map(b => ({x: b.x, y: b.y}));
      // Wakes the whole pile.
      for (const b of world.bodies) { b.asleep = false; b.held = b.calm = 0; }
      world.quiet = 0;
      run(world, 5);
      world.bodies.forEach((b, i) => {
        const way = Math.hypot(b.x - from[i].x, b.y - from[i].y);
        assert.ok(way < 0.5 * b.r, `slime ${b.id} of level ${b.level} moves by ${way}`);
        const size = area(outline(b)) / (Math.PI * b.r * b.r);
        assert.ok(size > 0.85 && size < 1.1, `area ${size}`);
      });
    }
  });
}
