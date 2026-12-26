// The feel test: one plain jar with dropping, merging and a speed readout. No score, no losing, no saving yet.

import {JAR, RADII, STEP, FEELS, createWorld, addBody, step, outline, contacts, threads, startMerge, spawnY, landingY,
  startX} from './body.js';
import {stepsDue} from './loop.js';
import {aim} from './aim.js';
import {startCount, countFrame} from './speed.js';

const VERSION = '0.1.2';               // of the prototype; raise it with every deployment
const SPEED = 600;                     // downward speed of a released slime, units/s
const WEIGHTS = [30, 25, 20, 15, 10];  // how often levels 0 to 4 drop, in percent
const FULL = 40;                       // slimes in a filled jar
const EVERY = 12;                      // steps between two slimes while filling
const ABOVE = 78, AROUND = 8;          // room over the rim, and beside and under the jar, in jar units
// Smallest to biggest: cyan, pink, yellow, violet, lime, red, blue, orange, mint.
const COLOURS = [[56, 205, 232], [255, 134, 192], [255, 216, 64], [164, 112, 236], [172, 220, 64], [240, 72, 64],
  [66, 122, 234], [255, 150, 54], [118, 230, 186]];
const INK = '#3A2A40', GLASS = '#B9A48C', INSIDE = '#FFFDF8', PAGE = '#FBF3E4';

const $ = id => document.getElementById(id);
const canvas = $('jar'), g = canvas.getContext('2d', {alpha: false});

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
let feel = 'now';
try { feel = localStorage.getItem('plop-feel') ?? feel; } catch {}
if (!Object.hasOwn(FEELS, feel)) feel = 'now';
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
    if (b && a?.level === b.level) startMerge(world, idA, idB, a.level < RADII.length - 1 ? a.level + 1 : null);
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
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + t * (b[i] - v)))})`;
const DARK = COLOURS.map(c => c.map((v, i) => v + 0.45 * ([40, 20, 60][i] - v)));  // the outlines
const FILL = COLOURS.map(c => mix(c, c, 0)), EDGE = DARK.map(c => mix(c, c, 0));
const view = {scale: 1, x: 0, y: 0, ratio: 1};  // CSS pixels per jar unit, and where the rim starts
let wide = 0;  // the last width of the canvas

function fit() {
  const {width: w, height: h} = canvas.getBoundingClientRect(), ratio = devicePixelRatio;
  if (w !== wide) letGo();  // the finger is over another place now
  wide = w;
  canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
  const scale = Math.min(w / (JAR.w + 2 * AROUND), h / (ABOVE + JAR.h + AROUND));
  Object.assign(view, {scale, ratio, x: (w - scale * JAR.w) / 2, y: h - scale * (JAR.h + AROUND)});
  paint();  // a resized canvas is empty
}

function paint() {
  const {scale, ratio, x, y} = view;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = PAGE;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.setTransform(scale * ratio, 0, 0, scale * ratio, x * ratio, y * ratio);
  g.lineCap = g.lineJoin = 'round';
  jar();
  g.lineWidth = 2;
  for (const t of threads(world)) thread(t);
  for (const b of world.bodies) {
    skin(outline(b));
    colour(b);
    g.fill(); g.stroke();
  }
  for (const b of world.bodies) faces(b);
  for (const d of droplets) { g.fillStyle = FILL[d.level]; disc(d.x, d.y, d.r); g.fill(); }
  hanging();
}

function jar() {
  const o = 3, c = JAR.corner + o;  // the glass lies outside the jar
  g.beginPath();
  g.moveTo(-o, 0);
  g.arcTo(-o, JAR.h + o, c, JAR.h + o, c);
  g.arcTo(JAR.w + o, JAR.h + o, JAR.w + o, 0, c);
  g.lineTo(JAR.w + o, 0);
  g.fillStyle = INSIDE; g.fill();
  g.strokeStyle = GLASS; g.lineWidth = 4; g.stroke();
}

// A smooth curve that touches the middle of every edge.
function skin(p) {
  const m = p.length;
  let x = p[m - 2], y = p[m - 1];
  g.beginPath();
  g.moveTo((x + p[0]) / 2, (y + p[1]) / 2);
  for (let i = 0; i < m; i += 2) {
    x = p[i]; y = p[i + 1];
    const j = (i + 2) % m;
    g.quadraticCurveTo(x, y, (x + p[j]) / 2, (y + p[j + 1]) / 2);
  }
  g.closePath();
}

// A gooey neck between two slimes that have just parted, thinner the weaker it is. Its ends are hidden behind them.
function thread({a, b, ax, ay, bx, by, strength}) {
  const p = world.bodies.find(o => o.id === a), q = world.bodies.find(o => o.id === b);
  const wide = 0.25 * Math.min(p.r, q.r);  // half the width at the ends
  // The two corners inside a slime, on both sides of the way from its centre to the place on its skin.
  const root = (o, x, y) => {
    const d = Math.hypot(x - o.x, y - o.y) || 1, c = wide * (x - o.x) / d, s = wide * (y - o.y) / d;
    return [x - c - s, y - s + c, x - c + s, y - s - c];
  };
  const [x1, y1, x2, y2] = root(p, ax, ay), [x3, y3, x4, y4] = root(q, bx, by), mx = (ax + bx) / 2, my = (ay + by) / 2;
  const half = wide * strength * strength, d = Math.hypot(bx - ax, by - ay) || 1;
  const nx = -(by - ay) / d * half, ny = (bx - ax) / d * half;
  const paint = g.createLinearGradient(ax, ay, bx, by);
  paint.addColorStop(0, FILL[p.level]); paint.addColorStop(1, FILL[q.level]);
  g.beginPath();
  g.moveTo(x1, y1);
  g.quadraticCurveTo(mx + nx, my + ny, x4, y4);
  g.lineTo(x3, y3);
  g.quadraticCurveTo(mx - nx, my - ny, x2, y2);
  g.closePath();
  g.fillStyle = paint; g.strokeStyle = EDGE[p.level];
  g.fill(); g.stroke();
}

// A merging slime changes from the old colour to the new one; two of the biggest keep theirs.
function colour({level, merge}) {
  g.fillStyle = FILL[level]; g.strokeStyle = EDGE[level];
  if (!merge || merge.plop) return;
  g.fillStyle = mix(COLOURS[level - 1], COLOURS[level], merge.t);
  g.strokeStyle = mix(DARK[level - 1], DARK[level], merge.t);
}

function disc(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); }

// The two old faces until they meet, then the new one, which grows to its size.
function faces({x, y, r, level, merge: m}) {
  if (!m) return face(x, y, r);
  const old = m.plop ? RADII[level] : RADII[level - 1];
  if (Math.hypot(m.ax - m.bx, m.ay - m.by) > 0.9 * old) { face(m.ax, m.ay, old); face(m.bx, m.by, old); }
  else face(x, y, old + m.t * (r - old));
}

function face(x, y, r) {
  const e = 0.34 * r, eye = 0.11 * r;
  g.fillStyle = g.strokeStyle = INK;
  g.beginPath();
  g.arc(x - e, y, eye, 0, 2 * Math.PI);
  g.moveTo(x + e + eye, y);
  g.arc(x + e, y, eye, 0, 2 * Math.PI);
  g.fill();
  g.lineWidth = Math.max(1, 0.06 * r);
  g.beginPath();
  g.arc(x, y + 0.1 * r, 0.16 * r, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();
}

function hanging() {
  const {level} = hand, r = RADII[level], x = startX(level, hand.x);
  // Right above the last one while that is still in the way, but always in sight.
  const y = Math.max(spawnY(world, level, x), 2 + r - view.y / view.scale);
  if (hand.line) {
    const end = landingY(world, level, x);
    g.globalAlpha = 0.4;
    g.strokeStyle = INK; g.lineWidth = 2;
    if (end - y > 2 * r) {
      g.setLineDash([1, 7]);
      g.beginPath(); g.moveTo(x, y + r); g.lineTo(x, end - r); g.stroke();
      g.setLineDash([]);
    }
    disc(x, end, r); g.stroke();
    g.globalAlpha = 1;
  }
  disc(x, y, r);
  colour({level});
  g.lineWidth = 2;
  g.fill(); g.stroke();
  face(x, y, r);
}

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
  if (!drop) return;
  release(hand.level, x);
  hand.level = pick(draw);
});
const letGo = () => aim(hand, {type: 'cancel', id: hand.finger});

function newRound() {
  world = createWorld(feel);
  droplets = []; merging = true; filling = false;
  letGo(); restart();
}
$('reset').addEventListener('click', newRound);
$('fill').addEventListener('click', () => { merging = false; filling = true; wait = 0; restart(); });
const showFeel = () => { $('feel').textContent = `Feel: ${feel}`; };
$('feel').addEventListener('click', () => {
  const names = Object.keys(FEELS);
  feel = names[(names.indexOf(feel) + 1) % names.length];
  try { localStorage.setItem('plop-feel', feel); } catch {}
  showFeel(); newRound();
});
showFeel();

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
  const start = performance.now(), moved = world.quiet < 2;
  for (let due = stepsDue(clock, now); due > 0; due--) tick();
  const middle = performance.now();
  paint();
  count(now, moved, middle - start, performance.now() - middle);
}

restart();
new ResizeObserver(fit).observe(canvas);
requestAnimationFrame(frame);
