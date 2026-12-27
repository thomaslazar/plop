import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, RADII, STEP, addBody, removeBody, step, outline, centre, top} from '../src/body.js';
import {box, area, crosses, bends, assertInside, createWorld} from './shape.mjs';

const LEVELS = RADII.map((_, i) => i);
const seconds = s => Math.round(s / STEP);

// A slime released just above the rim.
function drop(level, x = JAR.w / 2, vy = 0) {
  const world = createWorld();
  return {world, body: addBody(world, level, x, -RADII[level], vy)};
}
function run(world, s, each = () => {}) {
  const events = [];
  for (let i = 0; i < seconds(s); i++) { events.push(...step(world)); each(i); }
  return events;
}

test('each radius is under 1.41 times the previous', () => {
  assert.equal(RADII.length, 10);
  for (let i = 1; i < RADII.length; i++) assert.ok(RADII[i] > RADII[i - 1] && RADII[i] < 1.41 * RADII[i - 1]);
});

test('a fall from the rim to the floor takes about half a second', () => {
  const {world} = drop(4);
  let n = 1;
  while (!step(world).length) n++;
  assert.ok(n * STEP > 0.45 && n * STEP < 0.55, `${n * STEP} s`);
});

for (const level of LEVELS) test(`level ${level} lands, squashes, wobbles and comes to rest`, () => {
  const {world, body} = drop(level), r = RADII[level];
  let squash = 0, swings = 0, last = 0, rising = false, still, moved = 0;
  const events = run(world, 4.5, i => {
    const p = outline(body), b = box(p), ratio = b.w / b.h;
    squash = Math.max(squash, ratio);
    // Count swings of the shape that are big enough to see.
    if (rising ? ratio < last - 0.02 : ratio > last + 0.02) { rising = !rising; swings++; last = ratio; }
    else if (rising ? ratio > last : ratio < last) last = ratio;
    if (i === seconds(3.5)) still = p.slice();
    if (i > seconds(3.5)) for (let k = 0; k < p.length; k++) moved = Math.max(moved, Math.abs(p[k] - still[k]));
  });
  const b = box(outline(body));
  assert.ok(squash >= 1.1, `squash ${squash}`);
  assert.ok(swings >= 2, `${swings} swings`);
  assert.ok(Math.abs(b.b - JAR.h) < 0.5, `rests at ${b.b}`);
  assert.ok(Math.abs(area(outline(body)) / (Math.PI * r * r) - 1) < 0.05);
  assert.ok(b.w / b.h > 1.03 && b.w / b.h < 1.6, `rest shape ${b.w / b.h}`);
  assert.ok(moved < 0.05, `moved ${moved} after settling`);
  assert.equal(events.length, 1);
});

for (const level of LEVELS) test(`level ${level} stays inside, smooth and untangled everywhere`, () => {
  for (const x of [0, 30, 60, 100, JAR.w / 2, JAR.w]) for (const vy of [0, 600]) {
    const {world, body} = drop(level, x, vy);
    run(world, 2.5, () => {
      const p = outline(body), {min, max} = bends(p);
      assertInside(p);
      assert.ok(!crosses(p), 'outline crosses itself');
      assert.ok(min > -37 && max < 105, `bend ${min} to ${max} at x ${x}`);
    });
  }
});

test('the walls go on above the rim', () => {
  const world = createWorld(), body = addBody(world, 3, -500, -300, 0);
  run(world, 0.2, () => assertInside(outline(body)));
  assert.ok(top(body) < 0);
});

test('the same calls give the same result', () => {
  const play = () => {
    const {world, body} = drop(6, 41.7, 130);
    const events = run(world, 1.5);
    return {events, p: [...outline(body)], c: centre(body)};
  };
  assert.deepStrictEqual(play(), play());
});

test('landing is reported once, on the floor only', () => {
  const {world, body} = drop(2, 0);
  // Sliding along the wall is not landing.
  assert.deepEqual(run(world, 0.3), []);
  const [event, ...more] = run(world, 3);
  assert.deepEqual(more, []);
  const {type, id, level, x, y, speed} = event;
  assert.deepEqual({type, id, level}, {type: 'land', id: body.id, level: 2});
  assert.ok(x > 0 && x < JAR.w && y > JAR.h - 60 && y < JAR.h);
  // The corner has already slowed it.
  assert.ok(speed > 500 && speed < 1500, `speed ${speed}`);
});

test('a harder landing reports more speed', () => {
  const speed = vy => run(drop(4, 148, vy).world, 1)[0].speed;
  assert.ok(speed(0) > 1300 && speed(0) < 1600, `speed ${speed(0)}`);
  assert.ok(speed(600) > speed(0) + 50);
});

test('bodies are added and removed by id', () => {
  const world = createWorld(), a = addBody(world, 0, 50, 0, 0), b = addBody(world, 1, 200, 0, 0);
  assert.notEqual(a.id, b.id);
  removeBody(world, a.id);
  // Removing it again changes nothing.
  removeBody(world, a.id);
  const y = centre(b).y;
  step(world);
  assert.ok(centre(b).y > y);
  assert.deepEqual(world.bodies, [b]);
});
