// When the physics steps are due. Pure: the caller hands in the time of the frame.

import {STEP} from './body.js';

const MOST = 4;     // steps per frame, enough for 30 frames per second
const SLACK = 0.9;  // how far, in steps, the physics may run ahead of or behind the clock

// Number of steps to run in the frame at nowMs, 0 to 4; the first call gives 0. state starts as {} and keeps the time
// left over. Frames of about the same length get the same number of steps, although timestamps jitter: 60 per second
// always 2, with a single extra or missing step once the slack is used up. Time beyond 4 steps is dropped.
export function stepsDue(state, nowMs) {
  const passed = (nowMs - (state.at ?? nowMs)) / 1000 / STEP, due = passed + (state.left ?? 0);
  let steps = Math.round(passed);
  if (Math.abs(due - steps) > SLACK) steps = Math.round(due);
  steps = Math.min(Math.max(steps, 0), MOST);
  state.at = nowMs;
  state.left = due > MOST ? 0 : due - steps;
  return steps;
}
