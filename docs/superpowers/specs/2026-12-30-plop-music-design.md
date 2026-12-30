# Plop: music and the sound sheet

Status: approved by the owner. Written 2026-12-30.
Adds to `2026-12-30-plop-sounds-design.md` and replaces its section “In the menu”. **(call)** marks decisions the owner
did not make.

## Why

Plop has pops but no music. It should have happy, kawaii music: cute, bubbly and disgustingly sweet. A round lasts 8 to
12 minutes and people play several, so the music must neither get on their nerves nor repeat itself for long.

## Approaches

- **Songs generated in code (chosen).** The music system of Override with styles and instruments of its own. Endless
  songs, no audio files, works offline.
- **A fixed list of songs.** Every song could be checked by ear, but they wear out.
- **Finished recordings.** Large files, and the owner wanted Override's system.

## The songs

- Three styles, as on the listening page: **Toy box** (a hopping toy band), **Candy pop** (fast and shiny) and **Bubble
  tea** (slow and cosy, close to lofi).
- Songs never run out: song 1, 2, 3 and so on of a style are generated from their number. The same number always gives the
  same song. In a check, 500 songs per style had 500 different melodies.
- Nobody has heard most of these songs. The rules of the composer keep them in key and in shape, but one may still turn
  out dull. The number of the song in the sound sheet is there so that it can be reported **(call)**.
- The page of the owner's last listening round is the reference for how everything sounds: its composer, instruments and
  levels are taken over as they are, except for what this document changes.

**Instruments the owner settled**

| Part | Sound |
|---|---|
| Bass | Round |
| Chords | Soft keys, Bright keys and Ukulele take turns from song to song, in all three styles |
| Background in Bubble tea | Felt piano |

- **Out for good:** plucked bass, plucked violin, whistling, muted ukulele, harp, and everything that buzzes: no
  sawtooth or square waves, no bright overtones that keep ringing.
- The bouncy, wooden and tuba basses go too **(call)**: the owner liked the round one best.

## When the song changes

- Within the chosen style, a new song comes after 5 minutes of playing time, at the end of the section that is running
  then. Sections last up to 22 seconds, so a song plays for a little over 5 minutes. Until then it repeats, without its
  intro.
- The transition is the one from Override: over about two bars the old song gets quieter and duller, and the new one
  starts on the beat.
- Choosing another style changes at once, with a short fade.
- Otherwise the music is independent of rounds: it goes on through a loss, a new round and open sheets **(call)**.
- Each style remembers its next number, so opening the game does not always start with the same song. After 1000 songs it
  starts over **(call)**.

## Holding its breath

- While a slime is above the line and its 4 seconds run, the music turns dull and quiet, so that the warning pops stand
  out. It starts together with the first warning, after half a second, so a slime that just passes changes nothing
  **(call)**.
- The danger is over once the clocks of all slimes have run out again, mostly 0.5 to 1.7 s after the last one dropped below the
  line or merged. Then the music opens up within half a second, with a little run of bells in the key of
  the song. No second run within 10 seconds, so a slime rocking on the line does not set off one after the other
  **(call)**.
- When the round is lost, the music stays muffled until the next round starts, then opens up without the bells.
- The song itself goes on underneath: same tempo, same notes, no restart. A change of song waits until the danger is over.

## The sound sheet

The menu loses its row “Sound” and gets a button **“Sound”**, which opens a sheet like “Play log and more”. Closing it
leads back to the menu. In it, from top to bottom:

- **Music:** on/off and volume.
- **Style of the music:** Toy box, Candy pop, Bubble tea, one of them chosen. Tapping one plays it right away. The chosen
  one shows the number of the song that is playing.
- **Sound effects:** on/off and volume, exactly as they work today.

Both sliders are out of use while their switch is off. The menu and the sheet fit the iPhone SE in Safari (375 x 548)
without scrolling, in every style and theme.

**At the start (call):** music is on, at volume 50, with Bubble tea. Whoever has switched sound off before this update
starts with the music off, too.

Remembered: `plop-music` (`on`, `off`), `plop-music-volume` (0 to 100), `plop-music-style`, `plop-songs` (the next number
of each style). `plop-sound` and `plop-volume` stay as they are.

## Together with the game

- The pops stay clearly audible over the music, at the volumes set at the start.
- Music starts with the first tap, like the pops. It stops when the phone is locked or the app is left, and goes on after
  coming back, at the latest with the next tap.
- Music and pops share one audio context, so that there is one place that deals with the iPhone. Switching one of them off
  does not touch the other.
- The silent switch mutes both. As with the pops, a podcast in another app goes on; with music on, both would then be
  heard. That is what the switch is for.
- **Speed:** neither starting a song nor playing it may cost frames on the iPhone 12 mini. Computing the notes of a song
  took 0.1 to 0.7 seconds on the laptop, so it happens in a worker, away from the game, with small steps on the page as
  a fallback. Only the notes of the current and the next song are kept.
- Without Web Audio the game goes on in silence.

## Files

- `src/music/`: composer, melody, drums, instruments, notes and player, taken from Override and the listening page. They
  know nothing about the game. Random choices are seeded and separate from those of the round.
- `src/sound.js` keeps the pops and the one audio context.
- New files go into `SHELL` in `sw.js`, the deployment and the tests that check both.
- `docs/music.md`: a short guide: what differs from Override's guide, how to add a style or an instrument, and what the
  owner disliked, so that it does not come back.
- The listening page goes to `docs/art/` as reference.
- `ROADMAP.md`: the entry for music goes; what is left stays.

## Tests

Only what a player would notice, and the whole suite stays under 15 s:

- Songs have only valid notes, bass and melody stay in their range, and neighbouring songs differ in melody and chords.
- The change comes after 5 minutes, at the end of a section, and to the next number of the same style.
- The music is muffled only while there is danger or a round is lost, and always opens up again.
- The switches and volumes of music and pops do not affect each other, and are remembered.
- No instrument on the “out for good” list is used.
- All files are stored for offline play.

In a headless browser, once before deployment: levels of the music against the pops, no distortion, a change of song, the
sheet on every phone size, offline, and an update from the live version with a saved round. How it sounds and how smooth it
is on an iPhone, only the owner and the players can tell.

## Not now

Music that gets livelier as the pile nears the line (see `ROADMAP.md`), a skip button, favourites, a style per theme, real
recordings.

## Order

One pass: spec, plan, subagents with a review after each task and one at the end, then deployment to the live prototype.
