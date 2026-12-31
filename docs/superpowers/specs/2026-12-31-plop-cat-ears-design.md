# Plop: cat ears and the style sheet

Status: approved by the owner. Written 2026-12-31.
Adds to `2026-12-29-plop-styles-themes-design.md` and replaces what it says about where style and theme are chosen.
**(call)** marks decisions the owner did not make.

## Why

The app icon is a slime with cat ears. The game should have such slimes too, as an extra for the eye. The menu is full, and
the ears are one more matter of looks, so everything about looks gets a sheet of its own.

## Approaches

- **Ears as part of the painted outline (chosen).** Body and ears share one outline, so light, skin and shiny rim run
  through both.
- **Ears painted on top.** Tried first: they looked like stickers.
- **Ears in the physics.** They would change how slimes roll and squeeze, and so the difficulty.

## The three choices

- **No cats:** slimes as before.
- **Occasional cats:** about one dropped slime in twelve has ears. The first merge of a
  dropped cat always gives a cat. After that the new slime takes after either of the two, by chance and half and half: two
  cats give a cat, a cat and a normal slime either. So the jar does not fill with cats over a round.
- **It’s full of cats!:** every slime has ears, in every style and theme.

Until a player chooses ears, they go with the style: “Occasional cats” with the jar cat, which is the style at the start, and
“No cats” with all others. Once they choose, that choice is remembered and stays, whatever style they switch to.

The choice works at once, also in the middle of a round, and is remembered on the phone. Which slimes are the occasional cats
is part of the round: it stays the same after another choice and back, and after a reload **(call)**.

## The ears

The playable draft the owner approved is the reference for shape, place and movement. The ears are about a third shorter than
there: a player found them too long.

- **Shape:** that of the ears of the jar cat: wide foot, round sides, soft tip. They stand on top of the head and always
  point up, like the faces.
- **Inside:** the colour of the inner ears of the jar cat in the theme.
- **Firm:** they do not flop or wobble. With “reduce motion” a jolt does not move them at all.
- **Folding:** where another slime or the glass is in the way, an ear lies down as far as it has to, and gets up again once
  there is room. All the way down it has melted into the head, and nothing of it shows.
- **Merging and the big plop:** ears never jump from one place to another. Those of the two old slimes go down while they
  join, then those of the new one get up **(call)**.
- **Never in the way:** no ear covers a smaller slime.
- **Only for the eye:** physics, points, merging, the lose line and saved rounds from before do not change. An ear above the
  line does not count.
- **Where else:** the slime that hangs and the next one in the header show their ears before they drop. With “It’s full of
  cats!” the biggest slime at the end of a round has ears as well. The row of sizes and the switches stay without
  **(call)**.

## The style sheet

- The menu gets a button “Style” that opens a sheet, like “Sound”. Closing it goes back to the menu.
- The sheet holds, from top to bottom: **Scenery** (the six styles), **Colours** (the four themes), **Cat ears** (the three
  choices), and “Back”. The headings are new, as the sheet itself is called “Style” **(call)**.
- Styles and themes leave the menu. “Sticky slimes” stays there, because it changes how the slimes move **(call)**.
- Both sheets fit the iPhone SE without scrolling.
- The play log notes the choice of ears with each round, next to style and theme, as the ears cost drawing time **(call)**.

## Speed

A full jar with all ears has to stay at 60 pictures per second on the iPhone 12 mini. A pile at rest still costs nothing.

## Testing

- Tests only of what a player would notice: ears stay clear of other slimes, come to rest with the pile, follow the choice at
  once and survive a reload.
- Pictures in all themes, and of the sheet in all styles, on the shortest and the tallest screen.
- The owner tests it on their phone from this computer before anything is pushed.

## Left out

Points for cats, other extras such as bows or horns, ears that show deep in a pile.
