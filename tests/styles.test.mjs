import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {layout} from '../src/scene.js';
import {STYLES, styleOf} from '../src/styles/index.js';
import {THEMES, themeOf} from '../src/themes.js';
import {PHONES} from './shape.mjs';

const texts = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));

test('an unknown style is the jar cat', () => {
  for (const id of ['nope', null, 'toString']) assert.equal(styleOf(id).id, 'cat');
  for (const style of STYLES) assert.equal(styleOf(style.id), style);
});

// Fails for numbers no canvas takes, which would leave out a shape without a word or throw in the browser.
const canvas = () => new Proxy({}, {
  get: (o, name) => o[name] ?? ((...args) => {
    for (const v of args.flat()) assert.ok(typeof v !== 'number' || Number.isFinite(v), `${name}(${args})`);
    if (name === 'ellipse') assert.ok(args[2] >= 0 && args[3] >= 0, `${name}(${args})`);
    return {addColorStop() {}};
  }),
  set: (o, name, value) => { assert.ok(value !== undefined, name); o[name] = value; return true; }});

test('every style paints on every phone in every theme, and what changes lies on the page', () => {
  const states = ['happy', 'worried', 'plop'].map((mood, i) => (
    {look: i - 1, mood, blink: i === 1, sway: i - 1, hang: i ? {x: 60 * i, y: 140, r: 13 * i} : null}));
  for (const style of STYLES) {
    assert.ok(texts[style.id], `${style.id} has no name`);
    for (const id of Object.keys(THEMES)) {
      const theme = themeOf(id);
      style.crown(canvas(), theme, 307, 52);
      style.icon(canvas(), theme);
      for (const [w, h, top = 0, bottom = 0] of PHONES) {
        const place = layout(w, h, {top, bottom}), boxes = s => style.parts(place, s).map(p => p.box);
        for (const state of states) {
          style.paint(canvas(), theme, place, state);
          assert.deepEqual(boxes(state), boxes(states[0]), `${style.id}: the boxes move`);
          for (const [x, y, wide, high] of boxes(state)) {
            assert.ok(x >= 0 && y >= 0 && wide > 0 && high > 0 && x + wide <= w && y + high <= h,
              `${style.id} at ${w} x ${h}: ${[x, y, wide, high]}`);
          }
        }
      }
    }
  }
});
