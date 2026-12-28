import test from 'node:test';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {JAR, RADII, addBody} from '../src/body.js';
import {createGame, drop, tick, danger, saveGame, loadGame} from '../src/core.js';
import {seconds} from './shape.mjs';

const again = game => loadGame(JSON.parse(JSON.stringify(saveGame(game))));

for (const sticky of [true, false]) test(`a round goes on as if it had not been saved, sticky ${sticky}`, () => {
  const game = createGame(5, sticky);
  let other = game, merging = 0, asleep = 0, late = 0, joined = 0;
  const add = (...slime) => { for (const g of [game, other]) addBody(g.world, ...slime); };
  // A big plop to begin with, then a tower that reaches the line, with drops around it.
  for (const side of [-1, 1]) addBody(game.world, 9, JAR.w / 2 + side * 60, JAR.h - RADII[9], 0);
  other = again(game);
  for (let i = 0; i < seconds(8); i++) {
    if (i === seconds(1)) { add(8, 74, 280, 0); add(7, 70, 130, 0); add(6, 60, 20, 0); }
    if (i % 24 === 0 && i < seconds(4)) for (const g of [game, other]) drop(g, i * 5 % 90 + 200);
    const events = tick(game);
    assert.deepEqual(tick(other), events);
    // Often enough to hit every phase of a merge.
    if (i % 13 === 0) other = again(other);
    const {bodies, ties} = game.world;
    if (bodies.some(b => b.merge)) merging++;
    if (bodies.some(b => b.asleep)) asleep++;
    if (danger(game).share) late++;
    joined = Math.max(joined, ties.length);
  }
  assert.ok(merging && asleep && late && joined, `${[merging, asleep, late, joined]}`);
  const [a, b] = [game, other].map(g => JSON.parse(JSON.stringify(saveGame(g))));
  assert.ok(isDeepStrictEqual(a, b), 'same slimes');  // assert.deepEqual would print them all
});

test('broken and outdated saves are refused', () => {
  const game = createGame(5, true), r = RADII[4];
  for (const x of [148 - r, 148 + r]) addBody(game.world, 4, x, JAR.h - r, 0);
  for (const x of [20, 280]) addBody(game.world, 2, x, 200, 0);
  addBody(game.world, 1, 45, 200, 0);  // touches its neighbour
  while (!game.world.bodies.some(b => b.merge)) tick(game);
  game.clocks[1] = {up: 5, down: 0};
  const good = JSON.stringify(saveGame(game));
  assert.ok(loadGame(JSON.parse(good)));
  for (const data of [null, 'x', 5, [], {}]) assert.equal(loadGame(data), null);
  const breaks = {
    version: d => d.version--, seed: d => delete d.seed, score: d => d.score = null, world: d => delete d.world,
    clock: d => d.clocks[1].up = null, level: d => d.world.bodies[1].level = 12, ties: d => delete d.world.ties,
    point: d => d.world.bodies[1].p[3] = null, far: d => d.world.bodies[1].p[3] = 1e8,
    short: d => d.world.bodies[1].p.pop(),
    merge: d => delete d.world.bodies[0].merge.angle, speed: d => d.world.bodies[1].vy = null,
    tie: d => d.world.ties[0].b = 99,
  };
  for (const [name, change] of Object.entries(breaks)) {
    const data = JSON.parse(good);
    change(data);
    assert.equal(loadGame(data), null, name);
  }
});
