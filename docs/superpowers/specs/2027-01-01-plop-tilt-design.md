# Plop: tilting the phone

Status: idea, not approved and not scheduled. Written 2027-01-01. Nothing of it is built.
Everything here is a proposal. A prototype comes first; it decides whether this becomes a real spec.

## Why

A player suggested in one sentence that the motion sensor of the phone could affect the gravity of the game. We take it to
mean tilting: the phone leans, and the slimes slide. Open question: is that fun, or does it annoy in a relaxed game?

## What is possible

- Browsers pass on the motion sensor (`deviceorientation`, `devicemotion`). From general knowledge, not yet tried
  in Plop or on our phones.
- iOS asks the player for permission, and only from a tap (`DeviceOrientationEvent.requestPermission()`). It may ask
  again after a restart of the app. If refused, the game goes on without tilt.
- The sensor needs HTTPS. `tools/serve.py` serves plain HTTP, so a phone can test this only on the live site, or after
  the local server has learned HTTPS.
- It should also work from the home screen icon. To be checked on an iPhone.

## Approaches

1. **Gentle tilt** (proposed): gravity leans with the phone, and slimes slowly slide to one side. Closest to the suggestion.
2. **Shake:** a shake jolts the pile and can set off merges. Fun as a rescue, but it needs a limit, such as once per
   round, or shaking becomes the best strategy.
3. **Only for the eye:** the insides of the slimes slosh, and the pile stays put. No effect on balance, but not what was
   suggested.

## The gentle tilt

- Gravity leans up to 15 degrees to the left or right and keeps its strength. Leaning forwards or backwards does nothing.
- How the phone is held when tilt is switched on counts as straight.
- Small movements of the hand do nothing, and the lean follows smoothly, without jumps.
- The aiming line leans too, so it still shows where the slime will land.
- As a feature: a switch in the menu, off by default, as tilting makes merging easier and not everyone wants it. The
  play log notes it.

## Risks

- **Speed and battery:** a jar at rest costs next to nothing because its slimes sleep. Every change of gravity has to
  wake them. The iPhone 12 mini already dips now and then with many cat ears.
- **Piles that never rest:** the physics is tuned for gravity straight down. Under a steady lean a pile has to come to
  rest too, or the jar trembles for ever.
- **Fairness:** scores with and without tilt are not comparable. Open question: a best score of its own?
- **Turning the screen:** without the rotation lock, a strong tilt turns the page sideways, and Plop pauses then. So
  small tilts have to be enough.

## What it touches

- `src/body.js`: gravity is one constant that pulls straight down. It would need a direction, in the fall as well as in
  whatever assumes that down is down: `landingY`, sleeping, how slimes lie still. To be looked at before a plan.
- `src/draw.js`: the aiming line.
- `src/ui.js`: permission, sensor, switch. Turning the sensor into a lean is pure and gets a file of its own.
- Saving: a round saved with tilt has to go on, also when the permission is missing.

## The prototype

Throwaway, to find out whether it is fun:

- Only at the address with `?tilt`, on the live site because of HTTPS. Everyone else's game stays as it is.
- A “Tilt” button that asks for permission, and a switch for weak, medium and strong.
- Tilt rounds do not count towards the best score and do not touch the saved round.

To try on the iPhone 12 mini:

1. Is it fun, or does the pile slide when you do not want it to?
2. Does aiming still feel right?
3. Does it stay smooth, and does the jar come to rest?

If it is good, this becomes a proper spec for approval. If not, the prototype goes, and the result is noted here.
