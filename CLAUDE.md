# Plop: agent notes

Plop is an ad-free slime drop-and-merge game for phones: vanilla HTML, CSS and ES modules, no build step, no
dependencies, to be installable as a PWA and deployed to GitHub Pages. Sibling of Kiln, Override and Splice. It is in
development: most of what the spec describes does not exist yet.

This file holds development facts only: commands, files, conventions, rules. Game design and
architecture go in dedicated files under `docs/`. Keep this file in step: a task that adds a command, a file, a storage
key or a rule updates it in the same change.

Read before changing behaviour:
- `docs/superpowers/specs/2026-12-25-plop-design.md`: the game, soft bodies, look, sound, saving, languages, and the
  planned file layout. Where other notes and the spec disagree, the spec wins.
- `docs/superpowers/specs/2026-12-29-plop-styles-themes-design.md`: styles, themes, screen and menu.
- `docs/superpowers/specs/2026-12-30-plop-sounds-design.md`: the sounds. It replaces “Sound” in the first spec.
- `docs/superpowers/specs/2026-12-30-plop-music-design.md`: the music and the sound sheet.
- `docs/music.md`: how the music is made, how to add to it, and what the owner does not want to hear again.
- `docs/superpowers/plans/`: implementation plans.
- `CONTRIBUTING.md`: code, copy and commit conventions. Follow them.

## Commands

- Run: `python3 tools/serve.py [port]` (port 8082, listens on the home network, sends `Cache-Control: no-store` so
  phones, Safari included, always load fresh files). It serves only an allow-list: `index.html`, `style.css`,
  `manifest.webmanifest`, `sw.js`, `src/`, `lang/`, `icons/`, `fonts/`, `art/`, `sounds/` and `tools/*.html`; dot paths,
  Markdown and everything else get 404. Add a new site file or folder to the list in `tools/serve.py`. Avoid ports 8000,
  8080 and 8081, which the siblings use.
- Play log report: `node tools/plays.mjs <file> [file ...]`, over logs downloaded from the menu.
- Test: `tools/capped.sh node --test` (not `node --test tests/`). Takes about 11 s and has to stay under 15: one or two seeds per test,
  and only tests of what a player would notice, none that pin tuning numbers.
- **On the owner's computer, start every test, benchmark, script and headless browser through `tools/capped.sh`**, which allows 2 GB.
  A failing test once took 12 GB, and the system killed the owner's editor with it. In a test, never hand
  audio samples, worlds or other big data to `assert.equal` or `deepEqual`: when they fail, they print all of it. Use
  `assert.ok(a === b)`, or compare a length or a sum. Before breaking code on purpose to see a test fail, check that.
- Deploy: `.github/workflows/pages.yml` tests and publishes to <https://thomaslazar.github.io/plop/> on a push to
  `master`, and only there: every push replaces the live game. To publish another branch, add it there and allow it in
  the `github-pages` environment. There are no version numbers: the workflow writes the
  date and time of the deployment (German time) into `BUILD` in `src/ui.js`, which the menu and the play log show.
- Physics speed: `node tools/bench.mjs` prints ms per step for a jar of 40 slimes, settled and busy, sticky
  and not. Limit: 0.8 while busy, currently about 0.67. A settled jar costs next to nothing, because `step` skips it once every slime sleeps.
- Screenshot: `node tools/shot.mjs http://localhost:8082/ ~/plop-shots/a.png --size 375x548 --dpr 2` with the dev server
  running; prints console errors. `--eval JS` and `--run file.mjs` (touches, several pictures) are described at the top
  of the file. In the page, `import('/src/ui.js')` gives the live `game`, with `game.world`. Headless Chromium
  draws without a graphics chip, so its frame rates say little about a phone.

## Files

- `src/body.js`: soft-body physics: slimes in the jar, contact between them, where a new slime starts (`spawnY`) and
  first touches something (`landingY`). Pure, next to no allocation per step. Tuning numbers are the constants at the
  top of each file. `outline(body)` returns the live points, not a copy.
  - The slow swing between wide and tall is not a spring of the skin: `swing` stretches the rest shape at every hit
    (`wide`, `lean`) and lets it swing back. A slime sleeps only once that has died down.
  - `DENT` limits how far two slimes press into each other. It is what keeps slimes from squeezing through the pile;
    making the skins stiffer does not.
  - Moulding: the rest shape of a slime that lies still against others creeps towards the shape it is pressed into
    (`mould`, `long`), so nothing pushes it back to round while they are there. Touching slimes also draw closer for a
    while (`hug`). All of it stops with `ease`, which falls as soon as a slime moves, so moulding does not become
    travelling. Longer or deeper moulding keeps full jars awake.
  - `SINK` is the `DENT` of slimes that lie still. The further the two are apart, the longer a pile rocks before it
    rests.
  - A last contact pass covers only slimes that lie still. Sleeping ones do not give way in it.
  - Slimes lie flat, hardly bounce and cling (`cling`): touching slimes stay joined (`bond`), and it takes force to part
    them, but whatever hangs sinks. A bond must not draw at slimes that nearly touch, and it tires, or a finished pile
    would tremble for ever. A slime that moves is held off its neighbours as if it were round (`ease`), or it would slip
    through the pile. `threads(world)` lists the joined pairs for drawing.
  - `createWorld(sticky)` and `setSticky(world, on)`, at any time: a world that is not sticky has no bonds, no threads
    and no goo. Its ties last only while two slimes touch, because moulding needs them.
  - `saveWorld(world)` gives plain data, `loadWorld(data)` a world that goes on bit for bit, or throws. New numbers,
    booleans and typed arrays of a slime (`addBody`) or a merge are saved by themselves; anything else needs a line there.
- `src/core.js`: the rules: which slime comes (`levelOf`), `drop`, `tick` (one step with its merges, points and lose
  clocks), `danger`, `saveGame`, `loadGame` (null for a broken save). Raise `SAVE` when old saves would not go on as they
  were, also after changing sizes or physics: the round is lost then, the best score stays.
- `src/merge.js`: merging and the big plop. Other files import `startMerge` from `body.js`; the two import each other.
  - Nothing merges by itself: the caller goes through `contacts(world)`, compares levels and calls `startMerge` (`level`
    null for the plop). Ids later in the same list may be gone by then.
  - `contacts` also lists slimes up to `MET` apart that no longer draw nearer: a hit may push two apart within its step,
    and two alike would bounce off each other.
  - The joined slime keeps the first id and replaces both at once. While `body.merge` is set, its outline has more points
    than usual and `body.merge` has the two old centres for the faces.
- `src/loop.js`: how many physics steps a frame runs (`stepsDue`). `src/aim.js`: touches to aiming and drops (`aim`).
  `src/speed.js`: what the speed readout counts. All pure.
- `src/draw.js`: the picture (`createPainter`) on `#jar`, which is see-through: line, slimes, threads, droplets,
  floating points, the hanging slime. The game calls `join` whenever a merge starts, before the next `paint`. `show`
  paints one slime on a canvas of its own (next slime, themes, row of sizes).
  - Light, bubbles and highlight come from the live outline (`ellipse`, `reach`), and the inside swings behind it (`sway`).
  - Keep it cheap: no shadows or filters, and at most one clip per canvas and picture (the halos, the changing boxes of
    the scene); gradients are made once per size for a circle of radius 1 and stretched. Only slimes that merge or
    change colour, and the goo at them, make their own. About 6 fills and 3 strokes per slime, and one of each per pair
    with goo, about two pairs per slime in a full jar.
  - Goo (`web`) is painted behind all slimes and follows their skins (`notch`), so it can hide none and does not shine
    through them. No goo where a third slime is in the way (`taken`). Between two colours lies the hue between them, not
    their mix, which would be mud.
    Nothing in it may switch at a certain gap: flat neighbours hover there (`touch` fades instead). Edges that still
    leap to another place glide there (`glide`), and a jar is painted until they have arrived.
  - `paint` returns whether something inside still moves. A jar at rest is not painted again: set `stale` in `src/ui.js`
    after a change that no physics step makes.
  - `setTheme` before the first picture and at any time later. What is cached per level is found by the identity of the
    entries of `tones`, which are new with every theme: slimes on the way from one colour to another start from there.
  - The light of the glow themes is one more fill per slime (`shineAll`), under one clip per frame.
- `src/ears.js`: cat ears, pure and only for the eye: pieces of the outline that `src/draw.js` paints. `paint` gets `cats`,
  which tells from an id whether that slime has ears; `hand.cat` and the last argument of `show` do the same.
  - `moveEars` folds each ear as far as it needs (`foldOf`) and skips slimes at rest among slimes at rest. New ears are
    in their place at once. Only one ear of a slime looks for its place per picture, to save time: a full jar of ears
    costs about 0.9 ms more per picture on the owner’s computer; keep it below 1.
  - The inside of an ear keeps `RIM` from its skin, so that it does not lie on the bright rim. Change it with the rim in `goo`.
  - `withEars` puts them into an outline, `withOldEars` those of two merging slimes, which lie down in the first third of
    the merge. The new ones wait flat until it is over. Highlight, bubbles, goo and halo use the bare outline.
  - While any slime has ears, big slimes are painted first and small ones last.
- `src/cats.js`: which slimes are cats, pure: the choice (`catsFrom`), the occasional cats (`isLucky`, by seed and id),
  who has ears after a merge (`inherit`) and those of a saved round (`herdFrom`). `src/ui.js` keeps the `herd` of the round whatever the choice is, and passes
  ears on where it calls `join`. The hanging slime will get the id `world.nextId`, the next one that plus 1: nothing but
  `addBody` may take ids.
- `src/themes.js`: the four themes as data (`THEMES`, fields at the top of the file), `themeOf(id)`. Pure. No colour of
  a theme anywhere else, except the two page colours and `ink`, which are also in `style.css`: a small script in
  `index.html` sets `data-theme` before the first picture. `setTheme` in `src/ui.js` sets `ui` as CSS variables
  (`--main`, `--ink` ...).
- `src/scene.js`: the scenery on `#scene`, the opaque canvas behind `#jar`: `layout` (pure: where the jar, the header and
  the row of sizes go; `head` starts below `top`, what the phone covers), `createScene`, and drawing helpers for styles.
  - It is painted whole after a new page size, theme, style or known slime size, otherwise only the boxes of `parts` of
    the style whose key has changed. Whatever moves has to stay inside its box, or it leaves traces.
  - `spots` says where the header has the menu button, the scores and the next slime, `slots` where the sizes lie. The
    places of the header are also in `style.css`: change both.
- `src/styles/`: one file per style, `{id, font, paint, parts, crown, icon}`, described above `createScene`. A style also
  paints what lies behind the header; the button there is see-through. `index.js` has `STYLES`, in the order of the
  menu, and `styleOf(id)`. A new style goes into that list and `SHELL`; its name is in `lang/`, and what it changes in
  header and sheets (`--font`, `--card`, `--thick` ...) under `[data-style=id]` in `style.css`. The script in
  `index.html` sets that too before the first picture.
  - The menu button keeps its touch area in every style, and its picture stays inside: lower down it would lie over a
    slime at the left wall. What follows the hanging slime takes its box from `trail`: down to the rim, and the lower it
    starts, the cheaper.
  - `sweets.js`: the sweet shop. The awning begins under the strip at the top edge, so score and next slime hang lower.
    The shelves come only on pages with room for them.
  - `clouds.js`: up in the clouds. The sky begins in the colour of the strip at the top edge. The balloon shrinks where
    there is little room under the header. Its sheets have puffs all round, so `.crown` is bigger than the sheet there.
  - `goo.js`: goo all over. The string hangs from the goo in the middle, behind all other goo. “Menu” under the button
    is its `aria-label`, shown by `style.css`, and the next slime moves aside so that both drops are alike.
  - `cat.js`: the jar cat. Its mouth stays above `HANG`, the room for the biggest slime that drops,
    but not above its cat ears, which may cover the mouth.
  - `diary.js`: the sticker diary. Its page has the one colour of the strip at the top edge. The digits of Patrick Hand
    differ in width, so with a `font` each digit of the score is an element of its own.
  - `window.js`: the cosy window (`cosy`, as `window` is taken). The hills and the house come only on pages with room for
    them. Plant and mug stand under the round corners of the jar and end above the row of sizes. “Menu” as in the goo.
- `src/sound.js`: the pops and the one audio context; it knows nothing of the round. `EVENTS` holds the recipe of each
  event, pure: change how it sounds there. `sound(event, value)` plays it: `land` takes `force(speed)`, `merge` the size 2 to 10, one
  more than `level`. `warner()` says when `warn` is due. The random choices have a seed of their own.
  - `unlock(event)` belongs in every gesture, `setHidden` in every change of visibility: iOS leaves contexts stopped or
    silent, or running with a clock that stands still (`watch`), and only a gesture can build a new one. Everything is silent, and nothing throws, without Web Audio or clips.
  - `quiet()` ends all that sounds or is still to come, as do switching off and hiding; a sound right after it is heard.
  - The output is a gain (the volume) and a limiter, whose `knee` has to stay 0, or loud moments clip. Loudness is
    given in dB for the loudest 50 ms above 350 Hz of a clip, about what the speaker of a phone gives.
  - The music joins behind that limiter (`share`, `check`), so neither pushes the other down. The last stage for both
    (`ROUND`) changes nothing up to 0.9 and bends the rest to stay below 1. The context sleeps only if neither wants it.
- `sounds/pops.wav`: nine pops one after the other, mono, 16 bit, 44100 Hz. Their lengths are `CLIPS` in `src/sound.js`:
  change both. What comes from others is listed in `CREDITS.md`.
- `src/music/`: the songs and their instruments, described in `docs/music.md`. They know nothing of the game.
  - `compose(style, n)` is pure and always gives the same song. The owner picked the songs by ear: another order of the
    random draws in `compose.js` or `melody.js`, or a changed list, changes them.
  - `notes.js` is also the worker that computes the notes, so its address is relative to `import.meta.url`. `notesOf` has
    to know every note that `events` can give; one that is missing stays silent.
  - `player.js` plays them: `setMusic`, `setStyle`, `onSong`, `hush`, `playing`. All care for iOS stays in `sound.js`,
    which calls its `start` and `stop`. `LEVEL` is the loudness of all music: at the default volumes (music 50, pops 70)
    every merge has to stay 6 dB above the loudest chorus.
  - Whatever prepares a song gives way (`rest`) after a few ms of work, or the game drops frames.
  - No file there may contain the names of the two buzzing wave forms; a test looks for them.
- `src/soundtrack.js`: pure: the settings of the sounds as read from storage, with their defaults, the next song of each
  style, and when the music is `muffled`. `src/ui.js` passes that on to `hush` after every step, so nothing changes while
  the jar stands still; `begin` sets it for a new or restored round.
- `src/plays.js`: the opt-in play log, pure; `src/ui.js` stores it under `plop-plays` when the page
  is hidden, a round starts or ends and the menu changes it, not after every drop, and only while it is on.
  A round notes `sticky`, `theme`, `style` and `cats`, `'mixed'` once switched (`logSwitch`); older ones lack some.
  The round with `end` null is the one going on (matched by `seed` after a reload). At most 1 MB, and `keep` in
  `src/ui.js` removes it from storage if the round or the best score cannot be saved otherwise, and then an old
  `plop-run`.
- `index.html`, `style.css`, `src/ui.js`: the page: header, jar, input, storage and the sheets, which are `<dialog>`s. The
  jar stands still while one is open or the phone is held sideways (`resting`).
  - A sheet is a see-through `<dialog>` with a `.crown` canvas (the ornament of the style, `crown` in `src/styles/`) and
    a `form`, the card. The ornament is drawn again whenever the card changes its size (`dresser`). `open` closes all
    others; `cover` lays `#looks`, `#audio`, `#more` and `#wipe` over the sheet they came from, which stays open but
    unseen, so closing goes back to it. Switches and themes are real inputs, unseen over canvases with slimes.
  - Sounds: `advance` and `release` pass on what happens, and a filled jar is silent. `warner` gets the time of the round
    and only slimes that are above the line right now (`down` 0). `cover` calls `quiet` for every sheet but `#end`.
  - `#looks` is the sheet “Style”: `styles` (the scenery), `themes` (the colours) and `cats` (the cat ears). Until the
    player chooses ears they go with the style, so `setStyle` ends in `setCats`.
  - `#audio` is the sheet “Sound”: `music`, `musicVolume` and `tunes` (the styles) are the music, `sound` and `volume` the
    pops. The chosen style shows the number of its song while the music is on.
  - A slider lies in `.slide`, which paints the groove up to `--at`; its thumb is 44 px wide and shows 28. It is outside
    the label of its switch, or a tap on it could flip that. Every sheet has to fit 375 x 548, where a card may be 468
    px high: measure after adding to one.
  - Focus rings show only while `data-keys` is on the root: a key sets it, a touch removes it. iOS Safari counts the focus
    that `showModal` sets as `:focus-visible`, also after a touch.
  - Storage: `plop-run` (the round, `record`, whether it has beaten the best score, `biggest`, the level of its biggest
    slime, and `cats`, the ids of its occasional cats; written after each drop, when the page is hidden, and at the end,
    or a reload would undo a loss), `plop-best`, `plop-sticky` (`on`, `off`), `plop-sound` (`on`, `off`), `plop-volume`
    (0 to 100, 70 for nonsense), `plop-music` (`on`, `off`; written at the first start, `off` if `plop-sound` is),
    `plop-music-volume` (0 to 100, 50 for nonsense), `plop-music-style` (`toybox`, `candy`, `tea`), `plop-songs` (JSON:
    the next number of each style, 1 to 1000, written when a song starts), `plop-theme` (a key of `THEMES`),
    `plop-lang` (`en`, `de`; only once the player has chosen, otherwise the language of the phone counts),
    `plop-style` (the `id` of a style), `plop-cats` (`none`, `some`, `all`; only once the player has chosen),
    `plop-sizes` (how many sizes have been made, 5 to 10), `plop-plays` (see `src/plays.js`). There may be a second tab:
    read `plop-best`, `plop-sizes` and `plop-songs` again before writing them.
  - `?dev` in the address shows “Fill jar” and the speed readout, in English only. A filled jar does not merge, score or
    save; a reload brings the round back. The readout counts from the start of the round or the last switch of
    stickiness and only while slimes move; “physics max” is the busiest half second.
- `fonts/`: Baloo 2 (Latin, weights 600 to 800) and Patrick Hand (one weight), with their licences (OFL). Text on a
  canvas is painted again once they have loaded.
- `src/lang.js`, `lang/en.json`, `lang/de.json`: the texts: `t(key, values)`, and `data-t` and `data-label` in `index.html`.
  Both languages are loaded at the start. `setLang` in `src/ui.js` switches at once: a text set from code has to be set
  again there. German is often longer: measure the sheets in both. The link preview and the manifest are English only.
- `manifest.webmanifest`, `icons/`: home screen icons, and `og.png` (1200 x 630), the link preview card. The
  pictures are rendered from `tools/icon.html` (parameters at its top), which uses the painter, the scenery and `ear` of the
  game, with the dev server running:
  `node tools/shot.mjs "http://localhost:8082/tools/icon.html?card=1" icons/og.png --size 1200x630 --dpr 1`.
- `#topbar` in `index.html` keeps iOS 26 from blurring the top edge (as in Redact). Whatever covers that edge needs an
  opaque, full-width fixed element there: nothing see-through, no gradient. Never use the status bar style
  `black-translucent`.
- `sw.js`: offline play. Its `install` keeps one whole version, nothing else writes to the cache. The deployment
  replaces `plop-dev`, `'src/` and `'style.css'` in it, so keep these spellings. Files in `src/`, `lang/`, `sounds/`,
  `index.html`, `style.css` or the manifest that are missing in `SHELL` fail `tests/offline.test.mjs`.
- `tests/`: `loop`, `aim`, `speed`, `draw` (the shape helpers, where goo may be, and changing the theme), `ears` (clear
  of other slimes, at rest with the pile, no leaps in a merge, who is a cat), `themes` (contrast), `layout` (the
  screen on every phone), `styles` (every style in every theme on every phone), `body` (one slime), `pile`, `merge`,
  `plop`, `plays`, `rapid` (fast drops, overfull jar), `squeeze` (narrow gaps, slimes passing through a pile), `sleep`
  (finished games come to rest), `sticky` (joined slimes, and the switch), `core` (points and lose clocks), `sound`
  (pops and the player of the music, with a stand-in for Web Audio), `music` (songs and their notes), `soundtrack`
  (settings, next songs, when the music is muffled), `save`, `lang` (no text missing, which language). `shape.mjs` holds the shared helpers. Keep slow tests
  spread over the files, which run in parallel.
- `docs/`: `superpowers/` holds the specs and plans; `art/slime-mockup.html` is the reference for the
  slimes, `art/ui-mockup.html` for the styles, menu and end of a round, `art/sounds.html` for the sounds and
  `art/music/index.html` for the music, with its own copy of the modules (run `python3 -m http.server 8090` in the root of
  the repository, then open `/docs/art/sounds.html` or `/docs/art/music/index.html`).
- `tools/serve.py`: dev server. `tools/bench.mjs`: physics speed. `tools/shot.mjs`: screenshots.
  `tools/plays.mjs`: play log report. `tools/capped.sh`: the memory limit.
- `README.md`, `ROADMAP.md`, `CONTRIBUTING.md`, `CREDITS.md`, `LICENSE.md` (PolyForm Noncommercial 1.0.0).
- `.github/pull_request_template.md`: change checklist.
- The planned code layout is in the spec under "Files".

## Working rules

- Every `localStorage` key and cache name starts with `plop-`; the origin is shared with the siblings, and `sw.js` may
  only delete `plop-` caches.
- Everything random is seeded. No `Math.random` in `src/`.
- Conventional Commits. Ask before committing unless the owner has said otherwise for the
  current work. Work happens on one branch per plan, merged into `master` locally; no pull
  requests. The process:
  - A brainstorm that leads to a spec, plan and implementation runs on its own branch.
  - The owner tests that branch, and it is iterated on (fixes and additions on the same branch)
    until the owner is content.
  - **Merge into `master` only on the owner's go-ahead.**
  - **Never push to origin without the owner's go-ahead for that push.**
- **No attribution of any kind.** Never add `Co-Authored-By:` trailers or "Generated with"
  lines (Claude, Claude Code or any other tool) to commits, PR bodies, issues or docs.
- No em-dashes in UI copy or docs. Use typographic apostrophes (’) in visible text.
- Visible text only in `lang/`. German follows the rules in `CONTRIBUTING.md`.
- Rerun the tests after changes, and the bot (once it exists) after rule or balance changes.
- Design decisions go in a spec under `docs/superpowers/specs/`.
- New site files go into the deploy workflow's copy step and, if needed offline, into `SHELL` in `sw.js`.
