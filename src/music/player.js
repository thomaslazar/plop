// Plays the songs, one after the other, on the context of sound.js, which alone decides when it runs: start and stop
// come from there. A timer looks a little ahead (LOOK seconds, every TICK ms) and places the notes on the audio clock.
// Every song has a node graph of its own (instruments.js): the old one walks off and is thrown away with its echoes.
import {check, share} from '../sound.js';
import {STEPS, changeAt, compose, events, sectionAt} from './compose.js';
import {instruments, prepare, redirectable, renew} from './instruments.js';
import {rest} from './notes.js';

const LOOK = 0.2, TICK = 25;
const LEVEL = 0.8;                        // gain at full volume. At the default volumes a merge is 6 dB above the loudest chorus
const FADE = 0.06, SWITCH = 0.08;         // seconds to fade out before a sleep, and for another style
const AHEAD = 30;                         // seconds before its start in which the next song is prepared
const WALK = 2;                           // bars over which the old one leaves
const RETRY = 5;                          // seconds after a song could not be prepared
const SONGS = 1000;                       // of a style, then it starts over
const DULL = 350, LOW = 10 ** (-10 / 20);  // hushed: Hz and gain
const SHUT = 0.25, OPEN = 0.5;            // seconds to get there and back
const BELLS = 10, RISE = 0.15;            // seconds between two runs of bells, and until one starts: the filter opens first

let ctx = null, timer = 0, on = false, volume = 50, tell = () => {};
// Songs go into tone and on through two gains, for hush and for the volume. The others move all three.
let tone = null, setTone = null, setLow = null, setOut = null;
// What plays: {style, n, song, ready, graph, step, at, swap, leaving, bar}. step comes next, at its time; swap: the
// step at which the next song starts; bar: the notes of this one.
let cur = null;
// What comes: {style, n, from, song, ready, had}. from: its first step; ready: what prepare gave; had: the same for the
// context before.
let next = null;
let gone = [], free = 0;                  // [graph, when it is silent] each, and when the next song may start
let busy = null, retry = 0;               // the context a song is being prepared for, and when to try again
let hushed = false, rang = -Infinity;     // rang: when the bells were last heard

const sp = song => 15 / song.bpm;         // seconds per step
const wanted = (style, n, from = 0, had = null) => ({style, n, from, song: null, ready: null, had});
const linear = (a, b, x) => a + (b - a) * x, even = (a, b, x) => a * (b / a) ** x;

function attach(c, to) {
  const gain = v => {
    const g = c.createGain();
    g.gain.value = v;
    g.channelCount = 2;                   // see share in instruments.js
    g.channelCountMode = 'explicit';
    return g;
  };
  const low = gain(hushed ? LOW : 1), out = gain(0), open = c.sampleRate / 2;  // up there the filter does nothing
  tone = c.createBiquadFilter();
  tone.type = 'lowpass';
  tone.Q.value = 0.7;
  tone.channelCount = 2;
  tone.channelCountMode = 'explicit';
  tone.connect(low).connect(out).connect(to);
  setTone = redirectable(tone.frequency, hushed ? DULL : open, 'exponentialRampToValueAtTime', even);
  setLow = redirectable(low.gain, hushed ? LOW : 1, 'linearRampToValueAtTime', linear);
  setOut = redirectable(out.gain, 0, 'linearRampToValueAtTime', linear);
  // The song goes on from the start of its bar.
  const old = cur ?? next, had = ctx?.sampleRate === c.sampleRate ? old?.ready ?? old?.had : null;
  if (cur) next = wanted(cur.style, cur.n, Math.floor(cur.step / STEPS) * STEPS, had);
  else if (next) next = wanted(next.style, next.n, next.from, had);
  ctx = c;
  cur = null;
  gone = [];
  free = retry = 0;
  rang = -Infinity;
}

const fade = v => setOut(ctx.currentTime, ctx.currentTime + FADE, v);
const loud = () => (volume / 100) ** 2 * LEVEL;

share({
  wants: () => on,
  start(c, to) {
    if (c !== ctx) attach(c, to);
    timer = setInterval(pump, TICK);
    fade(loud());
    // While the pops kept the clock running, a song on its way out has fallen silent.
    if (cur?.leaving) stay(Math.ceil(cur.step / STEPS) + 1);
  },
  stop() {
    clearInterval(timer);
    timer = 0;
    fade(0);
  },
});

// One at a time: songs skipped meanwhile are never prepared.
async function load() {
  if (busy === ctx || !next || next.ready || ctx.currentTime < retry) return;
  const c = busy = ctx, mine = next;
  try {
    await rest();                         // each step in a task of its own, so that none holds up a frame for long
    mine.song = compose(mine.style, mine.n);
    await rest();
    mine.ready = await (mine.had ? renew(c, mine.had) : prepare(c, mine.song));
  } catch {
    mine.had = null;                      // next time all is made anew
    if (c === ctx) retry = c.currentTime + RETRY;
  }
  if (busy === c) busy = null;
}

function begin(at) {
  const {style, n, from, song, ready} = next;
  cur = {style, n, song, ready, graph: instruments(ctx, song, ready, tone), step: from, at, leaving: false, bar: []};
  cur.swap = changeAt(song, from / STEPS) * STEPS;
  next = null;
  if (!from) tell(style, n);
}

// The playing song goes on, to a section that starts two bars after `bar` or later.
function stay(bar) {
  if (cur.leaving) cur.graph.stay(ctx.currentTime);
  cur.leaving = false;
  cur.swap = changeAt(cur.song, bar) * STEPS;
}

// Prepares the next song and lets the playing one leave. In danger, or if the next one is not ready, it stays for
// another section.
function change(now) {
  const {song, graph, step, style, n} = cur, left = cur.at + (cur.swap - step) * sp(song) - now;
  if (left < AHEAD) next ??= wanted(style, n % SONGS + 1);
  if (left > WALK * STEPS * sp(song)) return;
  if (hushed || !next.ready) stay(Math.ceil(step / STEPS));
  else if (!cur.leaving) {
    graph.leave(now, now + left - 0.03);
    cur.leaving = true;
  }
}

function play({song, graph, step, at}) {
  const s = step % STEPS, bar = Math.floor(step / STEPS);
  if (!s) {
    cur.bar = events(song, bar);
    graph.cut(at, sectionAt(song, bar));
  }
  for (const e of cur.bar) if (e.s === s) graph.play(e, at);
}

function pump() {
  if (ctx.state !== 'running') return;
  const now = ctx.currentTime;
  gone = gone.filter(([graph, end]) => end > now || graph.close());
  load();
  if (!cur && next?.ready && now >= free) return begin(now + 0.06);  // the notes come next time: this took a while
  if (!cur) return;
  cur.at = Math.max(cur.at, now + 0.01);  // after a stall, go on from here
  change(now);
  while (cur.at < now + LOOK) {
    if (cur.leaving && cur.step === cur.swap) {
      gone.push([cur.graph, cur.at]);
      return begin(cur.at);
    }
    const due = {...cur};
    cur.step++;                           // first, so that a step that throws is not played again and again
    cur.at += sp(cur.song);
    play(due);
  }
}

// volume: 0 to 100.
export function setMusic(v, loudness) {
  const was = on;
  on = !!v;
  volume = loudness;
  if (timer && on) fade(loud());
  if (on !== was) check();
}

// Plays song n of a style at once, unless it is the one that plays or is about to.
export function setStyle(style, n) {
  const is = x => x?.style === style && x.n === n;
  if (is(cur ?? next)) return;
  if (!is(next)) next = wanted(style, n);
  retry = 0;
  if (!cur) return;
  const now = ctx.currentTime;
  free = now + SWITCH;
  cur.graph.leave(now, free);
  gone.push([cur.graph, free + 0.05]);
  cur = null;
}

// fn(style, n) whenever a song starts, but not when it goes on after a pause.
export function onSong(fn) { tell = fn; }

// Dull and quiet, or open again, with a run of bells on top if `bells`. The song goes on underneath.
export function hush(v, bells = false) {
  if (hushed === !!v) return;
  hushed = !!v;
  if (!ctx) return;
  const now = ctx.currentTime, end = now + (hushed ? SHUT : OPEN);
  setTone(now, end, hushed ? DULL : ctx.sampleRate / 2);
  setLow(now, end, hushed ? LOW : 1);
  if (hushed || !bells || !timer || !cur || now < rang + BELLS) return;
  rang = now;
  cur.graph.bells(now + RISE);
}

// state: `load` while a song is being prepared and nothing plays, `idle` while the music is off or asleep.
export function playing() {
  const {style, n} = cur ?? next ?? {};
  return {style, n, state: !timer || !style ? 'idle' : cur ? 'play' : 'load'};
}
