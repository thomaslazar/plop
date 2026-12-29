# Plop, styles and themes: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkboxes.

**Goal:** four selectable themes and a much cuter screen, first with the jar cat, later with five more styles.
**Architecture:** the scenery is painted on a canvas of its own (`#scene`) behind the jar canvas, which becomes see-through; score, menu button and sheets stay page elements. Themes are data (`src/themes.js`), a style is one file in `src/styles/` that paints from a theme and a layout.
**Tech stack:** vanilla HTML, CSS, ES modules, canvas 2D, `node --test`. No dependencies, no build step.
**Spec:** `docs/superpowers/specs/2026-12-29-plop-styles-themes-design.md` (read it with every task). Reference picture: `docs/art/ui-mockup.html`.

**Scope:** tasks 1 to 3 are pass 1, which the owner has tested on the phones. Tasks 4 to 6 are pass 2.

## Global constraints

- `body.js`, `merge.js`, `core.js` and the physics do not change. `SAVE` stays 1: rounds of today go on.
- No `Math.random` in `src/`. No DOM in `themes.js`, `plays.js` or the layout function.
- Every storage key starts with `plop-`. A missing or unknown stored value gives the default. Storage may be blocked or full.
- Visible text only in `lang/en.json`, no em-dashes, typographic apostrophes (’). No text about sound.
- iOS 26: `#topbar` stays an opaque, full-width, fixed strip in one solid colour, that of the top of the page in the current theme. Nothing see-through and no gradient there. `theme-color` and the body background follow the theme.
- Cheap to paint: no shadows or filters while playing; at most one more fill per slime than today, for the halo; one clip per frame at most. A jar at rest is not painted again, and the scenery is painted again only where or when something in it changed.
- Text on buttons and sheets has a contrast of at least 4.5 to 1 in all four themes.
- Tests only for what a player would notice or what would cost data. The whole suite stays under 15 s. Time limit per task about 45 minutes: then commit what works and report what is open.
- Conventional Commits, imperative, lowercase, no period, about 72 characters. **No attribution lines of any kind.** Never push.
- Keep `CLAUDE.md` in step in the same commit: files, storage keys, rules.

## Review focus

- Switching the theme mid-round, also during a merge: slimes, goo, scenery, next slime, strip and sheets all change at once, nothing keeps an old colour (task 1).
- A round, best score and play log saved by today's version load unchanged (tasks 2 and 3).
- 375 x 548 (iPhone SE in Safari): nothing overlaps or is cut off, the biggest slime that drops does not hide the cat's nose and mouth (task 2).
- A changed window size, as when Safari's bars come and go: scenery, jar and touches still fit together (task 2).
- The menu fits 375 x 548 without anything out of reach (task 3).

## Task 1: the four themes

Files: create `src/themes.js`, `tests/themes.test.mjs`; change `src/draw.js`, `src/ui.js`, `style.css`, `index.html`, `lang/en.json`, `sw.js`, `CLAUDE.md`

Produces:
- `THEMES`: `{jelly, book, day, night}`, each `{page: [top, bottom], glass, rim, line, tones, skin: {alpha, wide}, shine, halo, middle, outline, sky: [top, bottom], wood, fur, ui: {main, deep, on, second, accent, ink, paper, soft}, dark}`. `tones` are the five pairs of saturation and lightness of `TONES` in `src/draw.js`; `outline` is the line width of Picture book, else 0.
- `themeOf(id)`: `{id, ...}` of that theme, of `jelly` for anything unknown.
- `createPainter(canvas, calm)` gains `setTheme(theme)`, to be called before the first `paint` and at any time later.

Values: `jelly` paints exactly as today. The others start from the tried copy in `.superpowers/sdd/2026-12-25-plop-first-version/saved/goo/src/draw.js` (`TH`: `book2`, `glow2`, `glow`); interface colours, sky, wood and fur from `THEMES` and the cat in `docs/art/ui-mockup.html`.

- [ ] Test: `themeOf('nope')`, `themeOf(null)` and `themeOf('toString')` give Fruit jelly. Test: contrast of `ink` on `paper`, `ink` on `soft`, `on` on `main` and `ink` on `page[0]` is at least 4.5 in every theme.
- [ ] Write `src/themes.js`. Move all colours of the page, glass, line and tones out of `src/draw.js`; no colour of a theme stays there.
- [ ] Test with the recorder in `tests/draw.test.mjs`: after `setTheme` in the middle of a merge, no fill or stroke of the next picture uses a colour of the old theme. Then write it: gradients and goo colours are cached per theme, slimes that are changing colour go on in the new one.
- [ ] Halo for `day` and `night`: one soft disc per slime, following its ellipse, behind goo and slimes, ending at the glass and not at the open top. The hanging and the next slime have one too, but it may be cut by the edge of the small canvas nowhere.
- [ ] Goo in `night`: the hue in the middle is less strong (`middle` is its saturation; 80 today).
- [ ] The page: `plop-theme` holds the id. Interface colours become CSS variables set from the theme; strip, `theme-color` and body follow. The right page colour is there before the first picture: a small script in the head sets `data-theme` on the root and `style.css` has the page colours for it (guard against blocked storage).
- [ ] Menu: a radio group “Theme” with four real radio inputs, each shown as a little slime of that theme, named “Fruit jelly”, “Picture book”, “Day glow”, “Night glow” for screen readers. It works at once.
- [ ] Pictures of a full jar and of the menu in all four with `tools/shot.mjs`, looked at. `node tools/bench.mjs` is not affected; note the drawing time per frame in `?dev` for `jelly` and `night`.
- [ ] Commit: `feat: add four selectable themes`.

## Task 2: the jar cat and the new screen

Files: create `src/scene.js`, `src/styles/cat.js`, `tests/layout.test.mjs`, `fonts/baloo2.woff2`, `fonts/OFL-baloo2.txt`; change `index.html`, `style.css`, `src/draw.js`, `src/ui.js`, `lang/en.json`, `sw.js`, `.github/workflows/pages.yml`, `tests/offline.test.mjs`, `CLAUDE.md`

Produces:
- `layout(w, h, safe)` in `src/scene.js`, pure: `{scale, x, y, head, row}` in CSS pixels: the place of the rim and scale of the jar, the height of the header, and `row` as `{y, h}` or null. `safe` is `{top, bottom}`.
- `createScene(canvas, calm)`: `fit(place, ratio)`, `setTheme(theme)`, `setStyle(style)`, `paint({x, mood, known, moving}, now)`, which paints only if something changed. `mood` is `'happy' | 'worried' | 'plop'`; `x` where the slime hangs; `known` the biggest size ever made.
- A style: `{id, paint(g, theme, place, state), changing}`, the latter naming the part that is painted again for eyes, mouth, blink and tail.
- `painter.fit(w, h, ratio, place)` places the jar by the layout instead of working it out.

- [ ] Test `layout` at 375 x 548, 375 x 629, 390 x 664, 375 x 647, 375 x 812 (safe 50 and 34) and 390 x 844 (safe 47 and 34): the jar lies inside, its bottom at most 60 px plus `safe.bottom` from the edge; `row` is null at 375 x 548 and there from 375 x 629 on; `scale` is at least 1 everywhere and with a row never smaller than without; over the rim there is room for the header, the cat's face and the biggest slime that drops (`RADII[4]`) below its mouth. Starting values: 22 px beside the jar, header 84 px, on short screens 54.
- [ ] Write `layout`. If the row does not fit at 375 x 629 with a full-width jar, the row goes, not the jar: then change that line of the test and say so in the report.
- [ ] Two canvases of the size of the page: `#scene` (opaque: page, scenery, back of the jar and glass) behind `#jar` (see-through: line, slimes, goo, hanging slime). Touches stay on `#jar`; above the rim still cancels. The header lies on top; only the button in it takes touches.
- [ ] The cat as in the mockup, in all four themes: body on both sides behind the jar, tail from behind the body, head, ears, paws on the rim, cheeks, whiskers, nose, mouth. Paw prints on the page. Eyes follow `x`; a blink about every 4 to 7 seconds, seeded; mouth by `mood`; the tail sways a little while slimes move. `worried` while a lose clock runs, `plop` for 1.2 s after a big plop. With reduced motion the tail stays still.
- [ ] Header: paw as menu button (at least 44 x 44), score with “Best {n}” below, the next slime in a fish with “Next”. Digits of the score do not make it jump. Points floating up and the score use the font too.
- [ ] Row of sizes: ten slimes from small to big, a “?” for those above `known`. `plop-sizes` holds the biggest size ever made as a number from 5 to 10; anything else means 5, or the biggest slime of the saved round. It is raised when a merge makes a new one.
- [ ] Font: Baloo 2, weights 600 to 800, Latin, as one variable `woff2` from Google Fonts with its OFL licence; `font-display: swap`, and the canvas text is painted again once it has loaded. `fonts/` goes into the copy step of the workflow and `SHELL`; `tests/offline.test.mjs` looks into subfolders of `src/` and at `url(…)` in `style.css`.
- [ ] The note for a phone held sideways, `?dev` and its readout still work and are readable in all themes.
- [ ] Pictures with `tools/shot.mjs` at all sizes of the test in Fruit jelly and at 375 x 548 and 390 x 844 in the other three, with an empty jar, a full one and a running lose clock, looked at. With `?dev`: drawing time per frame against that before the task.
- [ ] Commit: `feat: add the jar cat and a new screen`.

## Task 3: menu, end of a round and the play log

Files: change `index.html`, `style.css`, `src/ui.js`, `src/plays.js`, `src/scene.js` or `src/styles/cat.js`, `lang/en.json`, `tests/plays.test.mjs`, `CLAUDE.md`, `README.md`

Consumes: CSS variables and radio group of task 1, `known`, the font and the drawing of the cat of task 2.

- [ ] All sheets in the look of the mockup: big rounded card, cat ears on its top edge, thick buttons with a darker lower edge that go down when pressed, switches with a slime as knob. Real `button`, `input` and `label` underneath with visible focus.
- [ ] Menu, title “Time for a break”: “Keep playing”; “New game” and “Share”; theme; “Sticky slimes”; “Play log and more”. The last opens a second sheet `#more` with the play log as today and the build; closing it goes back to the menu. “Share” still says when the link was copied.
- [ ] End of a round, title “The jar is full!”: the biggest slime of the round with its face, the score in big digits, the best score or “New best score!” with stars, “Play again”. It still opens after `PAUSE`, and Esc still starts a new round.
- [ ] The questions before a new game and before clearing the log get the same look.
- [ ] Test in `tests/plays.test.mjs`: a new round holds `theme` and `style`; one that is switched mid-round holds `'mixed'`, as with `sticky`; a log without them loads and is kept. `startRound(log, game, {at, build, theme, style})`, and `logSticky` becomes `logSwitch(log, key, value)`.
- [ ] Pictures of all sheets in all themes at 375 x 548, and in Fruit jelly at 390 x 844, looked at: nothing cut off, nothing to scroll in the menu.
- [ ] Commit: `feat: give menu and end of a round their new look`.

Then: review of the whole of pass 1, deployment (approved by the owner for pass 1), test by the owner.

## Pass 2

The owner has tested pass 1 and is content with it. The global constraints hold for pass 2 as well. In all tasks:

- The look is that of the idea in `docs/art/ui-mockup.html`, in all four themes, fitted to the real layout. `layout` stays the same for all styles, so that the jar has the same size in each. Mockup sizes are for a jar 318 wide on a page of 375 x 680; short pages have a header of 54 px and only 48 px below it.
- The menu button (at least 44 x 44), score, best score and next slime keep their places in the header in every style. Only what is drawn around them changes. The score has room for six digits.
- Whatever moves lies in a box that its style names. With reduced motion nothing sways or floats by itself; what follows the finger still does.
- The biggest slime that drops hides no face and no text of the scenery at 375 x 548. The scenery never covers the inside of the jar.
- Where the mockup has a face in the scenery, it shows the mood (`happy`, `worried`, `plop`) **(call)**.
- A new file goes into `SHELL`, `CLAUDE.md` and, if it is a font, into the notes on licences.

Review focus of pass 2:

- A style switched in the open menu, mid-round and during a merge: scenery, header, sheets, font and row change at once, and nothing of the old style stays (task 4).
- An unknown, missing or blocked `plop-style` gives the cat, and a round of pass 1 goes on (task 4).
- The menu with one more row still fits 375 x 548 without scrolling (task 4).
- Balloon and goo string stay on the hanging slime while it is moved fast, over a high pile (which pushes the slime up) and after a drop, without traces (task 5).
- Six digits of score and best score fit their sign in every style (tasks 4 to 6).

## Task 4: choosing a style, and the sticker diary

Files: create `src/styles/index.js`, `src/styles/diary.js`, `fonts/patrickhand.woff2`, `fonts/OFL-patrickhand.txt`; change `src/scene.js`, `src/styles/cat.js`, `src/ui.js`, `index.html`, `style.css`, `lang/en.json`, `sw.js`, `CLAUDE.md`, tests

Produces:
- `STYLES`: the styles in the order of the menu, and `styleOf(id)`, the cat for anything unknown.
- A style: `{id, font?, paint(g, theme, place, state), parts(place, state), crown(g, theme, w, y)}`. `parts` replaces `changing`: a list of `{box: [x, y, w, h], key}`; a box is painted again when its key has changed. Boxes stay where they are until the next `fit`.
- `state` gains `hang: {x, y, r}`: the centre and radius of the hanging slime in page pixels, or null while none hangs.
- `paint` also draws what lies behind the header: the picture of the menu button, the sign of the score, and the frame of the next slime. The paw and the fish move from the SVG in `index.html` to `src/styles/cat.js`, so that there is one way to do it. The button stays a real, see-through `button` with visible focus and a visible press.

- [ ] Test: `styleOf('nope')`, `styleOf(null)`, `styleOf('toString')` give the cat. Test over all `STYLES`, themes and the page sizes of `tests/layout.test.mjs`, with a recording context: `paint` and `crown` do not throw, and every box of `parts` lies on the page. Later styles are covered by it without a new test.
- [ ] Move the cat to the new interface. It looks as before: compare pictures before and after.
- [ ] Menu: a radio group “Style” above “Theme”, six wide when all are there, each option a small round picture painted by code (`icon(g, theme)` of the style) in the colours of the current theme, named for screen readers: “Sweet shop”, “Clouds”, “Goo”, “Jar cat”, “Sticker diary”, “Cosy window”. Only styles in `STYLES` are shown. It works at once, is stored in `plop-style`, and calls `logSwitch(plays, 'style', id)`. On short screens the gaps get smaller so that nothing scrolls, with six options too.
- [ ] Sticker diary as idea E: paper with its pattern, tape, a note for the score, a photo of the next slime, stickers, everything in Patrick Hand (`font`), also in the sheets and for the floating points. Both fonts are kept offline; `@font-face` with `font-display: swap`; canvas texts are painted again once it has loaded. Its row of sizes looks like stamps if that works in the shared `sizes`, otherwise as it is.
- [ ] Pictures: cat and diary in all four themes at 375 x 548 and 390 x 844, playing, menu and end; looked at.
- [ ] Commit: `feat: add a choice of styles and the sticker diary`.

## Task 5: sweet shop, clouds and goo

Files: create `src/styles/sweets.js`, `src/styles/clouds.js`, `src/styles/goo.js`; change `src/styles/index.js`, `sw.js`, `CLAUDE.md`, others only where a style needs it

- [ ] Sweet shop as idea A: striped awning with scallops, hanging score sign, glass dome over the next slime, wrapped sweet as menu button.
- [ ] Clouds as idea B: smiling sun, or moon in the dark theme; score in a cloud; the hanging slime on a balloon that follows it; the next slime in a soap bubble. Uses `sky`.
- [ ] Goo as idea C: goo drips from below the top strip, in the colour of the strip where it meets it or starting clearly under it; score, menu and next slime in it; the hanging slime on a stretchy string; goo ground over the whole width, no oval.
- [ ] Awning and goo start below `#topbar`, which stays one solid colour of the page, without a seam that looks like a mistake.
- [ ] Balloon and string need no repaint of the whole page: boxes only. `?dev`: drawing time per frame while aiming, against the cat, in the report.
- [ ] Pictures as in task 4 for the three, also while aiming at both walls and with a high pile; looked at.
- [ ] Commit per style: `feat: add the sweet shop style` and so on.

## Task 6: cosy window and all 24 looks

Files: create `src/styles/window.js`; change `src/styles/index.js`, `sw.js`, `CLAUDE.md`, `README.md`, `ROADMAP.md` where they speak of styles

- [ ] Cosy window as idea F: window with day or night outside (night in the dark theme), curtains, plant, mug, score, menu button and next slime in matching frames, the row of sizes on the sill. Uses `sky` and `wood`.
- [ ] One sheet of pictures with all 24 looks at 375 x 548 and one at 390 x 844, playing with a half-full jar, and one with the menu of each style. Looked at together: overlaps, cut parts, unreadable texts, looks that fall behind the others. Repair what falls behind, in any style.
- [ ] Drawing time per frame for all six styles in `night`, in the report.
- [ ] Commit: `feat: add the cosy window style`.

Then: review of the whole of pass 2, deployment (approved by the owner on 2026-12-29).
