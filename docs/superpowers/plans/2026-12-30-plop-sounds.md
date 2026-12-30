# Plop, sound effects: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan
> task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Plop makes sound: six events played from nine recorded pops, with a switch and a volume slider in the menu.

**Architecture:** `src/sound.js` holds clips, recipes and the life of the audio context, and is told events by
`src/ui.js`. The recipes are pure: they call a `play(clips, db, options)` that is handed in, so tests need no browser.

**Tech stack:** Web Audio, ES modules, `node --test`. No dependencies, no build step.

**Spec:** `docs/superpowers/specs/2026-12-30-plop-sounds-design.md`

## Global constraints

- `CLAUDE.md` and `CONTRIBUTING.md` apply: Conventional Commits, no attribution lines of any kind, no em-dashes,
  visible text only in `lang/en.json`, typographic apostrophes, `plop-` prefix for storage keys, no `Math.random` in `src/`.
- `CLAUDE.md` stays in step: files, storage keys, tests, in the same commit.
- Physics and rules (`body.js`, `merge.js`, `core.js`) do not change, nor does `SAVE`. A round plays out the same with
  sound on, off or missing.
- Whole suite under 15 s; only tests of what a player would notice.
- About 45 minutes per task. No push.

## Review focus

- The first tap on the jar must start sound on iOS, although `touchstart` on the jar is prevented and iOS counts only the
  end of a touch as a gesture: `unlock` has to run on `pointerup` or `touchend` and `click` too, not only `pointerdown`.
- Locking the phone, a call or switching apps: sound comes back, at the latest with the next tap.
- Storage blocked, or `plop-volume` holding nonsense: the default, no exception.
- A round restored in the middle of danger, or a menu opened during it: no warning while the jar stands still.
- Sound switched off or the volume moved while a spree plays: it obeys at once.

---

### Task 1: The sounds

**Files:**
- Create: `sounds/pops.wav` (given, see below), `src/sound.js`, `tests/sound.test.mjs`, `docs/art/sounds.html`, `CREDITS.md`
- Modify: `sw.js`, `tools/serve.py`, `.github/workflows/pages.yml`, `tests/offline.test.mjs`, `README.md`, `CLAUDE.md`

**Interfaces, for task 2:**

```js
export const EVENTS;   // {drop, land, merge, plop, warn, over}: each (play, value, random) => void, pure
                       // play(clips, db, {rate = 1, at = 0, dull = 0}): numbers of clips to pick from, loudness in dB,
                       // speed, seconds from now, cut above this many Hz (0: none)
export const force = speed => …;              // speed of a `land` event of core.js to 0..1
export function warner();   // returns warn(above, now): above whether a slime is over the line, now in seconds; true when `warn` is due
export function unlock(event);                // from every gesture, cheap to call often
export function setHidden(hidden);
export function setSound(on, volume);         // volume 0 to 100; works before unlock too
export function sound(event, value);          // plays it now; silent before unlock, when off, hidden, or without clips
```

- [ ] **Step 1: the clips.** Copy `pops.wav` from the plan's workspace to `sounds/pops.wav`. Mono, 16 bit, 44100 Hz, pop
  1 to 9 one after the other, samples per clip: 2627, 3251, 3355, 3699, 10746, 8295, 2055, 3591, 3408.
- [ ] **Step 2: the recipes.** Values as in the listening page, `s = (level - 2) / 8` for the size a merge makes (2 to 10, one
  more than `level` in `core.js`), `between(a, b, x) = a * (b / a) ** x`, POP = clips 1, 2, 3, 4, 8, 9:

```js
drop:  play([7, 1], -32, {rate: 1.3})
land:  play(POP, -34 + 10 * f, {rate: 0.75 - 0.2 * f, dull: 700 + 1100 * f})
merge: play(POP, -19, {rate: between(1.6, 0.6, s)})
       if (size > 6) play([6], -23, {rate: between(1, 0.6, s)})
       play(POP, -24, {rate: between(2, 0.85, s), at: 0.085})
plop:  play([5], -15, {rate: 0.6}); play([6], -18, {rate: 0.5, at: 0.02}); at = 0.2
       for i in 0..13: play(POP, -21 - 0.6 * i, {rate: 0.9 * 1.06 ** i, at}); at += 0.05 + 0.006 * i * (0.6 + 0.8 * random())
warn:  play(POP, -31); play(POP, -32, {rate: 0.8, at: 0.13})
over:  at = 0; for i in 0..8: play(POP, -20 - 0.7 * i, {rate: 1.5 * 0.88 ** i, at}); at += 0.07 * 1.22 ** i
```

  Every call picks a clip at random, never the one this group had last, speed times 0.96 to 1.04, loudness times 0.9 to
  1.1. The loudness of a clip is that of its loudest 50 ms above 350 Hz (`clip` in the listening page). Output: a gain of
  `(volume / 100) ** 2 * 2.4`, then a compressor (threshold -6, ratio 12, attack 0.002, release 0.12). `dull` is a
  lowpass with Q 0.5. Random numbers come from a small seeded generator in `sound.js` (`roll` in `core.js` is one).
- [ ] **Step 3: failing tests**, then the code: every event asks for sound, for every size and force, only from clips that
  exist; the mean `rate` of merges falls with every size; a harder landing is louder; `warner` is silent for the first 0.5 s
  above the line, repeats every 0.65 s, stops with the danger and starts anew after it; at most three landings within 0.1 s;
  `sound`, `setSound`, `unlock` and `setHidden` do not throw without `AudioContext`. `force`: 0 to 1 over the speeds
  that real rounds give: measure them with the rules in `core.js` (a drop onto the empty floor is hard, near 1; a slime that
  only slips down a little near 0).
- [ ] **Step 4: the context.** `audioSession.type = 'ambient'`; `unlock`, `setHidden` and the rebuilding of a stuck context as in
  `~/Development/Override/src/audio.js` (read only), without songs, scheduler or its `needsTap`. The clips are fetched
  once, at module load, as raw bytes; a new context makes its buffers from them. Fade out over 0.06 s before `suspend`.
- [ ] **Step 5: reference and credits.** `docs/art/sounds.html`: the listening page (in the workspace) cut down to the six
  sounds, loading `../../sounds/pops.wav`, opened through a plain `python3 -m http.server` in the root of the repository.
  `CREDITS.md` as in the spec; authors of the fonts from `fonts/OFL-*.txt`. Link in `README.md` beside the licence.
- [ ] **Step 6: delivery.** `sounds/pops.wav` in `SHELL`, `sounds` in `SITE_DIRS` and in the copy step of `pages.yml`, `sounds`
  among the folders of `tests/offline.test.mjs`. It keeps its name across deployments, so it goes the way of `lang/` in `sw.js`.
- [ ] **Step 7:** `node --test`; render all events offline in headless Chromium: levels, peak below 1 in a dense passage (five merges
  within a second over landings, then a spree). Commit: `feat: add the sounds of the game`.

### Task 2: Sound in the game

**Files:**
- Modify: `src/ui.js`, `index.html`, `style.css`, `lang/en.json`, `CLAUDE.md`
- Test: `tests/sound.test.mjs` if something pure is added

**Interfaces:** consumes `src/sound.js` as above.

- [ ] **Step 1: events.** In `src/ui.js`: `drop` when a slime was released; `land`, `merge` with the size (for the big plop, `level`
  null: nothing, its sound comes with `plop`), `plop` unless the round is over, `over`. The warning from `danger(game)`, only
  while the jar moves (`resting()` false). A jar filled with `?dev` stays silent.
- [ ] **Step 2: gestures and visibility.** `unlock` on `pointerdown`, `pointerup`, `click` and `keydown`, in the capture phase; `setHidden` on
  `visibilitychange` and `pagehide`/`pageshow`.
- [ ] **Step 3: the menu.** A row “Sound” above “Sticky slimes”: label, range input 0 to 100 in steps of 5, switch like the others (`.switch`,
  with its two slimes, so mind the pairing in `showSlimes`). The label names the switch; the slider has its own `aria-label`,
  “Volume”. A tap on the slider must not flip the switch. Slider styled for WebKit and Firefox in the colours of the theme (`--main`,
  `--soft`, `--rim`, outline as `.track`), thumb at least 28 px, 44 px to touch, no scrolling of the sheet while it is dragged.
  Moving it changes the volume at once, `change` stores it and plays `merge` with size 5; so does switching on. Off disables the
  slider, and the volume stays as it was. Keys `plop-sound` (`on`, `off`), `plop-volume` (0 to 100, default 70, nonsense
  counts as the default).
- [ ] **Step 4: the credits.** At the bottom of “Play log and more”, over the build: “Credits” and one or two short lines naming
  “Pop sounds by EZduzziteh (CC0)” and “Fonts: Baloo 2, Patrick Hand (OFL)”, in small text like `#build`.
- [ ] **Step 5: the SE.** At 375 x 548 `#menu form` and `#more form`, also with the log on and rounds logged, have `scrollHeight` equal to
  `clientHeight` in all six styles. Only the spacing inside `@media (max-height:640px)` gets tighter; nothing to touch gets smaller than
  44 px.
- [ ] **Step 6:** `node --test`. In headless Chromium, with real touches: the first tap on the jar starts the context; drop, landing,
  merge, warning and loss play; menu open is silent; switch and slider work and survive a reload; pictures of the menu in all
  styles and themes at 375x548 and 390x844. Commit: `feat: play the sounds, with a switch and a slider in the menu`.

Then the final review of the whole branch since the spec, fixes, and the deployment, which the owner has approved.
