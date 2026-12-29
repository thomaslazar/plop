import test from 'node:test';
import assert from 'node:assert/strict';
import {layout, knownSizes} from '../src/scene.js';
import {JAR, RADII} from '../src/body.js';

const FACE = 46;  // the least a cat's face takes, from the top of its head to its mouth, in CSS pixels
const PHONES = [[375, 548], [375, 629], [390, 664], [375, 647], [375, 812, 50, 34], [390, 844, 47, 34]];

test('header, face, hanging slime, jar and row fit every phone', () => {
  for (const [w, h, top = 0, bottom = 0] of PHONES) {
    const at = `${w} x ${h}`, {scale, x, y, head, row} = layout(w, h, {top, bottom});
    const floor = y + scale * JAR.h, wall = 5.5 * scale;
    assert.ok(scale >= 1, `${at}: scale ${scale}`);
    assert.ok(x >= wall && x + scale * JAR.w + wall <= w, `${at}: beside`);
    assert.ok(floor + wall <= h - bottom && floor >= h - bottom - 60, `${at}: the floor is at ${floor}`);
    assert.ok(y - 2 * RADII[4] * scale >= top + head + FACE, `${at}: no room for the face`);
    assert.equal(row === null, h === 548, `${at}: row`);
    if (!row) continue;
    assert.ok(row.y >= floor + wall && row.y + row.h <= h - bottom, `${at}: the row overlaps`);
    // One pixel less in height at a time until the row goes: the jar must not have shrunk for it before.
    for (let less = h; layout(w, less, {top, bottom}).row; less--) {
      assert.equal(layout(w, less, {top, bottom}).scale, scale, `${at}: the row costs the jar at ${less}`);
    }
  }
});

test('known sizes are never fewer than those that drop, those stored and the biggest in the jar', () => {
  for (const stored of [null, '', '4', '11', '7.5', 'x']) {
    assert.equal(knownSizes(stored, []), 5);
    assert.equal(knownSizes(stored, [{level: 1}, {level: 7}]), 8);
  }
  assert.equal(knownSizes('9', [{level: 2}]), 9);
  assert.equal(knownSizes('6', [{level: 7}]), 8);
});
