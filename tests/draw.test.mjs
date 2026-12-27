import test from 'node:test';
import assert from 'node:assert/strict';
import {GOOS, ellipse, reach, holds, createInside, sway, notch, createPainter} from '../src/draw.js';
import {JAR, RADII, createWorld, addBody, step, outline, contacts, startMerge, spawnY} from '../src/body.js';
import {random, run} from './shape.mjs';

// An ellipse with the half axes a and b, turned.
const ring = (a, b, turn = 0, x = 0, y = 0, n = 200) => Array.from({length: n}, (_, i) => {
  const t = 2 * Math.PI * i / n, u = a * Math.cos(t), v = b * Math.sin(t), c = Math.cos(turn), s = Math.sin(turn);
  return [x + c * u - s * v, y + s * u + c * v];
}).flat();
const near = (got, want, by = 0.05) => {
  got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < by, `${got} is not ${want}`));
};

test('the ellipse of an outline has its size, its proportions and its lean', () => {
  near(ellipse(ring(20, 20, 0, 50, 90), 50, 90), [20, 0, 20]);
  near(ellipse(ring(30, 10, 0, 50, 90), 50, 90), [30, 0, 10]);
  near(ellipse(ring(30, 10, Math.PI / 4), 0, 0), [20, 10, 20]);
});

test('unevenly spread points do not change the ellipse', () => {
  const p = ring(30, 10);
  near(ellipse([...p.slice(0, 200), ...p.slice(200).filter((_, i) => i % 8 < 2)], 0, 0), [30, 0, 10], 0.2);
});

test('reach finds the skin, or stops at the limit', () => {
  const p = [-10, -5, 10, -5, 10, 5, -10, 5];
  assert.equal(reach(p, 0, 0, 1, 0), 10);
  assert.equal(reach(p, 0, 0, 0, -1), 5);
  assert.equal(reach(p, 4, 0, -1, 0), 14);
  assert.equal(reach(p, 0, 0, 1, 0, 7), 7);
});

test('after a landing the inside goes on falling, swings back and comes to rest', () => {
  const round = [20, 0, 20], flat = [26, 0, 15], s = createInside(3, 0, 900, round);
  sway(s, flat, 0, 0, 2);
  assert.ok(s.at[1] > 5);
  assert.ok(s.at[2] < 22);  // still nearly round
  let highest = 0;
  for (let i = 0; i < 60; i++) { sway(s, flat, 0, 0, 2); highest = Math.min(highest, s.at[1]); }
  assert.ok(highest < -1);
  for (let i = 0; i < 180; i++) sway(s, flat, 0, 0, 2);
  assert.ok(s.still);
  near(s.at, [0, 0, ...flat], 0.1);
});

test('a steady speed leaves the inside in its place', () => {
  const s = createInside(3, 100, 300, [20, 0, 20]);
  sway(s, [20, 0, 20], 100, 300, 50);
  assert.ok(s.still);
  assert.deepEqual(s.at, [0, 0, 20, 0, 20]);
});

test('bridges between slimes at rest do not ask to be painted again', () => {
  // Stands in for the canvas: every call returns something with a method addColorStop.
  const g = new Proxy({}, {get: (o, name) => o[name] ?? (() => ({addColorStop() {}}))});
  const painter = createPainter({getContext: () => g}), world = createWorld('gooey');
  for (const [level, x] of [[4, 60], [2, 115], [5, 180]]) addBody(world, level, x, JAR.h - RADII[level], 0);
  painter.fit(375, 500, 2);
  const paint = steps => painter.paint({world, hand: {level: 0, x: 100}, droplets: []}, steps);
  run(world, 5);
  assert.equal(paint(1), true);  // they still grow
  for (let i = 0; i < 600; i++) paint(2);
  assert.equal(paint(2), false);
  assert.equal(paint(0), false);
});

test('the goo in a notch ends where the skins are as far apart as asked, evenly on both sides', () => {
  // Two circles that touch at 0, 0; point 0 of the left one and point 100 of the right one are there.
  const p = ring(30, 30, 0, -30), q = ring(30, 30, 0, 30);
  const [one, two] = [1, -1].map(way => notch(p, 0, q, 200, way, 8, 99));
  for (const {a, b, open} of [one, two]) {
    near([open], [8], 0.01);
    near([Math.hypot(a.at(-2) - b.at(-2), a.at(-1) - b.at(-1))], [8], 0.01);
  }
  near(one.a.slice(-2), [two.a.at(-2), -two.a.at(-1)], 0.01);
  // It follows the skin no further than `most` from where they part.
  assert.ok(Math.abs(notch(p, 0, q, 200, 1, 99, 10).a.at(-1)) < 25);
});

/* ---------- the goo in the picture ---------- */
// A painter whose canvas writes down what is called on it. `goo` counts the edges of goo, the only Bézier curves.
function recorder(look) {
  let calls = [];
  const state = {};
  const g = new Proxy({}, {
    get: (_, name) => state[name] ?? ((...args) => {
      calls.push({name, args, fill: state.fillStyle});
      return {addColorStop() {}};
    }),
    set: (_, name, value) => { state[name] = value; return true; }});
  const painter = createPainter({getContext: () => g});
  painter.fit(375, 500, 2);
  return {join: painter.join, paint(world, steps = 1) {
    calls = [];
    const moving = painter.paint({world, hand: {level: 0, x: 100}, droplets: [], look}, steps);
    const count = name => calls.filter(c => c.name === name).length;
    return {calls, moving, goo: count('bezierCurveTo'), fills: count('fill')};
  }};
}
const lie = (world, level, x) => addBody(world, level, x, JAR.h - RADII[level], 0);
const bubbles = ({name, fill}) => name === 'fill' && fill === 'rgba(255,255,255,.4)';
// The outlines of the wet lines of melt, each with its two sides one after the other: behind the first slime nothing
// else is made of straight pieces.
function lines(calls) {
  const out = [];
  let line = [];
  for (const {name, args} of calls.slice(calls.findIndex(bubbles))) {
    if (name === 'moveTo') line = [args];
    else if (name === 'lineTo') { if (line.push(args) === 2) out.push(line); }
    else line = [];
  }
  return out;
}
// Paints the world until all goo is there.
function grown(look, world) {
  const r = recorder(look);
  for (let i = 0; i < 20; i++) r.paint(world);
  assert.ok(r.paint(world).goo > 0, 'there is goo');
  return r;
}
// The picture holds no more than one of a world without any goo.
function assertNone(r, look, world) {
  const {goo, fills} = r.paint(world);
  assert.equal(goo, 0);
  const plain = recorder(look);
  plain.paint({...world, ties: []});
  assert.equal(fills, plain.paint({...world, ties: []}).fills);
}

for (const look of GOOS) {
  test(`${look}: goo goes at once with a slime that is removed, and with the round`, () => {
    const world = createWorld('glue');
    lie(world, 4, 60); lie(world, 5, 137);
    run(world, 1);
    const r = grown(look, world), next = createWorld('glue');
    lie(next, 4, 60); lie(next, 5, 200);  // the same ids, but apart
    assertNone(r, look, next);
    const again = grown(look, world);
    world.bodies.pop();
    assertNone(again, look, world);
  });

  test(`${look}: no goo at merging slimes, nor after a merge or a plop`, () => {
    for (const level of [3, 9]) {
      const world = createWorld('glue'), r = recorder(look);
      if (level === 9) { addBody(world, 9, 90, JAR.h - 90, 0); addBody(world, 9, 206, JAR.h - 260, 0); }
      else { lie(world, 3, 100); lie(world, 3, 158); }
      for (let i = 0; i < 600 && !contacts(world).length; i++) { step(world); r.paint(world); }
      for (let i = 0; i < 20; i++) { step(world); r.paint(world); }
      assert.ok(r.paint(world).goo > 0);
      const [a, b] = world.bodies;
      assert.ok(startMerge(world, a.id, b.id, level === 9 ? null : level + 1));
      r.join(a.id, b.id);
      for (let i = 0; i < 300; i++) { assert.equal(r.paint(world).goo, 0); step(world); }
      assertNone(r, look, world);
    }
  });

  test(`${look}: goo lies behind all slimes, and none between two with a third between them`, () => {
    const world = createWorld('glue'), a = lie(world, 5, 80), b = lie(world, 5, 190);
    // As the physics reports two slimes whose skins are 24 apart.
    const at = (o, side) => outline(o).reduce((best, v, k, p) => k % 2 || side * v <= side * p[best] ? best : k, 0);
    world.ties.push({a, b, i: at(a, 1), j: at(b, -1), apart: 0.1, strength: 0.9});
    const {calls} = grown(look, world).paint(world);
    assert.ok(calls.findLastIndex(c => c.name === 'bezierCurveTo') < calls.findIndex(bubbles));
    addBody(world, 0, 135, a.y, 0);
    assertNone(recorder(look), look, world);
  });

  test(`${look}: it does not matter which of two slimes the physics names first`, () => {
    const world = createWorld('glue');
    lie(world, 4, 60); lie(world, 5, 137);
    run(world, 3);
    const r = grown(look, world), {goo} = r.paint(world);
    for (let i = 0; i < 600; i++) r.paint(world);
    for (const t of world.ties) [t.a, t.b, t.i, t.j] = [t.b, t.a, t.j, t.i];
    const after = r.paint(world);
    assert.equal(after.goo, goo);
    assert.equal(after.moving, false);
  });
}

test('melt: the wet line stays on the skins, also in a full jar', () => {
  const world = createWorld('glue'), next = random(5), r = recorder('melt');
  let seen = 0;
  for (let i = 0; i < 30; i++) {
    const level = Math.floor(6 * next() ** 2), x = next() * JAR.w;
    addBody(world, level, x, spawnY(world, level, x), 600);
    for (let k = 0; k < 20; k++) { step(world); r.paint(world); }
    const {calls} = r.paint(world);
    for (const line of lines(calls)) for (let k = 0; k < line.length / 2; k++) {
      const [x, y] = line[k], [u, v] = line.at(-1 - k);
      if (Math.hypot(x - u, y - v) < 0.2) continue;  // no width here
      seen++;
      for (const b of world.bodies) {
        const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy) || 1;
        assert.ok(reach(outline(b), b.x, b.y, dx / d, dy / d) - d < 6, `${x}, ${y} is inside slime ${b.id}`);
      }
    }
  }
  assert.ok(seen > 1000);
});

/* ---------- moulded slimes ---------- */
// Gives a slime the shape of an ellipse with the half axes a and b round x, y.
function press(o, x, y, a, b) {
  const p = outline(o);
  for (let i = 0; i < p.length; i += 2) {
    p[i] = x + (p[i] - o.x) * a / o.r; p[i + 1] = y + (p[i + 1] - o.y) * b / o.r;
  }
  o.x = x; o.y = y;
}
// Two tall slimes side by side with flat sides, `gap` apart.
function tall(gap) {
  const world = createWorld('glue'), [a, b] = [100, 150 + gap].map(x => {
    const o = addBody(world, 4, x, 200, 0), p = outline(o);
    press(o, x, 200, 40, 50);
    for (let i = 0; i < p.length; i += 2) p[i] = Math.max(x - 25, Math.min(x + 25, p[i]));
    return o;
  });
  const middle = (o, side) => {
    let best = Infinity, i = 0;
    outline(o).forEach((v, k, p) => {
      const far = Math.abs(p[k + 1] - o.y);
      if (k % 2 === 0 && side * (v - o.x) > 24 && far < best) { best = far; i = k; }
    });
    return i;
  };
  world.ties.push({a, b, i: middle(a, 1), j: middle(b, -1), apart: gap > 2 ? 0.01 : 0, strength: 1});
  return world;
}
const size = line => {  // how much a wet line covers
  let sum = 0;
  line.forEach(([x, y], i) => { const [u, v] = line.at(i - 1); sum += u * y - x * v; });
  return Math.abs(sum) / 2;
};

test('goo changes little with the gap between flat neighbours, and so does their wet line', () => {
  let last, most = 0;
  for (let gap = 0.5; gap < 7; gap += 0.1) {
    const world = tall(gap), {calls: all} = grown('melt', world).paint(world);
    // The ends of both edges: a curve ends where its last two numbers are, and starts where the pen was put before.
    const ends = all.flatMap(({name, args}, i) => name === 'bezierCurveTo' && all[i - 1].name === 'moveTo'
      ? [all[i - 1].args, args.slice(-2)] : []).slice(-4).flat();
    const now = {ends, line: lines(all).reduce((sum, line) => sum + size(line), 0)};
    assert.equal(ends.length, 8);
    if (last) {
      ends.forEach((v, i) => assert.ok(Math.abs(v - last.ends[i]) < 5, `${last.ends} leap to ${ends} at ${gap}`));
      assert.ok(Math.abs(now.line - last.line) < 0.15 * most + 1, `${last.line} leaps to ${now.line} at ${gap}`);
    }
    most = Math.max(most, now.line);
    last = now;
  }
  assert.ok(most > 20, 'there is a line');
  assert.equal(last.line, 0);
});

for (const look of GOOS) test(`${look}: no goo across a slime that is pressed very flat`, () => {
  const world = createWorld('glue'), a = addBody(world, 4, 60, 100, 0), b = addBody(world, 4, 60, 185, 0);
  const at = (o, y) => outline(o).reduce((best, v, k, p) => k % 2 && y * v > y * p[best + 1] ? k - 1 : best, 0);
  world.ties.push({a, b, i: at(a, 1), j: at(b, -1), apart: 0.1, strength: 0.9});
  grown(look, world);
  const flat = addBody(world, 4, 200, 100, 0);
  press(flat, 145, 142.5, 2.6 * flat.r, flat.r / 6);  // its end lies between the two
  assert.ok(holds(outline(flat), 60, 142.5));
  assertNone(recorder(look), look, world);
});

test('a skin that runs past the tip of another counts as outside of it', () => {
  // The first skin comes along above a wedge with its tip at 0, 20 and goes on past the tip.
  const wedge = [40, 10, 40, 30, 0, 20], other = [];
  for (let x = 5; x >= -60; x -= 5) other.push(x, 14);
  for (let x = -60; x <= 5; x += 5) other.push(x, -40);
  const {a} = notch(other, 0, wedge, 4, 1, 8, 99);
  assert.ok(a.at(-2) < 0 && a.at(-2) > -8, `${a}`);
});
