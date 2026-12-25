// Aiming with a finger. Pure: takes plain objects instead of browser events.

import {startX} from './body.js';

// state is {level, x}: the size of the hanging slime and where it hangs; aim keeps the finger and the line in it.
// An event is {type: 'down' | 'move' | 'up' | 'cancel', id, x, y} in jar units, id naming the finger. Returns the x of
// the slime, whether the line shows, and whether the slime drops now.
export function aim(state, {type, id, x, y}) {
  const free = state.finger === undefined;
  let drop = false;
  if (type === 'down' ? free : id === state.finger) {
    state.finger = id;
    if (type !== 'cancel') {  // which may come without a proper place
      state.x = x;
      state.line = y > 0;     // above the rim is the place to change one's mind
    }
    if (type === 'up' || type === 'cancel') {
      drop = type === 'up' && state.line;
      state.line = false;
      state.finger = undefined;
    }
  }
  return {x: startX(state.level, state.x), line: !!state.line, drop};
}
