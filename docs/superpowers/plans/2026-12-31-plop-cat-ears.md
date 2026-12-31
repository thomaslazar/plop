# Plop, cat ears and the style sheet: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan
> task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Slimes with cat ears in three choices, and a sheet “Style” for everything about looks.

**Architecture:** `src/ears.js` is pure: where an ear stands, how far it lies down, and an outline with ears in it.
`src/draw.js` keeps one ear state per slime and paints that outline instead of the bare one. `src/ui.js` knows which slimes
are cats, saves it with the round, and has the sheet. The physics knows nothing of ears.

**Tech stack:** Canvas 2D, ES modules, `node --test`. No dependencies, no build step.

**Spec:** `docs/superpowers/specs/2026-12-31-plop-cat-ears-design.md`

## Global constraints

- `CLAUDE.md` and `CONTRIBUTING.md` apply: Conventional Commits, no attribution lines of any kind, no em-dashes, visible
  text only in `lang/en.json`, typographic apostrophes, `plop-` prefix for storage keys, no `Math.random` in `src/`.
- `CLAUDE.md` stays in step in the same commit: files, storage keys, tests, sheets.
- `body.js`, `merge.js` and `core.js` do not change, nor does `SAVE`. A round plays out the same with any choice of ears.
- Shape, size, place and movement of the ears are those of the approved draft, number for number. Only what this plan names
  may differ.
- Every test, script and headless browser runs through `tools/capped.sh`. No worlds or outlines in `assert.equal`.
- Whole suite under 15 s; only tests of what a player would notice. About 45 minutes per task. No push.

## Review focus

- Outlines an ear does not fit on: slimes pressed very flat or narrow, two lobes in the middle of a merge, the smallest size
  with its few points. No exception, no torn outline, no ear that flickers on and off.
- A saved round from before this change, one with nonsense in `cats`, and a choice in storage that does not exist.
- A choice made while a slime hangs, while two merge, and in a jar at rest: painted at once.
- A jar at rest is not painted again and again because of ears that never settle.
- The sheet closed with Esc, the back button or “Back” leads to the menu, and the menu to the jar.

---

### Task 1: Ears on slimes

**Files:**
- Create: `src/ears.js`, `tests/ears.test.mjs`
- Modify: `src/draw.js`, `sw.js` (`SHELL`), `CLAUDE.md`

**Interfaces:**
- Produces, in `src/draw.js`: `paint({..., cats}, steps)` with `cats`: a function from the id of a slime to whether it has
  ears; missing means none. `hand.cat`: whether the one that hangs has. `show(level, size, ratio, small, cat = false)`.
- Produces, in `src/ears.js`: `createEars()`, `moveEars(state, body, bodies, steps, calm)` returning whether an ear still
  moves, `withEars(points, x, y, r, ears)` returning `{outline, insides}` or null.

- [ ] Take over `src/ears.js` of the draft and its changes in `src/draw.js` (the draft is a copy of `src/` plus them), without
  its mode switch, `lucky` and `setCats`: who has ears comes from `cats`.
- [ ] `insides` are painted in `theme.fur.inner`. Highlight, bubbles, goo between slimes and the halo go on using the bare
  outline.
- [ ] Big slimes first and small ones last while any slime has ears, so that no ear covers a smaller slime. Faces stay on top.
- [ ] Merges and the big plop: the ears of both halves stay at their own heads (`m.ax, m.ay` and `m.bx, m.by` of `body.merge`,
  old radius) and lie down in the first third; the new ones get up from flat at the end of the merge, those of a plop never.
  A half has ears if its slime had them, which the painter remembers from before `join`.
- [ ] An ear that comes or goes with the choice may do so at once.
- [ ] `paint` returns true while an ear moves. Slimes whose own body and all near ones sleep, and whose ears are at rest, are
  skipped by `moveEars`, so that a settled jar costs nothing.
- [ ] Cost: a full jar of about 40 slimes that all have ears takes at most 1.0 ms more per picture on this computer than without
  (draft: about 0.6 ms at 18 slimes). If needed, look for free places only every second picture or only among
  slimes in reach, never by simpler ears.
- [ ] Tests, each with one or two seeds: in a settled pile no ear reaches into another slime or the glass by more than 2 units;
  after the pile has come to rest `moveEars` returns false for all; an ear under a slime that is then removed gets up
  again; `withEars` gives a sane outline (finite, no longer than four times the bare one) or null for every slime of a finished
  game and all through a merge; two pictures in a row in the middle of a merge have no ear foot that leaps by more than 15 units.
- [ ] Pictures of a pile in all four themes and of a merge in five steps, looked at closely. Commit.

### Task 2: Who is a cat, and the style sheet

**Files:**
- Create: `src/cats.js`; tests in `tests/ears.test.mjs`, and `tests/plays.test.mjs` if it lists fields
- Modify: `index.html`, `style.css`, `src/ui.js`, `src/plays.js`, `lang/en.json`, `sw.js`, `CLAUDE.md`

**Interfaces:**
- Consumes: `paint` with `cats`, `hand.cat`, `show` with `cat` from task 1.
- Produces, in `src/cats.js`, pure: `CATS = ['none', 'some', 'all']`; `catsFrom(stored)`: the choice, `'none'` for anything
  unknown; `isLucky(seed, id)`: one in six, from `roll` with a seed of its own so that the slimes that drop stay the same;
  `herdFrom(data, bodies)`: the `Set` of ids from a saved round, only of slimes that exist, empty for nonsense or an older save.

- [ ] `src/ui.js` keeps the `Set` of occasional cats of the round, whatever the choice is: added on a drop, passed on at a merge
  (`e.gone` to `e.id`), saved in `plop-run` as `cats`. An older version must still be able to load that save.
- [ ] Hanging slime: its id will be `game.world.nextId`. The next one in the header: `nextId + 1`. Both are only right if nothing
  else takes ids; check that in `body.js` and `merge.js`, and use the number of the drop instead if it does.
- [ ] Storage `plop-cats` holds the choice; without it there are no cats. A tap on the jar cat in `#styles` while nothing is stored
  there sets and stores `'some'`, shows it in the choices and paints at once. The jar cat is the style at the start, and a tap
  on a radio that is checked already sends no `change`: use `click`, which the keyboard sends too. Without storage it
  still happens only once per visit.
- [ ] Sheet `#looks`, laid over the menu with `cover` like `#audio`: title “Style”, headings “Scenery”, “Colours”, “Cat ears”,
  then “Back”. `#styles` and `#themes` move there with their ids. The choices look like `#tunes` and share its rules in
  `style.css`; their labels are “No cats”, “Occasional cats” and “It’s full of cats!”, in two lines where needed.
- [ ] Menu: buttons “Style” and “Sound” side by side in a `.pair`. “Sticky slimes” stays.
- [ ] Next slime and biggest slime have room for their ears in every style, or get a little smaller while they have them.
- [ ] Play log: `cats` with each round and `logSwitch`, as `theme` and `style`.
- [ ] Tests: `catsFrom`, `herdFrom` with nonsense and an older save; about one in six of 600 is lucky, and the same after a reload.
- [ ] In a browser: on a fresh profile there are no ears; a tap on the jar cat, already chosen, brings the occasional ones; “No cats” and
  another tap on the jar cat leave it at none. Choose each option mid-round and with a jar at rest, reload, merge a cat with a slime that is none. Menu and
  sheet fit without scrolling in all 24 looks at 375x548 and 390x844. Commit.

### Final review

Whole branch since the commit of this plan. No push: the owner tests from this computer.
