import test from 'node:test';
import assert from 'node:assert/strict';
import {ellipse, reach, holds, createInside, sway, notch, createPainter} from '../src/draw.js';
import {layout} from '../src/scene.js';
import {THEMES, themeOf} from '../src/themes.js';
import {JAR, RADII, createWorld, addBody, step, outline, contacts, setSticky, startMerge} from '../src/body.js';
import {run} from './shape.mjs';

// An ellipse with the half axes a and b, turned.
const ring = (a, b, turn = 0, x = 0, y = 0, n = 200) => Array.from({length: n}, (_, i) => {
  const t = 2 * Math.PI * i / n, u = a * Math.cos(t), v = b * Math.sin(t), c = Math.cos(turn), s = Math.sin(turn);
  return [x + c * u - s * v, y + s * u + c * v];
}).flat();
const near = (got, want, by = 0.05) => {
  got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < by, `${got} is not ${want}`));
};

// What a picture needs besides slimes: nothing falls, floats or is above the line.
const REST = {hand: {level: 0, x: 100}, droplets: [], floats: [], danger: {share: 0, ids: []}, time: 0};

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
  const round = [20, 0, 20], flat = [26, 0, 15], s = createInside(null, 0, 900, round);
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
  const s = createInside(null, 100, 300, [20, 0, 20]);
  sway(s, [20, 0, 20], 100, 300, 50);
  assert.ok(s.still);
  assert.deepEqual(s.at, [0, 0, 20, 0, 20]);
});

test('bridges between slimes at rest do not ask to be painted again', () => {
  // Stands in for the canvas: every call returns something with a method addColorStop.
  const g = new Proxy({}, {get: (o, name) => o[name] ?? (() => ({addColorStop() {}}))});
  const painter = createPainter({getContext: () => g}), world = createWorld();
  painter.setTheme(themeOf('jelly'));
  for (const [level, x] of [[4, 60], [2, 115], [5, 180]]) addBody(world, level, x, JAR.h - RADII[level], 0);
  painter.fit(375, 548, 2, layout(375, 548, {top: 0, bottom: 0}));
  const paint = steps => painter.paint({world, ...REST}, steps);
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
  for (const {a, b} of [one, two]) near([Math.hypot(a.at(-2) - b.at(-2), a.at(-1) - b.at(-1))], [8], 0.01);
  near(one.a.slice(-2), [two.a.at(-2), -two.a.at(-1)], 0.01);
  // It follows the skin no further than `most` from where they part.
  assert.ok(Math.abs(notch(p, 0, q, 200, 1, 99, 10).a.at(-1)) < 25);
});

/* ---------- the goo in the picture ---------- */
// A painter whose canvas writes down what is called on it. `goo` counts the edges of goo, the only Bézier curves.
function recorder(theme = 'jelly') {
  let calls = [];
  const state = {};
  const g = new Proxy({}, {
    get: (_, name) => state[name] ?? ((...args) => {
      calls.push({name, args, fill: state.fillStyle, stroke: state.strokeStyle});
      const stops = [];  // of a gradient
      return {stops, addColorStop: (_, colour) => stops.push(colour)};
    }),
    set: (_, name, value) => { state[name] = value; return true; }});
  const painter = createPainter({getContext: () => g});
  painter.setTheme(themeOf(theme));
  painter.fit(375, 548, 2, layout(375, 548, {top: 0, bottom: 0}));
  return {join: painter.join, setTheme: id => painter.setTheme(themeOf(id)), paint(world, steps = 1, more = {}) {
    calls = [];
    const moving = painter.paint({world, ...REST, ...more}, steps);
    const count = name => calls.filter(c => c.name === name).length;
    return {calls, moving, goo: count('bezierCurveTo'), fills: count('fill')};
  }};
}
const lie = (world, level, x) => addBody(world, level, x, JAR.h - RADII[level], 0);
const bubbles = ({name, fill}) => name === 'fill' && fill === 'rgba(255,255,255,.4)';
// Paints the world until all goo is there.
function grown(world) {
  const r = recorder();
  for (let i = 0; i < 20; i++) r.paint(world);
  assert.ok(r.paint(world).goo > 0, 'there is goo');
  return r;
}
// The picture holds no more than one of a world without any goo.
function assertNone(r, world) {
  const {goo, fills} = r.paint(world);
  assert.equal(goo, 0);
  const plain = recorder();
  plain.paint({...world, ties: []});
  assert.equal(fills, plain.paint({...world, ties: []}).fills);
}

test('goo goes at once with a slime that is removed, and with the round', () => {
  const world = createWorld();
  lie(world, 4, 60); lie(world, 5, 137);
  run(world, 1);
  const r = grown(world), next = createWorld();
  lie(next, 4, 60); lie(next, 5, 200);  // the same ids, but apart
  assertNone(r, next);
  const again = grown(world);
  world.bodies.pop();
  assertNone(again, world);
});

test('no goo in a world that is not sticky, from the next picture on', () => {
  const world = createWorld();
  lie(world, 4, 60); lie(world, 5, 137);
  run(world, 1);
  const r = grown(world);
  setSticky(world, false);
  assertNone(r, world);
  run(world, 1);
  assertNone(r, world);
  setSticky(world, true);
  run(world, 0.1);
  for (let i = 0; i < 20; i++) r.paint(world);
  assert.ok(r.paint(world).goo > 0);
});

test('no goo at merging slimes, nor after a merge or a plop', () => {
  for (const level of [3, 9]) {
    const world = createWorld(), r = recorder();
    if (level === 9) { addBody(world, 9, 90, JAR.h - 90, 0); addBody(world, 9, 206, JAR.h - 260, 0); }
    else { lie(world, 3, 100); lie(world, 3, 158); }
    for (let i = 0; i < 600 && !contacts(world).length; i++) { step(world); r.paint(world); }
    for (let i = 0; i < 20; i++) { step(world); r.paint(world); }
    assert.ok(r.paint(world).goo > 0);
    const [a, b] = world.bodies;
    assert.ok(startMerge(world, a.id, b.id, level === 9 ? null : level + 1));
    r.join(a.id, b.id);
    for (let i = 0; i < 300; i++) { assert.equal(r.paint(world).goo, 0); step(world); }
    assertNone(r, world);
  }
});

test('goo lies behind all slimes, and none between two with a third between them', () => {
  const world = createWorld(), a = lie(world, 5, 80), b = lie(world, 5, 190);
  // As the physics reports two slimes whose skins are 24 apart.
  const at = (o, side) => outline(o).reduce((best, v, k, p) => k % 2 || side * v <= side * p[best] ? best : k, 0);
  world.ties.push({a, b, i: at(a, 1), j: at(b, -1), apart: 0.1, strength: 0.9});
  const {calls} = grown(world).paint(world);
  assert.ok(calls.findLastIndex(c => c.name === 'bezierCurveTo') < calls.findIndex(bubbles));
  addBody(world, 0, 135, a.y, 0);
  assertNone(recorder(), world);
});

test('it does not matter which of two slimes the physics names first', () => {
  const world = createWorld();
  lie(world, 4, 60); lie(world, 5, 137);
  run(world, 3);
  const r = grown(world), {goo} = r.paint(world);
  for (let i = 0; i < 600; i++) r.paint(world);
  for (const t of world.ties) [t.a, t.b, t.i, t.j] = [t.b, t.a, t.j, t.i];
  const after = r.paint(world);
  assert.equal(after.goo, goo);
  assert.equal(after.moving, false);
});

/* ---------- themes ---------- */
// The colours of all that is painted, in order.
const colours = calls => calls.filter(c => /fill|stroke/.test(c.name)).map(({name, fill, stroke}) => {
  const paint = name.startsWith('fill') ? fill : stroke;
  return paint.stops ?? paint;
});

test('a new theme shows at once in everything, also in the middle of a merge or a plop', () => {
  for (const level of [3, 9]) {
    const world = createWorld(), ids = Object.keys(THEMES), always = ids.map(recorder), r = recorder();
    if (level === 9) { addBody(world, 9, 90, JAR.h - 90, 0); addBody(world, 9, 206, JAR.h - 260, 0); }
    else for (const [l, x] of [[3, 40], [3, 98], [5, 180], [1, 240]]) lie(world, l, x);  // the last two stay as they are
    const [a, b] = world.bodies;
    const more = {hand: {level: 2, x: 100, line: true}, droplets: [{x: 50, y: 50, r: 5, level: 9}]};
    // Each picture has to be that of a painter that never had another theme.
    const check = id => {
      const all = always.map(o => colours(o.paint(world, 1, more).calls));
      assert.deepEqual(colours(r.paint(world, 1, more).calls), all[ids.indexOf(id)]);
    };
    for (let i = 0; i < 600 && !contacts(world).some(ids => ids.includes(a.id) && ids.includes(b.id)); i++) {
      step(world); check('jelly');
    }
    assert.ok(startMerge(world, a.id, b.id, level === 9 ? null : level + 1));
    for (const o of [r, ...always]) o.join(a.id, b.id);
    let id = 'jelly';
    for (let i = 0; i < 120; i++) {
      if (i % 12 === 0) r.setTheme(id = ids[(i / 12 + 1) % 4]);
      check(id);
      step(world);
    }
  }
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
  const world = createWorld(), [a, b] = [100, 150 + gap].map(x => {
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

test('goo changes little with the gap between flat neighbours', () => {
  let last;
  for (let gap = 0.5; gap < 7; gap += 0.1) {
    const world = tall(gap), {calls: all} = grown(world).paint(world);
    // The ends of both edges: a curve ends where its last two numbers are, and starts where the pen was put before.
    const ends = all.flatMap(({name, args}, i) => name === 'bezierCurveTo' && all[i - 1].name === 'moveTo'
      ? [all[i - 1].args, args.slice(-2)] : []).slice(-4).flat();
    assert.equal(ends.length, 8);
    if (last) ends.forEach((v, i) => assert.ok(Math.abs(v - last[i]) < 5, `${last} leap to ${ends} at ${gap}`));
    last = ends;
  }
});

test('no goo across a slime that is pressed very flat', () => {
  const world = createWorld(), a = addBody(world, 4, 60, 100, 0), b = addBody(world, 4, 60, 185, 0);
  const at = (o, y) => outline(o).reduce((best, v, k, p) => k % 2 && y * v > y * p[best + 1] ? k - 1 : best, 0);
  world.ties.push({a, b, i: at(a, 1), j: at(b, -1), apart: 0.1, strength: 0.9});
  grown(world);
  const flat = addBody(world, 4, 200, 100, 0);
  press(flat, 145, 142.5, 2.6 * flat.r, flat.r / 6);  // its end lies between the two
  assert.ok(holds(outline(flat), 60, 142.5));
  assertNone(recorder(), world);
});

test('a skin that runs past the tip of another counts as outside of it', () => {
  // The first skin comes along above a wedge with its tip at 0, 20 and goes on past the tip.
  const wedge = [40, 10, 40, 30, 0, 20], other = [];
  for (let x = 5; x >= -60; x -= 5) other.push(x, 14);
  for (let x = -60; x <= 5; x += 5) other.push(x, -40);
  const {a} = notch(other, 0, wedge, 4, 1, 8, 99);
  assert.ok(a.at(-2) < 0 && a.at(-2) > -8, `${a}`);
});
