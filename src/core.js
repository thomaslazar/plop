// The rules: which slime comes next, merging, score, losing, and a round as data. Pure.

import {JAR, RADII, STEP, createWorld, addBody, step, contacts, startMerge, spawnY, top, saveWorld, loadWorld}
  from './body.js';

const SAVE = 1;                        // raise it when old saves would not go on as they were, also after new tuning
const WEIGHTS = [30, 25, 20, 15, 10];  // how often levels 0 to 4 drop, in percent
const SPEED = 600;                     // downward speed of a released slime, units/s
const PLOP = 100;                      // points for the big plop
const OVER = 3;                        // units over the line that do not count yet
export const LOSE = 4;                 // seconds above the line until the round is lost
const RESET = Math.round(0.5 / STEP);  // steps back below it until the clock is reset

// The n-th of a row of random numbers from 0 to 1.
export function roll(seed, n) {
  const a = seed + Math.imul(n + 1, 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ a >>> 15, a | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
}

// The level of the n-th drop, from 0 on. Depends on nothing else.
export function levelOf(seed, n) {
  let left = roll(seed, n) * 100, level = 0;
  while (left >= WEIGHTS[level]) left -= WEIGHTS[level++];
  return level;
}

// time counts steps. clocks holds, by id, for how many steps a slime has been above the line (up), and for how many of
// the last ones it has been back below (down).
export const createGame = (seed, sticky) => (
  {seed, world: createWorld(sticky), drops: 0, score: 0, time: 0, over: false, clocks: {}});

export const current = game => levelOf(game.seed, game.drops);
export const upcoming = game => levelOf(game.seed, game.drops + 1);

export function drop(game, x) {
  if (game.over) return null;
  const {world} = game, level = current(game);
  game.drops++;
  return addBody(world, level, x, spawnY(world, level, x), SPEED);
}

// Moves the round on by one step and returns what happened, all with id, level, x and y:
// {type: 'land', speed, ...}: a slime touches the floor or the pile for the first time.
// {type: 'merge', gone, points, ...}: a merge starts; `gone` is the id of the slime that is taken in, level the new
//   one, null for a big plop to come, which gives its points only at its end or that of the round.
// {type: 'plop', points, ...}, and {type: 'over', ...} with the slime that has been above the line for too long.
export function tick(game) {
  if (game.over) return [];
  const {world} = game, events = [];
  game.time++;
  for (const e of step(world)) {
    if (e.type === 'land') events.push(e);
    if (e.type === 'plop') { events.push({...e, points: PLOP}); game.score += PLOP; }
  }
  for (const [id, gone] of contacts(world)) {
    const a = world.bodies.find(b => b.id === id), b = world.bodies.find(b => b.id === gone);
    // Either may be gone or merging already.
    if (!b || a?.level !== b.level) continue;
    const level = a.level < RADII.length - 1 ? a.level + 1 : null;
    if (!startMerge(world, id, gone, level)) continue;
    const {x, y} = world.bodies.find(b => b.id === id);
    const points = level === null ? 0 : (level + 1) * (level + 2) / 2;
    game.score += points;
    events.push({type: 'merge', id, gone, level, x, y, points});
    inherit(game.clocks, id, gone);
  }
  const late = watch(game);
  if (late) {
    // A big plop still on its way has been earned.
    for (const {id, level, x, y, merge} of world.bodies) if (merge?.plop) {
      game.score += PLOP;
      events.push({type: 'plop', id, level, x, y, points: PLOP});
    }
    game.over = true;
    events.push({type: 'over', id: late.id, level: late.level, x: late.x, y: late.y});
  }
  return events;
}

// The joined slime goes on from the longer of the two clocks.
function inherit(clocks, id, gone) {
  if ((clocks[gone]?.up ?? 0) > (clocks[id]?.up ?? 0)) clocks[id] = clocks[gone];
  delete clocks[gone];
}

// Moves the clocks on. Returns the slime that has been above the line for too long, if there is one.
function watch({world, clocks}) {
  let late;
  for (const b of world.bodies) {
    if (!b.landed || b.merge) continue;
    const above = top(b) < JAR.line - OVER;
    if (above) clocks[b.id] ??= {up: 0, down: 0};
    const clock = clocks[b.id];
    if (!clock) continue;
    clock.up++;
    clock.down = above ? 0 : clock.down + 1;
    if (clock.down >= RESET) delete clocks[b.id];
    else if (above && clock.up >= LOSE / STEP) late ??= b;
  }
  for (const id in clocks) if (!world.bodies.some(b => b.id === +id)) delete clocks[id];  // gone with a plop
  return late;
}

// How close the round is to its end: the share of the longest clock, 0 to 1, and the ids of the slimes above the line,
// among them those that have only just come back below it.
export function danger({clocks}) {
  const ids = Object.keys(clocks).map(Number);
  return {share: Math.min(1, Math.max(0, ...ids.map(id => clocks[id].up * STEP / LOSE))), ids};
}

export const saveGame = ({world, ...game}) => ({...structuredClone(game), version: SAVE, world: saveWorld(world)});

// A round that goes on exactly where it was saved, or null if the data is broken or from another version.
export function loadGame(data) {
  try {
    const {version, seed, drops, score, time, over, clocks} = data;
    const counts = [seed, drops, score, time, ...Object.values(clocks).flatMap(({up, down}) => [up, down])];
    if (version !== SAVE || typeof over !== 'boolean') return null;
    if (!counts.every(n => Number.isSafeInteger(n) && n >= 0)) return null;
    return {seed, drops, score, time, over, clocks: structuredClone(clocks), world: loadWorld(data.world)};
  } catch {
    return null;
  }
}
