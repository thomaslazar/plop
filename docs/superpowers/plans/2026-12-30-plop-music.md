# Plop, music and the sound sheet: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan
> task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Endless generated music in three sweet styles, a sheet for all sound settings, and music that holds its breath
while a round is in danger.

**Architecture:** `src/music/` holds the composer, the instruments and the player and knows nothing about the game.
`src/sound.js` keeps the pops and owns the one audio context, which the player gets from it. `src/ui.js` connects both
with the round, the sheet and the storage.

**Tech stack:** Web Audio, a module worker, ES modules, `node --test`. No dependencies, no build step.

**Spec:** `docs/superpowers/specs/2026-12-30-plop-music-design.md`

## Global constraints

- `CLAUDE.md` and `CONTRIBUTING.md` apply: Conventional Commits, no attribution lines of any kind, no em-dashes, visible
  text only in `lang/en.json`, typographic apostrophes, `plop-` prefix for storage keys, no `Math.random` in `src/`.
- `CLAUDE.md` stays in step: files, storage keys, tests, in the same commit.
- Physics and rules (`body.js`, `merge.js`, `core.js`) do not change, nor does `SAVE`. A round plays out the same with
  music on, off or missing.
- How the music sounds is settled: tempos, patterns, partials, levels and mix are taken over number for number, except
  where a task names a change. Out for good: plucked bass and violin, whistling, muted ukulele, harp, bouncy, wooden and
  tuba bass, sawtooth and square waves.
- Whole suite under 15 s; only tests of what a player would notice.
- About 45 minutes per task. No push.

## Review focus

- The first tap, a locked phone, a call, a switched app: music and pops both come back, at the latest with the next tap,
  and a context that iOS left dead is replaced without losing the song.
- Pops off and music on, and the other way round: neither silences, suspends or restarts the other. Both off: the context
  sleeps.
- Danger that ends by a merge, by a menu opened in the middle, by a loss, by “New game” or by a reload: the music never
  stays muffled when there is no danger and no lost round.
- Styles tapped in quick succession, or a change of song that falls into danger, a hidden page or a style change: one song
  plays in the end, never two and never none.
- Storage blocked or holding nonsense: defaults, no exception. `plop-sound` `off` from before the update: music off.

---

### Task 1: Songs and instruments

**Source:** `.superpowers/sdd/2026-12-30-plop-music/saved/page/src/` (what the owner heard last). Override's guide to this
system: `~/Development/Override/docs/music.md` (read only).

**Files:**
- Create: `src/music/{rng,melody,compose,drums,toys,instruments,notes}.js`, `tests/music.test.mjs`, `docs/music.md`,
  `docs/art/music/` (the listening page with its own copy of the modules, as reference)
- Modify: `sw.js`, `CLAUDE.md`, `ROADMAP.md` only if something there became untrue

**Interfaces, for task 2:**

```js
// compose.js, pure
export const STEPS, STYLES;                 // STYLES: ['toybox', 'candy', 'tea']
export function compose(style, n);          // song n, from 1; song.chords is 'tines', 'shine' or 'uke'
export function events(song, bar);
export function sectionAt(song, bar);       // {X, b, i, next, prev}
export function changeAt(song, bar);        // the bar at which the next song takes over, asked in `bar`
export const PLAY_FOR = 300;                // seconds a song plays before it may change
// notes.js
export function notesOf(song);              // [[toy, midi], ...] without duplicates: all that the song can play
export async function render(song, rate);   // Map 'toy:midi' -> Float32Array, from a worker, or in small steps without one
// instruments.js
export async function prepare(ctx, song);
export function instruments(ctx, song, prepared, out);  // {play, cut, leave, stay, close, bells(time)}
```

- [ ] **Step 1: Tests** in `tests/music.test.mjs`, 60 songs per style:
  - every event has a finite note and a positive length and level; `bass` lies in midi 33 to 62, `lead`, `soft` and
    `lead2` in 60 to 104;
  - neighbouring songs of a style differ in `prog` and in `shape`; the melody toy is never the toy of the little runs;
  - over songs 1 to 6 of every style all three chord toys occur, and neighbours differ;
  - `compose(style, n)` twice gives the same song; 200 songs of a style have at least 190 different `hook`s;
  - `changeAt`: never before 300 s of play, always at a bar where `sectionAt(...).b === 0`, at least 2 bars ahead of the
    bar asked in, and at most 30 s after both conditions can be met;
  - every toy in `notesOf` is on the list: musicbox, bells, toypiano, kalimba, marimba, bubble, round, tines, shine, uke,
    felt; no source file in `src/music/` contains `sawtooth` or `square`;
  - `render` without a worker gives samples for every note of `notesOf`, all finite, peak below 1.5, and the strongest
    pitch of `round` 45, `uke` 64 and `felt` 60 within 5 cents.
- [ ] **Step 2: See them fail.** `node --test tests/music.test.mjs`
- [ ] **Step 3: Bring the modules over.** Tidy to the style of this repository (long one-line functions broken up, comments
  that say why). Drop the choices of the listening page, `woodbass`, `puff`, `bounce`, `mute`, `harp`, `warm` where no style
  uses it. Chords are dealt with `deal` from `['tines', 'shine', 'uke']` with a key of their own, so nothing else that is
  dealt changes: songs 1 to 6 keep the melodies, chords and patterns the owner heard. Prove that with a one-off comparison
  against the source for `hook`, `prog`, `P`, `bass`, `arp.fig` and `sections`.
- [ ] **Step 4: Notes in a worker.** `notes.js` is both module and worker (or a small second file). One worker, made on
  first use, transfers the arrays. Without `Worker`, or if it fails, the page computes them, giving way after every note.
  Only notes are kept that the caller still holds. Buffers for `prepare` are made in steps short enough for a 60 Hz game.
- [ ] **Step 5: `bells(time)`**: the run of bells of `gliss`, 8 notes in steps of 60 ms, in the key of the song, at the level
  of `chime`.
- [ ] **Step 6: `docs/music.md`**, about two pages: what differs from Override, how to add a style, an instrument or a
  chord toy, and what the owner disliked and why (buzz: overtones above 5 times the fundamental that keep ringing;
  figures: old bass -5 dB, round bass -39 dB).
- [ ] **Step 7: Whole suite, then commit** `feat: add songs and toy instruments for the music`.

### Task 2: The player

**Files:**
- Create: `src/music/player.js`
- Modify: `src/sound.js`, `tests/sound.test.mjs`, `tests/music.test.mjs`, `sw.js`, `CLAUDE.md`

**Interfaces, for task 3:**

```js
// sound.js: what exists stays as it is for the caller, except that the context also stays awake for the music
export function share(user);   // user: {wants(): boolean, start(ctx), stop()}: `start` for every new or woken context,
                               // `stop` before it sleeps or is replaced
export function check();       // `wants` may have changed: wake or sleep
// player.js
export function setMusic(on, volume);        // volume 0 to 100
export function setStyle(style, n);          // plays song n of the style at once; the same style and song: nothing changes
export function onSong(fn);                  // fn(style, n) whenever a song starts
export function hush(on, bells = false);     // dull and quiet, or open again, with the run of bells
export function playing();                   // {style, n, state: 'idle' | 'load' | 'play'}, for display and tests
```

- [ ] **Step 1: Tests** with the stand-in for Web Audio of `tests/sound.test.mjs`, extended where needed:
  - pops off, music on: the context is not suspended and no pop plays; both off: it is; the other way round likewise;
  - `quiet()` leaves the music alone;
  - a dead context is replaced by the next gesture and the same song goes on from the start of its bar;
  - three `setStyle` calls in a row: only the last song starts;
  - with the clock moved past `changeAt`, song n + 1 of the same style starts, exactly once, and `onSong` tells;
  - `hush(true)` before the change holds it back until `hush(false)`;
  - `hush(false, true)` rings the bells at most once in 10 s, never without a `hush(true)` before it.
- [ ] **Step 2: See them fail, then build.** Base: `audio.js` of the listening page. The iPhone handling stays in
  `sound.js` alone. The next song is prepared about 30 s before its change. The old song leaves over the last two bars
  and is silent 30 ms before the bar line.
- [ ] **Step 3: `hush`** on a filter and gain of its own behind the song, so that it works together with `leave` and the
  sections: lowpass to about 350 Hz and 10 dB down within 0.25 s, open again within 0.5 s. A new song that starts while
  hushed starts hushed.
- [ ] **Step 4: Loudness.** Music at 50 and pops at 70, the defaults: every merge is at least 6 dB louder than the music
  around it above 350 Hz over 50 ms, in the busiest chorus. Both at 100: no sample beyond full scale. Measure in headless
  Chromium with an `OfflineAudioContext`, songs 1 to 3 per style. Change only the level of the whole music.
- [ ] **Step 5: Speed.** In `tools/shot.mjs --slow 6`, with a full, moving jar: no task over 50 ms while a song is prepared,
  and no more than 2 ms per frame for scheduling on average. Report the figures.
- [ ] **Step 6: Whole suite, then commit** `feat: play music next to the sounds`.

### Task 3: The sound sheet and the round

**Files:**
- Modify: `index.html`, `style.css`, `src/ui.js`, `lang/en.json`, `tests/save.test.mjs` or where storage is tested, `CLAUDE.md`

- [ ] **Step 1: The sheet `#audio`**, opened from the menu with `cover` like `#more`; the row “Sound” leaves the menu and
  the button takes a place there. Contents and order as in the spec: Music (slider, switch), the three styles as radio
  inputs, Sound effects (slider, switch), “Back”. Texts: `audio` “Sound”, `music` “Music”, `musicStyle` “Style of the
  music”, `toybox` “Toy box”, `candy` “Candy pop”, `tea` “Bubble tea”, `song` “Song {n}”, `effects` “Sound effects”,
  `musicVolume` “Volume of the music”, `volume` “Volume of the sound effects”. Reuse the look of the present rows and
  sliders. The chosen style shows “Song {n}”.
- [ ] **Step 2: Storage** as in the spec: `plop-music`, `plop-music-volume` (default 50), `plop-music-style` (default `tea`),
  `plop-songs` (JSON, the next number per style, 1 to 1000, then 1 again; written when a song starts). `plop-music` missing
  and `plop-sound` `off`: music off, and that is stored at once, so switching the pops on later does not change it.
- [ ] **Step 3: The round.** `hush(true)` with the first `warn` of a danger, `hush(false, true)` when no slime is above the
  line any more, `hush(true)` on a loss, `hush(false)` on a new round. Opening a sheet during danger keeps the state, as the
  jar stands still. A filled jar (`?dev`) never hushes. A restored lost round starts hushed.
- [ ] **Step 4: Check in the browser:** menu and sheet at 375 x 548 and 390 x 844 in all 24 looks without scrolling, every
  control with a finger, an update from the live version with a saved round and `plop-sound` `off`, offline, no console
  errors. Pictures to `~/plop-shots/music/`.
- [ ] **Step 5: Whole suite, then commit** `feat: add the sound sheet, music styles and music that holds its breath`.

## After the tasks

Final review of all commits since `6836e98`, fixes, push to `feat/first-version` (approved by the owner for this build),
check of the live site.
