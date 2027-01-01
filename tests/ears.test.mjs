import test from 'node:test';
import assert from 'node:assert/strict';
import {createEars, moveEars, withEars, withOldEars} from '../src/ears.js';
import {CATS, catsFrom, isLucky, inherit, herdFrom} from '../src/cats.js';
import {createPainter} from '../src/draw.js';
import {layout} from '../src/scene.js';
import {themeOf} from '../src/themes.js';
import {createGame, drop, tick, levelOf} from '../src/core.js';
import {JAR, RADII, createWorld, addBody, step, outline, contacts, startMerge, removeBody} from '../src/body.js';
import {box, depth, random, run} from './shape.mjs';

const around = p => {
  let sum = 0;
  for (let i = 0, h = p.length - 2; i < p.length; h = i, i += 2) sum += Math.hypot(p[i] - p[h], p[i + 1] - p[h + 1]);
  return sum;
};
// Null is fine too: then the slime is painted without.
function assertSane(got, p) {
  if (!got) return;
  for (const q of [got.outline, ...got.insides]) assert.ok(q.every(Number.isFinite), 'a place that is no number');
  assert.ok(around(got.outline) < 4 * around(p), 'an outline that is far too long');
}
// The ears of all slimes in a world, moved on by `steps`. Returns whether one still moves.
function moveAll(ears, {bodies}, steps = 2) {
  let moving = false;
  for (const b of bodies) {
    if (!ears.has(b.id)) ears.set(b.id, createEars());
    moving = moveEars(ears.get(b.id), b, bodies, steps) || moving;
  }
  return moving;
}
// A round played until it is lost, or for 45 drops, and then left alone until it rests.
function played(seed) {
  const game = createGame(seed, true), next = random(seed), ears = new Map();
  const wait = steps => {
    for (let i = 0; i < steps; i++) {
      tick(game);
      if (i % 2) moveAll(ears, game.world);
      if (i % 10 === 0) for (const b of game.world.bodies) if (ears.has(b.id)) {
        assertSane(withEars(outline(b), b.x, b.y, b.r, ears.get(b.id).ears), outline(b));
      }
    }
  };
  for (let i = 0; i < 45 && !game.over; i++) { drop(game, next() * JAR.w); wait(70); }
  game.over = false;
  wait(1500);
  return {world: game.world, ears};
}

test('in a finished game ears stay clear of other slimes and the glass, and come to rest', () => {
  for (const seed of [1, 2]) {
    const {world, ears} = played(seed);
    let up = 0;
    assert.equal(moveAll(ears, world), false);
    for (const b of world.bodies) {
      const got = withEars(outline(b), b.x, b.y, b.r, ears.get(b.id).ears);
      if (!got) continue;
      up++;
      for (const q of got.insides) for (let i = 0; i < q.length; i += 2) for (let k = 0; k < got.outline.length; k += 2) {
        const far = Math.hypot(q[i] - got.outline[k], q[i + 1] - got.outline[k + 1]);
        assert.ok(far > 0.1175 * b.r, `the inside of an ear of slime ${b.id} lies on the bright rim`);
      }
      const {l, r} = box(got.outline);
      assert.ok(l > -2 && r < JAR.w + 2, `slime ${b.id} reaches into the glass`);
      for (const o of world.bodies) if (o !== b) {
        const deep = depth(got.outline, outline(o));
        // The slimes themselves press into each other a little.
        assert.ok(deep < 2 + depth(outline(b), outline(o)), `an ear of slime ${b.id} is ${deep} deep in slime ${o.id}`);
      }
    }
    assert.ok(up > 2, 'some ears show');
  }
});

test('ears under other slimes get up again once those are gone', () => {
  const {world, ears} = played(3);
  const folds = b => ears.get(b.id).ears.map(e => Math.abs(e.bend));
  const low = world.bodies.find(b => b.asleep && Math.min(...folds(b)) > 0.3);
  assert.ok(low, 'a sleeping slime with both ears folded');
  for (const b of world.bodies.filter(b => b !== low)) removeBody(world, b.id);
  assert.equal(moveAll(ears, world), true);
  run(world, 2, () => moveAll(ears, world, 1));
  assert.ok(Math.max(...folds(low)) < 0.05, `${folds(low)}`);
});

// Where the only ear in an outline stands on the skin p: halfway between the corners of its foot, which are there twice.
// The corners themselves slide far down a steep side without anything to see.
function footOf({outline: q}, p) {
  const corners = [];
  for (let i = 0; i < q.length; i += 2) if (q[i] === q[i + 2] && q[i + 1] === q[i + 3]) corners.push([q[i], q[i + 1]]);
  assert.equal(corners.length, 2);
  const [x, y] = [0, 1].map(k => (corners[0][k] + corners[1][k]) / 2), heights = [];
  for (let i = 0, h = p.length - 2; i < p.length; h = i, i += 2) {
    if (p[h] <= x && p[i] > x) heights.push(p[h + 1] + (x - p[h]) / (p[i] - p[h]) * (p[i + 1] - p[h + 1]));
  }
  return [x, heights.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a)];
}

test('all through a merge or a plop no outline tears and no ear leaps', () => {
  for (const level of [0, 3, 6, 9]) for (const [x, y] of [[2, 0], [1, 1.75], [0.3, 1.97]]) {
    if (x * RADII[level] > 150) continue;  // two of the biggest do not fit side by side
    const world = createWorld(), ears = new Map(), r = RADII[level];
    const pair = [0, 1].map(k => addBody(world, level, (r > 80 ? 90 : 100) + k * x * r, JAR.h - r - k * y * r, 0));
    moveAll(ears, world);
    for (let i = 0; i < 900 && !contacts(world).length; i++) { step(world); moveAll(ears, world, 1); }
    const old = pair.map(b => ears.get(b.id).ears), last = new Map();
    const look = (ear, got, p) => {
      if (!got) return last.delete(ear);
      const at = footOf(got, p), before = last.get(ear);
      if (before) assert.ok(Math.hypot(at[0] - before[0], at[1] - before[1]) < Math.max(15, 0.2 * r), `${level}: ${before} to ${at}`);
      last.set(ear, at);
    };
    pair.forEach((b, i) => old[i].forEach(ear => look(ear, withEars(outline(b), b.x, b.y, b.r, [ear]), outline(b))));
    assert.ok(last.size > 1, 'ears show before the merge');
    assert.ok(startMerge(world, pair[0].id, pair[1].id, level === 9 ? null : level + 1));
    // Two steps are a picture.
    for (let b; (b = world.bodies.find(b => b.merge)); step(world), step(world)) {
      const p = outline(b), alone = (ear, i) => withOldEars(p, b.merge, r, i ? [null, [ear]] : [[ear], null]);
      assertSane(withOldEars(p, b.merge, r, old), p);
      if (b.merge.t < 0.1) assert.ok(withOldEars(p, b.merge, r, old), 'the old ears go slowly');
      old.forEach((_, i) => old[i].forEach(ear => look(ear, alone(ear, i), p)));
    }
    assert.equal(last.size, 0);
  }
});

test('a slime that merges again right after a merge keeps a sound outline', () => {
  const world = createWorld(), ears = new Map(), r = RADII[3];
  const [a, b] = [100, 100 + 2 * r].map(x => addBody(world, 3, x, JAR.h - r, 0));
  moveAll(ears, world);
  assert.ok(startMerge(world, a.id, b.id, 4));
  ears.set(a.id, createEars());  // as the painter does
  let joined;
  while ((joined = world.bodies[0]).merge) { moveAll(ears, world, 1); step(world); }
  joined.vy += 600;  // a jolt that lifts both ears a little, before both have looked for their place
  moveAll(ears, world);
  const next = addBody(world, 4, joined.x + 2 * RADII[4], joined.y, 0);
  moveAll(ears, world, 0);
  const old = [joined, next].map(o => ears.get(o.id).ears);
  assert.ok(old[0].every(e => Math.abs(e.bend) < 1), 'both ears have moved');
  assert.ok(startMerge(world, joined.id, next.id, 5));
  for (let m; (m = world.bodies[0]).merge; step(world)) {
    assertSane(withOldEars(outline(m), m.merge, RADII[4], old), outline(m));
  }
});

test('ears follow the choice at once, also in a jar at rest, and those of a new slime come after its merge', () => {
  // Counts the insides of ears: only they have this colour.
  let shown = 0;
  const theme = themeOf('jelly'), g = new Proxy({}, {get: (o, name) => o[name] ?? (() => {
    if (name === 'fill' && o.fillStyle === theme.fur.inner) shown++;
    return {addColorStop() {}};
  })});
  const painter = createPainter({getContext: () => g}), world = createWorld();
  painter.setTheme(theme);
  painter.fit(375, 548, 2, layout(375, 548, {top: 0, bottom: 0}));
  const paint = (steps, cats, cat) => {
    shown = 0;
    const moving = painter.paint({world, cats, hand: {level: 0, x: 40, cat}, droplets: [], floats: [],
      danger: {share: 0, ids: []}, time: 0}, steps);
    return {shown, moving};
  };
  const [a, b] = [100, 156].map(x => addBody(world, 3, x, JAR.h - RADII[3], 0)), all = () => true;
  run(world, 3);
  for (let i = 0; i < 300; i++) paint(2);
  assert.deepEqual(paint(0), {shown: 0, moving: false});
  assert.deepEqual(paint(0, all), {shown: 4, moving: false});
  assert.equal(paint(0, id => id === a.id, true).shown, 4);  // two of them hang
  assert.ok(startMerge(world, a.id, b.id, 4));
  painter.join(a.id, b.id);
  assert.equal(paint(1, all).shown, 2);  // the other one had none
  while (world.bodies[0].merge) { step(world); paint(1, all); }
  assert.equal(shown, 0);
  for (let i = 0; i < 120; i++) { step(world); paint(1, all); }
  assert.equal(shown, 2);
  assert.equal(paint(0).shown, 0);
  // A cat whose new slime is none: its ears lie down, they do not vanish at once.
  const c = addBody(world, 4, world.bodies[0].x + 80, JAR.h - RADII[4], 0), first = id => id === a.id;
  for (let i = 0; i < 300; i++) { step(world); paint(1, first); }
  assert.equal(shown, 2);
  assert.ok(startMerge(world, a.id, c.id, 5));
  painter.join(a.id, c.id);
  assert.ok(paint(1, () => false).shown > 0);
  while (world.bodies[0].merge) { step(world); paint(1, () => false); }
  assert.equal(paint(1, () => false).shown, 0);
});

test('a dropped cat passes its ears on at its first merge, later the new slime takes after either of the two', () => {
  let heirs = 0;
  for (let gone = 2; gone <= 401; gone++) {
    // Level 8 is far above what drops.
    const both = new Set([1, gone]), none = new Set(), one = new Set([gone % 2 ? 1 : gone]), fresh = new Set([gone]);
    for (const herd of [both, none, one]) inherit(herd, 7, {id: 1, gone, level: 8});
    inherit(fresh, 7, {id: 1, gone, level: levelOf(7, gone - 1) + 1});
    assert.deepEqual([[...both], none.size, one.has(gone), [...fresh]], [[1], 0, false, [1]]);
    heirs += one.size;
  }
  assert.ok(heirs > 160 && heirs < 240, `${heirs}`);
});

test('the ears go with the style until the player chooses', () => {
  for (const stored of [null, 'many', '']) {
    assert.equal(catsFrom(stored, 'cat'), 'some');
    assert.equal(catsFrom(stored, 'goo'), 'none');
  }
  for (const choice of CATS) for (const style of ['cat', 'goo']) assert.equal(catsFrom(choice, style), choice);
});

test('about one slime in twelve is an occasional cat, and stays one in a saved round', () => {
  const bodies = Array.from({length: 600}, (_, i) => ({id: i + 1}));
  const cats = bodies.map(b => b.id).filter(id => isLucky(Date.UTC(2026, 11, 31), id));
  assert.ok(cats.length > 30 && cats.length < 70, `${cats.length}`);
  assert.deepEqual([...herdFrom(JSON.parse(JSON.stringify(cats)), bodies)], cats);
  assert.deepEqual([...herdFrom([2, 9, '1', null, {}], bodies.slice(0, 3))], [2]);
  for (const broken of [undefined, null, 7, 'cats', {length: 2}]) assert.equal(herdFrom(broken, bodies).size, 0);
});
