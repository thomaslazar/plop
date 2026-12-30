# Plop: sound effects

Status: approved by the owner. Written 2026-12-30.
Replaces the section “Sound” of `2026-12-25-plop-design.md`. **(call)** marks decisions the owner did not make.

## Why

The game is silent. Pops on every merge make it more satisfying, and a sound warns before a round is lost. The build
goes to the family, who then say what they think: whether the sounds are fun, and whether they still are after ten
minutes.

## Approaches

- **Made in code only.** Tried twice, with five directions in all. The owner found them artificial.
- **Recordings, shaped in code (chosen).** A few short real pops. The code changes their pitch, layers them and varies
  them, so a few clips serve all sizes and no two merges sound the same.
- **Long finished recordings per event.** Much bigger, and no pitch that follows the size.

Watery and gurgling sounds, squelches and voices were tried and are out.

## The sounds

As the owner heard and picked them on the listening page. Its numbers are the reference: `docs/art/sounds.html`.

| Event | Sound |
|---|---|
| Landing | **Dull pop**, louder, deeper and less dull the harder the slime lands |
| Merging | **Double pop**: one pop and a higher, quieter one right after it. Deeper with every size; from size 7 on with a longer, deeper pop underneath |
| Big plop | **Popping spree**: one huge pop, then a shower of small ones that climbs in pitch and thins out |
| Over the line | **Two small pops**, quiet, repeated every 0.65 s |
| Round lost | **Pops running out**: slower and deeper until they stop |

- Letting go of a slime is silent. It had a tiny pop at first, which the owner took out after playing.
- Every pop picks one of several clips, never the same twice in a row, with slightly different pitch and loudness.
- The warning starts only once a slime has been above the line for half a second, so a slime that just passes makes no
  sound, and it stops at once when the danger is over **(call)**.
- Many landings at once are thinned out: at most three within a tenth of a second **(call)**.
- When a round is lost, a big plop still on its way gives its points but no spree **(call)**.
- Nothing sounds while a sheet is open, except the sample of the slider.
- Loud moments (a chain of merges, a spree over landings) are held down by a limiter and do not distort.

## In the menu

- One row: the label “Sound”, a volume slider and the on/off switch, in the look of the theme like the other switches.
- Both are remembered (`plop-sound`: `on` or `off`, `plop-volume`: 0 to 100). At the start sound is on, at 70 **(call)**.
  Switching back on keeps the volume.
- Letting go of the slider plays a double pop as a sample; so does switching on. The slider is out of use while sound
  is off **(call)**.
- The menu still fits the iPhone SE in Safari (375 x 548) without scrolling, in every style. 28 px are free there today,
  so its rows move closer together.
- When music comes, it gets its own switch and slider (see `ROADMAP.md`).

## On the iPhone

- Sound can start only from a tap. The first tap in the game does that; until then the game is silent.
- The silent switch of the phone is respected, and music or a podcast playing in another app goes on **(call)**.
- Sound comes back after a call, after locking the phone and after switching apps, at the latest with the next tap.
  Take the handling from `src/audio.js` in Override (`unlock`, `setHidden`), without anything about songs.
- Playing a sound must not cost a frame on the iPhone 12 mini.
- Without Web Audio, or if the clips do not load, the game goes on in silence.

## Files

- `sounds/pops.wav`: the nine clips one after the other, mono, 16 bit, about 80 KB. Fetched with the page, stored for
  offline play (`SHELL` in `sw.js`), in the deployment and in the list of `tools/serve.py`.
- `src/sound.js`: everything about sound. The game calls it with an event and a value and knows nothing about clips. Its
  random choices are seeded and separate from those of the round, so rounds do not change.
- `docs/art/sounds.html`: the listening page reduced to the chosen sounds, as reference.

## Credits

The clips are “Pop sounds” by EZduzziteh, <https://opengameart.org/content/pop-sounds-0>, CC0. CC0 asks for nothing;
the credit is given anyway.

- **`CREDITS.md`**, new: what comes from others, from whom, under which licence and what was changed. The pops (trimmed,
  cut together into one file, levelled) and the two fonts, Baloo 2 and Patrick Hand (OFL), with the names of their
  authors as in the licence files in `fonts/`. It says that the licence of the game does not cover these parts.
- **In the game:** the sheet “Play log and more” gets a short “Credits” text naming the pops and the fonts.
- **`README.md`:** a link to `CREDITS.md` next to the licence.

## Tests

Only what a player would notice, within the 15 s of the whole suite:

- Every event gives sound, for every size, and no clip outside the file is used.
- Merges get deeper with size; a harder landing is louder.
- The warning starts after half a second, repeats, and stops with the danger.
- Switched off, or without Web Audio, nothing plays and nothing breaks.
- The existing test covers that `sounds/pops.wav` is stored for offline play, once `sounds/` is among its folders.

In a headless browser, once before deployment: levels of all events, no distortion in a dense passage, the menu on every
phone size, and offline. How it sounds and how it behaves on an iPhone, only the owner and the family can tell.

## Not now

Music, sounds per style or theme, sounds for buttons, voices, the comic “PLOP!”.

## Order

One pass: spec, plan, subagents with a review after each task and one at the end, then deployment to the live prototype.
