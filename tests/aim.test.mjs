import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, RADII} from '../src/body.js';
import {aim} from '../src/aim.js';

// Feeds rows of [type, x, y, finger] to a fresh state and returns the last answer and the number of drops.
function play(rows, level = 0) {
  const state = {level, x: 100};
  let last, drops = 0;
  for (const [type, x, y, id = 1] of rows) {
    last = aim(state, {type, id, x, y});
    if (last.drop) drops++;
  }
  return {...last, drops};
}

test('a tap drops at its spot', () => {
  assert.deepEqual(play([['down', 200, 150], ['up', 200, 150]]), {x: 200, line: false, drop: true, drops: 1});
});

test('holding shows the line and sliding moves it', () => {
  assert.deepEqual(play([['down', 200, 150]]), {x: 200, line: true, drop: false, drops: 0});
  assert.deepEqual(play([['down', 200, 150], ['move', 80, 90]]), {x: 80, line: true, drop: false, drops: 0});
});

test('hold and slide drops at the last spot', () => {
  const {x, drops} = play([['down', 200, 150], ['move', 80, 90], ['move', 120, 300], ['up', 122, 301]]);
  assert.deepEqual({x, drops}, {x: 122, drops: 1});
});

test('lifting at or above the rim drops nothing', () => {
  for (const y of [0, -30]) {
    const slid = [['down', 200, 150], ['move', 210, y]];
    assert.deepEqual(play(slid), {x: 210, line: false, drop: false, drops: 0});
    assert.equal(play([...slid, ['up', 210, y]]).drops, 0);
    assert.equal(play([['down', 200, y], ['up', 200, y]]).drops, 0);
  }
});

test('sliding back down brings the line back', () => {
  const rows = [['down', 200, -30], ['move', 210, 40]];
  assert.equal(play(rows).line, true);
  assert.equal(play([...rows, ['move', 210, -5], ['move', 90, 5], ['up', 90, 5]]).drops, 1);
});

test('an interrupted touch drops nothing and stays where it was', () => {
  // Browsers may report 0, 0 for it.
  assert.deepEqual(play([['down', 200, 150], ['cancel', 0, 0]]), {x: 200, line: false, drop: false, drops: 0});
  assert.equal(play([['down', 200, 150], ['cancel', 0, 0], ['up', 200, 150]]).drops, 0);
  assert.equal(play([['down', 200, 150], ['cancel', 0, 0], ['down', 90, 80], ['up', 90, 80]]).drops, 1);
});

test('a second finger is ignored until the first one is gone', () => {
  const both = [['down', 200, 150, 1], ['down', 50, 100, 2], ['move', 60, 100, 2]];
  assert.deepEqual(play(both), {x: 200, line: true, drop: false, drops: 0});
  assert.equal(play([...both, ['up', 60, 100, 2]]).drops, 0);
  assert.equal(play([...both, ['cancel', 60, 100, 2]]).line, true);
  // It does not take over either: it has to be put down again.
  const left = [...both, ['up', 200, 150, 1], ['move', 70, 100, 2], ['up', 70, 100, 2]];
  assert.deepEqual(play(left), {x: 200, line: false, drop: false, drops: 1});
  assert.equal(play([...left, ['down', 70, 100, 3], ['up', 70, 100, 3]]).drops, 2);
});

test('moving without a touch does nothing', () => {
  assert.deepEqual(play([['move', 200, 150]]), {x: 100, line: false, drop: false, drops: 0});
});

test('the slime always fits between the walls', () => {
  for (const level of [0, 4]) {
    const left = play([['down', -20, 150]], level).x, right = play([['down', 400, 150]], level).x;
    assert.ok(left >= RADII[level] && left < RADII[level] + 1);
    assert.ok(right <= JAR.w - RADII[level] && right > JAR.w - RADII[level] - 1);
  }
});
