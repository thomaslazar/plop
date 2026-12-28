import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, JAR, RADII, STEP, addBody, removeBody, step, outline, centre, top} from '../src/body.js';
import {box, area, run, assertSound} from './shape.mjs';

const LEVELS = [0, 4, 9];

// A slime released just above the rim.
function drop(level, x = JAR.w / 2, vy = 0) {
  const world = createWorld();
  return {world, body: addBody(world, level, x, -RADII[level], vy)};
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

for (const level of LEVELS) test(`level ${level} lands with a splash and comes to rest as a dome`, () => {
  const {world, body} = drop(level), r = RADII[level];
  const ratio = () => { const {w, h} = box(outline(body)); return w / h; };
  let squash = 0;
  const events = run(world, 4.5, () => { squash = Math.max(squash, ratio()); });
  assert.ok(body.asleep);
  assert.ok(Math.abs(box(outline(body)).b - JAR.h) < 0.5);
  assert.ok(Math.abs(area(outline(body)) / (Math.PI * r * r) - 1) < 0.05);
  assert.ok(ratio() > 1.03 && squash > ratio() + 0.1, `splashes to ${squash}, rests at ${ratio()}`);
  assert.equal(events.length, 1);
});

for (const level of LEVELS) test(`level ${level} stays inside and untangled everywhere`, () => {
  for (const x of [0, 30, 100]) {
    const {world} = drop(level, x, 600);
    run(world, 2.5, () => assertSound(world));
  }
});

test('the walls go on above the rim', () => {
  const world = createWorld(), body = addBody(world, 3, -500, -300, 0);
  run(world, 0.2, () => assertSound(world));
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
