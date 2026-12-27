import test from 'node:test';
import assert from 'node:assert/strict';
import {ellipse, reach, createInside, sway, createPainter} from '../src/draw.js';
import {JAR, RADII, createWorld, addBody} from '../src/body.js';
import {run} from './shape.mjs';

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
