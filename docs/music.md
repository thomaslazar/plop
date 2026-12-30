# The music

Songs made in code: no audio files, no dependencies, works offline. The system comes from Override, whose guide
(`docs/music.md` there) explains it in depth: how a song is built, levels, browser faults, how to test. This page says
what is different in Plop, how to add to it, and what must not come back. The design is in
`superpowers/specs/2026-12-30-plop-music-design.md`.

```
compose(style, n)  ->  song (plain data)
events(song, bar)  ->  notes of one bar {i, s, len, n, v}
prepare(ctx, song) ->  drum hits, toy notes and room, computed before the song starts
instruments(...)   ->  one node graph per song: play, cut, leave, stay, bells, close
player.js          ->  one song after the other: setMusic, setStyle, onSong, hush, playing
```

| File in `src/music/` | Job |
|---|---|
| `rng.js` | the seeded random numbers |
| `compose.js` | the styles as data, `compose`, `events`, `sectionAt`, `changeAt`. Pure |
| `melody.js` | the tune: seven ways to build one. Pure |
| `toys.js` | the samples of one note of a toy. Pure |
| `notes.js` | which notes a song needs, and the worker that computes them |
| `drums.js` | drum recipes, rendered to buffers |
| `instruments.js` | levels, effects, and who plays what |
| `player.js` | the scheduler, the change of songs, volume and `hush`. `src/sound.js` owns the audio context |

## What differs from Override

- **Three sweet styles** in major: `toybox`, `candy`, `tea`. Two chords are bent to sound sweeter (`bend`), and the
  melody uses five notes instead of seven (`sweeten`).
- **Toys instead of synths.** Every note is computed once as a sum of dying partials and then only played back. The only
  oscillators left are the held chords in the background of Toy box and Candy pop (`BEDS`: triangles and a sine).
- **The chords take turns.** Soft keys (`tines`), bright keys (`shine`) and ukulele (`uke`) are dealt like cards in every
  style, with a key of their own, so that nothing else in a song depends on them.
- **Songs do not belong to levels.** Number 1, 2, 3 and so on of a style never run out. A song plays for five minutes and
  then to the end of its section (`changeAt`). Until then it repeats, without its intro.
- **Notes come from a worker**, `notes.js` itself, made on first use. Without one the page computes them and gives way
  after every note. Nothing is cached: a song holds its notes, and they go with it.
- **`notesOf` has to know every note** that `events` can give. Grace notes are thrown anew in each bar, so it asks for
  all that could come (`every`). A note it misses stays silent.
- **The room comes in three pieces**, because one convolver of two seconds blocks the page for about 30 ms on the laptop.
- **The next song** is prepared 30 s before its change. If it is not ready, or in danger (`hush`), the playing one stays
  for another section.
- **`bells(time)`** plays the run of bells for the end of a danger, in the key that sounds at that moment.

## What changes existing songs

The owner picked these songs by ear. Every draw comes from the position of the style in `STYLES` and the song number:

| Change | Effect |
|---|---|
| a new style at the **end** of `STYLE` | none |
| a style inserted, moved or removed | every style after it changes |
| an entry added to a list of a style | that list is dealt anew in that style |
| another `r()` in `compose`, or a new order of them | everything drawn after it changes; use `deal` with a new key instead |
| recipes in `toys.js`, levels in `instruments.js` | sound only, the notes stay |

After tidying `compose.js` or `melody.js`, compare songs with the version before: they must be equal in every field.

## Adding things

**A chord toy.** A recipe in `TOYS`, its name in `CHORDS` of `compose.js` (this deals the chords of all songs anew), its
level in `CHORDS` of `instruments.js`. For a strummed one, extend `voiced` in `notes.js` and `stab` in `instruments.js`.

**An instrument for the melody or the little runs.** A recipe in `TOYS`, then its name in `LEADS` or in the `arps` of a
style. A recipe is a list of partials `[ratio, level, fade]`; `damp` makes a released note stop. All toys come out
equally loud; `LEAD` in `instruments.js` lifts a singer that still sounds too quiet.

**A background.** Either a toy, which then plays rolled chords that fade, as from an old tape, or an entry in `BEDS` for
chords that are held. Its name goes into `beds` of a style.

**A drum.** A recipe in `HITS` and its name in `KITS`. A hat needs one under `hat` and one under `open`.

**A style.** At the end of `STYLE`, with an entry in each of these tables, or it throws:

| File | Tables |
|---|---|
| `compose.js` | `STYLE`, `FILLS`, `LEADS`, `KITS`, `REGISTER` |
| `instruments.js` | `TOP`, `TRIM`, `DUCK` |

Add new toys to the list in `tests/music.test.mjs`, which also checks range, variety and that every note is ready. Then
let the owner listen, on a phone. Numbers find faults, they do not find good sounds.

## What the owner disliked

- **Buzz**, more than anything: overtones above five times the fundamental that keep ringing after the first 60 ms.
  Measured as their energy against the whole note, the old plucked bass had -5 dB and the round bass has -39 dB. So no
  sawtooth or square waves, and highs in a toy die within tens of milliseconds.
- **Plucked bass, plucked violin, muted ukulele and harp.** The ukulele that stayed is built from partials with a fade of
  their own, not from a delay line, which buzzed.
- **Whistling.** Annoying, in any form.
- **A held, swelling synth in Bubble tea.** Too synthetic for a slow, cosy song. A felt piano plays there now.
- The bouncy, wooden and tuba basses were not bad, but the round one was liked best.

## Listening

`docs/art/music/index.html` is the page the songs were picked on, with its own copy of the modules as they were then. It
is the reference for how everything should sound. Run `python3 -m http.server 8090` in the root of the repository, then
open `/docs/art/music/index.html`. There a style keeps its chord toy until another one is chosen.
