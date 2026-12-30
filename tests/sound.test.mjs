// The sounds and the music, without a browser: first with no Web Audio at all, then with a stand-in that notes what
// would play.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {random} from './shape.mjs';

const file = readFileSync(new URL('../sounds/pops.wav', import.meta.url));
globalThis.fetch = async () => new Response(file);  // before the import, which loads the clips
const {EVENTS, force, warner, unlock, setHidden, setSound, quiet, sound} = await import('../src/sound.js');
const {setMusic, setStyle, onSong, hush, playing} = await import('../src/music/player.js');
const {STEPS, changeAt, compose} = await import('../src/music/compose.js');
const {instruments} = await import('../src/music/instruments.js');
const {notesOf} = await import('../src/music/notes.js');
await new Promise(done => setTimeout(done, 50));

let live = null, sources = [], samples = 0;  // the latest context, all that was started, and the samples of all buffers
const param = (value = 0) => {
  const set = v => { p.goal = v; }, p = {value, goal: value, cancelScheduledValues() {}};
  for (const f of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) p[f] = set;
  return p;
};
const node = (extra = {}) => ({
  to: new Set(),
  connect(to) { this.to.add(to); return to; },
  disconnect() { this.to.clear(); },
  ...extra,
});
const source = context => node({
  playbackRate: param(1), frequency: param(), detune: param(), context,
  start(at = 0) { this.at = at; sources.push(this); },
  stop() { if (this.at === undefined) throw new Error('never started'); },
});
class Audio {
  destination = 'speaker';
  sampleRate = 8000;
  currentTime = 0;
  createGain() { return node({gain: param(1)}); }
  createBiquadFilter() { return node({frequency: param(), Q: param()}); }
  createStereoPanner() { return node({pan: param()}); }
  createDelay() { return node({delayTime: param()}); }
  createConvolver() { return node(); }
  createWaveShaper() { return node(); }
  createDynamicsCompressor() {
    return node({threshold: param(), knee: param(), ratio: param(), attack: param(), release: param()});
  }
  createOscillator() { return source(this); }
  createBufferSource() { return source(this); }
  createBuffer(_, n, rate) {
    samples += n;
    return {duration: n / rate, copyToChannel() {}, getChannelData: () => new Float32Array(n)};
  }
}
class Live extends Audio {
  state = 'suspended';
  constructor() { super(); live = this; }
  async resume() { if (!this.dead) this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  async close() { this.state = 'closed'; }
}
class Offline extends Audio {
  constructor(_, n) { super(); this.length = n; }
  async startRendering() { return this.createBuffer(1, this.length, this.sampleRate); }
}
// All that a sound passes through on its way out.
function path(from, seen = new Set()) {
  for (const to of from.to ?? []) if (!seen.has(to)) path(to, seen.add(to));
  return seen;
}
const heard = from => path(from).has('speaker');

// What an event asks for: [clips, dB, options] each.
function asked(event, value) {
  const calls = [];
  EVENTS[event]((...call) => calls.push(call), value, random(1));
  return calls;
}
const SIZES = [2, 3, 4, 5, 6, 7, 8, 9, 10];

test('every event sounds, for every size and force, with clips that exist', () => {
  const all = [['plop'], ['warn'], ['over'], ...SIZES.map(s => ['merge', s]), ...[0, 0.5, 1].map(f => ['land', f])];
  assert.deepEqual(new Set(all.map(([event]) => event)), new Set(Object.keys(EVENTS)));
  for (const [event, value] of all) {
    const calls = asked(event, value);
    assert.ok(calls.length > 0, event);
    for (const [clips, db, {rate = 1, at = 0, dull = 0} = {}] of calls) {
      assert.ok(clips.length > 0 && clips.every(c => Number.isInteger(c) && c >= 1 && c <= 9), event);
      assert.ok(db < 0 && rate > 0.1 && rate < 4 && at >= 0 && at < 3 && dull >= 0, `${event} ${db} ${rate} ${at}`);
    }
  }
});

test('merges get deeper with every size', () => {
  const mean = size => {
    const rates = asked('merge', size).map(([, , {rate}]) => rate);
    return rates.reduce((a, b) => a + b) / rates.length;
  };
  for (const size of SIZES.slice(1)) assert.ok(mean(size) < mean(size - 1), `size ${size}`);
});

test('the harder a slime lands, the louder', () => {
  const loud = [600, 900, 1200, 1500].map(speed => asked('land', force(speed))[0][1]);
  for (let i = 1; i < loud.length; i++) assert.ok(loud[i] > loud[i - 1], `${loud}`);
  assert.ok(force(0) === 0 && force(5000) === 1);
});

test('the warning waits half a second, repeats, and starts anew after the danger', () => {
  const warn = warner(), times = [];
  for (let i = 0; i <= 400; i++) if (warn(i < 200 || i >= 250, i / 100)) times.push(i / 100);
  assert.deepEqual(times, [0.5, 1.15, 1.8, 3, 3.65]);
});

test('without Web Audio nothing plays and nothing breaks', () => {
  setSound(true, 70);
  unlock({type: 'click'});
  sound('merge', 5);
  quiet();
  setHidden(true);
  setHidden(false);
  setSound(false, 0);
});

test('plays from the first tap on, but not while switched off or hidden, and thins out landings', async () => {
  globalThis.AudioContext = Live;
  const starts = (...what) => { const before = sources.length; sound(...what); return sources.length - before; };
  setSound(true, 70);
  assert.equal(starts('merge', 5), 0, 'before the tap');
  unlock({type: 'click'});
  assert.equal(samples, (file.length - 44) / 2, 'the clips are the whole file');
  assert.equal(starts('merge', 5), 2);
  setSound(false, 70);
  assert.equal(starts('merge', 5), 0, 'switched off');
  setSound(true, 70);
  setHidden(true);
  assert.equal(starts('merge', 5), 0, 'hidden');
  setHidden(false);
  const lands = () => [1, 2, 3, 4, 5].reduce(sum => sum + starts('land', 1), 0);
  assert.equal(lands(), 3);
  live.currentTime = 0.05;
  assert.equal(lands(), 0);
  live.currentTime = 0.2;
  assert.equal(lands(), 3);

  // What is still to come of a long sound is gone, and a new one right after it is not.
  for (const stop of [quiet, () => { setSound(false, 70); setSound(true, 70); }, () => { setHidden(true); setHidden(false); }]) {
    sources = [];
    sound('over');
    stop();
    sound('merge', 5);
    await new Promise(done => setTimeout(done, 150));
    assert.deepEqual(sources.map(heard), [...Array(9).fill(false), true, true]);
  }
});

// Time passes: for the timers, and for the audio clock while it runs.
async function pass(t, seconds) {
  for (let i = 0; i < seconds * 10; i++) {
    if (live.state === 'running' && !live.frozen) live.currentTime += 0.1;
    t.mock.timers.tick(100);
    await new Promise(done => setImmediate(done));
  }
}
const bar = song => STEPS * 15 / song.bpm;
let given = 0;   // songs the worker was given
const ROOM = 8;  // seconds, more than enough until a song has begun

// Starts song n of a style on a new page, as far as sound.js and the player can tell. Returns the songs that start.
async function begin(t, style, n) {
  t.mock.timers.enable({apis: ['setTimeout', 'setInterval']});
  globalThis.OfflineAudioContext = Offline;
  globalThis.Worker = class {
    postMessage({id, song}) {
      given++;
      const made = new Map(notesOf(song).map(([toy, m]) => [`${toy}:${m}`, new Float32Array(80)]));
      queueMicrotask(() => this.onmessage({data: {id, samples: made}}));
    }
  };
  t.after(() => {
    hush(false);
    setMusic(false, 50);
    setSound(false, 70);
    t.mock.timers.tick(1000);
  });
  const songs = [];
  setSound(false, 70);
  setMusic(true, 50);
  setHidden(false);
  setStyle(style, n);
  onSong((...song) => songs.push(song.join(' ')));
  unlock({type: 'click'});
  await pass(t, ROOM);
  assert.deepEqual(songs, [`${style} ${n}`]);
  return songs;
}

test('pops and music do not switch each other off, and the context sleeps only without both', async t => {
  await begin(t, 'tea', 1);
  const pops = () => { const before = sources.length; sound('merge', 5); return sources.length - before; };
  const plays = async () => { sources = []; await pass(t, 6); return sources.some(heard); };
  assert.equal(pops(), 0, 'pops are off');
  assert.ok(await plays(), 'music alone');
  setSound(true, 70);
  assert.equal(pops(), 2, 'both');
  setMusic(false, 50);
  await pass(t, 1);
  assert.equal(await plays(), false, 'music off');
  assert.equal(live.state, 'running');
  assert.equal(pops(), 2, 'pops alone');
  setSound(false, 70);
  await pass(t, 1);
  assert.equal(live.state, 'suspended');
  setMusic(true, 50);
  assert.ok(await plays(), 'music again');
  setHidden(true);
  await pass(t, 1);
  assert.equal(live.state, 'suspended', 'hidden');
  setHidden(false);
  assert.ok(await plays(), 'back');
});

test('quiet leaves the music alone', async t => {
  await begin(t, 'tea', 2);
  setSound(true, 70);
  sources = [];
  await pass(t, 0.5);
  const music = sources.filter(heard);
  sources = [];
  sound('over');
  const pops = sources;
  quiet();
  t.mock.timers.tick(100);
  assert.ok(music.length && music.every(heard));
  assert.ok(pops.length && !pops.some(heard));
});

test('a dead context is replaced by the next tap, and the song goes on in its bar', async t => {
  const songs = await begin(t, 'candy', 1), song = compose('candy', 1), old = live;
  await pass(t, 200 - ROOM);
  old.state = 'interrupted';
  old.dead = true;
  unlock({type: 'click'});
  await pass(t, 1);
  assert.equal(live, old, 'it gets a chance to come back');
  unlock({type: 'click'});
  assert.notEqual(live, old);
  assert.equal(old.state, 'closed');
  let after = 0;
  for (; songs.length < 2 && after < 400; after++) await pass(t, 1);
  assert.deepEqual(songs, ['candy 1', 'candy 2']);
  const all = 200 + after, due = changeAt(song, 0) * bar(song);
  assert.ok(all > due - 1 && all < due + 15, `${all} s instead of ${due}`);  // it was prepared twice
});

const tap = () => { for (const type of ['pointerdown', 'pointerup', 'click']) unlock({type}); };

test('a context whose clock stands still is replaced, without computing the song again', async t => {
  const songs = await begin(t, 'tea', 6), old = live, before = given;
  await pass(t, 20);
  old.frozen = true;
  tap();
  assert.equal(live, old);
  await pass(t, 1);
  tap();
  assert.notEqual(live, old);
  assert.equal(old.state, 'closed');
  sources = [];
  await pass(t, ROOM);
  assert.ok(sources.some(heard) && playing().state === 'play');
  assert.deepEqual([songs, given], [['tea 6'], before]);
});

test('a healthy context is kept', async t => {
  await begin(t, 'tea', 7);
  const old = live;
  for (const wait of [0.1, 0.4, 1, 5]) {
    tap();
    await pass(t, wait);
    tap();
  }
  setHidden(true);
  await pass(t, 5);
  setHidden(false);
  tap();
  await pass(t, 1);
  tap();
  old.frozen = true;           // held up for a moment only
  await pass(t, 1);
  old.frozen = false;
  await pass(t, 0.1);
  tap();
  assert.equal(live, old);
});

test('an iPhone tab that was left gets a new context with the next tap, once', async t => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), main = live;
  t.after(() => {
    Object.defineProperty(globalThis, 'navigator', was);
    live = main;
  });
  Object.defineProperty(globalThis, 'navigator', {value: {userAgent: 'iPhone'}, configurable: true});
  const phone = await import('../src/sound.js?iphone');
  t.mock.timers.enable({apis: ['setTimeout']});
  phone.unlock({type: 'click'});
  const old = live;
  await pass(t, 1);
  phone.setHidden(true);
  await pass(t, 1);
  phone.setHidden(false);
  phone.unlock({type: 'pointerdown'});
  assert.equal(live, old, 'not a gesture there');
  phone.unlock({type: 'click'});
  const fresh = live;
  assert.notEqual(fresh, old);
  await pass(t, 1);
  phone.unlock({type: 'click'});
  assert.equal(live, fresh);
});

test('music switched off and on while a song leaves is heard at once', async t => {
  await begin(t, 'tea', 8);
  const song = compose('tea', 8);
  setSound(true, 70);
  await pass(t, changeAt(song, 0) * bar(song) - ROOM - 3);
  const leaving = () => sources.filter(heard).some(from => [...path(from)].some(x => x.frequency?.goal === 300));
  sources = [];
  await pass(t, 1);
  assert.ok(leaving());
  setMusic(false, 50);
  await pass(t, 5);
  setMusic(true, 50);
  sources = [];
  await pass(t, 3);
  assert.equal(playing().n, 8);
  assert.ok(sources.some(heard) && !leaving());
});

test('a style chosen after a song failed does not wait', async t => {
  await begin(t, 'tea', 9);
  const {createConvolver} = Audio.prototype;
  t.after(() => { Audio.prototype.createConvolver = createConvolver; });
  Audio.prototype.createConvolver = () => { throw new Error('no memory'); };
  setStyle('candy', 5);
  await pass(t, 3);
  assert.equal(playing().state, 'load');
  Audio.prototype.createConvolver = createConvolver;
  setStyle('candy', 6);
  await pass(t, 3);
  assert.deepEqual(playing(), {style: 'candy', n: 6, state: 'play'});
});

test('nor does one chosen while a song fails', async t => {
  await begin(t, 'tea', 10);
  const {createConvolver} = Audio.prototype;
  t.after(() => { Audio.prototype.createConvolver = createConvolver; });
  Audio.prototype.createConvolver = () => {
    Audio.prototype.createConvolver = createConvolver;
    setStyle('candy', 8);
    throw new Error('no memory');
  };
  setStyle('candy', 7);
  await pass(t, 3);
  assert.deepEqual(playing(), {style: 'candy', n: 8, state: 'play'});
});

test('of several styles in a row only the last one plays', async t => {
  const songs = await begin(t, 'tea', 3);
  setStyle('toybox', 1);
  await pass(t, 0.1);
  setStyle('candy', 1);
  setStyle('toybox', 2);
  await pass(t, ROOM);
  setStyle('toybox', 2);
  await pass(t, ROOM);
  assert.deepEqual(songs, ['tea 3', 'toybox 2']);
  assert.deepEqual(playing(), {style: 'toybox', n: 2, state: 'play'});
});

test('the next song of the style comes after five minutes, once, and after the last one the first', async t => {
  const songs = await begin(t, 'candy', 1000), song = compose('candy', 1000);
  const due = changeAt(song, 0) * bar(song);
  await pass(t, due - ROOM - 2);
  assert.deepEqual(songs, ['candy 1000']);
  await pass(t, 30);
  assert.deepEqual(songs, ['candy 1000', 'candy 1']);
});

test('danger holds the next song back, even one that is about to start', async t => {
  const songs = await begin(t, 'candy', 4), song = compose('candy', 4), due = changeAt(song, 0) * bar(song);
  await pass(t, due - ROOM - 1);
  hush(true);
  await pass(t, 60);
  assert.deepEqual(songs, ['candy 4']);
  hush(false);
  await pass(t, 30);
  assert.deepEqual(songs, ['candy 4', 'candy 5']);
});

test('danger muffles the music, also a song that starts in it, and bells end it at most every 10 s', async t => {
  await begin(t, 'tea', 4);
  const muffled = async () => {
    sources = [];
    await pass(t, 6);
    const ways = sources.filter(heard).map(from => [...path(from)].some(x => x.frequency?.goal === 350));
    assert.ok(ways.length);
    return ways.every(Boolean);
  };
  const rings = (...how) => { const before = sources.length; hush(...how); return sources.length - before; };
  assert.equal(rings(false, true), 0, 'there was no danger');
  assert.equal(rings(true), 0);
  assert.ok(await muffled());
  setStyle('tea', 5);
  await pass(t, ROOM);
  assert.equal(playing().n, 5);
  assert.ok(await muffled(), 'a new song');
  Object.assign(live, {state: 'interrupted', dead: true});
  unlock({type: 'click'});
  await pass(t, 1);
  unlock({type: 'click'});
  await pass(t, ROOM);
  assert.ok(await muffled(), 'a new context');
  assert.equal(rings(false, true), 8);
  assert.equal(await muffled(), false);
  hush(true);
  assert.equal(rings(false, true), 0, 'too soon');
  assert.equal(await muffled(), false);
  hush(true);
  assert.equal(rings(false), 0, 'without bells');
  hush(true);
  assert.equal(rings(false, true), 8);
});

test('a missing note is silent and does not keep a song from ending', () => {
  const song = compose('tea', 1), hits = {}, out = node();
  const band = instruments(new Live(), song, {hits, notes: new Map(), verb: [], r: () => 0.5}, out);
  sources = [];
  band.play({i: 'bass', s: 0, len: 4, n: 40, v: 1}, 0);
  assert.equal(sources.length, 0);
  band.close();
});
