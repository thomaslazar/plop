// Merging of two soft bodies. Pure, like body.js.
// Both rings are opened where they touch and tied into one, which from then on is an ordinary body with a rest shape
// that changes: from the outline of the pair to a circle. Seen from the point of contact both shapes are star-shaped,
// and so is every shape in between, which is why the skin does not cross itself.

import {RADII, STEP, JAR, CORE, ORDER, TOUCH, ringRadius, setSize, setSkin, removeBody, event, findEdge, findFoot,
  within, footX, footY} from './body.js';

const MERGE = 0.3;      // seconds from the first touch to one round slime
const SWELL = 0.12;     // seconds the biggest pair goes on swelling before it vanishes
const NECK = 0.25;      // half the width of the neck at the start of a merge, share of the radius
const PLOP = [72, 84];  // radius of the biggest pair when it has joined, and when it vanishes
const CARRY = 400;      // top speed of a joined slime, units/s
const SHOCK = 160;      // how hard a plop shakes the others, units/s
const TURNS = 24;       // directions tried on each side for the line between two slimes
const LEAST = 0.02;     // smallest angle between neighbouring points of a merging slime, in radians

// Joins two touching slimes into one of the given level, or into a plop if level is null. Returns false if one of them
// is unknown or already merging. The joined slime keeps idA and takes the place of the pair at once. While it merges,
// body.level is already the new level, the outline has more points than usual, and body.merge holds t (0 to 1) and the
// centres of the two old slimes (ax, ay and bx, by), which move together. Then body.merge is null again.
export function startMerge(world, idA, idB, level) {
  const {bodies} = world, a = bodies.find(b => b.id === idA), b = bodies.find(b => b.id === idB);
  if (!a || !b || a === b || a.merge || b.merge) return false;
  const c = findContact(a, b), ringA = openRing(a, c, 1), ringB = openRing(b, c, -1);
  const p = Float64Array.from([...ringA, ...ringB]), n = p.length / 2, r = level === null ? PLOP[0] : RADII[level];
  let vx = (a.vx + b.vx) / 2, vy = (a.vy + b.vy) / 2;
  const slow = Math.min(1, CARRY / (Math.hypot(vx, vy) || 1));
  vx *= slow; vy *= slow;
  const joined = {...a, level: level ?? a.level, landed: a.landed || b.landed, n, r, core: 0, vx, vy,
    turnX: 1, turnY: 0, rest: new Float64Array(2 * n)};
  setSkin(joined, p, p.map((_, i) => i % 2 ? vy : vx));
  joined.hubX = c.x - joined.x; joined.hubY = c.y - joined.y;
  // The outline as angle and distance from the point of contact.
  const angle = new Float64Array(n), far = new Float64Array(n);
  let start = 0;
  for (let i = 0; i < n; i++) {
    const x = p[2 * i] - c.x, y = p[2 * i + 1] - c.y, last = i ? angle[i - 1] : 0, turn = Math.atan2(y, x) - last;
    far[i] = Math.hypot(x, y);
    // Always onwards, so that the points stay in order.
    angle[i] = i ? last + Math.max(LEAST, Math.atan2(Math.sin(turn), Math.cos(turn))) : turn;
    start += (angle[i] - 2 * Math.PI * i / n) / n;
  }
  joined.merge = {t: 0, step: 0, steps: Math.round((MERGE + (level === null ? SWELL : 0)) / STEP), plop: level === null,
    left: 1, angle, far, start, area: a.area + b.area,
    fromAX: a.x - joined.x, fromAY: a.y - joined.y, fromBX: b.x - joined.x, fromBY: b.y - joined.y,
    ax: a.x, ay: a.y, bx: b.x, by: b.y};
  world.bodies = bodies.filter(o => o !== b).map(o => o === a ? joined : o);
  return true;
}

// Middle of the shared edge of two slimes, and the direction from a to b that parts them best there.
function findContact(a, b) {
  let x = 0, y = 0, count = 0, best = Infinity, close;
  for (const [s, o] of [[a, b], [b, a]]) for (let i = 0; i < 2 * s.n; i += 2) {
    const px = s.p[i], py = s.p[i + 1], d = findFoot(o, findEdge(o, px, py, 0), px, py);
    const mx = (px + footX) / 2, my = (py + footY) / 2;
    if (d < best) { best = d; close = {x: mx, y: my}; }
    if (d <= TOUCH || within >= 0) { x += mx; y += my; count++; }
  }
  const c = count ? {x: x / count, y: y / count} : close, middle = Math.atan2(b.y - a.y, b.x - a.x);
  best = Infinity;
  for (let k = -TURNS; k <= TURNS; k++) {
    const angle = middle + k * Math.PI / 2 / TURNS, nx = Math.cos(angle), ny = Math.sin(angle);
    // How far points lie on the wrong side of the line; a small turn is preferred among equals.
    let wrong = Math.abs(k) / TURNS;
    for (const [s, side] of [[a, 1], [b, -1]]) for (let i = 0; i < 2 * s.n; i += 2) {
      wrong += Math.max(0, side * ((s.p[i] - c.x) * nx + (s.p[i + 1] - c.y) * ny)) ** 2;
    }
    if (wrong < best) { best = wrong; c.nx = nx; c.ny = ny; }
  }
  return c;
}

// The points of a ring from one side of the contact round to the other, without those at the contact itself.
// side is 1 for the slime behind the contact, -1 for the one in front of it.
function openRing(b, c, side) {
  const {p, n} = b, m = 2 * n, ring = [], dist = i => Math.hypot(p[i] - c.x, p[i + 1] - c.y);
  let k = 0;
  for (let i = 2; i < m; i += 2) if (dist(i) < dist(k)) k = i;
  let first = (k + 2) % m, last = (k + m - 2) % m;
  while (dist(first) < NECK * b.r) first = (first + 2) % m;
  while (dist(last) < NECK * b.r) last = (last + m - 2) % m;
  for (let i = first; ; i = (i + 2) % m) {
    // Keeps the two sides of the notch apart: they lay on each other.
    const x = p[i] - c.x, y = p[i + 1] - c.y, across = x * c.ny - y * c.nx;
    const over = Math.max(0, side * (x * c.nx + y * c.ny) + 0.3 + 0.06 * across * across / b.r);
    ring.push(p[i] - side * over * c.nx, p[i + 1] - side * over * c.ny);
    if (i === last) return ring;
  }
}

// Moves the rest shape of a merging slime on.
export function morph(b) {
  const m = b.merge, {rest, n} = b, whole = Math.round(MERGE / STEP);
  m.step++;
  m.t = m.step / m.steps;
  // The neck fills in quickly at first, then the two halves follow.
  const t = Math.min(1, m.step / whole), e = t * t * (3 - 2 * t), neck = t * (2 - t);
  m.left = 1 - e;
  const r = m.plop ? PLOP[0] + (PLOP[1] - PLOP[0]) * Math.max(0, m.step - whole) / (m.steps - whole) : b.r;
  const ring = ringRadius(r, n), {turnX: c, turnY: s} = b;
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) {
    const a = m.angle[i] + neck * (m.start + 2 * Math.PI * i / n - m.angle[i]), far = m.far[i];
    const d = far + (far < ring ? neck : e) * (ring - far);
    rest[2 * i] = d * Math.cos(a); rest[2 * i + 1] = d * Math.sin(a);
    x += rest[2 * i] / n; y += rest[2 * i + 1] / n;
  }
  for (let i = 0; i < 2 * n; i += 2) { rest[i] -= x; rest[i + 1] -= y; }
  b.edge = 0;
  for (let i = 0, h = 2 * n - 2; i < 2 * n; h = i, i += 2) {
    b.edge += Math.hypot(rest[i] - rest[h], rest[i + 1] - rest[h + 1]) / n;
  }
  // The rest shape holds a circle of e * ring round the hub; the core round the centre has to fit in it.
  b.core = Math.max(0, Math.min(CORE * r * e, 0.8 * (e * ring - Math.hypot(x, y))));
  b.order = Math.max(ORDER / n * e, LEAST);
  b.hubX = s * y - c * x; b.hubY = -s * x - c * y;
  b.area = m.area + e * (Math.PI * r * r - m.area);
}

// The two old centres, on their way to the new one.
export function moveCentres(b) {
  const m = b.merge, {left} = m, {turnX: c, turnY: s} = b;
  m.ax = b.x + left * (c * m.fromAX - s * m.fromAY); m.ay = b.y + left * (s * m.fromAX + c * m.fromAY);
  m.bx = b.x + left * (c * m.fromBX - s * m.fromBY); m.by = b.y + left * (s * m.fromBX + c * m.fromBY);
}

export function endMerge(world, b, events) {
  if (b.merge.plop) {
    events.push(event('plop', b));
    removeBody(world, b.id);
    for (const o of world.bodies) shake(o, b.x, b.y);
    return;
  }
  // The usual number of points, spread evenly along the ring.
  const {p, v, n} = b;
  b.merge = null;
  setSize(b, b.level);
  const pick = a => b.rest.map((_, i) => {
    const s = (i >> 1) * n / b.n, k = Math.floor(s), h = i % 2;
    return a[2 * k + h] + (s - k) * (a[2 * ((k + 1) % n) + h] - a[2 * k + h]);
  });
  setSkin(b, pick(p), pick(v));
  events.push(event('merged', b));
}

// Sends a wobble through a slime: squeezes it in the direction of x, y without moving it as a whole.
function shake(b, x, y) {
  b.calm = 0;
  const {p, v, n} = b, dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
  const k = SHOCK / b.r * Math.max(0, 1 - d / JAR.h);
  for (let i = 0; i < 2 * n; i += 2) {
    const along = (p[i] - b.x) * ux + (p[i + 1] - b.y) * uy, across = (p[i + 1] - b.y) * ux - (p[i] - b.x) * uy;
    v[i] -= k * (along * ux + across * uy);
    v[i + 1] -= k * (along * uy - across * ux);
  }
}
