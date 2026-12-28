// The numbers of the speed readout. Pure: the caller hands in the times, all in ms.

const SETTLE = 1000;  // what does not count after a restart
const SLOW = 20;      // a frame is slow after this long
const WINDOW = 500;

// Counts from scratch. slow, drawing and frames are sums over the frames in which slimes moved: a jar at rest costs
// nothing and would only water them down. physics is the time per frame in the busiest half second.
export const startCount = now => ({from: now + SETTLE, frames: 0, time: 0, slow: 0, drawing: 0, physics: 0});

// Adds the frame at `now`, `gap` after the last one (NaN if there was none). moved: whether slimes moved in it.
export function countFrame(c, {now, gap, moved, stepping, painting}) {
  if (now < c.from) return;
  // Only half seconds without a break count, from the first frame that does.
  if (!(gap > 0) || c.windowAt === undefined) { c.windowAt = now; c.shown = c.stepped = 0; }
  if (now - c.windowAt >= WINDOW) {
    c.physics = Math.max(c.physics, c.stepped / c.shown);
    c.windowAt = now; c.shown = c.stepped = 0;
  }
  c.shown++;
  if (!moved) return;
  c.stepped += stepping;
  if (!(gap > 0)) return;
  c.frames++;
  c.time += gap;
  c.drawing += painting;
  if (gap > SLOW) c.slow++;
}
