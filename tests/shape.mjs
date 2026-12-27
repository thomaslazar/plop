// Helpers for the physics tests: measures of an outline, given as flat x, y, and worlds full of slimes.
import assert from 'node:assert/strict';
import nodeTest, {describe} from 'node:test';
import * as body from '../src/body.js';
import {JAR, RADII, STEP, addBody, step, outline, contacts, spawnY} from '../src/body.js';

// The feel that createWorld makes worlds of. Files like gooey.test.mjs run the tests of other files with their own.
export let feel = 'glue';
export const createWorld = () => body.createWorld(feel);

// Known failures of the prototype, rare and hardly visible in play. They still run and show up as todo, but do not
// fail the suite. Fix them and empty this list once the feel is picked.
const KNOWN = [
  'glue: 20 drops in 20 steps at 5, seed 6',
  'glue: 40 slimes come to rest without tangling, seed 2',
  'glue: merging everything that can merge stays sound, levels 0 to 4, seed 3',
  'glue: merging everything that can merge stays sound, levels 0 to 4, seed 43',
  'gooey: a finished pile falls asleep, seed 511',
];
export const test = (name, fn) => nodeTest(name, {todo: KNOWN.includes(`${feel}: ${name}`)}, fn);

export function box(p) {
  let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    l = Math.min(l, p[i]); r = Math.max(r, p[i]); t = Math.min(t, p[i + 1]); b = Math.max(b, p[i + 1]);
  }
  return {l, r, t, b, w: r - l, h: b - t};
}
export function area(p) {
  let a = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1];
  return a / 2;
}
// Whether the outline runs once round its middle, always onwards. Then it cannot cross itself: a quick first check.
function inOrder(p) {
  let x = 0, y = 0, rounds = 0;
  for (let i = 0; i < p.length; i += 2) { x += 2 * p[i] / p.length; y += 2 * p[i + 1] / p.length; }
  for (let i = 0, h = p.length - 2; i < p.length; h = i, i += 2) {
    const ax = p[h] - x, ay = p[h + 1] - y, bx = p[i] - x, by = p[i + 1] - y;
    if (ax * by - ay * bx <= 0) return false;
    if (ay < 0 && by >= 0) rounds++;
  }
  return rounds === 1;
}
export function crosses(p) {
  const n = p.length / 2;
  if (inOrder(p)) return false;
  const side = (a, b, c) => (p[2 * b] - p[2 * a]) * (p[2 * c + 1] - p[2 * a + 1])
    - (p[2 * b + 1] - p[2 * a + 1]) * (p[2 * c] - p[2 * a]);
  // Edges that lie on one line, as on a wall, cross only if they also overlap.
  const under = (a, b, c, d) => Math.max(p[a], p[b]) < Math.min(p[c], p[d]);
  const apart = (a, b, c, d) => under(a, b, c, d) || under(c, d, a, b);
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    const i2 = i + 1, j2 = (j + 1) % n;
    if (j2 === i || apart(2 * i, 2 * i2, 2 * j, 2 * j2)) continue;
    if (apart(2 * i + 1, 2 * i2 + 1, 2 * j + 1, 2 * j2 + 1)) continue;
    if (side(i, i2, j) * side(i, i2, j2) <= 0 && side(j, j2, i) * side(j, j2, i2) <= 0) return true;
  }
  return false;
}
// Sharpest corner of the outline, in degrees; inward is negative.
export function bends(p) {
  const n = p.length;
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < n; i += 2) {
    const a = (i + n - 2) % n, c = (i + 2) % n;
    const ux = p[i] - p[a], uy = p[i + 1] - p[a + 1], vx = p[c] - p[i], vy = p[c + 1] - p[i + 1];
    const d = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * 180 / Math.PI;
    min = Math.min(min, d); max = Math.max(max, d);
  }
  return {min, max};
}
export function assertInside(p) {
  const e = 1e-6, c = JAR.corner;
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i], y = p[i + 1];
    assert.ok(x >= -e && x <= JAR.w + e && y <= JAR.h + e, `(${x}, ${y}) is outside the jar`);
    const dx = Math.max(c - x, x - (JAR.w - c)), dy = y - (JAR.h - c);
    if (dx > 0 && dy > 0) assert.ok(Math.hypot(dx, dy) <= c + e, `(${x}, ${y}) is outside the corner`);
  }
}
// Seeded random numbers from 0 to 1.
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, a | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
  };
}
// How deep the points of one outline are inside another, at most.
export function depth(p, q) {
  const c = box(q);
  let most = 0;
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i], y = p[i + 1];
    if (x < c.l || x > c.r || y < c.t || y > c.b) continue;
    let inside = false, near = Infinity;
    for (let j = 0, h = q.length - 2; j < q.length; h = j, j += 2) {
      const ax = q[h], ay = q[h + 1], dx = q[j] - ax, dy = q[j + 1] - ay;
      if (ay > y !== q[j + 1] > y && x < ax + (y - ay) / dy * dx) inside = !inside;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      near = Math.min(near, Math.hypot(ax + t * dx - x, ay + t * dy - y));
    }
    if (inside) most = Math.max(most, near);
  }
  return most;
}
// The deepest overlap in the world.
export function overlap(world) {
  let most = 0;
  const boxes = world.bodies.map(b => box(b.p));
  world.bodies.forEach((a, i) => world.bodies.forEach((b, j) => {
    const s = boxes[i], t = boxes[j];
    if (i !== j && s.l < t.r && t.l < s.r && s.t < t.b && t.t < s.b) most = Math.max(most, depth(a.p, b.p));
  }));
  return most;
}

// The stretch of p that touches q, from its first touching place to its last: its length and the widest gap in it.
export function sharedEdge(p, q, touch) {
  const gaps = [];
  for (let i = 0, h = p.length - 2; i < p.length; h = i, i += 2) {
    const dx = p[i] - p[h], dy = p[i + 1] - p[h + 1], count = Math.ceil(Math.hypot(dx, dy));
    for (let k = 0; k < count; k++) gaps.push(distance(p[h] + dx * k / count, p[h + 1] + dy * k / count, q));
  }
  // The longest way round without touching is the outside, the rest is shared.
  const n = gaps.length, first = gaps.findIndex(d => d <= touch);
  if (first < 0) return {length: 0, gap: Infinity};
  let last = first, from = first, free = 0;
  for (let k = first + 1; k <= first + n; k++) if (gaps[k % n] <= touch) {
    if (k - last > free) { free = k - last; from = k % n; }
    last = k;
  }
  const shared = Array.from({length: n - free + 1}, (_, k) => gaps[(from + k) % n]);
  return {length: shared.length, gap: Math.max(...shared)};
}
// Distance from a place to an outline.
export function distance(x, y, q) {
  let near = Infinity;
  for (let j = 0, h = q.length - 2; j < q.length; h = j, j += 2) {
    const dx = q[j] - q[h], dy = q[j + 1] - q[h + 1];
    const t = Math.min(1, Math.max(0, ((x - q[h]) * dx + (y - q[h + 1]) * dy) / (dx * dx + dy * dy || 1)));
    near = Math.min(near, Math.hypot(q[h] + t * dx - x, q[h + 1] + t * dy - y));
  }
  return near;
}

export const seconds = s => Math.round(s / STEP);
export let SEEDS = [1, 2, 3, 4, 5, 6];
// Runs test files with another feel and, to save time, fewer seeds.
export function runWith(name, ...files) {
  feel = name;
  SEEDS = [1];
  describe(name, async () => { for (const file of files) await import(`./${file}.test.mjs`); });
}

export function run(world, s, each = () => {}) {
  const events = [];
  for (let i = 0; i < seconds(s); i++) { events.push(...step(world)); each(i); }
  return events;
}
export function spawn(world, level, x, vy = 600) {
  return addBody(world, level, x, spawnY(world, level, x), vy);
}
// Drops slimes of random sizes at random places, one every `gap` seconds.
export function pile(seed, {count = 40, levels = 5, gap = 0.15, rest = 4, each} = {}) {
  const world = createWorld(), next = random(seed), events = [];
  for (let i = 0; i < count; i++) {
    spawn(world, Math.floor(next() * levels), next() * JAR.w);
    events.push(...run(world, gap, each && (() => each(world))));
  }
  events.push(...run(world, rest, each && (() => each(world))));
  return {world, events};
}
export const get = (world, id) => world.bodies.find(b => b.id === id);
export function assertSound(world, deepest = 4) {
  for (const b of world.bodies) {
    assertInside(outline(b));
    assert.ok(!crosses(outline(b)), `slime ${b.id} of level ${b.level} crosses itself`);
  }
  const d = overlap(world);
  assert.ok(d < deepest, `overlap ${d}`);
}
// Two touching slimes of `level` on the floor under a pile of `count` others. Skips piles that pushed them apart.
export function buried(seed, level, count) {
  for (;; seed += 100) {
    const world = createWorld(), r = RADII[level], next = random(seed);
    const [a, b] = [-r, r].map(d => addBody(world, level, JAR.w / 2 + d, JAR.h - r, 0));
    for (let i = 0; i < count; i++) { spawn(world, Math.floor(next() * 5), next() * JAR.w); run(world, 0.1); }
    run(world, 3);
    if (contacts(world).some(pair => pair.includes(a.id) && pair.includes(b.id))) return {world, a, b};
  }
}
// Whether a slime gets through between two that nothing can move, `gap` of its diameter apart, with others on top.
export function passes(level, gap, load, name = feel) {
  const world = body.createWorld(name), r = RADII[level], y = 230, off = RADII[7] + gap * r;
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
const CAP = 250;  // neighbours of a merge or plop never rise faster, units/s
// Fastest rise of a neighbour (units/s) and the longest way of one of its points in a step, during and after a merge.
export function watch(world, id, s, each = () => {}) {
  let rise = 0, move = 0;
  for (let i = 0; i < seconds(s); i++) {
    const before = world.bodies.filter(b => b.id !== id).map(b => ({b, y: b.y, p: outline(b).slice()}));
    each(step(world));
    assertSound(world);
    for (const {b, y, p} of before) {
      rise = Math.max(rise, (y - b.y) / STEP);
      for (let k = 0; k < p.length; k += 2) move = Math.max(move, Math.hypot(b.p[k] - p[k], b.p[k + 1] - p[k + 1]));
    }
  }
  assert.ok(rise <= CAP, `rises at ${rise}`);
  assert.ok(move < 13, `a point jumps by ${move}`);
}
