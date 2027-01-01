// The rules, on small worlds. The clock tests hold slimes in place, whatever the physics does.
import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, RADII, STEP, addBody, spawnY, top} from '../src/body.js';
import {levelOf, createGame, current, upcoming, drop, tick, danger, saveGame, LOSE} from '../src/core.js';
import {stepsDue} from '../src/loop.js';
import {get, seconds} from './shape.mjs';

const LIMIT = JAR.line - 3;

test('drops depend only on seed and number and come out as often as they should', () => {
  const counts = [0, 0, 0, 0, 0];
  for (let n = 0; n < 10000; n++) counts[levelOf(7, n)]++;
  [30, 25, 20, 15, 10].forEach((w, level) => assert.ok(Math.abs(counts[level] / 100 - w) < 1.5, `${counts}`));
  const game = createGame(7, true);
  for (let n = 0; n < 5; n++) {
    assert.deepEqual([current(game), upcoming(game)], [levelOf(7, n), levelOf(7, n + 1)]);
    assert.equal(drop(game, 40 * n).level, levelOf(7, n));
  }
});

test('every merge gives its points, the big plop 100', () => {
  for (const [level, points] of [[0, 3], [1, 6], [8, 55], [9, 100]]) {
    const game = createGame(1, true), r = RADII[level];
    for (const side of [-1, 1]) addBody(game.world, level, JAR.w / 2 + side * r, JAR.h - r, 0);
    const events = [];
    for (let i = 0; i < seconds(1); i++) events.push(...tick(game));
    assert.equal(game.score, points, `level ${level}`);
    assert.equal(events.reduce((sum, e) => sum + (e.points ?? 0), 0), points);
    assert.equal(game.world.bodies.length, level < 9 ? 1 : 0);
  }
});

test('same seed and drops give the same round, whatever the frame rate', () => {
  const [a, b] = [1000 / 60, 1000 / 30].map(frame => {
    const game = createGame(3, true), clock = {};
    for (let now = 0; game.time < seconds(6); now += frame) {
      for (let due = stepsDue(clock, now); due > 0 && game.time < seconds(6); due--) {
        if (game.time % 40 === 0) drop(game, game.time * 7 % JAR.w);
        tick(game);
      }
    }
    return game;
  });
  assert.ok(a.score > 0);
  assert.ok(JSON.stringify(saveGame(a)) === JSON.stringify(saveGame(b)), 'same slimes');
});

// Puts a slime with its top at y and at rest, as if it had landed.
function put(game, b, y, x = b.x) {
  const dx = x - b.x, dy = y - top(b);
  for (let i = 0; i < b.p.length; i += 2) { b.p[i] += dx; b.p[i + 1] += dy; }
  b.x += dx; b.y += dy;
  b.v.fill(0);
  Object.assign(b, {vx: 0, vy: 0, landed: true});
  game.world.quiet = 0;
}
// Holds it there for some seconds and returns the types of what happened.
function hold(game, b, y, s) {
  const types = [];
  for (let i = 0; i < seconds(s); i++) { put(game, b, y); types.push(...tick(game).map(e => e.type)); }
  return types;
}
const one = (level = 3, x = 60) => {
  const game = createGame(1, true);
  return {game, b: addBody(game.world, level, x, 100, 0)};
};

test('too long above the line loses the round, and then nothing moves any more', () => {
  const {game, b} = one();
  assert.ok(!hold(game, b, LIMIT - 1, LOSE - STEP).includes('over'));
  assert.ok(danger(game).share > 0.99);
  assert.deepEqual(danger(game).ids, [b.id]);
  assert.deepEqual(hold(game, b, LIMIT - 1, STEP), ['over']);
  const before = JSON.stringify(saveGame(game));
  assert.deepEqual(tick(game), []);
  assert.equal(drop(game, 50), null);
  assert.equal(JSON.stringify(saveGame(game)), before);
});

test('a falling slime and one just over the line do not count', () => {
  const {game, b} = one();
  hold(game, b, LIMIT + 0.5, LOSE + 1);
  assert.equal(danger(game).share, 0);
  for (let i = 0; i < seconds(LOSE + 1); i++) { put(game, b, -50); b.landed = false; tick(game); }
  assert.equal(danger(game).share, 0);
  assert.equal(game.over, false);
});

test('only half a second below the line resets the clock', () => {
  for (const [dip, over] of [[0.4, true], [0.6, false]]) {
    const {game, b} = one();
    hold(game, b, LIMIT - 1, LOSE - 0.5);
    hold(game, b, LIMIT + 5, dip);
    hold(game, b, LIMIT - 1, 0.6);
    assert.equal(game.over, over, `after ${dip} s below`);
  }
});

test('a merge at the last moment pauses the clock, which goes on if the new slime is still too high', () => {
  for (const [y, over] of [[LIMIT - 1, true], [LIMIT + 20, false]]) {
    // The younger one is the slime above the line, so its clock has to move to the other.
    const {game, b: low} = one(3, 60), high = addBody(game.world, 3, 200, 100, 0);
    for (let i = 0; i < seconds(LOSE) - 1; i++) { put(game, low, 200); put(game, high, LIMIT - 1); tick(game); }
    put(game, low, LIMIT - 1, high.x - 2 * RADII[3]); put(game, high, LIMIT - 1);
    assert.deepEqual(tick(game).map(e => e.type), ['merge']);
    const joined = get(game.world, low.id), {share} = danger(game);
    assert.ok(share > 0.99);
    while (joined.merge) {
      assert.equal(danger(game).share, share);
      put(game, joined, y);
      tick(game);
    }
    hold(game, joined, y, 0.6);
    assert.equal(game.over, over);
    assert.equal(danger(game).share > 0, over);
  }
});

test('a big plop that has not popped yet still gives its points when the round ends', () => {
  const {game, b} = one();
  hold(game, b, LIMIT - 1, LOSE - 0.1);
  for (const side of [-1, 1]) addBody(game.world, 9, JAR.w / 2 + side * 60, JAR.h - RADII[9], 0);
  assert.deepEqual(hold(game, b, LIMIT - 1, 0.1).filter(type => type !== 'land'), ['merge', 'plop', 'over']);
  assert.equal(game.score, 100);
});

test('a slime that falls on one of its kind merges, sticky or not', () => {
  // Some hits push the two apart again within the step.
  for (const sticky of [true, false]) for (const level of [0, 1, 2, 3]) for (const off of [-0.7, -0.3, 0, 0.1, 0.6]) {
    const game = createGame(1, sticky), {world} = game, r = RADII[level];
    addBody(world, level, JAR.w / 2, JAR.h - r, 0);
    for (let i = 0; i < 100; i++) tick(game);
    const x = JAR.w / 2 + off * r;
    addBody(world, level, x, spawnY(world, level, x), 600);
    let merged = false;
    for (let i = 0; i < 120 && !merged; i++) merged = tick(game).some(e => e.type === 'merge');
    assert.ok(merged, `sticky ${sticky}, level ${level}, ${off} off the middle`);
  }
});
