// Cat ears, only for the eye: the physics does not know them. They are part of the outline that is painted, so the
// light, the skin and the bright rim go round them. Each one lies down just as far as it has to, to be out of the way
// of other slimes and the glass. Pure.
import {JAR, STEP} from './body.js';
import {holds, reach} from './draw.js';

const APART = 0.56;              // of the middle of the foot from the middle of the slime, share of half its width
const LEAN = 0.3;                // how far it leans out, radians
const LONG = 0.46, WIDE = 0.37;  // length from the skin, and half the width of the foot, share of the radius
const FOLD = 0.1;                // the folds it tries are this far apart, from 0, up, to 1, all the way down
const TILT = 1.6;                // halfway down it leans a quarter of this further, radians; all the way down it is gone
const ROOM = 1.12;               // it gets up only where an ear this much longer has room, or it would never decide
const STIFF = 260, DAMP = 30;    // the spring: firm, it hardly swings past its place
const PULL = 0.0016;             // how much a jolt moves it
const DOWN = 1 / 3;              // share of a merge in which the ears of the two old slimes lie down
const DROWNED = 0.35;            // an old ear is gone once the skin is this far from where it stood, share of the radius
const SHIFT = 0.02, SHIFTS = 30;  // how far such an ear moves at a time, share of the radius, and how often at most
const STEEP = 1.8;               // a side of its foot this far up or down, in halves of its width, is on the other slime
// The ear of the jar cat (ear in src/styles/cat.js): height, and half the width there as a share of that of the foot.
const SHAPE = [[0, 1], [.18, .94], [.351, .86], [.5, .775], [.627, .69], [.74, .59], [.826, .49], [.9, .38], [.951, .26],
  [.985, .13], [1, 0]];
// The places of an ear that need room, first those that are most often in the way.
const PROBES = [[1, 0], [.8, -.42], [.8, .42], [.5, -.62], [.5, .62], [.2, -.9], [.2, .9]];
const LOW = 0.13;                // where the inside starts, share of the length
const RIM = 0.135;               // from the skin to the inside, share of the radius: just past the bright rim (goo in draw.js)

// `bend` is how far an ear is folded, -1 to 1, to the left or the right, and `goal` how far it should be. New ears are
// in their place at once.
// `turn` is the side that has just looked for its place, `near` how many slimes were around when all came to rest.
export const createEars = () => ({ears: [-1, 1].map(side => ({side, bend: 0, speed: 0, goal: 0})), vx: 0, vy: 0,
  fresh: true, moving: false, turn: 1, near: -1});

// Where the ear stands on the skin, and half the width of its foot.
function foot(p, x, y, r, side) {
  const half = Math.min(reach(p, x, y, side, 0, 3 * r), 1.25 * r), fx = x + side * APART * half;
  return {x: fx, y: y - reach(p, fx, y, 0, -1, 3 * r), wide: WIDE * Math.min(r, half)};
}

// Puts points given as height and half width, shares of the ear, where they are. The ear is firm: it lies down as it is.
// `skin` gives the height of the head at x.
function placer({x, y, wide}, side, bend, long, skin) {
  const up = 1 - Math.min(1, Math.abs(bend)), turn = side * LEAN * Math.min(1, 3 * up) + TILT * bend * up;
  const l = long * up, c = Math.cos(turn), s = Math.sin(turn);
  return (h, half) => {
    // The foot stays on the skin; what is above it leans.
    const q = Math.min(1, 3 * h), k = half * wide, dx = k * (1 - q + q * c), dy = k * q * s;
    // The further it lies down, the more its foot follows the curve of the head.
    const sunk = up < 1 && skin ? (1 - up) * (skin(x + dx) - y - dy) : 0;
    return [x + s * l * h + dx, y - c * l * h + dy + sunk];
  };
}

// How far a slime reaches at most. The two halves of a merge reach further than the new slime will.
const span = b => (b.merge ? 2.1 : 1.35) * b.r;

function free(at, side, bend, long, near) {
  const put = placer(at, side, bend, long);
  for (const [h, half] of PROBES) {
    const [x, y] = put(h, half);
    if (y > 0 && (x < 0.5 || x > JAR.w - 0.5)) return false;
    for (const b of near) if ((x - b.x) ** 2 + (y - b.y) ** 2 < span(b) ** 2 && holds(b.p, x, y)) return false;
  }
  return true;
}

// How far an ear has to fold: the least that is free, on the side it already lies on if both are.
function foldOf(at, {side, goal}, long, near) {
  const way = Math.sign(goal) || side;
  for (let k = 0; k * FOLD < 1; k++) for (const w of [way, -way]) {
    const bend = w * k * FOLD;
    if (!free(at, side, bend, long, near)) continue;
    const stay = Math.abs(bend) < Math.abs(goal) && !free(at, side, bend, ROOM * long, near)
      && (Math.abs(goal) === 1 || free(at, side, goal, long, near));
    return stay ? goal : bend;
  }
  return way;
}

// Moves the ears of a slime on by some physics steps and returns whether one still moves. With `calm`, jolts do not
// move them.
export function moveEars(s, b, bodies, steps, calm) {
  if (b.merge) {  // the new ones wait, flat, until it is over
    for (const e of s.ears) { e.bend = e.goal = e.side; e.speed = 0; }
    s.vx = b.vx; s.vy = b.vy; s.fresh = false; s.near = -1;
    return s.moving = true;
  }
  if (!steps && !s.fresh) return s.moving;
  const near = bodies.filter(o => o !== b && (o.x - b.x) ** 2 + (o.y - b.y) ** 2 < (span(o) + 1.8 * b.r) ** 2);
  const asleep = b.asleep && near.every(o => o.asleep);
  if (asleep && s.near === near.length) return false;
  const jx = s.fresh || calm ? 0 : b.vx - s.vx, jy = s.fresh || calm ? 0 : b.vy - s.vy, long = LONG * b.r;
  s.vx = b.vx; s.vy = b.vy; s.moving = false;
  s.turn = -s.turn;
  for (const e of s.ears) {
    const a = e.side * LEAN;
    // To save time, only one of the two looks for its place in each picture.
    if (asleep || s.fresh || e.side === s.turn) {
      const at = foot(b.p, b.x, b.y, b.r, e.side);
      e.goal = foldOf(at, e, long, near);
      e.off = at.x - b.x; e.high = b.y - at.y; e.wide = at.wide;  // a merge goes on from here
    }
    if (s.fresh) e.bend = e.goal;
    e.speed -= PULL * (jx * Math.cos(a) + jy * Math.sin(a)) * 60 / Math.sqrt(b.r / 30);
    for (let i = 0; i < steps; i++) {
      e.speed += (STIFF * (e.goal - e.bend) - DAMP * e.speed) * STEP;
      e.bend += e.speed * STEP;
    }
    e.bend = Math.max(-1, Math.min(1, e.bend));
    if (Math.abs(e.goal - e.bend) < 0.005 && Math.abs(e.speed) < 0.05) { e.bend = e.goal; e.speed = 0; }
    else s.moving = true;
  }
  s.fresh = false;
  // Nothing can change until one of them wakes, comes or goes.
  s.near = asleep && !s.moving ? near.length : -1;
  return s.moving;
}

// The edge of the outline that passes x on an upper side, from left to right, and where: the one nearest to the height
// `near`, as an ear of the lower of two merging slimes is not to climb the upper one.
function crossing(p, x, near) {
  let best = null;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length;
    if (p[i] > x || p[j] <= x) continue;
    const y = p[i + 1] + (x - p[i]) / (p[j] - p[i]) * (p[j + 1] - p[i + 1]);
    if (!best || Math.abs(y - near) < Math.abs(best.y - near)) best = {i, y};
  }
  return best;
}

// The path of the inside of an ear with the sides `lefts` and `rights`, both up to the tip: whatever is `gap` away from
// them. Null where nothing is left, in an ear that lies nearly flat.
function insideOf(put, lefts, rights, long, gap) {
  const up = [], down = [], high = 1 - gap / long;
  for (let i = 0; i <= 6 && high > LOW; i++) {
    const h = LOW + (high - LOW) * Math.sin(i * Math.PI / 12);  // closer together at the tip
    // On the way across, circles round the places of both sides are in the way.
    const [ax, ay] = put(h, -1), [bx, by] = put(h, 1), d = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / d, uy = (by - ay) / d;
    let from = 0, to = d;
    const block = (points, left) => {
      for (const [x, y] of points) {
        const off = gap * gap - ((x - ax) * uy - (y - ay) * ux) ** 2;
        if (off <= 0) continue;
        const at = (x - ax) * ux + (y - ay) * uy;
        if (left) from = Math.max(from, at + Math.sqrt(off)); else to = Math.min(to, at - Math.sqrt(off));
      }
    };
    block(lefts, true); block(rights, false);
    if (from >= to) continue;
    up.push([ax + from * ux, ay + from * uy]); down.push([ax + to * ux, ay + to * uy]);
  }
  return up.length > 1 ? [...up, ...down.reverse()].flat() : null;
}

// One ear as the piece of outline that goes between the edges `from` and `to`, and the path of its inside; null where it
// does not fit on.
function earOn(p, r, side, bend, at, steep = Infinity) {
  const {x, y, wide} = at, from = crossing(p, x - wide, y), to = crossing(p, x + wide, y);
  if (!from || !to || Math.abs(bend) >= 1) return null;
  if (Math.max(Math.abs(from.y - y), Math.abs(to.y - y)) > steep * wide) return null;
  const put = placer(at, side, bend, LONG * r, q => crossing(p, q, y)?.y ?? y);
  // Up the left side and down the right one.
  const lefts = SHAPE.map(([h, half]) => put(h, -half)), rights = SHAPE.map(([h, half]) => put(h, half));
  // The corners at the foot count twice, or they would melt into the head.
  const left = [x - wide, from.y], right = [x + wide, to.y];
  return {from: from.i, to: to.i, points: [left, left, ...lefts.slice(1), ...rights.slice(1, -1).reverse(), right, right].flat(),
    inside: insideOf(put, lefts, rights, LONG * r * (1 - Math.abs(bend)), RIM * r)};
}

// Puts ears into an outline, in the order they are given; one that does not fit on or gets in the way of those before it
// is left out.
function insert(p, ears) {
  const n = p.length, step = (i, j) => (j - i + n) % n;
  let on = [];
  for (const ear of ears) {
    if (!ear) continue;
    const all = [...on, ear].sort((a, b) => a.from - b.from);
    // On the way round their feet have to come one after the other.
    const way = all.reduce((sum, a, i) => sum + step(a.from, a.to) + step(a.to, all[(i + 1) % all.length].from), 0);
    if (way === n) on = all;
  }
  if (!on.length) return null;
  const outline = [];
  on.forEach((a, i) => {
    outline.push(...a.points);
    const left = step(a.to, on[(i + 1) % on.length].from);
    for (let k = 2; k <= left; k += 2) outline.push(p[(a.to + k) % n], p[(a.to + k) % n + 1]);
  });
  return {outline, insides: on.map(a => a.inside).filter(Boolean)};
}

// The outline p of a slime of radius r round x, y with its ears in it, and the paths of their insides; null if none shows.
export const withEars = (p, x, y, r, ears) => (
  insert(p, ears.map(({side, bend}) => earOn(p, r, side, bend, foot(p, x, y, r, side)))));

// The same for a slime that merges, with the ears of the two old ones, of radius r, on their own heads. `old` holds them
// as they were before, null for a slime without.
export function withOldEars(p, {t, ax, ay, bx, by}, r, old) {
  if (t >= DOWN) return null;
  const u = t / DOWN, down = u * u * (3 - 2 * u);
  return insert(p, old.flatMap((ears, i) => (ears ?? []).map(({side, bend, off, high, wide}) => {
    if (off === undefined) return null;  // it has not looked for its place since the last merge, so it still lies flat
    const x = (i ? bx : ax) + off, y = (i ? by : ay) - high, fold = bend + down * ((Math.sign(bend) || side) - bend);
    // The halves change their shape: where the foot no longer fits on, it moves in on the head.
    for (let k = 0; k < SHIFTS; k++) {
      const at = x - side * k * SHIFT * r, skin = crossing(p, at, y);
      if (!skin || Math.abs(y - skin.y) > DROWNED * r) continue;
      const ear = earOn(p, r, side, fold, {x: at, y: skin.y, wide}, STEEP);
      if (ear) return ear;
    }
    return null;
  })));
}
