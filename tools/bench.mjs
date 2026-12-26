// Physics speed: milliseconds per step for a full jar, settled and busy. Run: node tools/bench.mjs [feel]
import {JAR, STEP, createWorld, addBody, removeBody, step, spawnY, contacts} from '../src/body.js';

const COUNT = 40, feel = process.argv[2];  // see FEELS in src/body.js
// A fixed, evenly mixed row of sizes (levels 0 to 5) and places instead of random ones.
const drop = (world, i) => {
  const level = i * 7 % 6, x = i * 0.618 % 1 * JAR.w;
  addBody(world, level, x, spawnY(world, level, x), 600);
};
function fill() {
  const world = createWorld(feel);
  for (let i = 0; i < COUNT; i++) { drop(world, i); for (let k = 0; k < 12; k++) step(world); }
  return world;
}
function measure(name, world, before) {
  const times = [];
  for (let i = 0; i < 2400; i++) {
    before(i);
    const start = performance.now();
    step(world);
    contacts(world);
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const mean = times.reduce((a, b) => a + b) / times.length;
  console.log(`${name}: ${mean.toFixed(3)} ms per step on average, 99% under `
    + `${times[Math.floor(times.length * 0.99)].toFixed(3)} ms, ${world.bodies.length} slimes`);
}

const settled = fill();
for (let i = 0; i < 5 / STEP; i++) step(settled);
measure('settled', settled, () => {});
// Every 12 steps the lowest slime goes and a new one drops in, so the whole pile keeps moving.
const busy = fill();
measure('busy', busy, i => {
  if (i % 12) return;
  removeBody(busy, busy.bodies.reduce((a, b) => b.y > a.y ? b : a).id);
  drop(busy, COUNT + i / 12);
});
