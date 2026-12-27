// The feel test: one plain jar with dropping, merging and a speed readout. No score, no losing, no saving yet.

import {JAR, RADII, STEP, FEELS, createWorld, addBody, step, contacts, startMerge, spawnY} from './body.js';
import {GOOS, createPainter} from './draw.js';
import {stepsDue} from './loop.js';
import {aim} from './aim.js';
import {startCount, countFrame} from './speed.js';

const VERSION = '0.1.4';               // of the prototype; raise it with every deployment
const SPEED = 600;                     // downward speed of a released slime, units/s
const WEIGHTS = [30, 25, 20, 15, 10];  // how often levels 0 to 4 drop, in percent
const FULL = 40;                       // slimes in a filled jar
const EVERY = 12;                      // steps between two slimes while filling

const $ = id => document.getElementById(id);
const canvas = $('jar');

/* ---------- game ---------- */
// Seeded random numbers from 0 to 1.
function random(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, a | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
  };
}
// Two rows, so that filling and droplets do not change which slimes come.
const seed = Date.now(), draw = random(seed), chance = random(seed + 1);
function pick(next) {
  let left = next() * 100, level = 0;
  while (left >= WEIGHTS[level]) left -= WEIGHTS[level++];
  return level;
}

// Storage may be blocked.
const stored = (key, names, other) => {
  try { const name = localStorage.getItem(key); if (names.includes(name)) return name; } catch {}
  return other;
};
const store = (key, name) => { try { localStorage.setItem(key, name); } catch {} };
const after = (names, name) => names[(names.indexOf(name) + 1) % names.length];
let feel = stored('plop-feel', Object.keys(FEELS), 'glue'), goo = stored('plop-goo', GOOS, GOOS[0]);
export let world = createWorld(feel);  // exported for checks with tools/shot.mjs
const hand = {level: pick(draw), x: JAR.w / 2};
let droplets = [], merging = true, filling = false, wait = 0;

const release = (level, x) => addBody(world, level, x, spawnY(world, level, x), SPEED);

function tick() {
  if (filling && --wait <= 0) {
    if (world.bodies.length < FULL) { release(pick(chance), chance() * JAR.w); wait = EVERY; }
    else filling = false;
  }
  for (const e of step(world)) if (e.type === 'plop') splash(e);
  // Also looked up while merging is off, so that the time of a filled jar is that of a real one.
  for (const [idA, idB] of contacts(world)) {
    if (!merging) break;
    const a = world.bodies.find(b => b.id === idA), b = world.bodies.find(b => b.id === idB);
    // Either may be gone or merging already.
    if (b && a?.level === b.level && startMerge(world, idA, idB, a.level < RADII.length - 1 ? a.level + 1 : null)) {
      painter.join(idA, idB);
    }
  }
  for (const d of droplets) { d.vy += 1500 * STEP; d.x += d.vx * STEP; d.y += d.vy * STEP; }
  if (droplets.length) droplets = droplets.filter(d => d.y < JAR.h);
}

function splash({x, y, level}) {
  for (let i = 0; i < 18; i++) {
    const a = chance() * 2 * Math.PI, speed = 150 + 350 * chance(), c = Math.cos(a), s = Math.sin(a);
    droplets.push({x: x + 50 * c, y: y + 50 * s, vx: speed * c, vy: speed * s - 200, r: 3 + 6 * chance(), level});
  }
}

/* ---------- drawing ---------- */
const painter = createPainter(canvas), {view} = painter;
let wide = 0;       // the last width of the canvas
let stale = true;   // whether the picture has to be painted although no slime moves

function fit() {
  const {width: w, height: h} = canvas.getBoundingClientRect();
  if (w !== wide) letGo();  // the finger is over another place now
  wide = w;
  painter.fit(w, h, devicePixelRatio);
  paint(0);  // a resized canvas is empty
}

function paint(steps) { stale = painter.paint({world, hand, droplets, look: goo}, steps); }

/* ---------- readout ---------- */
// Counted since the last press of a button and only while slimes move (see speed.js), because Safari's clock is too
// coarse for single frames. The frame rate is always that of the last half second.
let counts, last = NaN, shown = 0, shownAt = 0;
function restart() { counts = startCount(performance.now()); }

function count(now, moved, stepping, painting) {
  countFrame(counts, {now, gap: now - last, moved, stepping, painting});
  last = now;
  shown++;
  if (now - shownAt < 500) return;
  const {frames, slow, drawing, physics} = counts;
  const share = (sum, unit) => (frames ? (sum / frames).toFixed(2) : '–') + unit;
  $('readout').textContent = [
    `${Math.round(1000 * shown / (now - shownAt))} fps, slow ${share(100 * slow, '%')}`,
    `physics max ${physics ? physics.toFixed(2) : '–'} ms`,
    `draw ${share(drawing, ' ms')}, ratio ${+view.ratio.toFixed(2)}`,
    `${world.bodies.length} slimes${merging ? '' : ', merging off'}`,
    `v${VERSION}, ${innerWidth} x ${innerHeight}`].join('\n');
  shown = 0; shownAt = now;
}

/* ---------- input ---------- */
const TOUCHES = {pointerdown: 'down', pointermove: 'move', pointerup: 'up', pointercancel: 'cancel',
  lostpointercapture: 'cancel'};
for (const [name, type] of Object.entries(TOUCHES)) canvas.addEventListener(name, e => {
  if (type === 'down') {
    if (e.button) return;  // only a finger or the main mouse button aims
    if (e.isPrimary) letGo();  // no other finger is down, so one still held here is stale
    canvas.setPointerCapture(e.pointerId);
  }
  const box = canvas.getBoundingClientRect();
  const {x, drop} = aim(hand, {type, id: e.pointerId, x: (e.clientX - box.left - view.x) / view.scale,
    y: (e.clientY - box.top - view.y) / view.scale});
  stale = true;
  if (!drop) return;
  release(hand.level, x);
  hand.level = pick(draw);
});
const letGo = () => { stale = true; aim(hand, {type: 'cancel', id: hand.finger}); };

function newRound() {
  world = createWorld(feel);
  droplets = []; merging = true; filling = false;
  letGo(); restart();
}
$('reset').addEventListener('click', newRound);
$('fill').addEventListener('click', () => { merging = false; filling = true; wait = 0; restart(); });
const showFeel = () => { $('feel').textContent = `Feel: ${feel}`; };
$('feel').addEventListener('click', () => {
  feel = after(Object.keys(FEELS), feel);
  store('plop-feel', feel);
  showFeel(); newRound();
});
showFeel();
// Another look needs no new round, only a new picture.
const showGoo = () => { $('goo').textContent = `Goo: ${goo}`; stale = true; };
$('goo').addEventListener('click', () => {
  goo = after(GOOS, goo);
  store('plop-goo', goo);
  showGoo(); restart();
});
showGoo();

// No zoom: iOS ignores user-scalable=no, so block Safari's pinch gestures (double-tap is off via touch-action).
for (const name of ['gesturestart', 'gesturechange']) document.addEventListener(name, e => e.preventDefault());
// No magnifying glass on holding or double-tapping the jar.
canvas.addEventListener('touchstart', e => e.preventDefault(), {passive: false});

/* ---------- loop ---------- */
const clock = {};
document.addEventListener('visibilitychange', () => {
  letGo();
  last = NaN; shown = 0; shownAt = performance.now();
});

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const start = performance.now(), moved = world.quiet < 2, steps = stepsDue(clock, now);
  // Before the steps, so that the last change is painted too.
  const changed = moved || stale || droplets.length > 0;
  for (let due = steps; due > 0; due--) tick();
  const middle = performance.now();
  if (changed) paint(steps);
  count(now, moved, middle - start, performance.now() - middle);
}

restart();
new ResizeObserver(fit).observe(canvas);
requestAnimationFrame(frame);
