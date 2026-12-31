import test from 'node:test';
import assert from 'node:assert/strict';
import {JAR, RADII, addBody} from '../src/body.js';
import {createGame, drop, tick, saveGame, loadGame, levelOf} from '../src/core.js';
import {logFrom, startRound, resumes, setOn, logDrop, logTick, logSwitch, logSpeed, closeRound, packed, fileOf}
  from '../src/plays.js';
import {report} from '../tools/plays.mjs';
import {seconds} from './shape.mjs';

const play = (log, game, s) => { for (let i = 0; i < seconds(s); i++) logTick(log, game, tick(game)); };
const started = (seed = 1, on = true) => {
  const log = logFrom(null), game = createGame(seed, false);
  setOn(log, on);
  if (on) startRound(log, game, {at: '2026-12-28T10:00:00.000Z', build: 'dev', theme: 'jelly', style: 'cat', cats: 'some'});
  return {log, game};
};

test('a round is recorded with its drops, across a reload, and shows up in the report', () => {
  let {log, game} = started();
  // A big plop to begin with, and a slime that stays above the line for a while.
  for (const side of [-1, 1]) addBody(game.world, 9, JAR.w / 2 + side * 60, JAR.h - RADII[9], 0);
  logDrop(log, game, 30.4); drop(game, 30.4);
  play(log, game, 2);
  log = logFrom(JSON.parse(packed(log))); game = loadGame(saveGame(game));
  assert.ok(resumes(log, game));
  logSwitch(log, 'sticky', false);
  logDrop(log, game, 200); drop(game, 200);
  logSpeed(log, {frames: 100, time: 1800.4, slow: 2});
  closeRound(log);
  const [r] = log.rounds;
  assert.equal(log.rounds.length, 1);
  assert.deepEqual(r.drops.map(d => [d[0], d[1], d[2], d[3]]),
    [[0, levelOf(1, 0) + 1, 30, 0], [seconds(2), levelOf(1, 1) + 1, 200, 100]]);
  assert.ok(r.drops[1][4] > 0, 'height of the pile');
  assert.deepEqual([r.end, r.sticky, r.time, r.score, r.plops, r.frames, r.ms, r.slow],
    ['left', false, seconds(2), 100, 1, 100, 1800, 2]);
  assert.match(report([JSON.parse(fileOf(log, 'iPhone Safari', new Date()).text)]),
    /1 rounds[\s\S]*iPhone Safari, dev: 18\.0 ms per frame, 2\.0% slow/);
});

test('a round holds how it was played, and that something was switched while it went on', () => {
  const {log, game} = started();
  const how = () => { const {sticky, theme, style, cats} = log.rounds[0]; return [sticky, theme, style, cats]; };
  assert.deepEqual(how(), [false, 'jelly', 'cat', 'some']);
  logSwitch(log, 'theme', 'jelly');
  assert.deepEqual(how(), [false, 'jelly', 'cat', 'some']);
  logSwitch(log, 'theme', 'night'); logSwitch(log, 'theme', 'jelly'); logSwitch(log, 'sticky', true);
  logSwitch(log, 'cats', 'all');
  assert.deepEqual(how(), ['mixed', 'mixed', 'cat', 'mixed']);
  closeRound(log);
  logSwitch(log, 'style', 'clouds');
  assert.equal(log.rounds[0].style, 'cat');
  // From before there were themes and cats.
  for (const r of log.rounds) { delete r.theme; delete r.style; delete r.cats; r.end = null; }
  const old = logFrom(JSON.parse(packed(log)));
  assert.deepEqual(old, log);
  assert.ok(resumes(old, game));
  assert.match(report([JSON.parse(fileOf(old, '', new Date()).text)]), /1 rounds/);
});

test('merges, the lose clock and the loss are counted', () => {
  const {log, game} = started();
  for (const side of [-1, 1]) addBody(game.world, 1, JAR.w / 2 + side * RADII[1], JAR.h - RADII[1], 0);
  play(log, game, 1);
  assert.deepEqual([log.rounds[0].merges[2], log.rounds[0].biggest], [1, 3]);
  // Big slimes, poured in until the jar is full.
  for (let n = 0; n < 30 && !game.over; n++) {
    addBody(game.world, 5 + n % 4, 60 + n * 97 % 180, 40, 0);
    play(log, game, 0.5);
  }
  play(log, game, 4);
  const [r] = log.rounds;
  assert.equal(game.over, true);
  assert.deepEqual([r.end, r.time], ['lost', game.time]);
  assert.ok(r.clocks > r.survived);
});

test('off, nothing is recorded; a broken log starts empty', () => {
  const {log, game} = started(1, false);
  assert.equal(logFrom(null).on, false);
  logDrop(log, game, 100); drop(game, 100); play(log, game, 1);
  assert.deepEqual(log.rounds, []);
  for (const broken of ['x', 7, {rounds: 'x'}, {on: true, rounds: [null, {}]}]) assert.deepEqual(logFrom(broken).rounds, []);
});

test('the oldest rounds go once the log is full, never the one going on', () => {
  const log = logFrom(null);
  setOn(log, true);
  for (let seed = 1; seed <= 5; seed++) startRound(log, createGame(seed, true), {at: '', build: ''});
  const one = JSON.stringify(log.rounds[0]).length;
  assert.ok(packed(log, 3 * one + 40).length <= 3 * one + 40);
  assert.deepEqual(log.rounds.map(r => r.seed), [3, 4, 5]);
  packed(log, 10);
  assert.deepEqual(log.rounds.map(r => r.seed), [5]);
});
