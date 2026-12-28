# Plop, first version: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkboxes.

**Goal:** an endless slime drop-and-merge game for iPhone Safari whose wobble and merging feel good.
**Architecture:** pure soft-body physics (`src/body.js`) under pure rules (`src/core.js`), drawn on a canvas by `src/ui.js`. Fixed steps of 1/120 s, at most 4 per frame.
**Tech stack:** vanilla HTML, CSS, ES modules, `node --test`. No dependencies, no build step.
**Spec:** `docs/superpowers/specs/2026-12-25-plop-design.md` (read it with every task).

**Scope:** tasks 1 to 5 lead to the feel check on the real phones and are planned in full. Work stops there. Tasks 6 to 11 are an outline, because the check may change the soft-body approach; they get full steps after it.

## Global constraints

- Seeded randomness only, no `Math.random` in `src/`. No DOM or storage in `body.js`, `core.js`, `plays.js`.
- Every storage key and cache name starts with `plop-`. Dev server on port 8082.
- Visible text only in `lang/`, no em-dashes, typographic apostrophes (’). German follows the spec’s "Languages" section.
- Conventional Commits, imperative, lowercase, no period, about 72 characters. **No attribution lines of any kind.**
- All work on `feat/first-version`. Merge into `master` and push only on the owner’s go-ahead, each time.

## Review focus

- Dropping as fast as possible at one spot: every slime appears, none overlap or tangle (task 3).
- Returning after minutes in the background: the game goes on, no burst of catch-up steps (task 4).
- A second finger during a drag: ignored, no extra drop (task 4).
- Three equal slimes touching at once: one pair merges, the third stays whole (task 3).
- A slime dropped right at a wall: it stays inside the jar (task 2).

## Task 1: repository rules and first commits

Files: `CLAUDE.md`, `CONTRIBUTING.md`, `LICENSE.md`, `README.md`, `.gitignore`, `.github/pull_request_template.md`, `tools/serve.py`

- [ ] Create branch `feat/first-version`. Commit the spec, mockup and `ROADMAP.md`: `docs: add design, art mockup and roadmap`.
- [ ] Adapt `CLAUDE.md` and `CONTRIBUTING.md` from Override, only what holds for Plop: commands, files, `plop-` prefix, commit types and format, no attribution, seeded randomness, copy rules, one branch per plan, owner tests before a merge, merge and push only on go-ahead.
- [ ] Add the German writing rules from the spec to `CONTRIBUTING.md`.
- [ ] Copy the PolyForm Noncommercial 1.0.0 licence; adapt `.gitignore`, PR template and `serve.py` (default port 8082).
- [ ] Commit: `docs: add project rules and licence`, then `chore: add dev server`. Commit this plan under `docs/superpowers/plans/`.

## Task 2: one soft slime in a jar

Files: `src/body.js`, `tests/body.test.mjs`

Produces: `JAR = {w: 296, h: 360, line: 24, corner}`, `RADII` (13, 17, 22, 28, 35, 43, 52, 62, 74), `STEP = 1/120`, `createWorld()`, `addBody(world, level, x, y, vy) -> body`, `removeBody(world, id)`, `step(world)`, `outline(body)` (flat x, y array), `centre(body)`, `top(body)`. Levels are 0 to 8; y points down, 0 is the rim.

- [ ] Failing tests: a slime of each level falls and comes to rest on the floor; at rest its area is within 5% of the round one; on impact it is at least 10% wider than tall; dropped at each wall it stays inside; its outline never crosses itself; each radius is under 1.41 times the previous.
- [ ] Implement rings of 12 to 28 points with position-based dynamics: edge lengths, area pressure, weak pull to the rest shape, firm core at 60% of the radius, damping.
- [ ] Tests pass. Commit: `feat: add soft slime physics`.

## Task 3: piles and merging

Files: `src/body.js`, `tests/pile.test.mjs`

Produces: `contacts(world) -> [[idA, idB]]` closest pair first, `startMerge(world, idA, idB, level)` (`level` null means plop), `spawnY(world, level, x)`, and `step` returning events `{type: 'land' | 'merged' | 'plop', id, level, x, y, speed}`.

- [ ] Failing tests: 40 seeded slimes come to rest inside the jar without tangling; same drops give the same final state; a merge ends after about 0.3 s as one untangled ring of the next size; three equal slimes give one merge; a merge and a plop under a full pile keep every neighbour under the speed cap; 20 drops in 20 consecutive steps at one x all exist and none overlap.
- [ ] Implement skin contact with a grid lookup, core contact, light friction; merging by opening both rings at the contact, joining, resampling and easing the area.
- [ ] Measure: `tools/bench.mjs` prints ms per step for a full jar. Report the number.
- [ ] Tests pass. Commit: `feat: add slime piles and merging`.

## Task 4: playable feel test

Files: `index.html`, `style.css`, `src/ui.js`, `src/loop.js`, `src/aim.js`, `tests/loop.test.mjs`, `tests/aim.test.mjs`

Produces: `stepsDue(state, nowMs) -> 0..4`; `aim(state, event) -> {x, line, drop}` as a pure state machine.

- [ ] Failing tests: 60 and 30 frames per second run the same total steps; a 5-minute gap yields at most 4 steps; tap drops at its spot; hold and slide drops at the last spot; lifting above the rim or a `pointercancel` drops nothing; sliding back down re-arms; a second finger is ignored.
- [ ] Implement a plain jar with flat colours and simple eyes, landing line, instant next slime, automatic merging, a reset button, and a readout of frame time, slow frames and slime count. No score, no losing, no themes.
- [ ] Add a "fill jar" button so the full-jar speed can be read at once.
- [ ] Check screenshots at 375 x 548, 375 x 667 and 390 x 844. Commit: `feat: add playable feel test`.

## Task 5: tuning, then STOP

- [ ] Review squash, jiggle and merging frame by frame from screenshots; tune the constants; rerun all tests. Commit: `feat: tune slime feel`.
- [ ] Whole-branch review by a fresh reviewer, and fix what it finds.
- [ ] Start the server and give the owner the home network address for the three iPhones.
- [ ] **Stop. The owner decides:** feel is good and the 12 mini holds 60 frames per second (go on), too slow or tangling (soft circles), not gooey enough (droplets).

## Task 5h: finalise the feel, and a switch for stickiness

The owner picked the feel `gooey` and the goo look `web`. How snuggly the slimes are, how much they squeeze and the speed are right: do not retune them.

**Files:** `src/body.js`, `src/draw.js`, `src/ui.js`, `index.html`, `tests/`, `tools/bench.mjs`, `CLAUDE.md`.

**Produces:** `createWorld(sticky = true)`; `setSticky(world, on)`, which works at any time; `world.sticky`. The painter draws no goo when `world.sticky` is false.

- [ ] Remove `glue`, `FEELS`, the looks `melt` and `strings`, `GOOS`, their code, tests, buttons and the keys `plop-feel` and `plop-goo`. The numbers of `gooey` become the constants. A sticky world behaves bit for bit as `gooey` does now: prove it once with a hash over whole games against the old build, before any fix below.
- [ ] Not sticky: slimes do not cling, no goo is drawn. Everything else stays, moulding included. `setSticky` in the middle of a round drops all joins or lets them form again, and wakes the pile. Tests: no threads while off; a finished pile comes to rest, nothing is thrown, tangles or leaves the jar in both settings; switching back and forth in a full jar throws nothing.
- [ ] Trim the physics tests to what protects the player: nothing thrown, tangled, outside the jar or restless; determinism; no travelling through the pile. One or two seeds each, a handful of them not sticky. Delete tests that only pinned tuning numbers or compared feels.
- [ ] Empty `KNOWN`. Fix what is red with small, local changes. Time box: if a case still fails after about 45 minutes of work on all of them together, leave it in `KNOWN` and describe it. No limit in a safety test gets looser.
- [ ] The page keeps “Reset” and “Fill jar” and gets “Sticky: on/off”, remembered in `plop-sticky`. Task 6 replaces the buttons.
- [ ] `node --test`, `node tools/bench.mjs` for both settings, screenshots of a full jar in both, commit.

## Testing from task 5h on

- A test has to catch a breakage that a player would notice or that costs data. No tests for wording, constants, or what another test already covers.
- The whole suite stays under 15 seconds on the development laptop. Prefer few seeds that differ over many alike. Rules are tested on small worlds, not on whole games.
- Each task has a time box of about 45 minutes. When it runs out: commit what works, report what is open.

## Task 6: rules, score, losing, saving

**Files:** create `src/core.js`, `src/lang.js`, `lang/en.json`, `tests/core.test.mjs`, `tests/save.test.mjs`; change `src/body.js` (saving a world), `src/draw.js`, `src/ui.js`, `index.html`, `style.css`, `.github/workflows/pages.yml`, `CLAUDE.md`. The spec sections “A round”, “Drops”, “Score”, “Losing”, “Screen” and “Saving” are the requirements.

**Produces**, all pure:
- `body.js`: `saveWorld(world)` returns plain data, `loadWorld(data)` a world that goes on bit for bit, also in the middle of a merge.
- `core.js`: `levelOf(seed, n)`: level of the n-th drop, from weights 30, 25, 20, 15, 10. `createGame(seed, sticky)` returns `{seed, world, drops, score, time, over}`, `time` in steps. `current(game)` and `upcoming(game)`: the levels in hand and next. `drop(game, x)`: returns the slime, or null once the round is over. `tick(game)`: one step with all merges; returns events `{type: 'land' | 'merge' | 'plop' | 'over', ...}` with place, level and points. `danger(game)`: share 0..1 of the longest lose clock, and the ids of the slimes above the line. `saveGame(game)`, `loadGame(data)`: null for anything broken or outdated.

- [ ] Tests first: drops depend only on seed and number, and the weights come out over 10000 draws; points for every merge and 100 for the plop; same seed and same drops give the same round; different frame sizes give the same round.
- [ ] Lose clock tests: a falling slime never counts; 2.9 s above the line is no loss, 3 s is; up to 3 units above does not count; a dip below for under 0.5 s does not reset it, a longer one does; a merge pauses it and the new slime inherits the longer clock; chain merges cannot put off a loss for ever; a merge in the last moment saves the round; after the end nothing moves or drops.
- [ ] Saving tests: save, JSON and load at any step, also in the middle of a merge, gives the same future as not saving, clocks included; broken JSON, wrong version, missing parts and not-a-number values give null and leave the best score alone.
- [ ] Then `core.js` and `saveWorld`/`loadWorld`. Physics results must not change.
- [ ] Page: a header with score, best score, next slime and a menu button, as sketched in the spec. The line is drawn in the jar. While the clock runs, the line pulses and slimes above it look worried. A merge shows its points floating up briefly; toned down with “reduce motion”. At the end the jar freezes and a sheet shows score, best score, a note for a new best, and “New game”.
- [ ] Menu sheet: keep playing, new game (asks first), sticky slimes on/off, version. The game stands still while a sheet is open. Sheets work with keyboard and screen reader (`<dialog>`).
- [ ] Saved in `plop-run` after each drop and when the page is hidden, and continued on the next visit. `plop-best` is written as soon as it is beaten. Blocked or full storage never breaks the game.
- [ ] Texts come from `lang/en.json` through `lang.js`; German follows in task 10 with its own review. The speed readout and “Fill jar” only show with `?dev` in the address, and a filled jar never touches save or best score.
- [ ] The whole screen fits 375 x 548. Test with `tools/shot.mjs`: a round to its end, the menu, reload in the middle of a round. `lang/` goes into the workflow's copy step. `node --test`, `VERSION` 0.1.5, commit.

## Task 7: play log

**Files:** create `src/plays.js`, `tools/plays.mjs`, `tests/plays.test.mjs`; change `src/ui.js`, `lang/en.json`, `CLAUDE.md`. The spec section “Play log” is the requirement; follow `src/plays.js`, `tools/plays.mjs` and the menu entry in the sibling Override (read only).

- [ ] Tests first: a round with its drops is recorded as the spec lists; off by default and nothing stored then; the oldest rounds go once 1 MB is reached; a broken log starts empty; a round continued after a reload stays one round; the setting of stickiness is recorded.
- [ ] Menu: switch on/off, number of rounds, download, clear (asks first).
- [ ] `tools/plays.mjs` prints the report the spec lists. `node --test`, commit.

The bot (`tools/sim.mjs`) and tuning towards 8 to 12 minutes follow after the first real rounds.

## Outline after the feel check

- **7b. Bot:** `tools/sim.mjs`. Tune towards 8 to 12 minutes and a big plop in one round out of three.
- **8. Fruit jelly, nine faces, big plop, sounds:** the owner sees the three new faces. Sound switch and volume slider logic.
- **9. Picture book, Day glow, Night glow:** no canvas shadows; speed checked again on the phones.
- **10. Menu and languages:** all settings, turn-your-phone note, reduced motion, German text, its separate review, then the owner’s read-through.
- **11. Offline use, icons, deployment workflow:** `sw.js`, manifest, Pages workflow. Creating the GitHub repository and publishing wait for the owner’s go-ahead.
