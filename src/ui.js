// The page: canvas, input, sheets and storage. The rules are in core.js.

import {JAR, STEP, setSticky, step, contacts} from './body.js';
import {roll, createGame, current, upcoming, drop, tick, danger, saveGame, loadGame} from './core.js';
import {createPainter, FLOAT} from './draw.js';
import {stepsDue} from './loop.js';
import {aim} from './aim.js';
import {startCount, countFrame} from './speed.js';
import {t, translate} from './lang.js';

const VERSION = '0.1.5';  // raise it with every deployment
const FULL = 40;          // slimes in a filled jar
const EVERY = 12;         // steps between two slimes while filling
const PAUSE = 800;        // ms from the loss to its sheet, or the next quick tap would hit “New game” unseen

const $ = id => document.getElementById(id);
const canvas = $('jar');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sideways = matchMedia('(orientation: landscape) and (max-height: 500px)');
const dev = new URLSearchParams(location.search).has('dev');

/* ---------- storage ---------- */
// It may be blocked or full: the game goes on without it.
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch {} },
};
function saved() {
  try {
    const data = JSON.parse(store.get('plop-run')), game = loadGame(data);
    return game && {game, record: data.record === true};
  } catch { return null; }  // broken JSON
}
function save() {
  if (!filled) store.set('plop-run', JSON.stringify({...saveGame(game), record}));
}

/* ---------- game ---------- */
export let game;       // exported for checks with tools/shot.mjs
let record = false;    // whether this round has beaten the best score
let filled = false;    // a jar filled for a speed check: no merges, no score, nothing saved
let best = Math.max(0, Math.floor(store.get('plop-best')) || 0);
let droplets = [], floats = [], wait = 0, ending;
let sticky = store.get('plop-sticky') !== 'off';
const hand = {x: JAR.w / 2};

let rolls = 0;
const chance = () => roll(1, rolls++);  // for what does not matter to the round

function begin(next, beaten = false) {
  game = next; record = beaten;
  setSticky(game.world, sticky);
  droplets = []; floats = []; filled = false;
  clearTimeout(ending);
  letGo(); restart(); showHand(); showScore();
  if (game.over) end();
}
function newRound() {
  begin(createGame(Date.now(), sticky));
  save();
}

function release(x) {
  if (!drop(game, x)) return;
  showHand();
  save();
}

function advance() {
  if (filled) {
    if (game.drops < FULL && --wait <= 0) { release(chance() * JAR.w); wait = EVERY; }
    step(game.world);
    contacts(game.world);  // so that the time is that of a real jar
  } else for (const e of tick(game)) {
    if (e.type === 'merge') painter.join(e.id, e.gone);
    if (e.type === 'plop') splash(e);
    if (e.points) { floats.push({x: e.x, y: e.y, points: e.points, age: 0}); showScore(); }
    if (e.type === 'over') { letGo(); save(); end(); }
  }
  for (const d of droplets) { d.vy += 1500 * STEP; d.x += d.vx * STEP; d.y += d.vy * STEP; }
  if (droplets.length) droplets = droplets.filter(d => d.y < JAR.h);
  for (const f of floats) f.age++;
  if (floats.length) floats = floats.filter(f => f.age < FLOAT);
}

function splash({x, y, level}) {
  for (let i = 0; i < (calm ? 6 : 18); i++) {
    const a = chance() * 2 * Math.PI, speed = 150 + 350 * chance(), c = Math.cos(a), s = Math.sin(a);
    droplets.push({x: x + 50 * c, y: y + 50 * s, vx: speed * c, vy: speed * s - 200, r: 3 + 6 * chance(), level});
  }
}

/* ---------- drawing ---------- */
const painter = createPainter(canvas, calm), {view} = painter, preview = createPainter($('next'));
let wide = 0;       // the last width of the canvas
let stale = true;   // whether the picture has to be painted although no slime moves

function fit() {
  const {width: w, height: h} = canvas.getBoundingClientRect();
  if (w !== wide) letGo();  // the finger is over another place now
  wide = w;
  painter.fit(w, h, devicePixelRatio);
  paint(0);  // a resized canvas is empty
}

function paint(steps) {
  const {world, time} = game, moving = painter.paint({world, hand, droplets, floats, danger: danger(game), time}, steps);
  stale = moving && !resting();
}

function showHand() {
  hand.level = current(game);
  const next = upcoming(game);
  preview.show(next, $('next').clientWidth, devicePixelRatio);
  $('next').setAttribute('aria-label', t('nextSize', {n: next + 1}));
}

function showScore() {
  if (game.score > best) {
    best = game.score; record = true;
    store.set('plop-best', best);
  }
  $('score').textContent = game.score;
  $('best').textContent = t('best', {n: best});
}

/* ---------- sheets ---------- */
const sheets = [$('menu'), $('ask'), $('end')];
// Whether the jar stands still.
const resting = () => game.over || sideways.matches || sheets.some(s => s.open);

function open(sheet) {
  letGo();
  for (const s of sheets) s.close();
  sheet.showModal();
}
function end() {
  $('endScore').textContent = game.score;
  $('endBest').textContent = record ? t('newBest') : t('best', {n: best});
  $('endBest').classList.toggle('new', record);
  ending = setTimeout(open, PAUSE, $('end'));
}
for (const s of sheets) s.addEventListener('close', () => { stale = true; });
$('menuButton').addEventListener('click', () => {
  $('sticky').checked = sticky;
  open($('menu'));
});
$('again').addEventListener('click', () => open($('ask')));
$('sure').addEventListener('click', newRound);
$('end').addEventListener('close', newRound);  // also with Esc: there is nothing to go back to
$('sticky').addEventListener('change', () => {
  sticky = $('sticky').checked;
  store.set('plop-sticky', sticky ? 'on' : 'off');
  setSticky(game.world, sticky);
  stale = true;
  save(); restart();
});

/* ---------- readout ---------- */
// Counted since the start of the round or the last switch of stickiness and only while slimes move (see speed.js),
// because Safari's clock is too coarse for single frames. The frame rate is always that of the last half second.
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
    `${game.world.bodies.length} slimes${filled ? ', merging off' : ''}`,
    `v${VERSION}, ${innerWidth} x ${innerHeight}`].join('\n');
  shown = 0; shownAt = now;
}

/* ---------- input ---------- */
const TOUCHES = {pointerdown: 'down', pointermove: 'move', pointerup: 'up', pointercancel: 'cancel',
  lostpointercapture: 'cancel'};
for (const [name, type] of Object.entries(TOUCHES)) canvas.addEventListener(name, e => {
  if (game.over) return;
  if (type === 'down') {
    if (e.button) return;  // only a finger or the main mouse button aims
    if (e.isPrimary) letGo();  // no other finger is down, so one still held here is stale
    canvas.setPointerCapture(e.pointerId);
  }
  const box = canvas.getBoundingClientRect();
  const {x, drop} = aim(hand, {type, id: e.pointerId, x: (e.clientX - box.left - view.x) / view.scale,
    y: (e.clientY - box.top - view.y) / view.scale});
  stale = true;
  if (drop) release(x);
});
const letGo = () => { stale = true; aim(hand, {type: 'cancel', id: hand.finger}); };

// No zoom: iOS ignores user-scalable=no, so block Safari's pinch gestures (double-tap is off via touch-action).
for (const name of ['gesturestart', 'gesturechange']) document.addEventListener(name, e => e.preventDefault());
// No magnifying glass on holding or double-tapping the jar.
canvas.addEventListener('touchstart', e => e.preventDefault(), {passive: false});

/* ---------- loop ---------- */
const clock = {};
document.addEventListener('visibilitychange', () => {
  letGo();
  last = NaN; shown = 0; shownAt = performance.now();
  if (document.hidden) save();
});
addEventListener('pagehide', save);

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const start = performance.now(), due = stepsDue(clock, now), rest = resting(), steps = rest ? 0 : due;
  const moved = !rest && game.world.quiet < 2;
  // Before the steps, so that the last change is painted too.
  const changed = stale || moved || !rest && (droplets.length > 0 || floats.length > 0 || danger(game).share > 0);
  for (let i = 0; i < steps && !game.over; i++) advance();
  const middle = performance.now();
  if (changed) paint(steps);
  if (dev) count(now, moved, middle - start, performance.now() - middle);
}

translate();
$('version').textContent = t('version', {v: VERSION});
$('dev').hidden = !dev;
$('fill').addEventListener('click', () => {
  save();
  begin(createGame(Date.now(), sticky));
  filled = true; wait = 0;
});
const run = saved();
if (run) begin(run.game, run.record);
else newRound();
new ResizeObserver(fit).observe(canvas);
requestAnimationFrame(frame);
