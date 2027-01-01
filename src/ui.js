// The page: canvas, input, sheets and storage. The rules are in core.js.

import {JAR, RADII, STEP, setSticky, startX, step, contacts} from './body.js';
import {roll, createGame, current, upcoming, drop, tick, danger, saveGame, loadGame} from './core.js';
import {createPainter, FLOAT} from './draw.js';
import {layout, knownSizes, createScene} from './scene.js';
import {STYLES, styleOf} from './styles/index.js';
import {themeOf} from './themes.js';
import {stepsDue} from './loop.js';
import {aim} from './aim.js';
import {startCount, countFrame} from './speed.js';
import {t, translate, langFrom} from './lang.js';
import {setMusic, setStyle as setTune, onSong, hush, playing} from './music/player.js';
import {catsFrom, isLucky, inherit, herdFrom} from './cats.js';
import {volumeFrom, musicFrom, styleFrom, songsFrom, songAfter, muffled} from './soundtrack.js';
import {force, warner, unlock, setHidden, setSound, quiet, sound} from './sound.js';
import {PLAYS_MAX, logFrom, startRound, resumes, closeRound, setOn, clearLog, logSwitch, logDrop, logTick, logSpeed,
  packed, fileOf} from './plays.js';

const BUILD = 'dev';      // the deployment puts its date and time here
const FULL = 40;          // slimes in a filled jar
const EVERY = 12;         // steps between two slimes while filling
const GLAD = 1200;        // ms for which faces in the scenery are happy after a big plop
const ICON = 36;          // width of the pictures of the styles to choose from, as in style.css
const SAMPLE = 5;         // size of the merge that is heard after a change of the volume
const VOLUME = 70, MUSIC = 50;  // of 100, until the sliders are moved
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
  set(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } },
};
// For the round and the best score. If storage is full, first the play log makes room, then the saved round: one that
// cannot be replaced must not come back either.
function keep(key, value) {
  for (const spare of ['plop-plays', 'plop-run']) {
    if (store.set(key, value)) return;
    try { localStorage.removeItem(spare); } catch {}
  }
  store.set(key, value);
}
const storedBest = () => Math.max(0, Math.floor(store.get('plop-best')) || 0);
function saved() {
  try {
    const data = JSON.parse(store.get('plop-run')), game = loadGame(data);
    return game && {game, record: data.record === true, cats: herdFrom(data.cats, game.world.bodies),
      biggest: Number.isInteger(data.biggest) && RADII[data.biggest] ? data.biggest : 0};
  } catch { return null; }  // broken JSON
}
function saveRun() {
  if (!filled) keep('plop-run', JSON.stringify({...saveGame(game), record, biggest, cats: [...herd]}));
}
// With the play log, which is too long to be written after every drop.
function save() {
  if (filled) return;
  saveRun();
  if (plays.on) savePlays();
}

/* ---------- play log ---------- */
let plays;
try { plays = logFrom(JSON.parse(store.get('plop-plays'))); } catch { plays = logFrom(null); }  // broken JSON
const logged = startCount(0);  // frame times since the last save
function savePlays() {
  logSpeed(plays, logged);
  store.set('plop-plays', packed(plays, PLAYS_MAX));
}
// Starts to record the round on screen, if the log is on.
function recordRound() {
  if (!plays.on || filled || game.over) return;
  startRound(plays, game, {at: new Date().toISOString(), build: BUILD,
    theme: document.documentElement.dataset.theme, style: document.documentElement.dataset.style, cats});
  Object.assign(logged, startCount(performance.now()));
}
function showLog() {
  const n = plays.rounds.length;
  $('log').checked = plays.on;
  $('logCount').textContent = t('logCount', {n});
  $('logCount').hidden = !plays.on && !n;
  $('logButtons').hidden = !n;
}
function download() {
  const ua = navigator.userAgent, first = names => names.find(n => ua.includes(n));
  const device = [first(['Android', 'iPhone', 'iPad', 'Windows', 'Mac OS', 'Linux']),
    first(['Firefox', 'Edg', 'Chrome', 'Safari'])].filter(Boolean).join(' ');
  logSpeed(plays, logged);
  const {name, text} = fileOf(plays, device, new Date()), file = new File([text], name, {type: 'application/json'});
  // The share sheet where there is one: an iPhone app from the home screen has no downloads.
  if (navigator.canShare?.({files: [file]})) return navigator.share({files: [file]}).catch(() => {});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- game ---------- */
export let game;       // exported for checks with tools/shot.mjs
let record = false;    // whether this round has beaten the best score
let biggest = 0;       // level of the biggest slime of this round, which a big plop may have taken
let herd = new Set();  // ids of the occasional cats of this round, whatever the choice is
let filled = false;    // a jar filled for a speed check: no merges, no score, nothing saved
let best = storedBest();
let droplets = [], floats = [], wait = 0, ending;
let known = 5;         // how many sizes have been made on this phone
let glad = 0;          // until when the scenery is happy
let sticky = store.get('plop-sticky') !== 'off';
let audible = store.get('plop-sound') !== 'off';
let volume = volumeFrom(store.get('plop-volume'), VOLUME);
let musical = musicFrom(store.get('plop-music'), store.get('plop-sound'));
// At once, or switching the pops later would also switch the music.
if (store.get('plop-music') === null) store.set('plop-music', musical ? 'on' : 'off');
let loudness = volumeFrom(store.get('plop-music-volume'), MUSIC);
let tune = styleFrom(store.get('plop-music-style'));
const songs = {};      // the next song of each style that could not be stored
const nextSong = style => songs[style] ?? songsFrom(store.get('plop-songs'))[style];
let warn;              // see warner in sound.js
const hand = {x: JAR.w / 2};
let chosen = store.get('plop-cats');  // what the player chose under “Cat ears”, if anything
let cats;              // the choice that counts, one of CATS in cats.js
const isCat = id => cats === 'all' || cats === 'some' && herd.has(id);
const willBeCat = id => cats === 'all' || cats === 'some' && isLucky(game.seed, id);

let rolls = 0;
const chance = () => roll(1, rolls++);  // for what does not matter to the round

function begin(next, beaten = false, most = 0, some = new Set()) {
  game = next; record = beaten; herd = some;
  biggest = Math.max(most, ...game.world.bodies.map(b => b.level));
  setSticky(game.world, sticky);
  droplets = []; floats = []; filled = false; glad = 0;
  warn = warner();
  hush(game.over);
  clearTimeout(ending);
  learn(game.world.bodies);
  letGo(); restart(); showHand(); showScore();
  if (game.over) end();
}
// Never less than before, also if storage is blocked or another tab has got further.
function learn(slimes) {
  const stored = store.get('plop-sizes');
  known = Math.max(known, knownSizes(stored, slimes));
  if (known > knownSizes(stored, [])) store.set('plop-sizes', known);
}
function newRound() {
  logSpeed(plays, logged);
  closeRound(plays);
  begin(createGame(Date.now(), sticky));
  recordRound();
  save();
}

function release(x) {
  if (plays.on && !filled) logDrop(plays, game, x);
  const slime = drop(game, x);
  if (!slime) return;
  biggest = Math.max(biggest, slime.level);
  if (isLucky(game.seed, slime.id)) herd.add(slime.id);
  showHand();
  saveRun();
}

function advance() {
  if (filled) {
    if (game.drops < FULL && --wait <= 0) { release(chance() * JAR.w); wait = EVERY; }
    step(game.world);
    contacts(game.world);  // so that the time is that of a real jar
  } else {
    const events = tick(game);
    if (plays.on) {
      if (game.over) logSpeed(plays, logged);  // before the round is closed, or its last frames are lost
      logTick(plays, game, events);
    }
    for (const e of events) {
      if (e.type === 'land') sound('land', force(e.speed));
      if (e.type === 'merge') {
        if (e.level !== null) sound('merge', e.level + 1);  // the big plop has its own sound, at its end
        painter.join(e.id, e.gone);
        inherit(herd, game.seed, e);
        biggest = Math.max(biggest, e.level);  // null counts as 0
        if (e.level >= known) learn([e]);
      }
      if (e.type === 'plop' && !game.over) {  // the jar freezes with the loss
        sound('plop');
        splash(e);
        glad = performance.now() + GLAD;
      }
      if (e.points) {
        if (!game.over) floats.push({x: e.x, y: e.y, points: e.points, age: 0});
        showScore();
      }
      if (e.type === 'over') { sound('over'); letGo(); save(); end(); }
    }
    // By the time of the round, which stands still under a sheet.
    // The clock of a slime that merges stands still.
    const above = game.world.bodies.some(b => !b.merge && game.clocks[b.id]?.down === 0);
    const warned = !game.over && warn(above, game.time * STEP), dull = muffled(game, warned);
    if (warned) sound('warn');
    if (dull !== null) hush(dull, true);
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
const scene = createScene($('scene'), calm);
// The slimes on the sheets: two on each switch, for off and on, and the biggest one of the round.
const knobs = [...document.querySelectorAll('.track canvas')].map(c => createPainter(c)), prize = createPainter($('biggest'));
function showSlimes() {
  knobs.forEach(({show}, i) => show(i % 2 ? 4 : 0, 36, devicePixelRatio, 13));  // 36 and 126: as in style.css
  prize.show(biggest, 126, devicePixelRatio, cats === 'all' ? 42 : 48, cats === 'all');
  $('biggest').setAttribute('aria-label', t('biggest', {n: biggest + 1}));
}
// All texts, also those that change during the game. The sheet of a lost round cannot be open then.
function setLang(code) {
  translate(code);
  $('build').textContent = t('build', {at: BUILD});
  $('language').querySelector(`[value=${code}]`).checked = true;
  showLog(); showSong();
  if (game) { showHand(); showScore(); showSlimes(); }
}
// Colours the jar, the next slime, the page and the sheets.
function setTheme(id) {
  const theme = themeOf(id), {style, dataset} = document.documentElement;
  for (const part of [painter, preview, scene, prize, ...knobs]) part.setTheme(theme);
  dataset.theme = theme.id;  // the page, see style.css
  document.querySelector('meta[name=theme-color]').content = theme.page[0];
  for (const [name, colour] of Object.entries(theme.ui)) style.setProperty(`--${name}`, colour);
  style.setProperty('--outline', theme.outline);
  style.setProperty('--rim', theme.rim);
  style.setProperty('--shade', theme.dark ? '#08081E9E' : `${theme.ui.ink}80`);  // over the page behind a sheet
  style.colorScheme = theme.dark ? 'dark' : 'light';
  $('themes').querySelector(`[value=${theme.id}]`).checked = true;
  // The styles to choose from, in these colours.
  for (const input of $('styles').querySelectorAll('input')) {
    const icon = input.nextElementSibling, g = icon.getContext('2d');
    icon.width = icon.height = Math.round(ICON * devicePixelRatio);
    icon.style.background = theme.page[1];
    g.translate(icon.width / 2, icon.width / 2); g.scale(icon.width / 50, icon.width / 50);
    g.lineCap = g.lineJoin = 'round';
    styleOf(input.value).icon(g, theme);
  }
  showSlimes(); dress();
}
// Scenery, header, sheets, font, and the ears that go with it.
function setStyle(id) {
  const style = styleOf(id);
  scene.setStyle(style);
  painter.setFont(style.font);
  document.documentElement.dataset.style = style.id;  // the page, see style.css
  $('styles').querySelector(`[value=${style.id}]`).checked = true;
  if (game) showScore();
  dress();
  setCats();
}
// Who has ears, after a choice or a switch of style.
function setCats() {
  cats = catsFrom(chosen, document.documentElement.dataset.style);
  $('cats').querySelector(`[value=${cats}]`).checked = true;
  if (game) showHand();
  showSlimes();
  stale = true;
}
let wide = 0;       // the last width of the canvas
let stale = true;   // whether the picture has to be painted although no slime moves

function fit() {
  const {width: w, height: h} = canvas.getBoundingClientRect();
  if (w !== wide) letGo();  // the finger is over another place now
  wide = w;
  const {paddingTop, paddingBottom} = getComputedStyle(document.body);  // what the phone covers
  const place = layout(w, h, {top: parseFloat(paddingTop), bottom: parseFloat(paddingBottom)});
  document.body.style.setProperty('--head', `${place.head}px`);
  document.body.style.setProperty('--wide', `${place.wide}px`);
  painter.fit(w, h, devicePixelRatio, place);
  scene.fit(place, devicePixelRatio);
  paint(0); paintScene(performance.now());  // a resized canvas is empty
  showSlimes(); dress();
}

function paint(steps) {
  const {world, time} = game, moving = painter.paint({world, hand, droplets, floats, danger: danger(game), time,
    cats: isCat}, steps);
  stale = moving && !resting();
}

function paintScene(now) {
  const mood = now < glad ? 'plop' : danger(game).share > 0 ? 'worried' : 'happy';
  scene.paint({x: startX(hand.level, hand.x), mood, known, moving: !resting() && game.world.quiet < 2,
    hang: view.hang}, now);
}

function showHand() {
  const {nextId} = game.world;  // the hanging slime will have it
  hand.level = current(game);
  hand.cat = willBeCat(nextId);
  const next = upcoming(game);
  // 48: as in style.css
  preview.show(next, 48, devicePixelRatio, 10 + 6 * RADII[next] / RADII[4], willBeCat(nextId + 1));
  $('next').setAttribute('aria-label', t('nextSize', {n: next + 1}));
}

function showScore() {
  best = Math.max(best, storedBest());  // another tab may have got further
  if (game.score > best) {
    best = game.score; record = true;
    keep('plop-best', best);
  } else if (game.score < best) record = false;
  // One element per digit, as not every font has digits of one width; style.css gives them one.
  $('score').setAttribute('aria-label', game.score);
  const digits = [...String(game.score)].map(d => Object.assign(document.createElement('span'), {textContent: d}));
  $('score').replaceChildren(...styleOf(document.documentElement.dataset.style).font ? digits : [game.score]);
  $('best').textContent = t('best', {n: best});
}

/* ---------- sheets ---------- */
const sheets = [$('menu'), $('looks'), $('audio'), $('more'), $('ask'), $('wipe'), $('end')];
// Whether the jar stands still.
const resting = () => game.over || sideways.matches || sheets.some(s => s.open);

function open(sheet) {
  letGo();
  for (const s of sheets) s.close();
  cover(sheet);
}
// Closing this one goes back to the sheet it lies over.
function cover(sheet) {
  if (sheet !== $('end')) quiet();  // the sound of a lost round goes on under its sheet
  sheet.showModal();
}
// What the style puts on the sheets that are open.
function dress() {
  for (const s of sheets) if (s.open) scene.crown(s.querySelector('.crown'), devicePixelRatio);
}
function end() {
  showScore();
  $('endScore').textContent = game.score;
  $('endBest').textContent = record ? t('newBest') : t('best', {n: best});
  $('end').classList.toggle('new', record);
  showSlimes();
  ending = setTimeout(open, PAUSE, $('end'));
}
const dresser = new ResizeObserver(dress);  // when a sheet opens, or gets higher or lower while it is open
for (const s of sheets) {
  s.addEventListener('close', () => { stale = true; });
  dresser.observe(s.querySelector('form'));
}
function showSound() {
  for (const [id, on, slider, value] of [['music', musical, 'musicVolume', loudness], ['sound', audible, 'volume', volume]]) {
    $(id).checked = on;
    $(slider).disabled = !on;
    $(slider).value = value;
    $(slider).parentNode.style.setProperty('--at', value / 100);
  }
  showSong();
}
function showSong() {
  for (const input of $('tunes').querySelectorAll('input')) {
    input.checked = input.value === tune;
    input.parentNode.querySelector('small').textContent = musical && input.checked ? t('song', {n: playing().n}) : '';
  }
}
$('menuButton').addEventListener('click', () => {
  $('sticky').checked = sticky;
  open($('menu'));
});
$('looksButton').addEventListener('click', () => cover($('looks')));
$('audioButton').addEventListener('click', () => { showSound(); cover($('audio')); });
$('moreButton').addEventListener('click', () => { showLog(); cover($('more')); });
$('styles').addEventListener('change', e => {
  setStyle(e.target.value);
  store.set('plop-style', e.target.value);
  logSwitch(plays, 'style', e.target.value);
  logSwitch(plays, 'cats', cats);
  save();
});
$('themes').addEventListener('change', e => {
  setTheme(e.target.value);
  store.set('plop-theme', e.target.value);
  logSwitch(plays, 'theme', e.target.value);
  showHand();
  stale = true;
  save();
});
// Not on `change`: a tap on the choice that came with the style is a choice too. A tap on a label clicks twice.
$('cats').addEventListener('click', e => {
  if (!e.target.matches('input')) return;
  chosen = e.target.value;
  setCats();
  store.set('plop-cats', chosen);
  logSwitch(plays, 'cats', cats);
  save();
});
$('log').addEventListener('change', () => {
  setOn(plays, $('log').checked);
  recordRound();
  savePlays();
  showLog();
});
$('language').addEventListener('change', e => {
  setLang(e.target.value);
  store.set('plop-lang', e.target.value);
});
$('download').addEventListener('click', download);
$('clear').addEventListener('click', () => cover($('wipe')));
$('wiped').addEventListener('click', () => { clearLog(plays); savePlays(); showLog(); });
$('wipe').addEventListener('close', () => { if ($('logButtons').hidden) $('log').focus(); });  // “Clear log” is gone
// The phone's share menu where there is one, otherwise the link is copied, or shown if that is not allowed either.
$('share').addEventListener('click', async () => {
  const url = location.origin + location.pathname;
  if (navigator.share) return navigator.share({title: 'Plop', text: t('shareText'), url}).catch(() => {});
  let answer = t('linkCopied');
  try { await navigator.clipboard.writeText(url); } catch { answer = url; }
  const say = text => { $('share').textContent = text; $('share').classList.toggle('address', text === url); };
  say(answer);
  setTimeout(say, 3000, t('share'));
});
$('again').addEventListener('click', () => open($('ask')));
$('sure').addEventListener('click', newRound);
$('end').addEventListener('close', () => { quiet(); newRound(); });  // also with Esc: there is nothing to go back to
$('sticky').addEventListener('change', () => {
  sticky = $('sticky').checked;
  store.set('plop-sticky', sticky ? 'on' : 'off');
  setSticky(game.world, sticky);
  logSwitch(plays, 'sticky', sticky);
  stale = true;
  save(); restart();
});

$('sound').addEventListener('change', () => {
  audible = $('sound').checked;
  store.set('plop-sound', audible ? 'on' : 'off');
  setSound(audible, volume);
  showSound();
  if (audible) sound('merge', SAMPLE);
});
$('volume').addEventListener('input', () => {
  volume = $('volume').valueAsNumber;
  store.set('plop-volume', volume);  // not on `change`, which a drag that the system ends does not send
  setSound(audible, volume);
  showSound();
});
$('volume').addEventListener('change', () => sound('merge', SAMPLE));
$('music').addEventListener('change', () => {
  musical = $('music').checked;
  store.set('plop-music', musical ? 'on' : 'off');
  setMusic(musical, loudness);
  showSound();
});
$('musicVolume').addEventListener('input', () => {
  loudness = $('musicVolume').valueAsNumber;
  store.set('plop-music-volume', loudness);
  setMusic(musical, loudness);
  showSound();
});
$('tunes').addEventListener('change', e => {
  tune = e.target.value;
  store.set('plop-music-style', tune);
  setTune(tune, nextSong(tune));
  showSong();
});
onSong((style, n) => {
  songs[style] = songAfter(n);
  const all = {...songsFrom(store.get('plop-songs')), [style]: songs[style]};
  if (store.set('plop-songs', JSON.stringify(all))) delete songs[style];  // a second tab may count on
  showSong();
});

/* ---------- readout ---------- */
// Counted since the start of the round or the last switch of stickiness and only while slimes move (see speed.js),
// because Safari's clock is too coarse for single frames. The frame rate is always that of the last half second.
let counts, last = NaN, shown = 0, shownAt = 0;
function restart() { counts = startCount(performance.now()); }

function count(now, moved, stepping, painting) {
  const frame = {now, gap: now - last, moved, stepping, painting};
  last = now;
  if (plays.on && !filled) countFrame(logged, frame);
  if (!dev) return;
  countFrame(counts, frame);
  shown++;
  if (now - shownAt < 500) return;
  const {frames, slow, drawing, physics} = counts;
  const share = (sum, unit) => (frames ? (sum / frames).toFixed(2) : '–') + unit;
  $('readout').textContent = [
    `${Math.round(1000 * shown / (now - shownAt))} fps, slow ${share(100 * slow, '%')}`,
    `physics max ${physics ? physics.toFixed(2) : '–'} ms`,
    `draw ${share(drawing, ' ms')}, ratio ${+view.ratio.toFixed(2)}`,
    `${game.world.bodies.length} slimes${filled ? ', merging off' : ''}`,
    `${BUILD}, ${innerWidth} x ${innerHeight}`].join('\n');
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

// Focus rings only once a key was used, until the next touch, see style.css.
addEventListener('keydown', () => { document.documentElement.dataset.keys = ''; }, true);
addEventListener('pointerdown', () => { delete document.documentElement.dataset.keys; }, true);

// Sound may start only from a gesture. In the capture phase, so before the sound that the gesture makes.
for (const name of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(name, unlock, true);

// No zoom: iOS ignores user-scalable=no, so block Safari's pinch gestures (double-tap is off via touch-action).
for (const name of ['gesturestart', 'gesturechange']) document.addEventListener(name, e => e.preventDefault());
// No magnifying glass on holding or double-tapping the jar.
canvas.addEventListener('touchstart', e => e.preventDefault(), {passive: false});

/* ---------- loop ---------- */
const clock = {};
document.addEventListener('visibilitychange', () => {
  setHidden(document.hidden);
  letGo();
  last = NaN; shown = 0; shownAt = performance.now();
  if (document.hidden) save();
});
// A hidden page has saved already, and another tab may have gone on since.
addEventListener('pagehide', () => { setHidden(true); if (!document.hidden) save(); });
addEventListener('pageshow', () => setHidden(document.hidden));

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
  paintScene(now);
  count(now, moved, middle - start, performance.now() - middle);
}

setSound(audible, volume);
setMusic(musical, loudness);
setTune(tune, nextSong(tune));
$('dev').hidden = !dev;
$('fill').addEventListener('click', () => {
  save();
  begin(createGame(Date.now(), sticky));
  filled = true; wait = 0;
});
for (const {id} of STYLES) {
  const label = document.createElement('label');
  label.innerHTML = `<input type="radio" name="style" value="${id}"><canvas></canvas>`;
  label.firstChild.dataset.label = id;
  $('styles').append(label);
}
setLang(langFrom(store.get('plop-lang'), navigator.languages));
setTheme(store.get('plop-theme'));
setStyle(store.get('plop-style'));
for (const input of $('themes').querySelectorAll('input')) {  // each choice is a slime in its theme
  const {setTheme, show} = createPainter(input.nextElementSibling);
  const theme = themeOf(input.value);
  setTheme(theme);
  input.nextElementSibling.style.background = theme.page[1];
  show({jelly: 1, book: 2, day: 6, night: 3}[input.value], 50, devicePixelRatio, 17);  // 50: as in style.css
}
const run = saved();
if (run) {
  begin(run.game, run.record, run.biggest, run.cats);
  if (!resumes(plays, game)) recordRound();
} else newRound();
const sizer = new ResizeObserver(fit);
sizer.observe(canvas);
sizer.observe(document.body);  // its padding is what the phone covers, which may change alone
// Texts on a canvas do not change by themselves. Both, so that a switch of style finds its font ready.
for (const font of ['800 20px "Baloo 2"', '20px "Patrick Hand"']) document.fonts.load(font).then(fit).catch(() => {});
navigator.serviceWorker?.register('sw.js').catch(() => {});  // offline play
requestAnimationFrame(frame);
