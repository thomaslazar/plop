import test from 'node:test';
import assert from 'node:assert/strict';
import {startCount, countFrame} from '../src/speed.js';

// Counts frames from `from` to `to` ms.
function feed(c, from, to, {gap = 16, moved = true, stepping = 2, painting = 1} = {}) {
  for (let now = from; now < to; now += gap) countFrame(c, {now, gap, moved, stepping, painting});
}

test('a sleeping jar changes nothing', () => {
  const c = startCount(0);
  feed(c, 0, 3000, {gap: 25});
  feed(c, 3000, 4000, {moved: false, stepping: 0});  // closes the last half second
  const {frames, slow, drawing, physics} = c;
  assert.ok(frames > 70);
  assert.equal(slow, frames);
  assert.equal(drawing, frames);
  assert.equal(physics, 2);
  feed(c, 4000, 60000, {moved: false, stepping: 0.1});
  assert.deepEqual([c.frames, c.slow, c.drawing, c.physics], [frames, slow, drawing, physics]);
});

test('nothing counts until a second after the start', () => {
  const c = startCount(5000);
  feed(c, 5000, 6000, {gap: 25, stepping: 50});
  feed(c, 6000, 8000);
  assert.equal(c.slow, 0);
  assert.equal(c.physics, 2);
});

test('physics is that of the busiest half second', () => {
  const c = startCount(0);
  feed(c, 1000, 3000);
  feed(c, 3000, 5000, {stepping: 6});
  feed(c, 5000, 7000);
  assert.equal(c.physics, 6);
});

test('a break starts a new half second and is no slow frame', () => {
  const c = startCount(0);
  feed(c, 1000, 1400, {stepping: 9});
  countFrame(c, {now: 90000, gap: NaN, moved: true, stepping: 2, painting: 1});
  feed(c, 90016, 91000);
  assert.equal(c.slow, 0);
  assert.equal(c.physics, 2);
});
