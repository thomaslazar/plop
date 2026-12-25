// Soft bodies: each slime is a ring of points moved by position-based dynamics.
// Pure: no DOM, no storage, no randomness.
// x runs from 0 to JAR.w, y points down, 0 is the rim. The side walls go on above the rim without limit.

export const JAR = {w: 296, h: 360, line: 24, corner: 46};
export const RADII = [13, 17, 22, 28, 35, 43, 52, 62, 74];
export const STEP = 1 / 120;

const GRAVITY = 2900;   // units/s², a fall from the rim to the floor takes half a second
const ITERATIONS = 4;
const SHAPE = 17;       // pull to the rest shape, in multiples of GRAVITY / radius, so all sizes sag alike
const WOBBLE = 0.1;     // damping ratio of the wobble: lower jiggles longer
const EDGE = 0.1;       // how firmly an edge returns to its length, per iteration
const CORE = 0.6;       // firm core, share of the radius
const SMOOTH = 0.5;     // evens out dents between neighbouring points
const FRICTION = 0.4;
const DRAG = 25;        // slows sliding and rolling on the floor, per second
const BOUNCE = 4;       // slows bouncing on the floor, per second
const STILL = 5;        // a slime with no point faster than this stays put, units/s

export function createWorld() {
  return {bodies: [], nextId: 1};
}

export function addBody(world, level, x, y, vy) {
  const n = 12 + 2 * level, r = RADII[level];
  // The ring encloses the same area as the circle, so its points lie slightly outside it.
  const ring = r * Math.sqrt(2 * Math.PI / (n * Math.sin(2 * Math.PI / n)));
  const body = {
    id: world.nextId++, level, r, n, landed: false, grounded: false,
    p: new Float64Array(2 * n),     // points, flat x, y
    prev: new Float64Array(2 * n),  // points before the step
    v: new Float64Array(2 * n),
    rest: new Float64Array(2 * n),  // round shape around 0, 0
    area: Math.PI * r * r,
    edge: 2 * ring * Math.sin(Math.PI / n),
    x: Math.min(Math.max(x, ring), JAR.w - ring), y, vy,
  };
  for (let i = 0; i < n; i++) {
    const a = 2 * Math.PI * i / n;
    body.rest[2 * i] = ring * Math.cos(a);
    body.rest[2 * i + 1] = ring * Math.sin(a);
    body.p[2 * i] = body.x + body.rest[2 * i];
    body.p[2 * i + 1] = y + body.rest[2 * i + 1];
    body.v[2 * i + 1] = vy;
  }
  world.bodies.push(body);
  return body;
}

export function removeBody(world, id) {
  world.bodies = world.bodies.filter(b => b.id !== id);
}

// The live points of the skin, flat x, y: read only, copy to keep.
export const outline = body => body.p;
export const centre = body => ({x: body.x, y: body.y});
export function top(body) {
  let y = Infinity;
  for (let i = 1; i < body.p.length; i += 2) if (body.p[i] < y) y = body.p[i];
  return y;
}

// Moves the world on by STEP and returns what happened:
// {type: 'land', id, level, x, y, speed}: first touch of the floor; x, y is the centre, speed the downward speed.
export function step(world) {
  const events = [], {bodies} = world;
  for (const b of bodies) predict(b);
  for (let k = 0; k < ITERATIONS; k++) for (const b of bodies) {
    holdArea(b);
    holdEdges(b);
    holdCore(b);
    holdInJar(b, events);
  }
  for (const b of bodies) finish(b);
  return events;
}

function findCentre(b) {
  const {p, n} = b;
  let x = 0, y = 0;
  for (let i = 0; i < 2 * n; i += 2) { x += p[i]; y += p[i + 1]; }
  b.x = x / n; b.y = y / n;
}

// Gravity and the springs of the skin, then movement. The springs use the shape from before the movement: taking the
// shape after it would eat up the wobble of the small slimes.
function predict(b) {
  const {p, prev, v, rest, n} = b, m = 2 * n;
  b.grounded = false;
  // The turn that fits the round shape best to the skin.
  let c = 0, s = 0;
  for (let i = 0; i < m; i += 2) {
    const x = p[i] - b.x, y = p[i + 1] - b.y;
    c += rest[i] * x + rest[i + 1] * y;
    s += rest[i] * y - rest[i + 1] * x;
  }
  const l = Math.sqrt(c * c + s * s) || 1, pull = SHAPE * GRAVITY / b.r * STEP, even = SMOOTH / STEP;
  c /= l; s /= l;
  // Offset of each point from its place in the round shape: pulled to zero, and to the average of its neighbours.
  let hx = 0, hy = 0, x = 0, y = 0;
  // Starts two points early to fill in the two before the first.
  for (let k = -4; k < m; k += 2) {
    const j = (k + 2 + m) % m;
    const jx = p[j] - b.x - c * rest[j] + s * rest[j + 1], jy = p[j + 1] - b.y - s * rest[j] - c * rest[j + 1];
    if (k >= 0) {
      v[k] += even * ((hx + jx) / 2 - x) - pull * x;
      v[k + 1] += even * ((hy + jy) / 2 - y) - pull * y + GRAVITY * STEP;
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
  const {p, n} = b, r = CORE * b.r, c = Math.max(JAR.corner, r), inner = c - r;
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
}

// Puts every point that left the jar back on its nearest wall, corner or floor.
function holdInJar(b, events) {
  const {p, n} = b, c = JAR.corner, floor = JAR.h - c;
  for (let i = 0; i < 2 * n; i += 2) {
    const wall = Math.min(Math.max(p[i], 0), JAR.w);
    if (p[i + 1] <= floor && p[i] !== wall) {
      rub(b, i, 1, 0, Math.abs(p[i] - wall));
      p[i] = wall;
    }
    // Friction may just have moved the point down into the corner, so this check always runs.
    const cx = Math.min(Math.max(p[i], c), JAR.w - c);
    let dx = p[i] - cx, dy = p[i + 1] - floor, l = Math.sqrt(dx * dx + dy * dy);
    if (dy <= 0 || l <= c) continue;
    b.grounded = true;
    // The lower half of a rounded corner counts as floor, the upper half as wall.
    if (!b.landed && dy >= Math.abs(dx)) {
      b.landed = true;
      events.push({type: 'land', id: b.id, level: b.level, x: b.x, y: b.y, speed: Math.max(0, b.vy)});
    }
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

// New speeds from the movement. The wobble is always damped, moving and turning as a whole only on the floor.
function finish(b) {
  const {p, prev, v, n} = b;
  findCentre(b);
  let vx = 0, vy = 0, spin = 0, size = 0, fastest = 0;
  for (let i = 0; i < 2 * n; i += 2) {
    v[i] = (p[i] - prev[i]) / STEP; v[i + 1] = (p[i + 1] - prev[i + 1]) / STEP;
    vx += v[i]; vy += v[i + 1];
    fastest = Math.max(fastest, v[i] * v[i] + v[i + 1] * v[i + 1]);
  }
  if (b.grounded && fastest < STILL * STILL) {
    p.set(prev);
    v.fill(0);
    findCentre(b);
    b.vx = b.vy = 0;
    return;
  }
  vx /= n; vy /= n;
  for (let i = 0; i < 2 * n; i += 2) {
    const x = p[i] - b.x, y = p[i + 1] - b.y;
    spin += x * v[i + 1] - y * v[i];
    size += x * x + y * y;
  }
  spin /= size;
  const roll = b.grounded ? Math.exp(-DRAG * STEP) : 1, bounce = b.grounded ? Math.exp(-BOUNCE * STEP) : 1;
  const keep = Math.exp(-2 * WOBBLE * Math.sqrt(SHAPE * GRAVITY / b.r) * STEP);
  for (let i = 0; i < 2 * n; i += 2) {
    const tx = -spin * (p[i + 1] - b.y), ty = spin * (p[i] - b.x);
    v[i] = (vx + tx) * roll + (v[i] - vx - tx) * keep;
    v[i + 1] = vy * bounce + ty * roll + (v[i + 1] - vy - ty) * keep;
  }
  b.vx = vx * roll; b.vy = vy * bounce;
}
