# Plop: styles and themes

Status: waiting for the owner's approval. Written 2026-12-29. Adds to `2026-12-25-plop-design.md` and replaces its
"Screen" section and the menu list there. Rules, physics, sizes and points stay as they are.

Points marked **(call)** were settled by the writer, not by the owner. They can be changed freely.

## Why

The game loop is good. Everything around the jar still looks like a prototype: system font, plain header, plain sheets.
It should be as cute as the slimes, and the four themes promised from the start should arrive with it.

## What the player gets

- **Style** (the scenery, six of them) and **theme** (the colours and the slime paint, four of them) are two separate
  choices. Any style works with any theme: 24 looks.
- Both can be changed in the menu at any time, also mid-round, and are remembered on the phone.
- Default: the jar cat with Fruit jelly.
- `docs/art/ui-mockup.html` is the reference for all six styles, the menu and the end of a round (open it in a browser).
  Its jar and pile are drawings; the real ones come from the game.

| Style | Scenery |
|---|---|
| Sweet shop | striped awning, hanging score sign, next slime under a glass dome |
| Clouds | score in a cloud, sun or moon, slimes come by balloon, next one in a soap bubble |
| Goo | goo drips from the top and holds the score, menu and next slime |
| Jar cat | a cat holds the jar, next slime in a fish, a paw as menu button |
| Sticker diary | paper, tape, a photo of the next slime, handwriting |
| Cosy window | window sill, curtains, plant and mug, day or night outside |

## Two passes

1. **Base and jar cat.** The four themes, the new layout, font, menu and end of a round, and the jar cat. The owner tests it
   on the phones.
2. **The other five styles** and what the test brought up. The style picker appears with them **(call)**: with a single
   style there is nothing to pick.

Sound effects come after that. The sound switch and slider of the mockup are left out until there is sound.

## Screen

- The jar stays at the bottom, in reach of the thumb. From top to bottom: menu button, score with the best score below it and
  next slime; the scenery with the hanging slime in front of it; the jar; the row of sizes.
- **Row of sizes:** all ten slimes from small to big. Those never made on this phone are a "?". The five that drop are
  known from the start **(call)**.
- **Short screens:** the row of sizes is left out in every style, and the top is tighter. On an iPhone SE in Safari (375 x 548)
  the jar becomes about 9 % smaller than today, from 1.09 to 1.0 pixels per jar unit, to make room for the
  cat **(call)**. The row only shows where it does not make the jar smaller.
- Aiming, cancelling, the line and its pulse work as before.
- **Top edge:** a strip in one solid theme colour stays fixed over the full width, or iOS 26 blurs the edge. Scenery starts
  below it. This matters most for the awning and the goo.
- **Font:** Baloo 2 for all texts, and Patrick Hand in the sticker diary. Both have free licences (OFL), are stored with the game
  and work offline.

## The jar cat

- It sits behind the jar: head and ears above the rim, paws on the rim, body visible on both sides of the jar, and the tail
  coming from behind the body.
- Its eyes follow the slime being aimed. It blinks now and then.
- Its mouth shows its mood: a cat smile, a small worried "o" while a lose clock runs, and happy closed eyes for a moment after a
  big plop **(call)**.
- The hanging slime must not hide its nose and mouth, on short screens either.
- With "reduce motion" on it only changes its face.

## Themes

- As described under "Look" in the first design. A theme sets the slime paint, goo, page, glass, line, scenery and
  interface colours. Faces and the order of the colours stay the same.
- **Goo** takes its colours from the two slimes it joins, so it follows the theme. Tested with the real physics in all four. In
  Picture book it gets the dark outline of the slimes. In Night glow the middle between two colours is calmer, because
  strong in-between hues such as green between violet and lime stand out there.
- **Shine** of the glow themes: one soft halo per slime, behind the goo and the slimes, that ends at the glass.
- Texts and buttons stay easy to read in all four: contrast of at least 4.5 to 1.
- No flash of another theme when the game starts.

## Menu and end of a round

- **Menu:** keep playing; new game and share; theme as four little slimes; from pass 2 on style as well; sticky slimes. The play
  log and the build date move to a second sheet, "Play log and more" **(call)**, so that the menu fits the shortest screen.
- **End of a round:** "The jar is full!", the biggest slime of the round, the score, the best score or "New best
  score!", and "Play again".
- The questions before a new game and before clearing the log get the same look.
- Real buttons, switches and a real choice list underneath, so that screen readers keep working.

## Saving

New keys: `plop-theme`, `plop-style` and `plop-sizes` (the biggest size ever made). A missing or unknown value means the
default. Rounds, best scores and the play log of today go on unchanged. The play log also notes the theme and the
style **(call)**.

## Approaches

1. **Scenery on a canvas of its own behind the jar, score and buttons as normal page elements (picked by the writer).** The
   scenery is painted once and again only where something changes, such as the eyes. The jar is painted as today, only
   see-through. Cheap for the phone, one set of drawings for all themes, and buttons stay buttons.
2. **Scenery as pictures.** Simple to show, but every style needs its pictures in every theme, and a cat with moving eyes has to be
   put together from parts. More to download for offline play.
3. **Everything on one canvas.** Only one thing to paint, but score and buttons would have to be rebuilt for touch and
   screen readers, and the scenery would be painted with every frame.

## Files

- `src/themes.js`: the four themes as data.
- `src/scene.js`: what all styles share: layout, row of sizes, small drawing helpers. `src/styles/`: one file per style.
- `src/draw.js`: slimes and goo take their colours from the theme.
- `fonts/`: the two fonts with their licences. All new files go into `SHELL` in `sw.js` and into the deployment.

## Checks

- Tests only for what a player would notice: the layout fits 375 x 548, 375 x 629, 390 x 664 and the home screen sizes, with the jar in
  reach and nothing overlapping; unknown stored values give the default; an old round goes on; offline play has every file.
- Pictures of the play screen, menu and end of a round in all themes, on the shortest and the tallest screen.
- Speed: a full jar in the glow themes and with the cat stays near 60 frames per second on the iPhone 12 mini. Only the owner
  can measure that, with `?dev`.

## Left to the builder

Exact sizes, colours within the character of the mockup, and how the moving parts of the scenery are repainted.
