// Soft bodies: each slime is a ring of points moved by position-based dynamics.
// Pure: no DOM, no storage, no randomness. Merging is in merge.js, which also uses this file.
// x runs from 0 to JAR.w, y points down, 0 is the rim. The side walls go on above the rim without limit.

import {startMerge, morph, moveCentres, endMerge} from './merge.js';
export {startMerge};

export const JAR = {w: 296, h: 360, line: 24, corner: 46};
export const RADII = [13, 17, 22, 28, 35, 43, 52, 62, 74, 88];
export const STEP = 1 / 120;

const GRAVITY = 2900;   // units/s², a fall from the rim to the floor takes half a second
const ITERATIONS = 4;
const SHAPE = 3;        // pull to the rest shape, in multiples of GRAVITY / (radius + SMALL): lower is softer
const SMALL = -3;       // makes the small sizes softer; 0 lets all sizes sag alike, below 0 the big ones sag more
const SAG = 0.1;        // how wide the rest shape gets on the floor, share of the radius; small ones get less of it
const PILE = 0.08;      // the same on other slimes, once a slime lies still
const GLASS = 0.015;    // share of the sliding along walls and floor that is lost per iteration
const DRAG = 4;         // slow gliding and rolling on the floor, per second
const HALT = 600;       // and in units/s²
const HOP = 25;         // slows rising from the floor or from other slimes, per second
const FADE = 3;         // how fast the swing dies down, per second
const CROWDED = 4;      // and that of a slime that touches others
// A slime slower than SLOW lies still, one faster than BRISK moves, units/s; in between nothing changes, or a pile would
// never settle. Low where slimes only creep, or creeping ones would sink into gaps.
const SLOW = 8, BRISK = 14;
// Stickiness.
const GLUE = 0.4;       // share of the sliding and parting of touching skins that is lost per step. Never all, so
                        // nothing hangs for good
const PULL = 0.6;       // how strongly parting slimes hold on to each other, as a share of the weight of the lighter one:
                        // below 1, or one could hang from another
const STRETCH = 16;     // how strongly their skins are drawn out towards each other, in multiples of GRAVITY; moves
                        // neither slime
const LIFE = 1.2;       // seconds that a thread between two parted slimes lasts at most
const LONGEST = 2.4;    // and its greatest length, share of the smaller radius
const HOLD = 0.25;      // share of their speed past and away from each other that two joined slimes lose per step, see
                        // bond. Never all, so what hangs sinks
// Moulding: the rest shape of a slime that lies still against others creeps towards the shape it is pressed into, so
// that nothing pushes it back. It goes back to round all the time, but only wins once the neighbours are gone.
const CREEP_IN = 3;     // per second
const ROUND = 1;        // per second
const SLACK = 0.12;     // the skin gets longer by this share at most
const FILL = 3;         // how fast it grows into the gap to a skin less than REACH away, per second
const GIVE = 15;        // and how fast it gives way where the two overlap
const SEAM = 0.3;       // gaps this narrow stay
const LAP = 0.1;        // and so do overlaps this deep
const SMOOTHED = 0.04;  // a slime on its own does not sleep before it is this round again, share of the radius
const HUG = 4;          // how fast slimes that touch draw closer, per second
const HASTE = 30;       // but no faster than this, units/s
const HUGGED = 1.5;       // seconds until they stop, or a crowded pile would never settle
const SNUG = 3;         // two on the floor have nobody to disturb: they draw this many times as fast
const NEAR = 2;         // skins closer than this cling to each other
const IDLE = 30;        // two slimes that have stayed in place for this many steps do not draw at each other
const CLOSE = 0.6;      // joined slimes this near each other stay joined for good, share of the smaller radius
const TIRED = 1.5;      // a bond draws for this long in all, in multiples of LIFE; it holds on after that
// Two joined slimes slower than CREEP against each other, units/s, lose this share of it instead of HOLD. What hangs
// gains more than that from gravity in every step, so only slimes that lie on something come to rest.
const CREEP = 10;
const FIRM = 0.8;
const TOW = 100;        // most that one bond may change the speed of a slime in one step, units/s
const GRIP = 34;        // the pull while merging, in multiples of GRAVITY / radius: firm, or neighbours flatten a half
const WOBBLE = 0.6;     // damping ratio of the quick wobble of the skin: lower buzzes longer
// The slow swing between wide and tall: every hit stretches the rest shape, which then swings back to round.
const SPLASH = 0.0003;  // stretch per unit/s of a hit
const MILD = 50;        // changes of speed up to this in one step are no hit, units/s
const MOST = 0.24;      // greatest stretch, share of the radius
const SWING = 0.9;      // period in seconds, plus SLOWER per unit of radius
const SLOWER = 0.005;
const EASED = 0.03;     // a slime does not sleep before its swing is this small
const EDGE = 0.1;       // how firmly an edge returns to its length, per iteration
export const CORE = 0.6;       // firm core, share of the radius
export const ORDER = 1;        // smallest angle between neighbouring points seen from the hub, in radians / points
const SMOOTH = 0.4;     // evens out dents between neighbouring points
// Two slimes press into each other by this share of the smaller radius at most, or small ones would dig through
// between others. The stretch of the swing is taken into account.
const DENT = 0.14;
// Slimes that lie still sink a little deeper into each other, which closes the gaps between them. At 0.25 a full jar
// would not come to rest.
const SINK = 0.18;
const PRESS = 0.5;      // how firmly they are held at that, per iteration
// Lying flat brings slimes closer above each other. A moving one is kept as far away as a round one, or it would slip
// through between them.
const SLIGHT = 20;      // radius of a slime that gets half of SAG or PILE
const EASE = 1;         // seconds until one that lies still has sunk in
const STIR = 0.1;       // seconds until one that moves is held off again
const PUSH = 0.4;       // but none is moved further than this by it, units per iteration, plus its own speed
const SETTLE = 40;      // steps after a merge until this holds fully
const HEAVY = 0.5;      // each point weighs radius ** HEAVY: at 0 small slimes shove big ones around
const FRICTION = 0.05;  // on walls and floor
const ROLL = 4;         // slows rolling on other slimes, per second
const BRAKE = 350;      // and brings it to a stop, units/s²
const BOUNCE = 2.5;     // slows sinking on the floor or other slimes, per second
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
const MET = 3;          // and these have, unless the two still draw nearer: a hit may push them apart within its step
const GAP = 2;          // between a new slime and the rim or the slime under it
const AROUND = 3;       // edges to look at on both sides for the nearest one
const REACH = 4;        // how far around a slime to look for points of others, once per step
// The grid that finds points close to each other; everything above HEAD over the rim is in its top row.
const CELL = 32, HEAD = 64, COLS = Math.ceil(JAR.w / CELL) + 1, ROWS = Math.ceil((JAR.h + HEAD) / CELL) + 1;

export function createWorld(sticky = true) {
  // quiet: steps in a row in which all slimes slept. ties: pairs that touch or cling to each other, see cling.
  return {bodies: [], nextId: 1, quiet: 0, sticky, ties: []};
}

// Whether slimes cling to each other, at any time. Wakes the pile, which lies differently without it.
export function setSticky(world, on) {
  if (world.sticky === on) return;
  world.sticky = on;
  world.quiet = 0;
  for (const b of world.bodies) { b.asleep = false; b.held = b.calm = 0; }
}

export function addBody(world, level, x, y, vy) {
  const body = {id: world.nextId++, level, vx: 0, vy, landed: false, grounded: false, floored: false,
    merge: null, turnX: 1, turnY: 0, at: 0, tied: 0, fromX: x, fromY: y, nudged: false, asleep: false,
    l: 0, t: 0, rt: 0, bt: 0};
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
  b.flat = 0;                           // the `wide` it swings round
  b.ease = 0;                           // how far it has sunk in, 0 to 1
  b.calm = 0;                           // steps since then
  b.stood = false;                      // whether it was on the floor in the last step
  b.mould = new Float64Array(2 * b.n);  // how far others have moulded the rest shape, turned along with the slime
  b.moulded = 0;                        // the most of it, share of the radius
  b.offX = b.offY = 0;                  // how far the last growth has moved its middle
  b.long = 1;                           // length of the skin, share of the round one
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
  hug(world);
  for (let k = 0; k < ITERATIONS; k++) {
    for (const b of bodies) { holdArea(b); holdEdges(b); }
    holdSkins(bodies, events);
    holdCores(bodies);
    for (const b of bodies) { holdCore(b); holdLift(b); holdInJar(b, events); }
  }
  // Once more for those that lie still: a soft pile would come to rest with its skins inside each other. The sleeping
  // ones are where they will be after the step meanwhile, unless something wakes them.
  for (const b of bodies) if (b.asleep) lieBack(b);
  holdSkins(bodies, events, true);
  for (const b of bodies) if (b.asleep) lieBack(b); else if (b.ease) { holdCore(b); holdInJar(b, events); }
  for (const b of bodies) {
    finish(b);
    if (b.merge) moveCentres(b);
  }
  cling(world);
  world.quiet = !world.ties.some(tie => tie.apart) && bodies.every(b => b.asleep) ? world.quiet + 1 : 0;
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
  b.stood = b.floored;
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
  // Moulding, see CREEP_IN. The skin gets longer with it, or it could not leave the round shape.
  const {mould} = b, creep = b.tied && !b.merge && !b.asleep ? CREEP_IN * b.ease * STEP : 0;
  const fade = b.asleep || b.merge ? 1 : 1 - ROUND * STEP;
  if (!b.asleep && !b.merge) {
    let sum = 0;
    for (let i = 0, h = m - 2; i < m; h = i, i += 2) sum += Math.sqrt((p[i] - p[h]) ** 2 + (p[i + 1] - p[h + 1]) ** 2);
    b.long = Math.min(1 + SLACK, 1 + (b.long + creep * (sum / n / b.edge - b.long) - 1) * fade);
  }
  // Offset of each point from its place in the round shape: pulled to zero, and to the average of its neighbours.
  let hx = 0, hy = 0, x = 0, y = 0, most = 0;
  // Starts two points early to fill in the two before the first.
  for (let k = -4; k < m; k += 2) {
    const j = (k + 2 + m) % m;
    const jx = p[j] - b.x - t11 * rest[j] - t12 * rest[j + 1] - c * mould[j] + s * mould[j + 1];
    const jy = p[j + 1] - b.y - t21 * rest[j] - t22 * rest[j + 1] - s * mould[j] - c * mould[j + 1];
    if (k >= 0) {
      v[k] += even * ((hx + jx) / 2 - x) - pull * x;
      v[k + 1] += even * ((hy + jy) / 2 - y) - pull * y + GRAVITY * STEP + slow;
      mould[k] = (mould[k] - b.offX + creep * (c * x + s * y)) * fade;
      mould[k + 1] = (mould[k + 1] - b.offY + creep * (c * y - s * x)) * fade;
      most = Math.max(most, mould[k] * mould[k] + mould[k + 1] * mould[k + 1]);
    }
    hx = x; hy = y; x = jx; y = jy;
  }
  b.offX = b.offY = 0;
  b.moulded = Math.sqrt(most) / b.r;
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
    const k = EDGE * 0.5 * (l - b.edge * b.long) / l;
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

// Swaps the place of a slime with that before the step.
function lieBack(b) {
  const {p, x, y} = b;
  b.p = b.prev; b.prev = p;
  b.x = b.fromX; b.y = b.fromY;
  b.fromX = x; b.fromY = y;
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
// out here instead of calling findEdge and findFoot. With `calm` only slimes that lie still, and sleeping ones do
// not give way: they would be put back after the step.
function holdSkins(bodies, events, calm = false) {
  for (let k = 0; k < nears; k += 4) {
    const i = near[k + 1], b = bodies[near[k + 2]], q = b.p, m = 2 * b.n;
    const a = bodies[near[k]], p = a.p, x = p[i], y = p[i + 1];
    if (calm && (!(a.ease && b.ease) || a.asleep && b.asleep)) continue;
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
    const wa = calm && a.asleep ? 0 : a.light, wb = calm && b.asleep ? 0 : b.light;
    const share = 1 / (wa + wb * (s * s + t * t));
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
    // Their radii in this direction, with the stretch of the swing, but without lying flat until they have sunk in.
    const c = (dx * dx - dy * dy) / d, s = 2 * dx * dy / d;
    const up = Math.min(0, c), high = a.flat * (1 - a.ease) * up, low = b.flat * (1 - b.ease) * up;
    const near = a.r * (1 + a.wide * c + a.lean * s - high) + b.r * (1 + b.wide * c + b.lean * s - low)
      - (DENT + (SINK - DENT) * Math.min(a.ease, b.ease)) * Math.min(a.r, b.r);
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

// Slimes that lie against each other slowly draw closer, until their centres are as near as SINK allows.
function hug({bodies, ties}) {
  for (const tie of ties) {
    const {a, b} = tie, calm = Math.min(a.ease, b.ease);
    if (!calm) tie.hugged = 0;
    if (!tie.count || bodies[a.at] !== a || bodies[b.at] !== b || a.merge || b.merge || a.asleep && b.asleep) continue;
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.sqrt(dx * dx + dy * dy) || 1;
    const far = l - a.r - b.r + SINK * Math.min(a.r, b.r);
    tie.hugged += STEP;
    const fresh = 1 - tie.hugged / HUGGED;
    if (far <= 0 || fresh <= 0) continue;
    const wa = a.light / a.n, wb = b.light / b.n;
    const k = (a.stood && b.stood ? SNUG : 1) * calm * fresh * Math.min(HUG * far, HASTE) * STEP / l / (wa + wb);
    shift(a, dx * k * wa, dy * k * wa);
    shift(b, -dx * k * wb, -dy * k * wb);
  }
}

// Clinging, once per step after the contacts. Skins that touch lose part of their sliding and parting. A tie for every
// touching pair remembers the points in the middle of the contact; once the two have parted it draws these towards each
// other, until it is too old or too long. Merging slimes do not cling. In a world that is not sticky ties only last while
// the two touch and serve moulding alone.
const TIE = {a: 0, b: 0, i: 0, j: 0, x: 0, y: 0, count: 0, apart: 0, drawn: 0, hugged: 0, strength: 1};
let table = new Int32Array(1024);  // for two places in bodies, the higher first: the number of their tie, from 1
function cling(world) {
  const {bodies, ties, sticky} = world, n = bodies.length;
  if (n * n > table.length) table = new Int32Array(2 * n * n);
  table.fill(0, 0, n * n);
  for (let k = 0; k < n; k++) { bodies[k].at = k; bodies[k].tied = 0; }
  let kept = 0;
  for (const tie of ties) {
    const {a, b} = tie;
    if (bodies[a.at] !== a || bodies[b.at] !== b || a.merge || b.merge) continue;
    tie.count = tie.x = tie.y = 0;
    ties[kept++] = tie;
    table[Math.max(a.at, b.at) * n + Math.min(a.at, b.at)] = kept;
  }
  ties.length = kept;
  for (let k = 0; k < nears; k += 4) {
    const a = bodies[near[k]], b = bodies[near[k + 2]];
    if (a.merge || b.merge || a.asleep && b.asleep) continue;
    glue(a, near[k + 1], b, near[k + 3], ties, Math.max(a.at, b.at) * n + Math.min(a.at, b.at), sticky);
  }
  for (const tie of ties) {
    const {a, b} = tie;
    // Two sleeping slimes have not moved, so they still touch.
    if (tie.count) {
      tie.i = nearest(a, tie.x / tie.count, tie.y / tie.count);
      tie.j = nearest(b, tie.x / tie.count, tie.y / tie.count);
      tie.apart = 0;
    } else if (tie.apart || !(a.asleep && b.asleep)) tie.apart += STEP;
    a.tied++; b.tied++;
  }
  kept = 0;
  for (const tie of ties) if (sticky ? bond(tie) : !tie.apart) ties[kept++] = tie;
  ties.length = kept;
}

// Takes GLUE of the sliding and parting off point i of a and the edge g of b, if they are close, and moulds
// them.
function glue(a, i, b, g, ties, pair, sticky) {
  const q = b.p, h = g + 2 < 2 * b.n ? g + 2 : 0, x = a.p[i], y = a.p[i + 1];
  const ex = q[h] - q[g], ey = q[h + 1] - q[g + 1], long = ex * ex + ey * ey || 1;
  let t = ((x - q[g]) * ex + (y - q[g + 1]) * ey) / long;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = x - q[g] - t * ex, dy = y - q[g + 1] - t * ey;
  const gap = Math.sqrt(dx * dx + dy * dy), calm = Math.min(a.ease, b.ease), out = dx * ey - dy * ex > 0;
  // Skins that lie still fill the gap between them, and give way where they overlap.
  if (calm && gap > (out ? SEAM : LAP)) {
    const k = (out ? FILL : GIVE) * calm * STEP;
    grow(a, i, -k * dx, -k * dy);
    grow(b, g, (1 - t) * k * dx, (1 - t) * k * dy);
    grow(b, h, t * k * dx, t * k * dy);
  }
  if (gap > NEAR) return;
  if (!table[pair]) {
    table[pair] = ties.push({...TIE, a, b});
  }
  const tie = ties[table[pair] - 1], v = a.v, w = b.v, s = 1 - t;
  tie.count++; tie.x += x; tie.y += y;
  if (!sticky) return;
  let vx = v[i] - s * w[g] - t * w[h], vy = v[i + 1] - s * w[g + 1] - t * w[h + 1];
  // Coming closer is left alone, and so are skins that still press into each other. ey, -ex points out of the edge.
  const away = vx * ey - vy * ex;
  if (away < 0 || dx * ey - dy * ex < 0) { vx -= away * ey / long; vy += away * ex / long; }
  const wa = a.light, wb = b.light, k = GLUE / (wa + wb * (s * s + t * t));
  push(a, i, -k * wa * vx, -k * wa * vy);
  push(b, g, k * wb * s * vx, k * wb * s * vy);
  push(b, h, k * wb * t * vx, k * wb * t * vy);
}

// Changes the speed of one point, and that of the whole slime with it.
function push(b, i, x, y) {
  b.v[i] += x; b.v[i + 1] += y;
  b.vx += x / b.n; b.vy += y / b.n;
}

// Lets the rest shape grow towards x, y at point i.
function grow(b, i, x, y) {
  if (b.asleep) return;
  const gx = b.turnX * x + b.turnY * y, gy = b.turnX * y - b.turnY * x;
  b.mould[i] += gx; b.mould[i + 1] += gy;
  b.offX += gx / b.n; b.offY += gy / b.n;
}

function nearest(b, x, y) {
  let best = Infinity, i = 0;
  for (let k = 0; k < 2 * b.n; k += 2) {
    const d = (b.p[k] - x) * (b.p[k] - x) + (b.p[k + 1] - y) * (b.p[k + 1] - y);
    if (d < best) { best = d; i = k; }
  }
  return i;
}

// Holds two joined slimes to each other like thick goo: whatever moves them past or away from each other is slowed,
// however little it is, but never stopped. Returns false once they let go.
function bond(tie) {
  const {a, b} = tie;
  if (a.asleep && b.asleep && !tie.apart) return true;
  if (tie.count) tie.strength = 1;
  else if (!draw(tie)) return false;
  const dx = b.x - a.x, dy = b.y - a.y;
  let vx = b.vx - a.vx, vy = b.vy - a.vy;
  // Coming closer is left alone.
  const near = Math.min(0, (vx * dx + vy * dy) / (dx * dx + dy * dy || 1));
  vx -= near * dx; vy -= near * dy;
  const wa = a.light / a.n, wb = b.light / b.n;
  const speed = Math.sqrt(vx * vx + vy * vy), hold = tie.strength * (speed < CREEP ? FIRM : HOLD);
  const share = 1 - (1 - hold) ** (1 / Math.max(a.tied, b.tied));
  const k = Math.min(share, TOW / (speed || 1)) / (wa + wb);
  carry(a, k * wa * vx, k * wa * vy);
  carry(b, -k * wb * vx, -k * wb * vy);
  return true;
}

// Changes the speed of a slime as a whole.
function carry(b, x, y) {
  const {v, n} = b;
  for (let i = 0; i < 2 * n; i += 2) { v[i] += x; v[i + 1] += y; }
  b.vx += x; b.vy += y;
}

// Draws the two ends of a tie together. Returns false once it lets go. All ties of a slime share its weight.
function draw(tie) {
  const {a, b, i, j} = tie, x = b.p[j] - a.p[i], y = b.p[j + 1] - a.p[i + 1], d = Math.sqrt(x * x + y * y);
  const r = Math.min(a.r, b.r);
  // A bond ages only while it is stretched.
  if (d < CLOSE * r) tie.apart = 0;
  if (tie.apart >= LIFE || d >= LONGEST * r) return false;
  tie.strength = (1 - tie.apart / LIFE) * (1 - d / (LONGEST * r));
  // Drawing at skins this near would make them touch, spring back and be drawn again without end.
  if (d < CLOSE * r / 2) return true;
  // Else ties would keep a resting pile awake.
  if (a.asleep && b.asleep || Math.min(a.held, b.held) > IDLE) return true;
  // Something else at one of the ends has come between the two.
  if (a.pressed[i >> 1] || b.pressed[j >> 1]) return false;
  if (!d) return true;
  const small = a.light / a.n > b.light / b.n ? a : b;
  // A bond tires: drawing two slimes together that the pile keeps parting would go on for ever.
  tie.drawn += STEP;
  const fresh = Math.max(0, 1 - tie.drawn / (TIRED * LIFE));
  const unit = fresh * tie.strength * GRAVITY * STEP / d;
  const force = PULL * unit * small.n / small.light / Math.max(a.tied, b.tied);
  tug(a, i, x, y, force * a.light, STRETCH * unit);
  tug(b, j, -x, -y, force * b.light, STRETCH * unit);
  return true;
}

// Pulls a slime along x, y by its point i: `force` moves it as a whole, `stretch` only draws out the skin there.
function tug(b, i, x, y, force, stretch) {
  const {v, n} = b, m = 2 * n, f = force + stretch;
  // Half of it at the point itself, a quarter at those beside it.
  for (let k = -2; k <= 2; k += 2) {
    const j = (i + k + m) % m, part = k ? f / 4 : f / 2;
    v[j] += part * x; v[j + 1] += part * y;
  }
  for (let k = 0; k < m; k += 2) { v[k] -= stretch / n * x; v[k + 1] -= stretch / n * y; }
  b.vx += force / n * x; b.vy += force / n * y;
}

// The bonds of slimes that touch and the gooey threads between those that have parted, for drawing: the ids of the two,
// a place on the skin of each (ax, ay and bx, by) and the strength from 1 down to 0. None if the world is not sticky.
export function threads(world) {
  const {ties, bodies, sticky} = world;
  if (!sticky) return [];
  return ties.filter(({a, b}) => bodies.includes(a) && bodies.includes(b))
    .map(({a, b, i, j, strength}) => (
      {a: a.id, b: b.id, ax: a.p[i], ay: a.p[i + 1], bx: b.p[j], by: b.p[j + 1], strength}));
}

// Pairs of ids of slimes of any level that touch or have just touched (MET), the closest pair (for its size) first.
// Merging ones are left out.
export function contacts(world) {
  const free = world.bodies.filter(b => !b.merge), pairs = [];
  for (const b of free) findBox(b, MET);
  for (let j = 1; j < free.length; j++) for (let i = 0; i < j; i++) {
    const a = free[i], b = free[j];
    if (!meet(a, b)) continue;
    const nearer = (b.vx - a.vx) * (b.x - a.x) + (b.vy - a.vy) * (b.y - a.y) < 0, gap = nearer ? TOUCH : MET;
    if (!touches(a, b, gap) && !touches(b, a, gap)) continue;
    pairs.push({ids: [a.id, b.id], far: Math.hypot(a.x - b.x, a.y - b.y) / (a.r + b.r)});
  }
  return pairs.sort((a, b) => a.far - b.far).map(pair => pair.ids);
}

function touches(a, b, gap) {
  const {p, n} = a;
  let edge = 0;
  for (let i = 0; i < 2 * n; i += 2) {
    const x = p[i], y = p[i + 1];
    if (x < b.l || x > b.rt || y < b.t || y > b.bt) continue;
    edge = findEdge(b, x, y, edge);
    if (within >= 0 || within > -gap && findFoot(b, edge, x, y) <= gap) return true;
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
  const most = FRICTION * depth + GLASS * Math.abs(t), back = Math.min(Math.max(t, -most), most);
  p[i] += ny * back;
  p[i + 1] -= nx * back;
}

// The slow swing. dx, dy is how much the speed of the slime has just changed: a hit stretches it across that direction.
// Returns whether the swing has died down.
function swing(b, dx, dy) {
  const hit = Math.sqrt(dx * dx + dy * dy), beat = 2 * Math.PI / (SWING + SLOWER * b.r);
  const crowded = b.pressed.includes(1);
  const flat = b.flat = b.grounded ? (b.floored ? SAG : PILE) * b.r / (b.r + SLIGHT) : 0;
  if (!b.asleep) {
    const tire = 1 - 2 * (crowded ? CROWDED : FADE) * STEP;
    b.wideWay = (b.wideWay - beat * beat * (b.wide - flat) * STEP) * tire;
    b.leanWay = (b.leanWay - beat * beat * b.lean * STEP) * tire;
    b.wide += b.wideWay * STEP; b.lean += b.leanWay * STEP;
  }
  if (hit > MILD) {
    const k = SPLASH * (hit - MILD) / hit / hit;
    b.wide += k * (dy * dy - dx * dx); b.lean -= k * 2 * dx * dy;
  }
  const off = b.wide - flat, size = Math.sqrt(off * off + b.lean * b.lean);
  if (size > MOST) { b.wide = flat + off * (MOST / size); b.lean *= MOST / size; }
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
  // While it moves it is held off its neighbours, see EASE.
  const pace = b.grounded ? Math.sqrt(vx * vx + vy * vy) / n : Infinity;
  if (pace < SLOW) b.ease = Math.min(1, b.ease + STEP / EASE);
  else if (pace > BRISK) b.ease = Math.max(0, b.ease - STEP / STIR);
  const eased = b.merge || swing(b, vx / n - b.vx, vy / n - b.vy) && (b.ease === 1 || b.held >= HELD);
  // On the floor slimes go on moulding until their skin has stopped; higher up that would keep a full jar awake.
  const slow = fastest < STILL * STILL && !(b.floored && b.tied), shaped = b.tied || b.moulded < SMOOTHED;
  if (b.grounded && !b.merge && eased && shaped && (calm || slow)) {
    p.set(prev);
    v.fill(0);
    findCentre(b);
    b.vx = b.vy = 0;
    b.asleep = true;
    // From now on only a real push wakes it.
    b.held = Math.max(b.held, HELD);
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
  const stop = b.floored ? HALT : BRAKE;
  const glide = Math.exp(-(b.floored ? DRAG : ROLL) * STEP) - stop * STEP / (Math.abs(vx) + 1e-9);
  const roll = b.grounded ? Math.max(0, glide) : 1;
  const bounce = b.grounded ? Math.exp(-(vy < 0 ? HOP : BOUNCE) * STEP) : 1;
  const keep = Math.exp(-2 * WOBBLE * Math.sqrt(SHAPE * GRAVITY / (b.r + SMALL)) * STEP);
  for (let i = 0; i < 2 * n; i += 2) {
    const tx = -spin * (p[i + 1] - b.y), ty = spin * (p[i] - b.x);
    const k = pressed[i >> 1] ? keep * SOFT : keep;
    v[i] = (vx + tx) * roll + (v[i] - vx - tx) * k;
    v[i + 1] = vy * bounce + ty * roll + (v[i + 1] - vy - ty) * k;
  }
  b.vx = vx * roll; b.vy = vy * bounce;
}

/* ---------- saving ---------- */
const plain = o =>
  Object.fromEntries(Object.entries(o).map(([key, v]) => [key, ArrayBuffer.isView(v) ? Array.from(v) : v]));

// The world between two steps as plain data for JSON. Leaves out the round rest shape, prev and give, which every step
// sets anew, and the ties of slimes that are gone, which would not outlast the next step.
export function saveWorld({nextId, quiet, sticky, bodies, ties}) {
  const place = new Map(bodies.map((b, i) => [b, i]));
  return {nextId, quiet, sticky,
    bodies: bodies.map(b => {
      const {prev, give, rest, ...data} = plain(b);
      return b.merge ? {...data, rest, merge: plain(b.merge)} : data;
    }),
    ties: ties.filter(({a, b}) => place.has(a) && place.has(b))
      .map(tie => ({...tie, a: place.get(tie.a), b: place.get(tie.b)}))};
}

// A world that goes on from there bit for bit. Throws if anything in the data is missing or broken.
export function loadWorld(data) {
  const world = {...createWorld(), ...restore({nextId: 0, quiet: 0, sticky: true}, data)};
  world.bodies = data.bodies.map(loadBody);
  world.ties = data.ties.map(from => {
    const tie = restore(TIE, from), a = world.bodies[tie.a], b = world.bodies[tie.b];
    if (!a || !b) throw new Error('a tie without its slimes');
    return {...tie, a, b};
  });
  return world;
}

function loadBody(data) {
  if (!RADII[data.level]) throw new Error('no such level');
  // Fresh slimes show which parts there have to be, and of what kind.
  const world = createWorld();
  for (const x of [50, 76]) addBody(world, 0, x, 0, 0);
  startMerge(world, 1, 2, 1);
  const {merge: joint} = world.bodies[0], {merge: none, prev, rest, ...like} = addBody(world, data.level, 0, 0, 0);
  const merge = data.merge && restore(joint, data.merge);
  const b = {rest, ...restore(merge ? {...like, rest} : like, data), merge};
  const m = 2 * (merge ? b.n : like.n);
  if ([b.p, b.v, b.spot, b.mould, b.rest].some(a => a.length !== m) || b.n !== m / 2 || b.pressed.length !== b.n
    || merge && (merge.angle.length !== b.n || merge.far.length !== b.n)) throw new Error('a skin of the wrong length');
  // Merging takes memory by the length of the skin, and a rest shape stretched by 1 or more has none.
  if (b.p.some(v => Math.abs(v) > 1e4) || Math.hypot(b.wide, b.lean) >= 1) throw new Error('a slime out of all bounds');
  b.prev = b.p.slice();
  return b;
}

// The parts of `like`, taken from `data`: numbers, booleans and typed arrays.
function restore(like, data) {
  return Object.fromEntries(Object.entries(like).map(([key, old]) => {
    const v = data[key], list = ArrayBuffer.isView(old);
    if (list ? !Array.isArray(v) || !v.every(Number.isFinite)
      : typeof v !== typeof old || typeof v === 'number' && !Number.isFinite(v)) throw new Error(`broken: ${key}`);
    return [key, list ? old.constructor.from(v) : v];
  }));
}
