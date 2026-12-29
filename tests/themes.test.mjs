import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {THEMES, themeOf} from '../src/themes.js';

test('an unknown stored theme gives Fruit jelly', () => {
  for (const id of ['nope', null, 'toString']) assert.deepEqual(themeOf(id), {id: 'jelly', ...THEMES.jelly});
  assert.equal(themeOf('night').id, 'night');
});

// Contrast of two colours #RRGGBB as in WCAG.
const light = hex => [0.2126, 0.7152, 0.0722].reduce((sum, part, i) => {
  const v = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
  return sum + part * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
}, 0);
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

test('texts are easy to read in every theme', () => {
  for (const [id, {page, ui}] of Object.entries(THEMES)) {
    for (const [text, ground] of [[ui.ink, ui.paper], [ui.ink, ui.soft], [ui.on, ui.main], [ui.ink, page[0]],
      [ui.main, ui.paper]]) {  // the last one is the score at the end of a round
      assert.ok(contrast(text, ground) >= 4.5, `${id}: ${text} on ${ground} is ${contrast(text, ground)}`);
    }
  }
});

test('the page has the colours of the theme before any script has run', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  for (const [id, {page: [top, bottom], ui: {ink}}] of Object.entries(THEMES)) {
    const at = id === 'jelly' ? ':root' : `[data-theme=${id}]`;
    assert.ok(css.includes(`${at}{--top:${top};--bottom:${bottom};--ink:${ink}}`), id);
  }
});
