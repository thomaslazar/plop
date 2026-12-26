// Soft bodies: each slime is a ring of points moved by position-based dynamics.
// Pure: no DOM, no storage, no randomness. Merging is in merge.js, which also uses this file.
// x runs from 0 to JAR.w, y points down, 0 is the rim. The side walls go on above the rim without limit.

import {morph, moveCentres, endMerge} from './merge.js';
export {startMerge} from './merge.js';

export const JAR = {w: 296, h: 360, line: 24, corner: 46};
export const RADII = [13, 17, 22, 28, 35, 43, 52, 62, 74];
export const STEP = 1 / 120;

const GRAVITY = 2900;   // units/s², a fall from the rim to the floor takes half a second
const ITERATIONS = 4;
const SHAPE = 11;       // pull to the rest shape, in multiples of GRAVITY / (radius + SMALL): lower is softer
const SMALL = 8;        // makes the small sizes softer; 0 lets all sizes sag alike
const GRIP = 34;        // the pull while merging, in multiples of GRAVITY / radius: firm, or neighbours flatten a half
const WOBBLE = 0.6;     // damping ratio of the quick wobble of the skin: lower buzzes longer
// The slow swing between wide and tall: every hit stretches the rest shape, which then swings back to round.
const SPLASH = 0.0003;  // stretch per unit/s of a hit
const MILD = 50;        // changes of speed up to this in one step are no hit, units/s
const MOST = 0.24;      // greatest stretch, share of the radius
const SWING = 0.9;      // period in seconds, plus SLOWER per unit of radius
const SLOWER = 0.005;
const TIRE = 0.9;       // how fast the swing dies down, per second
const CROWDED = 2.5;    // the same for a slime that touches others
const EASED = 0.03;     // a slime does not sleep before its swing is this small
const EDGE = 0.1;       // how firmly an edge returns to its length, per iteration
export const CORE = 0.6;       // firm core, share of the radius
export const ORDER = 1;        // smallest angle between neighbouring points seen from the hub, in radians / points
const SMOOTH = 0.4;     // evens out dents between neighbouring points
// Two slimes press into each other by this share of the smaller radius at most, or small ones would dig through
// between others. The stretch of the swing is taken into account.
const DENT = 0.16;
const PRESS = 0.5;      // how firmly they are held at that, per iteration
const PUSH = 0.4;       // but none is moved further than this by it, units per iteration, plus its own speed
const SETTLE = 40;      // steps after a merge until this holds fully
const HEAVY = 0.5;      // each point weighs radius ** HEAVY: at 0 small slimes shove big ones around
const FRICTION = 0.05;  // on walls and floor
const DRAG = 0.8;       // slows gliding and rolling on the floor, per second
const ROLL = 4;         // the same on other slimes
const BRAKE = 350;      // brings both to a stop, units/s²
const BOUNCE = 2.5;     // slows bouncing on the floor, per second
const STILL = 10;       // a slime with no point faster than this stays put, units/s
const DRIFT = 0.8;      // a slime that stays within this distance for CALM steps falls asleep
const CALM = 30;
const HELD = 120;       // or once its centre has for this many steps: the pile may slowly turn the skin round it
const JOLT = 100;       // a push that moves a point faster than this wakes it, units/s
const SOFT = .25;      // wobble left per step where a skin presses against another
const SLIDE = .8;      // friction between slimes
const FALL = 1600;      // top falling speed, units/s: 13 units per step, so nothing passes through a small slime
const JUMP = 15;        // no point moves further than this in one step
const HIT = 250;        // most that one step may change the speed of a slime slower than this, units/s
const LIFT = 200;       // no slime rises faster than this, units/s, and no merge pushes one faster in any direction
export const TOUCH = 1;        // skins this close touch
const GAP = 2;          // between a new slime and the rim or the slime under it
const AROUND = 3;       // edges to look at on both sides for the nearest one
const REACH = 4;        // how far around a slime to look for points of others, once per step
// The grid that finds points close to each other; everything above HEAD over the rim is in its top row.
const CELL = 32, HEAD = 64, COLS = Math.ceil(JAR.w / CELL) + 1, ROWS = Math.ceil((JAR.h + HEAD) / CELL) + 1;

export function createWorld() {
  return {bodies: [], nextId: 1, quiet: 0};  // quiet: steps in a row in which all slimes slept
}

export function addBody(world, level, x, y, vy) {
  const body = {id: world.nextId++, level, vx: 0, vy, landed: false, grounded: false, floored: false, merge: null,
    turnX: 1, turnY: 0, fromX: x, fromY: y, nudged: false, asleep: false, l: 0, t: 0, rt: 0, bt: 0};
  setSize(body, level);
  x = startX(level, x);
  setSkin(body, body.rest.map((v, i) => v + (i % 2 ? y : x)), body.rest.map((_, i) => i % 2 ? vy : 0));
  body.firm = 1;
  world.bodies.push(body);
  world.quiet = 0;
  return body;
}

// The ring encloses the same area as the circle, so its points lie slightly outside it.
export const ringRadius = (r, n) => r * Math.sqrt(2 * Math.PI / (n * Math.sin(2 * Math.PI / n)));
// The nearest x to the given one where a new slime fits between the walls.
export const startX = (level, x) => {
  const ring = ringRadius(RADII[level], 12 + 2 * level);
  return Math.min(Math.max(x, ring), JAR.w - ring);
};

// Everything about a body that follows from its size.
export function setSize(b, level) {
  const n = 12 + 2 * level, r = RADII[level], ring = ringRadius(r, n);
  b.level = level; b.n = n; b.r = r;
  b.core = CORE * r;
  b.light = r ** -HEAVY;                // how easily a point is moved
  b.order = ORDER / n;
  b.hubX = b.hubY = 0;  // from the centre to the place the skin runs round in order
  b.area = Math.PI * r * r;
  b.edge = 2 * ring * Math.sin(Math.PI / n);
  b.rest = new Float64Array(2 * n);  // round shape around 0, 0
  for (let i = 0; i < n; i++) {
    const a = 2 * Math.PI * i / n;
    b.rest[2 * i] = ring * Math.cos(a);
    b.rest[2 * i + 1] = ring * Math.sin(a);
  }
}

export function setSkin(b, p, v) {
  b.p = p;                              // points, flat x, y
  b.prev = p.slice();                   // points before the step
  b.v = v;
  b.spot = p.slice();                   // where it was last seen moving
  b.held = b.holdX = b.holdY = 0;       // steps in which the centre has stayed near holdX, holdY
  b.firm = 0;                           // how far DENT holds, 0 to 1
  b.wide = b.lean = 0;                  // stretch along x (negative: along y) and along the falling diagonal
  b.wideWay = b.leanWay = 0;            // their speeds
  b.calm = 0;                           // steps since then
  b.pressed = new Uint8Array(b.n);      // which points push against another slime
  findCentre(b);
}

export function removeBody(world, id) {
  world.bodies = world.bodies.filter(b => b.id !== id);
  world.quiet = 0;
}

// The live points of the skin, flat x, y: read only, copy to keep.
export const outline = body => body.p;
export const centre = body => ({x: body.x, y: body.y});
export function top(body) {
  let y = Infinity;
  for (let i = 1; i < body.p.length; i += 2) if (body.p[i] < y) y = body.p[i];
  return y;
}

// Moves the world on by STEP and returns what happened, x, y being the centre and speed the downward speed:
// {type: 'land', id, level, x, y, speed}: first touch of the floor or of a slime that has landed.
// {type: 'merged', ...}: a merge is over, the slime is an ordinary one of the new level.
// {type: 'plop', ...}: a pair of the biggest has vanished; level is that of the pair.
export function step(world) {
  const events = [], {bodies} = world;
  // The second step in which all slimes slept started from rest and changed nothing, so neither would this one.
  if (world.quiet > 1) return events;
  for (const b of bodies) {
    if (b.merge) morph(b);
    predict(b);
  }
  findNear(bodies);
  for (let k = 0; k < ITERATIONS; k++) {
    for (const b of bodies) { holdArea(b); holdEdges(b); }
    holdSkins(bodies, events);
    holdCores(bodies);
    for (const b of bodies) { holdCore(b); holdLift(b); holdInJar(b, events); }
  }
  for (const b of bodies) {
    finish(b);
    if (b.merge) moveCentres(b);
  }
  world.quiet = bodies.every(b => b.asleep) ? world.quiet + 1 : 0;
  for (const b of bodies) if (b.merge && b.merge.step === b.merge.steps) endMerge(world, b, events);
  return events;
}

export const event = (type, b) => ({type, id: b.id, level: b.level, x: b.x, y: b.y, speed: Math.max(0, b.vy)});
function land(b, events) {
  if (b.landed) return;
  b.landed = true;
  events.push(event('land', b));
}

export function findCentre(b) {
  const {p, n} = b;
  let x = 0, y = 0;
  for (let i = 0; i < 2 * n; i += 2) { x += p[i]; y += p[i + 1]; }
  b.x = x / n; b.y = y / n;
}

// Gravity and the springs of the skin, then movement. The springs use the shape from before the movement: taking the
// shape after it would eat up the wobble of the small slimes.
function predict(b) {
  const {p, prev, v, rest, n} = b, m = 2 * n;
  b.grounded = b.floored = false;
  b.pressed.fill(0);
  // The turn that fits the round shape best to the skin.
  let c = 0, s = 0;
  for (let i = 0; i < m; i += 2) {
    const x = p[i] - b.x, y = p[i + 1] - b.y;
    c += rest[i] * x + rest[i + 1] * y;
    s += rest[i] * y - rest[i + 1] * x;
  }
  const l = Math.sqrt(c * c + s * s) || 1, even = SMOOTH / STEP;
  const pull = (b.merge ? GRIP / b.r : SHAPE / (b.r + SMALL)) * GRAVITY * STEP;
  c /= l; s /= l;
  b.give = PUSH + Math.sqrt(b.vx * b.vx + b.vy * b.vy) * STEP / ITERATIONS;
  if (!b.merge) b.firm = Math.min(1, b.firm + 1 / SETTLE);
  b.turnX = c; b.turnY = s;
  b.fromX = b.x; b.fromY = b.y;
  b.nudged = false;
  // The rest shape, turned and stretched by the swing without changing its area.
  const {wide, lean} = b, keep = 1 / Math.sqrt(1 - wide * wide - lean * lean);
  const t11 = keep * ((1 + wide) * c + lean * s), t12 = keep * (lean * c - (1 + wide) * s);
  const t21 = keep * (lean * c + (1 - wide) * s), t22 = keep * ((1 - wide) * c - lean * s);
  // The top speed holds for the slime as a whole.
  const slow = Math.min(0, FALL - b.vy);
  // Offset of each point from its place in the round shape: pulled to zero, and to the average of its neighbours.
  let hx = 0, hy = 0, x = 0, y = 0;
  // Starts two points early to fill in the two before the first.
  for (let k = -4; k < m; k += 2) {
    const j = (k + 2 + m) % m;
    const jx = p[j] - b.x - t11 * rest[j] - t12 * rest[j + 1], jy = p[j + 1] - b.y - t21 * rest[j] - t22 * rest[j + 1];
    if (k >= 0) {
      v[k] += even * ((hx + jx) / 2 - x) - pull * x;
      v[k + 1] += even * ((hy + jy) / 2 - y) - pull * y + GRAVITY * STEP + slow;
    }
    hx = x; hy = y; x = jx; y = jy;
  }
  for (let i = 0; i < m; i++) {
    prev[i] = p[i];
    p[i] += v[i] * STEP;
  }
}

// Pressure: moves the skin in or out until it encloses its area again.
function holdArea(b) {
  const {p, n} = b, m = 2 * n;
  let area = 0, sum = 0;
  for (let i = 0, h = m - 2; i < m; h = i, i += 2) {
    const j = i + 2 < m ? i + 2 : 0, gx = p[j + 1] - p[h + 1], gy = p[h] - p[j];
    area += p[i] * gx;
    sum += gx * gx + gy * gy;
  }
  const k = sum && (2 * b.area - area) / sum;
  let hx = p[m - 2], hy = p[m - 1];
  const x0 = p[0], y0 = p[1];
  for (let i = 0; i < m; i += 2) {
    const x = p[i], y = p[i + 1], jx = i + 2 < m ? p[i + 2] : x0, jy = i + 2 < m ? p[i + 3] : y0;
    p[i] += k * (jy - hy);
    p[i + 1] += k * (hx - jx);
    hx = x; hy = y;
  }
}

function holdEdges(b) {
  const {p, n} = b, m = 2 * n;
  for (let i = 0, h = m - 2; i < m; h = i, i += 2) {
    const dx = p[i] - p[h], dy = p[i + 1] - p[h + 1], l = Math.sqrt(dx * dx + dy * dy) || 1;
    const k = EDGE * 0.5 * (l - b.edge) / l;
    p[h] += k * dx; p[h + 1] += k * dy;
    p[i] -= k * dx; p[i + 1] -= k * dy;
  }
}

// The firm core stays in the jar and takes the skin along; the skin never goes inside it.
function holdCore(b) {
  const {p, n} = b, r = b.core, c = Math.max(JAR.corner, r), inner = c - r;
  findCentre(b);
  let x = Math.min(Math.max(b.x, r), JAR.w - r), y = Math.min(b.y, JAR.h - r);
  const cx = x < c ? c : x > JAR.w - c ? JAR.w - c : x, dx = x - cx, dy = y - (JAR.h - c);
  if (dy > 0 && dx * dx + dy * dy > inner * inner) {
    const l = Math.sqrt(dx * dx + dy * dy);
    x = cx + dx / l * inner; y = JAR.h - c + dy / l * inner;
  }
  const mx = x - b.x, my = y - b.y;
  for (let i = 0; i < 2 * n; i += 2) {
    p[i] += mx; p[i + 1] += my;
    const ex = p[i] - x, ey = p[i + 1] - y, d = ex * ex + ey * ey;
    if (d < r * r && d > 0) {
      const k = r / Math.sqrt(d);
      p[i] = x + ex * k; p[i + 1] = y + ey * k;
    }
  }
  b.x = x; b.y = y;
  // Hardly ever needs more than one round, but a hard hit or the notch of a merge does.
  for (let k = 0; k < 8 && holdOrder(b); k++);
}

// The points stay in order round the hub, or a squeezed skin could fold over itself. Returns whether any had to move.
function holdOrder(b) {
  const {p, n, order} = b, x = b.x + b.hubX, y = b.y + b.hubY, enough = 1.0001 * order * order;
  let moved = false;
  for (let i = 0, h = 2 * n - 2; i < 2 * n; h = i, i += 2) {
    const ax = p[h] - x, ay = p[h + 1] - y, bx = p[i] - x, by = p[i + 1] - y;
    const cross = ax * by - ay * bx, square = (ax * ax + ay * ay) * (bx * bx + by * by);
    if (cross > 0 && cross * cross >= enough * square) continue;  // saves the root
    const size = Math.sqrt(square) || 1, turn = cross / size;
    if (turn >= order) continue;
    const k = (order - turn) / 2;
    p[h] += k * ay; p[h + 1] -= k * ax;
    p[i] -= k * by; p[i + 1] += k * bx;
    moved = true;
  }
  return moved;
}

// Keeps a slime from rising too fast, and one next to a merge from being pushed too fast in any direction: what pushed
// it stays a little inside it and moves it over the next steps.
function holdLift(b) {
  findCentre(b);
  if (b.nudged) {
    const x = b.x - b.fromX, y = b.y - b.fromY, way = Math.sqrt(x * x + y * y);
    const most = Math.max(LIFT, Math.sqrt(b.vx * b.vx + b.vy * b.vy) + GRAVITY * STEP) * STEP;
    if (way > most) shift(b, x * (most / way - 1), y * (most / way - 1));
  }
  // A hit shoves a resting slime over a few steps, not at once.
  const x = b.x - b.fromX - b.vx * STEP, y = b.y - b.fromY - b.vy * STEP, way = Math.sqrt(x * x + y * y);
  const most = Math.max(HIT, Math.sqrt(b.vx * b.vx + b.vy * b.vy)) * STEP;
  if (way > most) shift(b, x * (most / way - 1), y * (most / way - 1));
  const back = b.fromY - LIFT * STEP - b.y;
  if (back > 0) shift(b, 0, back);
}

function shift(b, x, y) {
  const {p, n} = b;
  for (let i = 0; i < 2 * n; i += 2) { p[i] += x; p[i + 1] += y; }
  b.x += x; b.y += y;
}

// Contact between slimes. A grid of all points finds, once per step, the points near each other slime.
const cells = new Int32Array(COLS * ROWS);
let next = new Int32Array(1024), owner = new Int32Array(1024), place = new Int32Array(1024);  // per point
let near = new Int32Array(4 * 2048), nears = 0;  // body, point, other body, edge of that body
let close = new Int32Array(512), closes = 0;     // pairs of bodies whose cores may meet in this step

const grown = a => { const b = new Int32Array(2 * a.length); b.set(a); return b; };
const col = x => Math.min(Math.max(Math.floor(x / CELL), 0), COLS - 1);
const row = y => Math.min(Math.max(Math.floor((y + HEAD) / CELL), 0), ROWS - 1);

function findBox(b, margin) {
  const {p, n} = b;
  let l = Infinity, t = Infinity, rt = -Infinity, bt = -Infinity;
  for (let i = 0; i < 2 * n; i += 2) {
    const x = p[i], y = p[i + 1];
    if (x < l) l = x;
    if (x > rt) rt = x;
    if (y < t) t = y;
    if (y > bt) bt = y;
  }
  b.l = l - margin; b.t = t - margin; b.rt = rt + margin; b.bt = bt + margin;
}

const meet = (a, b) => a.l <= b.rt && b.l <= a.rt && a.t <= b.bt && b.t <= a.bt;

function findNear(bodies) {
  cells.fill(-1);
  let count = 0;
  for (let a = 0; a < bodies.length; a++) {
    const {p, n} = bodies[a];
    findBox(bodies[a], REACH);
    for (let i = 0; i < 2 * n; i += 2) {
      if (count === next.length) { next = grown(next); owner = grown(owner); place = grown(place); }
      const c = row(p[i + 1]) * COLS + col(p[i]);
      owner[count] = a; place[count] = i; next[count] = cells[c]; cells[c] = count++;
    }
  }
  nears = closes = 0;
  for (let k = 0; k < bodies.length; k++) {
    const b = bodies[k];
    for (let j = 0; j < k; j++) {
      const a = bodies[j];
      if (!meet(a, b)) continue;
      if (closes + 2 > close.length) close = grown(close);
      close[closes++] = k; close[closes++] = j;
    }
    const right = col(b.rt), low = row(b.bt);
    let edge = 0;
    for (let y = row(b.t); y <= low; y++) for (let x = col(b.l); x <= right; x++) {
      for (let q = cells[y * COLS + x]; q >= 0; q = next[q]) {
        const a = owner[q], {p} = bodies[a], i = place[q];
        if (a === k || p[i] < b.l || p[i] > b.rt || p[i + 1] < b.t || p[i + 1] > b.bt) continue;
        if (!b.merge) {
          edge = findEdge(b, p[i], p[i + 1], edge);
          if (within < -REACH) continue;
        }
        if (nears + 4 > near.length) near = grown(near);
        near[nears++] = a; near[nears++] = i; near[nears++] = k; near[nears++] = edge;
      }
    }
  }
}

// Whether x, y is inside b, for any shape. findEdge is much faster but needs the skin to be in order.
function inside(b, x, y) {
  const {p, n} = b;
  let odd = false, ax = p[2 * n - 2], ay = p[2 * n - 1];
  for (let i = 0; i < 2 * n; i += 2) {
    const bx = p[i], by = p[i + 1];
    if (ay > y !== by > y && x < ax + (y - ay) / (by - ay) * (bx - ax)) odd = !odd;
    ax = bx; ay = by;
  }
  return odd;
}

// The skin runs round the hub in order (see ORDER), so the edge in the direction of x, y is found by walking there
// from edge h. An edge is named by its first point. `within` is how far x, y is behind it, negative outside.
export let within = 0;
export function findEdge(b, x, y, h) {
  const {p, n} = b, m = 2 * n, cx = b.x + b.hubX, cy = b.y + b.hubY, dx = x - cx, dy = y - cy;
  let i = h, back = false;
  for (let k = 0; k < n; k++) {
    i = h + 2 < m ? h + 2 : 0;
    if ((p[h] - cx) * dy - (p[h + 1] - cy) * dx < 0) { h = h ? h - 2 : m - 2; back = true; }
    else if (!back && (p[i] - cx) * dy - (p[i + 1] - cy) * dx >= 0) h = i;
    else break;
  }
  i = h + 2 < m ? h + 2 : 0;
  const ex = p[i] - p[h], ey = p[i + 1] - p[h + 1];
  within = (ex * (y - p[h + 1]) - ey * (x - p[h])) / (Math.sqrt(ex * ex + ey * ey) || 1);
  return h;
}

// The place on the skin of b nearest to x, y, among the edges up to `around` away from h: footX, footY, at the share
// `along` of the edge from point fromI to toI. Returns the distance. Only edges facing the direction dx, dy count, all
// if it is 0.
let fromI = 0, toI = 0, along = 0;
export let footX = 0, footY = 0;
export function findFoot(b, h, x, y, dx = 0, dy = 0, around = AROUND) {
  const {p, n} = b, m = 2 * n;
  let best = Infinity;
  h = (h + m - 2 * around) % m;
  for (let k = -around; k <= around; k++) {
    const i = h + 2 < m ? h + 2 : 0, ax = p[h], ay = p[h + 1], ex = p[i] - ax, ey = p[i + 1] - ay;
    if (ey * dx - ex * dy >= 0) {
      let t = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const fx = ax + t * ex, fy = ay + t * ey, d = (fx - x) * (fx - x) + (fy - y) * (fy - y);
      if (d < best) { best = d; fromI = h; toI = i; along = t; footX = fx; footY = fy; }
    }
    h = i;
  }
  return Math.sqrt(best);
}

// Pushes every point that is inside another slime and the edge it went through apart, with a little friction.
// This is where most of the time goes, so the common case, an ordinary slime and the same edge as before, is written
// out here instead of calling findEdge and findFoot.
function holdSkins(bodies, events) {
  for (let k = 0; k < nears; k += 4) {
    const i = near[k + 1], b = bodies[near[k + 2]], q = b.p, m = 2 * b.n;
    const a = bodies[near[k]], p = a.p, x = p[i], y = p[i + 1];
    let g, h, t, fx, fy, depth = -1;
    if (b.merge) {
      if (!inside(b, x, y)) continue;
      depth = findFoot(b, 0, x, y, 0, 0, b.n >> 1);
      g = fromI; h = toI; t = along; fx = footX; fy = footY;
    } else {
      g = near[k + 3]; h = g + 2 < m ? g + 2 : 0;
      const cx = b.x + b.hubX, cy = b.y + b.hubY, dx = x - cx, dy = y - cy;
      if ((q[g] - cx) * dy - (q[g + 1] - cy) * dx < 0 || (q[h] - cx) * dy - (q[h + 1] - cy) * dx >= 0) {
        g = near[k + 3] = findEdge(b, x, y, g); h = g + 2 < m ? g + 2 : 0;
      }
      const ax = q[g], ay = q[g + 1], ex = q[h] - ax, ey = q[h + 1] - ay, cross = ex * (y - ay) - ey * (x - ax);
      if (cross <= 0) continue;
      const long = ex * ex + ey * ey || 1, deep = cross / Math.sqrt(long);
      t = ((x - ax) * ex + (y - ay) * ey) / long;
      const end = t < 0.5 ? t : 1 - t;
      if (deep < REACH && end > 0 && end * end * long > 4 * deep * deep) {
        // Well behind the middle of an edge that edge is taken as the nearest. At a convex bend a neighbouring one can
        // very rarely be slightly nearer.
        fx = ax + t * ex; fy = ay + t * ey;
        depth = Math.sqrt((fx - x) * (fx - x) + (fy - y) * (fy - y));
      } else {
        // A point this deep may be nearer to the far side: push it out towards its own slime.
        const far = deep > REACH ? 1 : 0;
        depth = findFoot(b, g, x, y, far * (a.x - b.x), far * (a.y - b.y), deep < 1 ? 1 : AROUND);
        g = fromI; h = toI; t = along; fx = footX; fy = footY;
      }
    }
    if (a.landed || b.landed) {
      a.grounded = b.grounded = true;
      if (!a.landed) land(a, events);
      if (!b.landed) land(b, events);
    }
    if (a.merge) b.nudged = true;
    if (b.merge) a.nudged = true;
    if (!(depth > 0 && depth < Infinity)) continue;
    const {prev} = a, from = b.prev, s = 1 - t, nx = (fx - x) / depth, ny = (fy - y) / depth;
    // How far the two slid along each other in this step.
    const mx = x - prev[i] - s * (q[g] - from[g]) - t * (q[h] - from[h]);
    const my = y - prev[i + 1] - s * (q[g + 1] - from[g + 1]) - t * (q[h + 1] - from[h + 1]);
    const most = SLIDE * depth, way = mx * ny - my * nx, slide = way > most ? most : way < -most ? -most : way;
    const wa = a.light, wb = b.light, share = 1 / (wa + wb * (s * s + t * t));
    const px = (nx * depth - ny * slide) * share, py = (ny * depth + nx * slide) * share;
    p[i] = x + wa * px; p[i + 1] = y + wa * py;
    q[g] -= wb * s * px; q[g + 1] -= wb * s * py;
    q[h] -= wb * t * px; q[h + 1] -= wb * t * py;
    a.pressed[i >> 1] = b.pressed[g >> 1] = b.pressed[h >> 1] = 1;
  }
}

// Cores never overlap, and two slimes come no closer than DENT allows: moves both as a whole, the lighter one more.
function holdCores(bodies) {
  for (const b of bodies) findCentre(b);
  for (let k = 0; k < closes; k += 2) {
    const a = bodies[close[k]], b = bodies[close[k + 1]];
    const core = a.core + b.core, dx = a.x - b.x, dy = a.y - b.y, d = dx * dx + dy * dy;
    // Their radii in this direction, with the stretch of the swing.
    const c = (dx * dx - dy * dy) / d, s = 2 * dx * dy / d;
    const near = a.r * (1 + a.wide * c + a.lean * s) + b.r * (1 + b.wide * c + b.lean * s) - DENT * Math.min(a.r, b.r);
    const r = a.merge || b.merge ? core : core + a.firm * b.firm * Math.max(0, near - core);
    if (d >= r * r || d === 0) continue;
    if (a.merge) b.nudged = true;
    if (b.merge) a.nudged = true;
    const wa = a.light / a.n, wb = b.light / b.n, w = wa + wb, l = Math.sqrt(d);
    const push = Math.max(core - l, Math.min(PRESS * (r - l), a.give * w / wa, b.give * w / wb)) / l / w;
    shift(a, dx * push * wa, dy * push * wa);
    shift(b, -dx * push * wb, -dy * push * wb);
  }
}

// Pairs of ids of touching slimes of any level, the closest pair (for its size) first. Merging ones are left out.
export function contacts(world) {
  const free = world.bodies.filter(b => !b.merge), pairs = [];
  for (const b of free) findBox(b, TOUCH);
  for (let j = 1; j < free.length; j++) for (let i = 0; i < j; i++) {
    const a = free[i], b = free[j];
    if (!meet(a, b) || !(touches(a, b) || touches(b, a))) continue;
    pairs.push({ids: [a.id, b.id], far: Math.hypot(a.x - b.x, a.y - b.y) / (a.r + b.r)});
  }
  return pairs.sort((a, b) => a.far - b.far).map(pair => pair.ids);
}

function touches(a, b) {
  const {p, n} = a;
  let edge = 0;
  for (let i = 0; i < 2 * n; i += 2) {
    const x = p[i], y = p[i + 1];
    if (x < b.l || x > b.rt || y < b.t || y > b.bt) continue;
    edge = findEdge(b, x, y, edge);
    if (within >= 0 || within > -TOUCH && findFoot(b, edge, x, y) <= TOUCH) return true;
  }
  return false;
}

// Height of the centre for a new slime at x: just above the rim, or just above the highest slime in the way.
export function spawnY(world, level, x) {
  const r = ringRadius(RADII[level], 12 + 2 * level) + GAP;
  return restY(world, startX(level, x), r, -r);
}

// Height of the centre where a round slime dropped at x first touches a slime now in the jar, or the floor.
export function landingY(world, level, x) {
  const r = ringRadius(RADII[level], 12 + 2 * level), c = Math.max(JAR.corner, r);
  x = startX(level, x);
  const dx = Math.max(0, c - x, x - JAR.w + c);
  return restY(world, x, r, JAR.h - c + Math.sqrt(Math.max(0, (c - r) * (c - r) - dx * dx)));
}

// Height of the centre of a circle that comes down at x and stops at the first slime, or at y if none is in the way.
function restY(world, x, r, y) {
  for (const {p, n} of world.bodies) for (let i = 0, h = 2 * n - 2; i < 2 * n; h = i, i += 2) {
    const ax = p[h], ay = p[h + 1], ex = p[i] - ax, ey = p[i + 1] - ay, dx = x - ax;
    // Resting on the corner of the skin.
    if (Math.abs(dx) < r) y = Math.min(y, ay - Math.sqrt(r * r - dx * dx));
    // Resting on the edge.
    if (ex === 0) continue;
    const high = ay + dx * ey / ex - r * Math.hypot(ex, ey) / Math.abs(ex), t = dx * ex + (high - ay) * ey;
    if (t > 0 && t < ex * ex + ey * ey) y = Math.min(y, high);
  }
  return y;
}

// Puts every point that left the jar back on its nearest wall, corner or floor.
function holdInJar(b, events) {
  const {p, n} = b, c = JAR.corner, floor = JAR.h - c;
  for (let i = 0; i < 2 * n; i += 2) {
    if (p[i + 1] <= floor && p[i] >= 0 && p[i] <= JAR.w) continue;
    const wall = Math.min(Math.max(p[i], 0), JAR.w);
    if (p[i + 1] <= floor && p[i] !== wall) {
      rub(b, i, 1, 0, Math.abs(p[i] - wall));
      p[i] = wall;
    }
    // Friction may just have moved the point down into the corner, so this check always runs.
    const cx = Math.min(Math.max(p[i], c), JAR.w - c);
    let dx = p[i] - cx, dy = p[i + 1] - floor, l = dx * dx + dy * dy;
    if (dy <= 0 || l <= c * c) continue;
    l = Math.sqrt(l);
    b.grounded = b.floored = true;
    // The lower half of a rounded corner counts as floor, the upper half as wall.
    if (dy >= Math.abs(dx)) land(b, events);
    rub(b, i, dx / l, dy / l, l - c);
    dx = p[i] - cx; dy = p[i + 1] - floor; l = Math.sqrt(dx * dx + dy * dy);
    p[i] = cx + dx / l * c; p[i + 1] = floor + dy / l * c;
  }
}

// Friction: takes back some of the movement of point i along the surface with normal nx, ny.
function rub(b, i, nx, ny, depth) {
  const {p, prev} = b, t = (p[i + 1] - prev[i + 1]) * nx - (p[i] - prev[i]) * ny;
  const back = Math.min(Math.max(t, -FRICTION * depth), FRICTION * depth);
  p[i] += ny * back;
  p[i + 1] -= nx * back;
}

// The slow swing. dx, dy is how much the speed of the slime has just changed: a hit stretches it across that direction.
// Returns whether the swing has died down.
function swing(b, dx, dy) {
  const hit = Math.sqrt(dx * dx + dy * dy), beat = 2 * Math.PI / (SWING + SLOWER * b.r);
  const crowded = b.pressed.includes(1);
  if (!b.asleep) {
    const tire = 1 - 2 * (crowded ? CROWDED : TIRE) * STEP;
    b.wideWay = (b.wideWay - beat * beat * b.wide * STEP) * tire;
    b.leanWay = (b.leanWay - beat * beat * b.lean * STEP) * tire;
    b.wide += b.wideWay * STEP; b.lean += b.leanWay * STEP;
  }
  if (hit > MILD) {
    const k = SPLASH * (hit - MILD) / hit / hit;
    b.wide += k * (dy * dy - dx * dx); b.lean -= k * 2 * dx * dy;
  }
  const size = Math.sqrt(b.wide * b.wide + b.lean * b.lean);
  if (size > MOST) { b.wide *= MOST / size; b.lean *= MOST / size; }
  return size + Math.sqrt(b.wideWay * b.wideWay + b.leanWay * b.leanWay) / beat < EASED;
}

// New speeds from the movement. The wobble is always damped, moving and turning as a whole only on
// the floor or on other slimes.
function finish(b) {
  const {p, prev, v, n, pressed} = b;
  // No jumps: the way back towards prev stays inside the jar.
  for (let i = 0; i < 2 * n; i += 2) {
    const dx = p[i] - prev[i], dy = p[i + 1] - prev[i + 1], d = dx * dx + dy * dy;
    if (d <= JUMP * JUMP) continue;
    const k = JUMP / Math.sqrt(d);
    p[i] = prev[i] + k * dx; p[i + 1] = prev[i + 1] + k * dy;
  }
  findCentre(b);
  let vx = 0, vy = 0, spin = 0, size = 0, fastest = 0;
  for (let i = 0; i < 2 * n; i += 2) {
    v[i] = (p[i] - prev[i]) / STEP; v[i + 1] = (p[i + 1] - prev[i + 1]) / STEP;
    vx += v[i]; vy += v[i + 1];
    fastest = Math.max(fastest, v[i] * v[i] + v[i + 1] * v[i + 1]);
  }
  // Asleep: once it has hardly moved for a while, only a real push wakes it, not the trembling of a single point.
  if (Math.hypot(b.x - b.holdX, b.y - b.holdY) < DRIFT) b.held++;
  else { b.held = 0; b.holdX = b.x; b.holdY = b.y; }
  let calm = (b.calm >= CALM || b.held >= HELD) && fastest < JOLT * JOLT && vx * vx + vy * vy < STILL * STILL * n * n;
  const eased = b.merge || swing(b, vx / n - b.vx, vy / n - b.vy);
  if (b.grounded && !b.merge && eased && (calm || fastest < STILL * STILL)) {
    p.set(prev);
    v.fill(0);
    findCentre(b);
    b.vx = b.vy = 0;
    b.asleep = true;
    return;
  }
  b.asleep = false;
  calm = b.grounded;
  for (let i = 0; calm && i < 2 * n; i++) calm = Math.abs(p[i] - b.spot[i]) < DRIFT;
  if (calm) b.calm++;
  else { b.calm = 0; b.spot.set(p); }
  vx /= n; vy /= n;
  for (let i = 0; i < 2 * n; i += 2) {
    const x = p[i] - b.x, y = p[i + 1] - b.y;
    spin += x * v[i + 1] - y * v[i];
    size += x * x + y * y;
  }
  spin /= size;
  const glide = Math.exp(-(b.floored ? DRAG : ROLL) * STEP) - BRAKE * STEP / (Math.abs(vx) + 1e-9);
  const roll = b.grounded ? Math.max(0, glide) : 1;
  const bounce = b.grounded ? Math.exp(-BOUNCE * STEP) : 1;
  const keep = Math.exp(-2 * WOBBLE * Math.sqrt(SHAPE * GRAVITY / (b.r + SMALL)) * STEP);
  for (let i = 0; i < 2 * n; i += 2) {
    const tx = -spin * (p[i + 1] - b.y), ty = spin * (p[i] - b.x);
    const k = pressed[i >> 1] ? keep * SOFT : keep;
    v[i] = (vx + tx) * roll + (v[i] - vx - tx) * k;
    v[i + 1] = vy * bounce + ty * roll + (v[i + 1] - vy - ty) * k;
  }
  b.vx = vx * roll; b.vy = vy * bounce;
}
