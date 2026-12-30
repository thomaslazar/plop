// The notes a song needs, computed in a worker, away from the game. This file is both: the page imports it, and it is
// the worker itself. Nothing is kept here: the notes belong to whoever asked for them.
import {events} from './compose.js';
import {DAMP, note} from './toys.js';

const PENTA = [0, 2, 4, 7, 9];
// Eight bells upwards in a key.
export const run = key => Array.from({length: 8}, (_, k) => 72 + key % 12 + 12 * Math.floor(k / 5) + PENTA[k % 5]);
// A ukulele has four strings.
export const voiced = (song, notes) => song.chords === 'uke' && notes.length < 4 ? [...notes, notes[0] + 12] : notes;

const sung = (song, {n, g}) => [song.lead, g ? [n, g] : [n]];
const bells = (_, {n}) => ['bells', run(n)];
// Which toy plays an event, and its notes. Drums are none, nor are the synth beds in instruments.js.
const PLAYED = {
  bass: (_, {n}) => ['round', [n]],
  arp: (song, {n}) => [song.patch.arp, [n]],
  stab: (song, {n}) => [song.chords, voiced(song, n)],
  pad: (song, {n}) => [song.patch.bed, song.patch.bed in DAMP ? n : []],
  lead: sung, soft: sung,
  lead2: (_, {n}) => ['bells', [n]],
  chime: bells, gliss: bells,
};

// [[toy, midi], ...] without duplicates: all that the song can ever play.
export function notesOf(song) {
  const found = new Map();
  // Twice around, as sections overlap differently once the song has started over.
  for (let bar = 0; bar < song.bars * 2; bar++) {
    for (const e of events(song, bar, true)) {
      const [toy, notes] = PLAYED[e.i]?.(song, e) ?? ['', []];
      for (const m of notes) found.set(`${toy}:${m}`, [toy, m]);
    }
  }
  return [...found.values()];
}

const PATIENCE = 20000;     // ms until a worker that says nothing is dropped
const LATE = new Error('the worker does not answer');  // perhaps the phone was locked: the next song gets a new one
let worker = null, failed = false, asked = 0;
const waiting = new Map();  // {resolve, reject, timer} by number of the request

function giveUp(error) {
  worker?.terminate();
  worker = null;
  for (const {reject, timer} of waiting.values()) {
    clearTimeout(timer);
    reject(error);
  }
  waiting.clear();
}

function ask(song, rate) {
  if (!worker) {
    worker = new Worker(new URL('./notes.js', import.meta.url), {type: 'module'});
    worker.onmessage = ({data: {id, samples}}) => {
      const asker = waiting.get(id);
      if (!asker) return;  // given up just before
      clearTimeout(asker.timer);
      asker.resolve(samples);
      waiting.delete(id);
    };
    worker.onerror = giveUp;
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => giveUp(LATE), PATIENCE);
    waiting.set(++asked, {resolve, reject, timer});
    worker.postMessage({id: asked, song, rate});
  });
}

export const rest = () => new Promise(go => setTimeout(go, 0));  // lets the page draw a frame

// Map 'toy:midi' -> Float32Array.
export async function render(song, rate) {
  if (globalThis.Worker && !failed) try { return await ask(song, rate); } catch (e) { failed = e !== LATE; }
  const samples = new Map();
  for (const [toy, m] of notesOf(song)) {
    samples.set(`${toy}:${m}`, note(toy, m, rate));
    await rest();
  }
  return samples;
}

if (globalThis.WorkerGlobalScope && globalThis instanceof WorkerGlobalScope) {
  onmessage = ({data: {id, song, rate}}) => {
    const samples = new Map(notesOf(song).map(([toy, m]) => [`${toy}:${m}`, note(toy, m, rate)]));
    postMessage({id, samples}, [...samples.values()].map(d => d.buffer));
  };
}
