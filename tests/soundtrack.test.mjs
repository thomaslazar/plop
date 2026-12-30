import test from 'node:test';
import assert from 'node:assert/strict';
import {volumeFrom, musicFrom, styleFrom, songsFrom, songAfter, muffled} from '../src/soundtrack.js';

test('settings of the sound are remembered, and nonsense counts as none', () => {
  for (const [text, volume] of [['0', 0], ['35', 35], ['100', 100], ['101', 50], ['-5', 50], ['', 50], [null, 50]]) {
    assert.equal(volumeFrom(text, 50), volume, `${text}`);
  }
  for (const style of ['toybox', 'candy', 'tea']) assert.equal(styleFrom(style), style);
  for (const text of [null, '', 'polka', 'constructor']) assert.equal(styleFrom(text), 'tea');
});

test('music starts switched on, except for those who had switched the sound off', () => {
  assert.equal(musicFrom(null, null), true);
  assert.equal(musicFrom(null, 'on'), true);
  assert.equal(musicFrom(null, 'off'), false);
  assert.equal(musicFrom('on', 'off'), true);
  assert.equal(musicFrom('off', 'on'), false);
});

test('each style remembers its next song', () => {
  assert.deepEqual(songsFrom('{"toybox":7,"candy":1000,"tea":2}'), {toybox: 7, candy: 1000, tea: 2});
  for (const text of [null, '', '{', 'null', '5', '[]', '{"tea":0,"candy":1001,"toybox":"3"}', '{"tea":1.5}']) {
    assert.deepEqual(songsFrom(text), {toybox: 1, candy: 1, tea: 1}, `${text}`);
  }
  assert.deepEqual(songsFrom('{"tea":9,"polka":4}'), {toybox: 1, candy: 1, tea: 9});
  assert.deepEqual([1, 999, 1000].map(songAfter), [2, 1000, 1]);
});

test('the music is muffled from the first warning until the danger is over, and after a loss', () => {
  const game = (clocks, over = false) => ({clocks, over});
  const above = {1: {up: 70, down: 0}}, back = {1: {up: 80, down: 9}};
  assert.equal(muffled(game({}), false), false);
  assert.equal(muffled(game(above), false), null, 'not before the warning');
  assert.equal(muffled(game(above), true), true);
  assert.equal(muffled(game(back), false), null, 'a slime that rocks on the line');
  assert.equal(muffled(game({}), false), false);
  assert.equal(muffled(game({}, true), false), true, 'lost');
});
