# Contributing

## Code

- No frameworks, no dependencies, no build step unless a feature truly needs one.
- Soft-body physics (`src/body.js`), rules (`src/core.js`) and the play log (`src/plays.js`) are pure: no DOM, no
  storage. The UI renders, animates and saves. All soft-body code stays in `src/body.js` and `src/merge.js`.
- Everything random is seeded, so a round is reproducible. No `Math.random` in `src/`.
- Every `localStorage` key and cache name starts with `plop-`.
- Match the surrounding style: compact, terse JS.

## Copy

- Sentence case, short and plain.
- No em-dashes in UI copy or docs. Use typographic apostrophes (’) in visible text.
- All visible text lives in `lang/<code>.json`. English and German are written side by side, so a text that only works
  in English is changed in both.

## German

The German text must read as if the game had been written in German. Wooden, literal translations are a defect.

- Write each German text from its situation (where it appears, what the player just did, what it should say), not from
  the English sentence. It may be shorter, longer or put differently, as long as the meaning and the facts are the same.
- Informal "du", short and warm, in the words a German player would use. Buttons are what German apps
  normally say. No anglicisms where a common German word exists, no invented compounds.
- Slime words, the plop and the sounds get their own German wording. Jokes and wordplay are replaced, not translated.
- Texts are never glued together from parts, because word order and endings differ. Counts have a singular and a plural
  form.
- Check: a separate review reads only the German, on real screens and without the English next to it, and rewrites
  anything that sounds translated. Then the owner reads all German texts in one list before release. A test can only
  check keys and placeholders, not whether it sounds right.

## Tests and balance

- `node --test` runs the unit tests.
- Once the bot (`tools/sim.mjs`) exists, rerun it after any change to rules, sizes or drop weights.

## Commits

Conventional Commits: `type: subject`.

- Types: `feat`, `fix`, `docs`, `test`, `ci`, `refactor` (no behaviour change), `chore`.
- Subject: imperative, lowercase, no period, about 72 characters max.
- Body (optional): explain why, not what. Wrap at 72 characters.
- No attribution lines: no `Co-Authored-By` trailers, no "Generated with" lines.
