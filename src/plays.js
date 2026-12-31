// The opt-in play log: what happened in real rounds, to tune the game by. Pure, changes only what is handed to it.
// Times are steps of the round, merges[n] counts the new slimes of size n + 1, and a drop is
// [time, size, x, score, height of the pile, whether the lose clock ran].

import {JAR, RADII, top} from './body.js';
import {current, danger} from './core.js';

export const PLAYS_MAX = 1e6;  // characters

export const logFrom = o => ({
  on: o?.on === true,
  rounds: Array.isArray(o?.rounds) ? o.rounds.filter(r => Array.isArray(r?.drops) && Array.isArray(r.merges)) : [],
});

// The round that goes on, if any.
const running = log => { const r = log.rounds.at(-1); return r && r.end === null ? r : undefined; };

export const closeRound = (log, end = 'left') => { const r = running(log); if (r) r.end = end; };

export function startRound(log, game, {at, build, theme, style, cats}) {
  closeRound(log);
  log.rounds.push({at, build, theme, style, cats, seed: game.seed, sticky: game.world.sticky, end: null,
    time: game.time, score: game.score, biggest: Math.max(0, ...game.world.bodies.map(b => b.level + 1)),
    merges: RADII.map(() => 0), plops: 0, clocks: 0, survived: 0, clock: false,
    frames: 0, ms: 0, slow: 0, drops: []});
}

// Whether the log goes on with this round, after a reload.
export const resumes = (log, game) => running(log)?.seed === game.seed;

export function setOn(log, on) {
  log.on = on;
  if (!on && running(log)) log.rounds.pop();
}
// Clearing keeps the round that goes on.
export const clearLog = log => { log.rounds = log.rounds.filter(r => r === running(log)); };

// The player has changed `sticky`, `theme`, `style` or `cats`.
export function logSwitch(log, key, value) {
  const r = running(log);
  if (r && r[key] !== value) r[key] = 'mixed';
}

// Call before the drop: `level` and the height of the pile are those the player saw. `x` is where it was let go.
export function logDrop(log, game, x) {
  const r = running(log);
  if (!r || game.over) return;
  const level = current(game), height = JAR.h - Math.min(JAR.h, ...game.world.bodies.filter(b => b.landed).map(top));
  r.biggest = Math.max(r.biggest, level + 1);
  r.drops.push([game.time, level + 1, Math.round(x), game.score, Math.round(height), +r.clock]);
}

// Call after every step with what `tick` returned.
export function logTick(log, game, events) {
  const r = running(log);
  if (!r) return;
  r.time = game.time; r.score = game.score;
  for (const e of events) {
    if (e.type === 'plop') r.plops++;
    if (e.type === 'merge' && e.level !== null) {
      r.merges[e.level]++;
      r.biggest = Math.max(r.biggest, e.level + 1);
    }
  }
  const clock = danger(game).share > 0;
  if (clock && !r.clock) r.clocks++;
  if (!clock && r.clock && !game.over) r.survived++;
  r.clock = clock;
  if (game.over) r.end = 'lost';
}

// Takes over the frame counts of speed.js, which then start again.
export function logSpeed(log, counts) {
  const r = running(log);
  if (r) { r.frames += counts.frames; r.ms += Math.round(counts.time); r.slow += counts.slow; }
  counts.frames = counts.time = counts.slow = 0;
}

// The log as it is stored: the oldest rounds go until it fits, the one that goes on stays.
export function packed(log, max = PLAYS_MAX) {
  let text;
  while ((text = JSON.stringify(log)).length > max && log.rounds.length > (running(log) ? 1 : 0)) log.rounds.shift();
  return text;
}

export const fileOf = (log, device, date) => ({name: `plop-plays-${date.toISOString().slice(0, 10)}.json`,
  text: JSON.stringify({device, rounds: log.rounds})});
