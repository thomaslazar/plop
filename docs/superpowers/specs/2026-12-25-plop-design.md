# Plop: design of the first version

Status: approved by the owner. Written 2026-12-25, last changed 2026-12-28.

Points marked **(call)** were settled by the writer, not by the owner. They can be changed freely.

## Why

Slime merge games are fun because of how they feel: wobbly slimes that squash together and merge. Plop is a small,
ad-free phone game built around that feeling.

**If the wobble and the merging do not feel good, the game has failed, whatever else works.**

## Goals

- Slimes that are truly soft: they squash on landing, jiggle when bumped, press flat against each
  other and ooze together on merging.
- One endless game: drop, merge, beat your best score.
- Smooth on an iPhone 12 mini, iPhone 14 and iPhone SE (3rd generation).
- A cosy mood, original art, four selectable themes.
- Fair: a loss comes from the player's drops, never from lag, a flung slime or rigged drops.

## Not in this version

Levels, music (both on `ROADMAP.md`), power-ups, online scores, accounts, a desktop layout. The rules
should not block goals or levels later, but nothing is built for them now.

## What would make it a failure

- Slimes that read as hard circles with a wobble effect.
- Merges that throw slimes over the line.
- Slowdown that changes the outcome of a round.
- Art that copies Genshin's slimes or the reference level.

## Constraints

- Vanilla HTML, CSS and ES modules. No build step, no dependencies, no `package.json`. Installable PWA,
  works offline, deployed to GitHub Pages like its siblings Kiln, Override and Splice.
- Safari on iPhone: no vibration for web games, and sound starts only after a tap. Low Power Mode can
  halve the frame rate.
- The iPhone 12 mini has the oldest chip and sets the speed limit. The iPhone SE has the shortest
  screen (375 x 667 points, about 375 x 548 inside Safari) and sets the layout.
- All siblings share one origin: every `localStorage` key and cache name starts with `plop-`, and `sw.js`
  deletes only `plop-` caches.
- Everything random is seeded; no `Math.random` in `src/`.
- All visible text is in `lang/<code>.json`. No em-dashes, typographic apostrophes.
- No attribution lines in commits, pull requests, issues or docs.

## Approaches

The owner picked **1** and asked to keep the other two on record in case it runs into problems.

1. **Springy skin (picked).** Each slime is a ring of linked points with pressure inside, like a water
   balloon. Squash, jiggle and flat contact come from the physics. Trade-off: the most tuning; hard
   squeezes can tangle a skin, so each slime also has a firm core.
2. **Goo made of droplets.** Each slime is a cloud of sticky droplets with one smooth surface drawn
   around them. The best oozing. Trade-off: the heaviest to compute, more liquid than bouncy, edges
   and faces are harder to keep clean, big slimes can sag.
3. **Soft circles with a drawn skin.** The physics only knows circles that may overlap a little; flat
   sides and wobble are drawn on top, as in `docs/art/slime-mockup.html`. The fastest and most stable.
   Trade-off: the wobble is an effect, not real.

**When to switch.** Decided with the owner after the feel check (see "Order of work"):

- Too slow on the 12 mini, or skins keep tangling after tuning: go to 3.
- Fast and stable, but merging does not feel gooey enough: try 2.

To keep a switch cheap, all soft-body code lives in `src/body.js`. The rest of the game only uses its
functions to add, remove, merge and step slimes and to read an outline, a centre and the contacts.

## The game

### A round

1. The current slime hangs above the jar. The next one is shown in the header.
2. Touching the play area moves the slime over the finger, and lifting the finger drops it there. So a quick tap drops at
   the tapped spot. Holding shows a line from the slime down to the place where it will first touch something, and
   sliding the finger moves slime and line along. There is no time limit on holding. Sliding the finger back up to the top
   of the line, where the slime hangs, cancels: the line disappears, and lifting the finger there drops nothing. Sliding
   down again brings the line back. The cancel area is everything above the rim of the jar, also for a touch that starts
   there **(call)**. If the phone interrupts the
   touch (a call, a system gesture), nothing drops **(call)**.
3. The next slime is ready at once, with no waiting time: it can be dropped as soon as the last one is released. Rapid
   firing is a wanted last-ditch move when the jar is nearly full.
4. Two slimes of the same size merge into the next size as soon as they touch. Chains are possible.
5. Two of the biggest size, size 10, vanish with a plop.
6. The round ends when any landed slime stays above the line for 4 seconds without a break (3 at first, too short in play).

Slimes are released with some downward speed. If the last one is still in the way, the new one starts just above it, so
a fast drop is never refused, delayed or squeezed into another slime **(call)**. Drops keep working while the lose clock
runs, and a merge they cause can still save the round.

### Target for tuning

Relaxed: a typical round lasts about 8 to 12 minutes, and a practised player gets a big plop in roughly one round out of
three. The bot gives a first estimate; the play log of real rounds decides.

### Slimes

Ten sizes. Colours, smallest to biggest: cyan, pink, yellow, violet, lime, red, blue, orange, mint, deep raspberry.
The order deliberately avoids a rainbow. Each size has its own face, so colour is not the only way to
tell sizes apart. The mockup has only six different faces: keep those for sizes 1 to 5 and 9, and draw three new ones
in the same style for sizes 6 to 8 **(call)**. Size 10, added after the second phone test, laughs like sizes 2 and 7.
The owner sees them in step 3.

The jar starts as in the mockup: 296 wide and 360 high, with the line 24 below the rim. Starting radii in
the same units: 13, 17, 22, 28, 35, 43, 52, 62, 74, 88.
They are tuned by playing, within one rule: each radius is less than 1.41 times the one before. The new
slime then covers less area than the two that made it, so a merge always frees space **(call)**.

### Drops

Only sizes 1 to 5 drop, small ones more often. Starting weights: 30, 25, 20, 15, 10 **(call)**. The draw
depends only on the seed and the number of the drop, never on the jar, the score or how close the
player is to losing.

### Score

A merge into size `n` gives `n (n + 1) / 2` points; the big plop gives 100 **(call, tuned by playing)**. The
best score is kept on the phone.

### The big plop

The two biggest ooze together, swell for a moment and pop: the deepest plop sound, droplets in their
colour, the bonus floating up. The jar gets the space back. A soft wobble runs through the other
slimes. It only deforms them and never throws them.

### Losing

- A slime counts once it has touched another slime or the floor. A falling slime never counts.
- A slime is above the line when the top of its skin is more than 3 units over it. Its clock resets only after it has
  been back below for half a second, so wobbling neither starts nor stops it **(call)**.
- While two slimes merge, their clocks pause. If the new slime is still above the line, it goes on from the
  longer of the two clocks, so chain merges cannot put off a loss for ever **(call)**.
- A merge may slowly lift a pile, because the new slime is taller than the two before it. That is allowed, and the
  lifted slimes get the normal 4 seconds. What must not happen is a throw **(call)**.
- While the clock runs, the line pulses and the slimes above it look worried **(call)**.
- The clock runs in game time, so a slow phone gives no less time.
- At the end the jar freezes, and a sheet shows score, best score and "New game".

## Soft bodies

Numbers here are starting points for tuning.

- **Body:** 12 points for the smallest slime up to 30 for the biggest. Neighbouring points keep their
  distance, the enclosed area is held by pressure, and a weak pull towards the round rest shape
  brings it back to rest.
- **Swing:** a hit stretches the rest shape, which then swings slowly between wide and tall and dies down after about one
  swing.
- **Less bounce (2026-12-27).** After the second phone test the owner took back the wish for momentum: too bouncy,
  especially with few slimes in the jar. A drop lands with a soft splat and no hop, a slime from the wall oozes out of the
  corner and stops soon, and bumped neighbours are only nudged. After the fourth phone test (2026-12-28) the owner picked
  the feel `gooey` over the stickier `glue`.
- **Moulding (2026-12-27).** After the third phone test: slimes that lie together snuggle up and do not keep their form
  by force. Within a second or two they mould to each other like dough, with long shared edges and hardly any gaps, and
  stay that way. The volume stays, and no slime gets thinner than about half its diameter. A slime left alone slowly goes
  back to its soft dome. A moving slime does not mould, so that none travels through the pile.
- **Stickiness.** Slimes that touch stay joined by a visible bridge of goo for as long as they lie
  next to each other. It takes force to part them, a slime oozes slowly down the side of another, and nothing hangs in
  mid-air for good. Two alike still merge as soon as they touch. The goo lies behind the slimes and fills the notches
  between them (the look `web`, picked by the owner), so it never hides one.
- **Stickiness can be switched off** in the menu. Then slimes do not cling and no goo is drawn; softness, moulding,
  sizes and rules stay the same. The switch works at once, also mid-round, and is remembered in `plop-sticky`. There is
  one best score for both **(call)**.
- **Core:** a circle of about 60% of the radius at the centre. Cores never overlap, which stops slimes from
  passing through each other or tangling under load. Two slimes also press into each other by at most about 14% of
  the smaller radius, 18% once they lie still, so they slip only through gaps of about 80% of their diameter or more.
- **Contact:** skins push each other apart where they meet and slide with a little friction. The jar has
  straight walls, a floor and rounded bottom corners.
- **Method:** position-based dynamics with fixed steps of 1/120 s. Resting piles must come to
  rest: small speeds are damped, so the jar does not simmer.
- **Time:** each frame runs the steps that are due, at most 4 (enough for 30 frames per second). If more are
  due, the rest are dropped: the game slows down and the outcome stays the same.
- **Merging, about 0.3 s:** the pair stops touching each other as solids and is pulled together; both skins open at the
  contact and join into one ring; the ring is resampled to the new size's point count while its
  target area eases to the new size. The new slime keeps the pair's average speed, capped. During a
  merge, neighbours are pushed only gently, with a speed cap, so nothing is flung.
- **One partner:** a slime merges with one other at a time. When several touch in the same step, the closest
  pair goes first.

## Look

`docs/art/slime-mockup.html` is the reference (open it in a browser). It also shows two rejected styles, B
and C; ignore them. Four themes:

| Theme | Mockup | Character |
|---|---|---|
| Fruit jelly (default) | A | see-through sweets, light and bubbles inside, no outline, pink background |
| Picture book | B2 | vibrant paint, darker outline, rosy cheeks, cream background |
| Day glow | D2 | bright centres, coloured shine, pale background |
| Night glow | D | glowing slimes in a dark jar |

- A theme changes only paint: slimes, jar, background and interface colours. Physics, sizes, rules,
  faces and colour order are the same.
- It can be changed in the menu at any time, also mid-round, and is remembered.
- Canvas shadows are slow on phones. The glow themes use a cheaper stand-in, such as a pre-drawn soft halo, and
  may differ slightly from the mockup.
- Faces follow the body: they move and squash with it but always stay upright **(call)**.
- With "reduce motion" on, droplets, pulses and floating numbers are toned down. The slimes stay soft, because that is
  the game.

### Screen

Replaced by `2026-12-29-plop-styles-themes-design.md`.

```
+---------------------------+
| 1240          next (o)  = |   score, best below it, next slime, menu
| best 3310                 |
|            (  )           |   current slime, drag to aim
|  |          :          |  |
|  |- - - - - : - - - - -|  |   the line
|  |                     |  |
|  |     o  O            |  |
|  |  (   )o( )O         |  |
|  |  (    )(    )       |  |
|  \_____________________/  |
+---------------------------+
```

- Portrait only. A phone held sideways sees a "turn your phone" note, as in Kiln.
- The jar has the same inner size and proportions on every phone and is scaled to fit, so scores compare.
- The menu holds: keep playing, new game (asks first), sticky slimes (on/off), theme, sound (on/off and a volume slider), language, play log, info.

## Sound

Made in code with Web Audio, no files. Soft squelch on landing (louder with a harder landing), a wet
blip on merging that gets lower with size, a deep plop for the biggest pair, a quiet warning while
the lose clock runs **(call)**. Many small bumps at once are thinned out. The menu has an on/off switch and
a volume slider; both are remembered, and switching sound back on keeps the volume. Moving the slider plays a short
sample **(call)**. The phone's silent switch is respected. Take the iPhone handling from `src/audio.js` in Override.

## Saving

The round is saved after each drop and when the page is hidden, and continues on the next visit. Keys:
`plop-run`, `plop-best`, `plop-sticky`, `plop-theme`, `plop-lang`, `plop-sound`, `plop-volume`,
`plop-plays`. A broken or outdated save starts a new round
and never touches the best score.

## Play log

Built together with the rules, so real rounds are measured from the first playable version. It follows Override's
(`src/plays.js`, `tools/plays.mjs`, the menu's "Play log"):

- Opt-in, off by default, kept only on the phone under `plop-plays`. Nothing is sent anywhere. The menu can switch it on,
  show the number of rounds, download the log and clear it.
- Size limit of 1 MB as in Override; the oldest rounds go first.
- Per round: date, build, seed, theme, play time, score, how it ended (lost or left), biggest size reached, merges per
  size, big plops, and how often the lose clock started and was survived.
- Per drop: game time, size, position, score, height of the pile, and whether the lose clock was running. Rapid firing shows up as short gaps.
- Speed: the average frame time and the share of slow frames per round, because lag ruined the reference game **(call)**.
- `tools/plays.mjs` reports over exported files: round length, scores, big plops per round, rapid drops, rounds saved while
  the clock ran, and speed per phone.

## Languages

English and German, chosen as in Kiln: saved choice, else the phone's language, else English.

The German text must read as if the game had been written in German. Wooden, literal translations are a defect.

- Write each German text from its situation (where it appears, what the player just did, what it should say), not from
  the English sentence. It may be shorter, longer or put differently, as long as the meaning and the facts are the same.
- Informal "du", short and warm, in the words a German player would use. Buttons are what German apps
  normally say. No anglicisms where a common German word exists, no invented compounds.
- Slime words, the plop and the sounds get their own German wording. Jokes and wordplay are replaced, not translated.
- Texts are never glued together from parts, because word order and endings differ. Counts have a singular and a plural form.
- English and German are written side by side, so a text that only works in English is changed in both.
- Check: a separate review reads only the German, on real screens and without the English next to it, and rewrites anything that
  sounds translated. Then the owner reads all German texts in one list before release. A test can only
  check keys and placeholders, not whether it sounds right.

## Files

- `src/body.js`: soft bodies, contacts. Pure. `src/merge.js`: merging, used through `body.js`.
- `src/core.js`: rules: drops, merges, score, line, saves. Pure, uses `body.js`.
- `src/themes.js`: the four themes: colours and drawing of slimes and jar.
- `src/audio.js`: sounds.
- `src/plays.js`: the play log. Pure.
- `src/ui.js`: canvas, input, sheets, menu, saving, language.
- `lang/`, `index.html`, `style.css`, `manifest.webmanifest`, `sw.js`, `icons/`, `.github/workflows/pages.yml`: as in the siblings.
- `tools/sim.mjs`: a simple bot that plays whole rounds without a browser. `tools/serve.py` and
  `tools/shot.mjs`: adapted from Override. Use port 8082 **(call)**.

## Checks

Automatic, with `node --test`:

- The same seed and the same drops give the same round.
- Frame rate does not change the outcome: the same steps in different frame sizes end the same.
- A full jar comes to rest; no slime leaves the jar, tangles or turns inside out.
- A merge or a plop under a full pile never throws a neighbour: its speed stays under the cap, and it does not fly
  over the line and fall back.
- Drops do not depend on the state of the jar.
- Lifting the finger above the rim, or an interrupted touch, never drops a slime.
- Drops fired as fast as possible at one spot never overlap, tangle or get lost.
- Merge order, score, lose clock, save and load, play log, language files, offline file list.

With the bot, against the tuning target: length of rounds, scores and how often the biggest size is reached, to tune sizes and
drop weights.

On the phones: 60 frames per second on the 12 mini with a full jar of about 40 slimes, in every theme, and the whole
screen visible on the SE, in Safari and from the home screen. Offline use needs HTTPS, so on the phones it can only be checked
once the game is published.

## Order of work

1. **Feel first.** Soft bodies, dropping and merging in one plain jar with a speed readout, opened on the real
   phones over the home network. **Stop here** until the owner confirms that the wobble and
   the merging feel good and the 12 mini keeps up. This is where a switch to approach 2 or 3 is
   decided.
2. Rules, score, losing, saving, play log. From here on, real rounds are logged and tuned against the target.
3. Fruit jelly, faces, sounds, the big plop.
4. The other three themes.
5. Menu, German text with its review, offline use, icons, deployment.

Publishing needs a GitHub repository, which does not exist yet, and the owner's go-ahead.

## Left to the builder

All tuning numbers, the drawing details within the mockup's style, the sound design, the exact wording
of texts (German within the rules above), and the internals of `body.js`.
