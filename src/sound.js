// The sounds of the game, all made of nine recorded pops: the game calls sound(event, value). Silent without Web Audio or
// clips. The numbers are those of docs/art/sounds.html, as picked by ear.

import {roll} from './core.js';

const RATE = 44100;
const CLIPS = [2627, 3251, 3355, 3699, 10746, 8295, 2055, 3591, 3408];  // samples of pop 1 to 9 in sounds/pops.wav
const POP = [1, 2, 3, 4, 8, 9];         // the short ones; 5 and 6 are long, 7 is not used
const SEED = 1;                         // of the choices made here, apart from those of the round
const SLOW = 600, FAST = 1540;          // speeds of landings: just let go right above the pile, and down to the empty floor
const WAIT = 0.5, AGAIN = 0.65;         // seconds over the line until the warning, and until the next one
const LANDS = 3, WITHIN = 0.1;          // at most so many landings in so many seconds
const FULL = 2.4 / 10 ** (0.6 * 5.5 / 20);  // gain at full volume: 2.4, less the 3.3 dB that the limiter adds by itself
const CLEAN = 0.9;                      // up to here the last stage changes nothing: the pops alone hardly get there
const FADE = 0.05;                      // seconds to fade out: a hard stop clicks, and squeaks on iOS
const RESUME = 500;                     // ms that a context may take to come back

const between = (a, b, x) => a * (b / a) ** x;  // even steps in pitch

// What each event sounds like: (play, value, random). Pure. play(clips, dB, {rate, at, dull}) picks one of the clips: rate
// is its speed, at the seconds from now, dull cuts off what is above so many Hz.
export const EVENTS = {
  // f: how hard, 0 to 1, see force.
  land(play, f) { play(POP, -34 + 10 * f, {rate: 0.75 - 0.2 * f, dull: 700 + 1100 * f}); },
  // size: 2 to 10, one more than the new level in core.js.
  merge(play, size) {
    const s = (size - 2) / 8;
    play(POP, -19, {rate: between(1.6, 0.6, s)});
    if (size > 6) play([6], -23, {rate: between(1, 0.6, s)});
    play(POP, -24, {rate: between(2, 0.85, s), at: 0.085});
  },
  plop(play, _, random) {
    play([5], -15, {rate: 0.6});
    play([6], -18, {rate: 0.5, at: 0.02});
    let at = 0.2;
    for (let i = 0; i < 14; i++) {
      play(POP, -21 - 0.6 * i, {rate: 0.9 * 1.06 ** i, at});
      at += 0.05 + 0.006 * i * (0.6 + 0.8 * random());
    }
  },
  warn(play) {
    play(POP, -31);
    play(POP, -32, {rate: 0.8, at: 0.13});
  },
  over(play) {
    let at = 0;
    for (let i = 0; i < 9; i++) {
      play(POP, -20 - 0.7 * i, {rate: 1.5 * 0.88 ** i, at});
      at += 0.07 * 1.22 ** i;
    }
  },
};

// The speed of a `land` event of core.js as 0 to 1.
export const force = speed => Math.min(1, Math.max(0, (speed - SLOW) / (FAST - SLOW)));

// Returns warn(above, now): whether `warn` is due, with above telling if a slime is over the line and now in seconds.
export function warner() {
  let due = null;
  return (above, now) => {
    if (!above) { due = null; return false; }
    due ??= now + WAIT;
    if (now < due) return false;
    due = now + AGAIN;
    return true;
  };
}

let clips = null;                       // {x, db} each: samples and loudness
let ctx = null, buffers = null;
let bus = null, out = null;             // sounds go into bus, which quiet replaces, and on into out, the volume
let end = null;                         // the last stage, for pops and music
let on = true, volume = 70, hidden = false;
let user = null, served = false;        // who else plays on the context, see share, and whether it may right now
let nap = 0, asleep = false, asked = 0;  // the timer of the suspend, whether it was called, and when a resume was
let stuck = false, back = false;        // a context that did not resume; an iOS tab that was left
let halted = null;                      // the time at which the clock of a running context stood still
let drawn = 0, lands = [];              // random numbers used; the times of the last landings
const before = {};                      // which clip a group had last
const nav = globalThis.navigator;
const IOS = /iP(hone|ad|od)/.test(nav?.userAgent ?? '') || (nav?.platform === 'MacIntel' && nav.maxTouchPoints > 1);  // iPadOS says Mac

const random = () => roll(SEED, drawn++);

// Loudness as the speaker of a phone gives it: the loudest 50 ms above 350 Hz.
function loudness(x) {
  const k = 1 - Math.exp(-2 * Math.PI * 350 / RATE), span = Math.min(RATE / 20, x.length), q = new Float32Array(x.length);
  let low = 0, sum = 0, most = 1e-9;
  for (let i = 0; i < x.length; i++) {
    low += k * (x[i] - low);
    q[i] = (x[i] - low) ** 2;
    sum += q[i];
    if (i >= span) sum -= q[i - span];
    most = Math.max(most, sum);
  }
  return 10 * Math.log10(most / span);
}

async function load() {
  // no-cache: like the texts, the file keeps its name in a new version.
  const answer = await fetch(new URL('../sounds/pops.wav', import.meta.url), {cache: 'no-cache'});
  if (!answer.ok) return;
  const samples = new Int16Array(await answer.arrayBuffer(), 44);
  let from = 0;
  clips = CLIPS.map(n => {
    const x = Float32Array.from(samples.subarray(from, from += n), v => v / 32768);
    return {x, db: loudness(x)};
  });
  if (ctx) fill();
}
load().catch(() => {});  // the game goes on in silence

function fill() {
  buffers = clips.map(({x}) => {
    const b = ctx.createBuffer(1, x.length, RATE);
    b.getChannelData(0).set(x);
    return b;
  });
}

function build() {
  // iOS: respect the silent switch and let other apps play on.
  if (nav?.audioSession) try { nav.audioSession.type = 'ambient'; } catch {}
  ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)();
  out = ctx.createGain();
  out.gain.value = gain();
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -6;
  limit.knee.value = 0;                 // the default of 30 lets loud moments through, and they clip
  limit.ratio.value = 12;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  end = ctx.createGain();
  end.gain.value = 0.5;
  end.channelCount = 2;                 // a mix that flips between mono and stereo makes Firefox drop a few ms
  end.channelCountMode = 'explicit';
  const round = ctx.createWaveShaper();
  round.curve = ROUND;
  end.connect(round).connect(ctx.destination);
  out.connect(limit).connect(end);
  renew();
  ctx.onstatechange = () => {
    if (ctx.state !== 'running') return;
    stuck = false;
    if (!needed()) wake();              // switched off meanwhile
  };
  lands = [];                           // its clock starts at 0
  if (clips) fill();
}

// Pops and music at full volume add up to almost twice full scale. This bends whatever is above CLEAN to stay below 1.
// It looks at each sample alone, so unlike a limiter it lets neither push the other down. It takes in -2 to 2, halved.
const ROUND = Float32Array.from({length: 4097}, (_, i) => {
  const x = i / 1024 - 2, over = Math.abs(x) - CLEAN;
  return over < 0 ? x : Math.sign(x) * (CLEAN + (1 - CLEAN) * Math.tanh(over / (1 - CLEAN)));
});

const gain = () => (volume / 100) ** 2 * FULL;

function renew() {
  bus = ctx.createGain();
  bus.connect(out);
}

// Ends all that sounds or is still to come. What is played from now on is heard in full.
export function quiet() {
  if (!ctx) return;
  const old = bus;
  old.gain.setTargetAtTime(0, ctx.currentTime, FADE / 5);
  setTimeout(() => old.disconnect(), FADE * 1000);
  renew();
}

const needed = () => !hidden && (on || !!user?.wants());

// Lets the other one play or not. To `stop` it has FADE seconds.
function serve(v) {
  if (v === served) return;
  served = v;
  if (v) user.start(ctx, end);
  else user.stop();
}

// The music plays on the same context, so that all the care for iOS is in this file, but past the limiter. user:
// {wants(), start(ctx, to), stop()}, to being what it plays into. start comes for every new or woken context, stop
// before it sleeps or is replaced, or once wants() is false.
export function share(other) {
  user = other;
  wake();
}
export {wake as check};                 // wants() may have changed

// Resumes or suspends, whatever is wanted now.
function wake() {
  if (!ctx) return;
  const c = ctx;
  clearTimeout(nap);
  serve(!hidden && !!user?.wants());
  if (!on || hidden) quiet();           // at once and not in the timer, which a locked phone may never run
  if (needed()) {
    if (c.state !== 'running' || asleep) {
      asleep = false;
      asked = performance.now();
      c.resume().catch(() => {});
      setTimeout(() => { if (c === ctx && needed() && c.state !== 'running') stuck = true; }, RESUME);
    }
  } else if (c.state === 'running') {
    nap = setTimeout(() => { asleep = true; c.suspend().catch(() => {}); }, FADE * 1000 + 40);
  }
}

// iOS can call a context running while its clock stands still, also on a page that was never hidden, as during a call.
// The next gesture looks again, so a page that was only held up does no harm.
function watch() {
  if (ctx.state !== 'running' || asleep) return;
  const c = ctx, clock = c.currentTime;
  setTimeout(() => {
    if (c === ctx && needed() && c.state === 'running' && !asleep && c.currentTime === clock) halted = clock;
  }, RESUME);
}

// From every gesture, before the sound it makes. After the phone was locked or the tab left, iOS can leave a context
// stopped for good, or call it running while it stays silent: then the next gesture builds a new one. pointerdown does
// not count as a gesture there. A gesture also means that the page is visible, which Safari does not always tell.
export function unlock(event) {
  hidden = !!globalThis.document?.hidden;
  const dead = back || (ctx?.state === 'running' ? ctx.currentTime === halted : stuck);
  if (ctx && !hidden && dead && event?.type !== 'pointerdown') {
    clearTimeout(nap);
    serve(false);
    ctx.onstatechange = null;
    try { ctx.close().catch(() => {}); } catch {}
    ctx = null;
    asleep = back = stuck = false;
    halted = null;
  }
  if (!ctx) try { build(); } catch { ctx = null; return; }
  wake();
  watch();
}

export function setHidden(v) {
  if (v && ctx) back = IOS && !nav.standalone;  // from the home screen it comes back by itself
  hidden = !!v;
  halted = null;
  wake();
}

// volume: 0 to 100.
export function setSound(v, loud) {
  on = !!v;
  volume = loud;
  if (ctx) out.gain.setTargetAtTime(gain(), ctx.currentTime, 0.005);
  wake();
}

function play(ids, db, {rate = 1, at = 0, dull = 0} = {}) {
  let i = Math.floor(random() * ids.length);
  if (ids.length > 1 && before[ids] === i) i = (i + 1) % ids.length;
  before[ids] = i;
  const n = ids[i] - 1, source = ctx.createBufferSource(), own = ctx.createGain();
  source.buffer = buffers[n];
  source.playbackRate.value = rate * (0.96 + 0.08 * random());
  own.gain.value = 10 ** ((db - clips[n].db) / 20) * (0.9 + 0.2 * random());
  if (dull) {
    const cut = ctx.createBiquadFilter();
    cut.type = 'lowpass';
    cut.frequency.value = dull;
    cut.Q.value = 0.5;
    source.connect(cut).connect(own);
  } else source.connect(own);
  own.connect(bus);
  source.start(ctx.currentTime + at);
}

// Plays an event of EVENTS now.
export function sound(event, value) {
  if (!ctx || !buffers || !on || hidden) return;
  // The first sound may wait for the context to come up. Later ones would pile up and all sound at once.
  if (ctx.state !== 'running' && performance.now() - asked > RESUME) return;
  if (event === 'land') {
    const now = ctx.currentTime;
    if (lands.length === LANDS && now - lands[0] < WITHIN) return;
    lands = [...lands, now].slice(-LANDS);
  }
  EVENTS[event](play, value, random);
}
