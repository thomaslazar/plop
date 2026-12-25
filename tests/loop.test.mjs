import test from 'node:test';
import assert from 'node:assert/strict';
import {stepsDue} from '../src/loop.js';
import {random} from './shape.mjs';

// The steps of each frame for frames at `rate` per second, the timestamps up to `jitter` ms off.
function frames(rate, seconds, jitter = 0) {
  const state = {}, next = random(1);
  return Array.from({length: Math.round(rate * seconds) + 1},
    (_, i) => stepsDue(state, 1000 + i * 1000 / rate + (next() * 2 - 1) * jitter));
}
const sum = a => a.reduce((x, y) => x + y);

test('60 and 30 frames per second run the same number of steps', () => {
  assert.equal(sum(frames(60, 10)), 1200);
  assert.equal(sum(frames(30, 10)), 1200);
});

test('other frame rates keep the time too', () => {
  for (const rate of [50, 59.94, 75, 90, 120, 144]) {
    assert.ok(Math.abs(sum(frames(rate, 20)) - 2400) <= 1, `${rate} frames per second: ${sum(frames(rate, 20))}`);
  }
});

test('jittering timestamps still give 2 steps per frame', () => {
  const [first, ...rest] = frames(60, 60, 1.5);
  assert.equal(first, 0);
  assert.ok(rest.every(n => n === 2));
});

test('a rate slightly off 60 gives a single extra step now and then', () => {
  const [, ...rest] = frames(59.94, 60, 1.5), odd = rest.filter(n => n !== 2);
  assert.ok(odd.length > 0 && odd.length < 12, `${odd.length} odd frames`);
  assert.ok(odd.every(n => n === 3));
});

test('jitter at 30 frames per second loses next to nothing', () => {
  assert.ok(Math.abs(sum(frames(30, 60, 1.5)) - 7200) <= 2);
});

test('a long gap runs at most 4 steps and is not caught up', () => {
  const state = {};
  assert.equal(stepsDue(state, 0), 0);
  assert.equal(stepsDue(state, 300000), 4);
  assert.equal(stepsDue(state, 300000 + 1000 / 60), 2);
  assert.equal(stepsDue(state, 300000 + 2000 / 60), 2);
});

test('too slow frames run 4 steps each', () => {
  const [, ...rest] = frames(20, 5);
  assert.ok(rest.every(n => n === 4));
});

test('the same timestamp twice runs nothing', () => {
  const state = {};
  stepsDue(state, 0);
  assert.equal(stepsDue(state, 1000 / 60), 2);
  assert.equal(stepsDue(state, 1000 / 60), 0);
});
