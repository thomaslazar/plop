import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {STYLES, PLAY_FOR, STEPS, changeAt, compose, events, keyIn, sectionAt} from '../src/music/compose.js';
import {notesOf, render, run} from '../src/music/notes.js';
import {note} from '../src/music/toys.js';

const songs = Object.fromEntries(STYLES.map(style => [style, Array.from({length: 60}, (_, i) => compose(style, i + 1))]));
const everySong = Object.values(songs).flat(), nameOf = song => `${song.style} ${song.seed}`;
const pairs = STYLES.flatMap(style => songs[style].slice(1).map((song, i) => [songs[style][i], song]));

test('songs hold only notes that can be played, bass and melody in their range', () => {
  const RANGE = {bass: [33, 62], lead: [60, 104], soft: [60, 104], lead2: [60, 104]};
  for (const song of everySong) {
    for (let bar = 0; bar < song.bars * 2; bar++) {
      for (const {i, n, g, len, v} of events(song, bar)) {
        const at = `${nameOf(song)}, bar ${bar}, ${i}`, [low, high] = RANGE[i] ?? [0, 127];
        for (const m of [n, g ?? n].flat()) assert.ok(m >= low && m <= high, `${at}: note ${m}`);
        assert.ok(len > 0 && Number.isFinite(len) && v > 0 && Number.isFinite(v), `${at}: ${len} steps at ${v}`);
      }
    }
  }
});

test('neighbouring songs differ in their chords, their kind of melody and who plays the chords', () => {
  for (const [a, b] of pairs) {
    assert.notDeepEqual(a.prog, b.prog, nameOf(b));
    assert.notEqual(a.shape, b.shape, nameOf(b));
    assert.notEqual(a.chords, b.chords, nameOf(b));
  }
  for (const style of STYLES) {
    assert.deepEqual([...new Set(songs[style].slice(0, 6).map(song => song.chords))].sort(), ['shine', 'tines', 'uke']);
  }
  for (const song of everySong) assert.notEqual(song.lead, song.patch.arp, nameOf(song));
});

test('a number always gives the same song, and songs do not repeat', () => {
  for (const style of STYLES) {
    assert.deepEqual(compose(style, 7), songs[style][6]);
    const tunes = new Set(Array.from({length: 200}, (_, i) => JSON.stringify(compose(style, i + 1).hook)));
    assert.ok(tunes.size >= 190, `${style}: ${tunes.size} melodies`);
  }
});

test('the next song comes after five minutes, where a section begins', () => {
  for (const song of everySong) {
    const sec = STEPS * 15 / song.bpm, due = Math.ceil(PLAY_FOR / sec);
    for (const bar of [0, due - 3, due, due + 5, due + 100]) {
      const at = changeAt(song, bar), wait = (at - Math.max(due, bar + 2)) * sec;
      assert.ok(at * sec >= PLAY_FOR && at >= bar + 2 && wait <= 30, `${nameOf(song)}, asked in ${bar}: ${at}`);
      assert.equal(sectionAt(song, at).b, 0);
    }
  }
});

test('nothing the owner sent away is played', () => {
  const toys = ['musicbox', 'bells', 'toypiano', 'kalimba', 'marimba', 'bubble', 'round', 'tines', 'shine', 'uke', 'felt'];
  for (const song of everySong) for (const [toy] of notesOf(song)) assert.ok(toys.includes(toy), `${nameOf(song)}: ${toy}`);
  const dir = new URL('../src/music/', import.meta.url);
  for (const file of readdirSync(dir)) assert.doesNotMatch(readFileSync(new URL(file, dir), 'utf8'), /sawtooth|square/, file);
});

test('every note is ready before a song starts, however long it plays', () => {
  for (const song of everySong.filter(({seed}) => seed <= 6)) {
    const ready = new Set(notesOf(song).map(String));
    const need = (toy, ...notes) => {
      for (const m of notes) assert.ok(ready.has(`${toy},${m}`), `${nameOf(song)}: ${toy} ${m}`);
    };
    for (let bar = 0; bar < 300; bar++) {
      need('bells', ...run(keyIn(song, sectionAt(song, bar).X)));  // the bells of the game may come at any time
      for (const {i, n, g} of events(song, bar)) {
        if (i === 'lead' || i === 'soft') need(song.lead, n, g ?? n);
        if (i === 'bass') need('round', n);
        if (i === 'arp') need(song.patch.arp, n);
        if (i === 'lead2') need('bells', n);
        if (i === 'stab') need(song.chords, ...n);
        if (i === 'pad' && song.patch.bed === 'felt') need('felt', ...n);
      }
    }
  }
});

test('a worker that never answers is given up, and the next song gets a new one', async t => {
  t.after(() => { delete globalThis.Worker; });
  t.mock.timers.enable({apis: ['setTimeout']});
  const {render} = await import('../src/music/notes.js?slow');
  let ended = false;
  globalThis.Worker = class {
    postMessage() {}
    terminate() { ended = true; }
  };
  const rendered = async (song, wait) => {
    let samples = null;
    render(song, 8000).then(d => { samples = d; });
    t.mock.timers.tick(wait);
    for (let i = 0; i < 1000 && !samples; i++) {
      await new Promise(done => setImmediate(done));
      t.mock.timers.tick(1);
    }
    return samples;
  };
  const samples = await rendered(songs.tea[0], 60000);
  assert.ok(ended && samples?.size);
  globalThis.Worker = class {
    postMessage({id}) { queueMicrotask(() => this.onmessage({data: {id, samples: 'by a worker'}})); }
  };
  // Not `equal`: if it failed, it would print all samples of a song, which takes 12 GB.
  assert.ok(await rendered(songs.tea[1], 0) === 'by a worker');
});

// Without a worker, as in Node, and with one that breaks.
test('all notes of a song are computed, clean and not too loud', async t => {
  t.after(() => { delete globalThis.Worker; });
  for (const [style, n] of [['candy', 3], ['tea', 1]]) {
    const song = songs[style][n - 1], samples = await render(song, 22050);
    assert.deepEqual([...samples.keys()], notesOf(song).map(([toy, m]) => `${toy}:${m}`));
    for (const [key, d] of samples) {
      assert.ok(d.length && d.every(x => Math.abs(x) < 1.5) && d.some(x => Math.abs(x) > 0.1), key);
    }
    globalThis.Worker = class {
      postMessage() { setTimeout(() => this.onerror(new Error('no such file'))); }
      terminate() {}
    };
  }
});

test('bass, ukulele and felt piano are in tune', () => {
  const RATE = 8000;
  const strength = (d, f) => {
    let a = 0, b = 0;
    for (let i = 0; i < d.length; i++) {
      a += d[i] * Math.cos(2 * Math.PI * f * i / RATE);
      b += d[i] * Math.sin(2 * Math.PI * f * i / RATE);
    }
    return Math.hypot(a, b);
  };
  for (const [toy, m] of [['round', 45], ['uke', 64], ['felt', 60]]) {
    const d = note(toy, m, RATE), f = 440 * 2 ** ((m - 69) / 12);
    // The loudest pitch within `reach` steps of so many cents.
    const loudest = (from, step, reach) => Array.from({length: 2 * reach + 1}, (_, i) => from + step * (i - reach))
      .map(c => [strength(d, f * 2 ** (c / 1200)), c]).sort((x, y) => y[0] - x[0])[0][1];
    const best = loudest(loudest(0, 10, 240), 1, 10);  // two octaves up and down
    assert.ok(Math.abs(best) <= 5, `${toy} ${m}: ${best} cents off`);
  }
});
