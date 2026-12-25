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

## Outline after the feel check

- **6. Rules:** `src/core.js`: seeded drops of levels 0 to 4 weighted 30, 25, 20, 15, 10; score `n (n + 1) / 2`, plop 100; lose clock of 3 s with 3 units tolerance and 0.5 s reset; saving after each drop.
- **7. Play log and bot:** `src/plays.js`, `tools/plays.mjs`, `tools/sim.mjs`. Tune towards 8 to 12 minutes and a big plop in one round out of three.
- **8. Fruit jelly, nine faces, big plop, sounds:** the owner sees the three new faces. Sound switch and volume slider logic.
- **9. Picture book, Day glow, Night glow:** no canvas shadows; speed checked again on the phones.
- **10. Menu and languages:** all settings, turn-your-phone note, reduced motion, German text, its separate review, then the owner’s read-through.
- **11. Offline use, icons, deployment workflow:** `sw.js`, manifest, Pages workflow. Creating the GitHub repository and publishing wait for the owner’s go-ahead.
