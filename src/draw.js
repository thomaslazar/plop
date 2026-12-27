// Draws the game: the jar, and slimes as wet, see-through jelly. No game rules here.
// The light inside, the bubbles and the highlight are not painted on: they are worked out in every frame from the live
// outline, and what is inside swings a little behind the skin.

import {JAR, RADII, STEP, outline, threads, spawnY, landingY, startX, setSize} from './body.js';

// Smallest to biggest: cyan, pink, yellow, violet, lime, red, blue, orange, mint, raspberry.
const HUES = [190, 332, 47, 268, 80, 3, 216, 27, 158, 338];
const DEEP = [,,,,,,,,, 0.7];  // darker than the others by this, or raspberry would look like pink
const ABOVE = 78, AROUND = 8;  // room over the rim, and beside and under the jar, in jar units
const PAGE = ['#FFF7F2', '#FFE6EA'], INSIDE = 'rgba(255,255,255,.65)', GLASS = '#E8A9B8', AIM = '#D25A78';
const BLEND = 0.8;       // seconds in which a merged slime takes on its new colour; the merge itself takes 0.3
const SWAY = 18;         // how fast what is inside swings, radians/s
const CALM = 4.5;        // how fast that dies down, per second
const SLOSH = 0.25;      // furthest the inside gets from its place, share of the radius
const FADE = 10;         // steps in which a thread appears, or goes once its slimes have let go
const TOUCHING = 2.5;    // skins closer than this count as touching, in jar units
const MOUTH = 0.6;       // how far apart the skins are where the goo in a notch ends, share of the smaller radius
const WAIST = 0.75;      // how thick a thread is in the middle at first, share of its ends
export const GOOS = ['melt', 'web', 'strings'];  // looks of the goo to choose from, the usual one first
const TOPLEFT = -2.23;   // direction of the highlight
const TAU = 2 * Math.PI;

/* ---------- colours ---------- */
function rgb(h, s, l) {  // from degrees and percent
  const a = s / 100 * Math.min(l, 100 - l) / 100;
  return [0, 8, 4].map(n => {
    const k = (n + h / 30) % 12;
    return 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  });
}
const css = (c, a) => `rgba(${c.map(Math.round)},${a})`;
// The colours of a slime: light inside, body, towards the skin, bright rim, skin.
const TONES = HUES.map((h, i) => [[98, 80], [90, 66], [80, 53], [100, 91], [80, 47]]
  .map(([s, l]) => rgb(h, s, l * (DEEP[i] ?? 1))));
const INK = HUES.map(h => css(rgb(h, 60, 17), 1)), CHEEK = HUES.map(h => css(rgb((h + 348) % 360, 95, 52), 0.45));
const SKIN = TONES.map(t => css(t[4], 0.75)), RIM = TONES.map(t => css(t[3], 0.6));
const mix = (a, b, t) => a.map((c, i) => c.map((v, k) => v + t * (b[i][k] - v)));
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/* ---------- shape ---------- */
// The ellipse that fits an outline round x, y best, as the symmetric matrix [xx, xy, yy] that makes it from a circle of
// radius 1. A circle of radius r gives [r, 0, r].
export function ellipse(p, x, y) {
  let area = 0, xx = 0, xy = 0, yy = 0;
  let ax = p[p.length - 2] - x, ay = p[p.length - 1] - y;
  for (let i = 0; i < p.length; i += 2) {
    const bx = p[i] - x, by = p[i + 1] - y, c = ax * by - bx * ay;
    area += c / 2;
    xx += c * (ax * ax + ax * bx + bx * bx) / 12;
    yy += c * (ay * ay + ay * by + by * by) / 12;
    xy += c * (2 * ax * ay + ax * by + bx * ay + 2 * bx * by) / 24;
    ax = bx; ay = by;
  }
  xx *= 4 / area; xy *= 4 / area; yy *= 4 / area;
  // The square root of the matrix.
  const d = Math.sqrt(Math.max(0, xx * yy - xy * xy)), t = Math.sqrt(xx + yy + 2 * d);
  return [(xx + d) / t, xy / t, (yy + d) / t];
}

// How far it is from x, y inside an outline to its skin in the direction dx, dy (of length 1), at most `most`.
export function reach(p, x, y, dx, dy, most = Infinity) {
  // Only edges with their ends on different sides of the line count.
  let ax = p[p.length - 2] - x, ay = p[p.length - 1] - y, a = ax * dy - ay * dx;
  for (let i = 0; i < p.length; i += 2) {
    const bx = p[i] - x, by = p[i + 1] - y, b = bx * dy - by * dx;
    if (a <= 0 !== b <= 0) {
      const u = a / (a - b), d = (ax + u * (bx - ax)) * dx + (ay + u * (by - ay)) * dy;
      if (d > 0 && d < most) most = d;
    }
    ax = bx; ay = by; a = b;
  }
  return most;
}

// The point of an outline nearest to x, y, as its place in the array.
function closest(p, x, y) {
  let best = Infinity, i = 0;
  for (let k = 0; k < p.length; k += 2) {
    const d = (p[k] - x) ** 2 + (p[k + 1] - y) ** 2;
    if (d < best) { best = d; i = k; }
  }
  return i;
}

// Finds the place on the two edges at point j of an outline that is nearest to x, y. The results are in these: the
// place, how far away it is (below 0 inside) and the direction of the outline there.
let footX, footY, footGap, footDx, footDy;
function findFoot(x, y, q, j) {
  const m = q.length;
  let best = Infinity;
  for (let e = 0, h = (j || m) - 2; e < 2; e++, h = j) {
    const k = h + 2 < m ? h + 2 : 0, ex = q[k] - q[h], ey = q[k + 1] - q[h + 1], long = ex * ex + ey * ey || 1;
    let t = ((x - q[h]) * ex + (y - q[h + 1]) * ey) / long;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - q[h] - t * ex, dy = y - q[h + 1] - t * ey, d = dx * dx + dy * dy;
    if (d >= best) continue;
    const l = Math.sqrt(long);
    best = d;
    footX = x - dx; footY = y - dy; footDx = ex / l; footDy = ey / l;
    footGap = ex * dy - ey * dx > 0 ? -Math.sqrt(d) : Math.sqrt(d);
  }
}

// Follows the skins of two slimes from where they are closest, points i and j, one way round until they are `wide`
// apart, or for `most` from where they part. Returns both skins up to there as flat x, y (a and b, which end with the
// feet of the goo), the directions back along them, the place where they part, how far apart the feet are, and the line
// between the two for as long as they touch.
export function notch(p, i, q, j, way, wide, most) {
  const m = p.length, n = q.length, line = [];
  let x = p[i], y = p[i + 1];
  findFoot(x, y, q, j);
  let fx = footX, fy = footY, gap = footGap, long = 0, endX = (x + fx) / 2, endY = (y + fy) / 2;
  const a = [x, y], b = [fx, fy];
  for (let left = m / 4; ; left--) {
    if (gap <= TOUCHING) line.push(endX, endY);
    i = (i + 2 * way + m) % m;
    const nx = p[i], ny = p[i + 1], ex = nx - x, ey = ny - y, l = Math.sqrt(ex * ex + ey * ey) || 1;
    for (let d = (q[j] - nx) ** 2 + (q[j + 1] - ny) ** 2; ;) {
      const k = (j - 2 * way + n) % n, next = (q[k] - nx) ** 2 + (q[k + 1] - ny) ** 2;
      if (next >= d) break;
      j = k; d = next;
    }
    findFoot(nx, ny, q, j);
    const next = footGap, gx = footX - fx, gy = footY - fy;
    // Between two points, so that the goo moves evenly.
    let t = Math.min(1, (most - long) / l);
    if (next > wide) t = Math.min(t, Math.max(0, (wide - gap) / (next - gap)));
    a.push(x + t * ex, y + t * ey); b.push(fx + t * gx, fy + t * gy);
    if (t < 1 || left <= 0) {
      const back = [-ex / l, -ey / l, way * footDx, way * footDy], open = gap + t * (next - gap);
      return {a, b, back, endX, endY, open, line};
    }
    if (next <= TOUCHING) { endX = (nx + footX) / 2; endY = (ny + footY) / 2; }
    else if (gap > TOUCHING) long += l;
    else {
      const u = (TOUCHING - gap) / (next - gap);
      long += l * (1 - u);
      line.push(endX = (x + fx + u * (ex + gx)) / 2, endY = (y + fy + u * (ey + gy)) / 2);
    }
    x = nx; y = ny; fx += gx; fy += gy; gap = next;
  }
}

// The points of an outline from i on, one way round, for a length of `long`.
function along(p, i, way, long) {
  const out = [p[i], p[i + 1]];
  for (let left = p.length / 4; left > 0; left--) {
    const k = (i + 2 * way + p.length) % p.length, ex = p[k] - p[i], ey = p[k + 1] - p[i + 1];
    const l = Math.hypot(ex, ey) || 1, t = Math.min(1, long / l);
    out.push(p[i] + t * ex, p[i + 1] + t * ey);
    if (t < 1) break;
    long -= l; i = k;
  }
  return out;
}

// What is inside a slime: `at` holds how far it is from its place and its ellipse, which swing after those of the skin.
export const createInside = (level, vx, vy, m) => (
  {at: [0, 0, ...m], speed: [0, 0, 0, 0, 0], vx, vy, tones: TONES[level], from: null, age: 0, old: null, still: false});

// Lets it swing on for some steps. m is the ellipse of the skin, vx, vy the speed of the slime.
export function sway(s, m, vx, vy, steps) {
  if (!steps) return;
  const {at, speed} = s;
  speed[0] -= vx - s.vx; speed[1] -= vy - s.vy;
  s.vx = vx; s.vy = vy;
  s.still = true;
  for (let i = 0; i < 5; i++) {
    const goal = i < 2 ? 0 : m[i - 2];
    for (let k = 0; k < steps; k++) {
      speed[i] += (SWAY * SWAY * (goal - at[i]) - 2 * CALM * speed[i]) * STEP;
      at[i] += speed[i] * STEP;
    }
    if (Math.abs(goal - at[i]) > 0.05 || Math.abs(speed[i]) > 1) s.still = false;
  }
}

/* ---------- the picture ---------- */
export function createPainter(canvas) {
  const g = canvas.getContext('2d', {alpha: false});
  const view = {scale: 1, x: 0, y: 0, ratio: 1};  // CSS pixels per jar unit, and where the rim starts
  const light = TONES.map(gradient), blends = [], seams = [];
  const round = RADII.map((_, level) => { const b = {}; setSize(b, level); return b.rest; });
  let page, world = null, insides = new Map(), strands = new Map(), byId;

  // For a circle of radius 1: it is stretched to the slime when painted.
  function gradient([inner, body, edge]) {
    const f = g.createRadialGradient(0.25, 0.45, 0.1, 0, 0, 1.25);
    f.addColorStop(0, css(inner, 0.92)); f.addColorStop(0.6, css(body, 0.88)); f.addColorStop(1, css(edge, 0.92));
    return f;
  }

  function fit(w, h, ratio) {
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    const scale = Math.min(w / (JAR.w + 2 * AROUND), h / (ABOVE + JAR.h + AROUND));
    Object.assign(view, {scale, ratio, x: (w - scale * JAR.w) / 2, y: h - scale * (JAR.h + AROUND)});
    page = g.createLinearGradient(0, 0, 0, canvas.height);
    page.addColorStop(0, PAGE[0]); page.addColorStop(1, PAGE[1]);
  }

  // Two slimes have just started to merge; call it before the next `paint`. The joined one starts with both colours.
  function join(idA, idB) {
    const a = insides.get(idA), b = insides.get(idB);
    if (!a || !b) return insides.delete(idA);  // not painted yet
    a.old = [a, b].map(({tones, at}) => ({tones, m: at.slice(2)}));
    a.from = mix(a.tones, b.tones, 0.5);
    a.age = 0;
    insides.delete(idB);
  }

  // Paints everything, `steps` physics steps after the last time. Returns whether something inside still moves.
  function paint({world: now, hand, droplets, look = GOOS[0]}, steps) {
    if (now !== world) { world = now; insides = new Map(); strands = new Map(); }
    const {bodies} = world;
    byId = new Map(bodies.map(b => [b.id, b]));
    for (const id of insides.keys()) if (!byId.has(id)) insides.delete(id);
    let moving = false;
    for (const b of bodies) moving = follow(b, steps) || moving;
    const growing = spin(steps);

    base();
    g.fillStyle = page;
    g.fillRect(0, 0, canvas.width, canvas.height);
    toJar();
    g.lineCap = g.lineJoin = 'round';
    jar();
    for (const t of strands.values()) web(t, look);
    for (const b of bodies) slime(b);
    if (look === 'melt') for (const t of strands.values()) melted(t);
    for (const b of bodies) faces(b);
    splash(droplets);
    hanging(hand);
    return moving || growing;
  }
  const base = () => g.setTransform(1, 0, 0, 1, 0, 0);
  // Back to jar units. Cheaper than save and restore.
  const toJar = () => {
    const {scale, ratio, x, y} = view;
    g.setTransform(scale * ratio, 0, 0, scale * ratio, x * ratio, y * ratio);
  };

  function follow(b, steps) {
    let s = insides.get(b.id);
    if (s?.still && b.asleep && !s.from) return false;
    const m = ellipse(outline(b), b.x, b.y);
    if (!s) insides.set(b.id, s = createInside(b.level, b.vx, b.vy, m));
    sway(s, m, b.vx, b.vy, steps);
    if (!b.merge) s.old = null;
    if (s.from) {
      s.age += steps * STEP;
      const t = smooth(s.age / BLEND);
      s.tones = t < 1 ? mix(s.from, TONES[b.level], t) : TONES[b.level];
      if (t === 1) s.from = null;
    }
    return !s.still || !!s.from;
  }

  function jar() {
    const o = 3, c = JAR.corner + o;  // the glass lies outside the jar
    g.beginPath();
    g.moveTo(-o, 0);
    g.arcTo(-o, JAR.h + o, c, JAR.h + o, c);
    g.arcTo(JAR.w + o, JAR.h + o, JAR.w + o, 0, c);
    g.lineTo(JAR.w + o, 0);
    g.fillStyle = INSIDE; g.fill();
    g.strokeStyle = GLASS; g.lineWidth = 5; g.stroke();
  }

  // A smooth curve that touches the middle of every edge.
  function skin(p) {
    const m = p.length;
    let x = p[m - 2], y = p[m - 1];
    g.beginPath();
    g.moveTo((x + p[0]) / 2, (y + p[1]) / 2);
    for (let i = 0; i < m; i += 2) {
      x = p[i]; y = p[i + 1];
      const j = (i + 2) % m;
      g.quadraticCurveTo(x, y, (x + p[j]) / 2, (y + p[j + 1]) / 2);
    }
    g.closePath();
  }

  // The outline moved inwards by d. The same array every time.
  const inner = [];
  function inset(p, d) {
    const m = inner.length = p.length;
    for (let i = 0, h = m - 2; i < m; h = i, i += 2) {
      const j = (i + 2) % m, x = p[j] - p[h], y = p[j + 1] - p[h + 1], k = d / (Math.hypot(x, y) || 1);
      inner[i] = p[i] - k * y; inner[i + 1] = p[i + 1] + k * x;
    }
    return inner;
  }

  // Fills the current path with a gradient for a circle of radius 1, stretched by m round x, y.
  function shine(paint, x, y, [xx, xy, yy]) {
    g.transform(xx, xy, xy, yy, x, y);
    g.fillStyle = paint; g.fill();
    toJar();
  }

  function dot(x, y, rx, ry = rx, turn = 0) {
    g.moveTo(x + rx * Math.cos(turn), y + rx * Math.sin(turn));
    g.ellipse(x, y, rx, ry, turn, 0, TAU);
  }

  const sizes = ({level, r, merge: m}) => {
    const old = m && (m.plop ? RADII[level] : RADII[level - 1]);
    return {old, size: m ? old + smooth(m.t) * (r - old) : r};
  };
  // How far the inside is from its place, never more than SLOSH allows.
  const offset = ({at: [x, y]}, r) => {
    const k = 1 / (1 + Math.hypot(x, y) / (SLOSH * r));
    return [k * x, k * y];
  };

  function slime(b) {
    const s = insides.get(b.id), p = outline(b), {merge: m} = b, {old, size} = sizes(b), [lx, ly] = offset(s, size);
    goo(p, b.x + lx, b.y + ly, size, s.at.slice(2), s.tones, () => {
      // Each half of a pair keeps its own light at first.
      if (!s.old || !m) return;
      g.globalAlpha = 1 - smooth(m.t / 0.8);
      s.old.forEach(({tones: [inner, body, edge], m: shape}, i) => {
        const f = g.createRadialGradient(0.25, 0.45, 0.1, 0, 0, 1.05);
        f.addColorStop(0, css(inner, 1)); f.addColorStop(0.55, css(body, 1)); f.addColorStop(0.85, css(edge, 0.8));
        f.addColorStop(1, css(edge, 0));
        shine(f, i ? m.bx : m.ax, i ? m.by : m.ay, shape);
      });
      g.globalAlpha = 1;
    });
    if (!m) return wet(p, b.x, b.y, size, s.at, b.id, 1);
    // The old highlights go before the new one comes.
    const t = smooth(m.t / 0.6);
    for (const [x, y] of [[m.ax, m.ay], [m.bx, m.by]]) wet(p, x, y, old, [0, 0, old, 0, old], b.id, 1 - t, 1.1 * old);
    wet(p, b.x, b.y, size, s.at, b.id, smooth((m.t - 0.4) / 0.5));
  }

  // The goo itself, x, y being where its light is. `more` may paint on it before the rim.
  function goo(p, x, y, r, m, tones, more) {
    const known = TONES.indexOf(tones);
    skin(p);
    shine(light[known] ?? gradient(tones), x, y, m);
    more?.();
    g.strokeStyle = SKIN[known] ?? css(tones[4], 0.75); g.lineWidth = Math.max(0.7, 0.03 * r);
    g.stroke();
    skin(inset(p, 0.075 * r));
    g.strokeStyle = RIM[known] ?? css(tones[3], 0.6); g.lineWidth = 0.085 * r;
    g.stroke();
  }

  // Bubbles and the wet highlight, `most` being the furthest they look for the skin.
  function wet(p, x, y, r, at, id, alpha, most) {
    if (alpha <= 0) return;
    const [lx, ly] = offset({at}, r), [, , xx, xy, yy] = at;
    g.globalAlpha = alpha;
    g.beginPath();
    for (let i = r < 20 ? 2 : 0; i < 5; i++) {
      const u = 0.65 * Math.sin(2.4 * i + 1.7 * id), v = 0.7 - (0.23 * i + 0.37 * id) % 1 * 1.3;
      let dx = lx + xx * u + xy * v, dy = ly + xy * u + yy * v;
      const d = Math.hypot(dx, dy) || 1;
      // The core of a slime reaches to 0.6 r, so what lies further in needs no look at the skin.
      const k = !most && d < 0.45 * r ? 1 : Math.min(1, 0.8 * reach(p, x, y, dx / d, dy / d, most) / d);
      dot(x + k * dx, y + k * dy, r * (0.03 + 0.012 * i));
    }
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fill();
    // The highlight lies along the skin between two directions, so it gets wide and flat with the slime.
    const skinAt = a => {
      const c = Math.cos(a), s = Math.sin(a), d = reach(p, x, y, c, s, most);
      return [d * c, d * s];
    };
    const [ax, ay] = skinAt(TOPLEFT - 0.38), [bx, by] = skinAt(TOPLEFT + 0.38), [cx, cy] = skinAt(TOPLEFT - 0.55);
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    g.beginPath();
    dot(x + 0.8 * mx, y + 0.8 * my, 0.34 * Math.hypot(bx - ax, by - ay), 0.11 * Math.hypot(mx, my),
      Math.atan2(by - ay, bx - ax));
    dot(x + 0.79 * cx, y + 0.79 * cy, 0.05 * r);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fill();
    g.globalAlpha = 1;
  }

  // Keeps the pairs with goo between them, and returns whether any still grows or fades. Skins that part often touch
  // again for a step, and many pairs last no longer than that: each comes and goes slowly, so that none flickers. Ends
  // are kept from the centres, as slimes move on.
  function spin(steps) {
    let growing = false;
    for (const t of threads(world)) {
      // The physics may name the two in either order.
      const [a, b, ax, ay, bx, by] = t.a < t.b
        ? [t.a, t.b, t.ax, t.ay, t.bx, t.by] : [t.b, t.a, t.bx, t.by, t.ax, t.ay];
      const p = byId.get(a), q = byId.get(b), key = `${a} ${b}`;
      strands.set(key, {p, q, ax: ax - p.x, ay: ay - p.y, bx: bx - q.x, by: by - q.y, strength: t.strength,
        shown: strands.get(key)?.shown ?? 0, fresh: true, snapped: false});
    }
    for (const [key, t] of strands) {
      t.shown = Math.min(1, t.shown + (t.fresh ? steps : -steps) / FADE);
      const {p, q} = t;
      if (t.shown < 0 || p.merge || q.merge || byId.get(p.id) !== p || byId.get(q.id) !== q) strands.delete(key);
      else if (t.shown < 1 || !t.fresh) growing = true;
      t.snapped = !t.fresh;
      t.fresh = false;
    }
    return growing;
  }

  // Whether a slime other than p and q lies at x, y.
  function taken(p, q, x, y) {
    for (const b of world.bodies) {
      const dx = x - b.x, dy = y - b.y, d = dx * dx + dy * dy;
      if (d > 3 * b.r * b.r || b === p || b === q) continue;
      const l = Math.sqrt(d) || 1;
      if (reach(outline(b), b.x, b.y, dx / l, dy / l) > l) return true;
    }
    return false;
  }

  // The goo between two slimes, all of it behind them: it fills the notches on both sides of the place where they
  // touch, and is drawn out to a thread when they part. Sets `seam` for `melted`.
  function web(t, look) {
    const {p, q, strength, shown, snapped} = t, r = Math.min(p.r, q.r), P = outline(p), Q = outline(q);
    t.seam = null;
    if (!shown) return;
    const i = closest(P, p.x + t.ax, p.y + t.ay), j = closest(Q, q.x + t.bx, q.y + t.by);
    const ax = P[i], ay = P[i + 1], bx = Q[j], by = Q[j + 1], dx = bx - ax, dy = by - ay;
    findFoot(ax, ay, Q, j);
    const gap = Math.max(0, footGap), touching = gap <= TOUCHING;
    if (!touching) for (const k of [0.25, 0.5, 0.75]) if (taken(p, q, ax + k * dx, ay + k * dy)) return;
    const size = shown * (look === 'strings' ? 0.6 : 1) * r, apart = smooth(gap / (0.4 * r));
    const side = (way, k) => {
      const s = notch(P, i, Q, j, way, gap + MOUTH * k * size, size * k * (0.4 + 0.5 * strength));
      if (touching) return s;
      // Further apart, all of the second skin is nearest to its tip, so the goo needs a foot of its own there.
      const [x, y] = s.b.slice(-2), own = along(Q, j, -way, size * k * (0.2 + 0.4 * strength)), n = own.length;
      own[n - 2] = x + apart * (own[n - 2] - x); own[n - 1] = y + apart * (own[n - 1] - y);
      s.b = own;
      return s;
    };
    const one = side(1, 1), two = side(-1, 1);
    let ux = touching ? q.x - p.x : dx, uy = touching ? q.y - p.y : dy;
    const d = Math.hypot(ux, uy) || 1, x = (ax + bx) / 2, y = (ay + by) / 2, way = Math.max(0.3 * r, gap / 2);
    ux /= d; uy /= d;
    // The colours change straight across it.
    const paint = (tone, wide) => {
      const colour = blend(p, q, tone);
      g.transform(way * ux, way * uy, -way * uy, way * ux, x, y);
      if (wide) { g.strokeStyle = colour; g.lineWidth = wide / way; g.stroke(); }
      else { g.fillStyle = colour; g.fill(); }
      toJar();
    };
    const edge = Math.max(0.7, 0.03 * r);
    if (snapped && gap > 0.3 * r) {  // two tips that draw back
      const l = 0.45 * shown * shown;
      const tip = (s, o, x0, y0, lx, ly) => {
        const cx = x0 + 0.3 * lx, cy = y0 + 0.3 * ly;
        g.moveTo(s.at(-2), s.at(-1));
        g.quadraticCurveTo(cx, cy, x0 + lx, y0 + ly); g.quadraticCurveTo(cx, cy, o.at(-2), o.at(-1));
      };
      g.beginPath();
      tip(one.a, two.a, ax, ay, l * dx, l * dy); tip(one.b, two.b, bx, by, -l * dx, -l * dy);
      paint(1); paint(4, edge);
      return;
    }
    // Close together an edge leaves both skins smoothly, drawn out it has a waist.
    const rim = ({a, b, back, endX, endY}) => {
      const x0 = a[a.length - 2], y0 = a[a.length - 1], x3 = b[b.length - 2], y3 = b[b.length - 1];
      const h = 0.4 * Math.hypot(x0 - endX, y0 - endY), k = 0.4 * Math.hypot(x3 - endX, y3 - endY);
      let x1 = x0 + h * back[0], y1 = y0 + h * back[1], x2 = x3 + k * back[2], y2 = y3 + k * back[3];
      if (apart) {
        const wide = (ux * (y0 + y3 - 2 * y) - uy * (x0 + x3 - 2 * x)) / 2, c = (4 * WAIST * strength - 1) / 3 * wide;
        x1 += apart * (ax + 0.4 * dx - c * uy - x1); y1 += apart * (ay + 0.4 * dy + c * ux - y1);
        x2 += apart * (ax + 0.6 * dx - c * uy - x2); y2 += apart * (ay + 0.6 * dy + c * ux - y2);
      }
      return [x0, y0, x1, y1, x2, y2, x3, y3];
    };
    const e = rim(one), f = rim(two), back = s => {
      for (let k = s.length - 4; k >= 0; k -= 2) g.lineTo(s[k], s[k + 1]);
    };
    const on = s => { for (let k = 0; k < s.length; k += 2) g.lineTo(s[k], s[k + 1]); };
    g.beginPath();
    g.moveTo(e[0], e[1]); g.bezierCurveTo(e[2], e[3], e[4], e[5], e[6], e[7]);
    // Back along the skins and not through the slimes: they are see-through.
    back(one.b); on(two.b);
    g.bezierCurveTo(f[4], f[5], f[2], f[3], f[0], f[1]);
    back(two.a); on(one.a);
    paint(1);
    g.beginPath();
    g.moveTo(e[0], e[1]); g.bezierCurveTo(e[2], e[3], e[4], e[5], e[6], e[7]);
    g.moveTo(f[0], f[1]); g.bezierCurveTo(f[2], f[3], f[4], f[5], f[6], f[7]);
    paint(4, edge);
    if (look === 'strings') strings(side, one, two, r, paint);
    if (look === 'melt' && touching) {
      const s = t.seam = [];
      for (let k = two.line.length - 2; k > 0; k -= 2) s.push(two.line[k], two.line[k + 1]);
      s.push(...one.line);
    }
  }

  // Thin strings across a notch that is wide open, which hang through and are thinner the longer they are.
  function strings(side, one, two, r, paint) {
    const drops = [];
    let wide = 0;
    g.beginPath();
    for (const way of [1, -1]) {
      const near = way > 0 ? one : two, {a, b} = near;
      // Where the goo itself is not in the open, strings are not either.
      if (near.open < 0.3 * r || taken(null, null, (a.at(-2) + b.at(-2)) / 2, (a.at(-1) + b.at(-1)) / 2)) continue;
      for (const k of [1.9, 3]) {
        const {a, b, open} = side(way, k), x0 = a.at(-2), y0 = a.at(-1), x1 = b.at(-2), y1 = b.at(-1);
        const sag = 0.16 * open, x = (x0 + x1) / 2, y = (y0 + y1) / 2 + sag;
        if (open < Math.max(5, 0.35 * r) || y > JAR.h - 0.2 * r) break;
        const free = t => !taken(null, null, x0 + t * (x1 - x0), y0 + t * (y1 - y0) + 4 * t * (1 - t) * sag);
        if (!free(0.5) || !free(0.25) || !free(0.75)) break;
        g.moveTo(x0, y0); g.quadraticCurveTo(x, y + sag, x1, y1);
        wide = Math.max(wide, Math.min(0.16 * r, 0.09 * r * r / open));
        if (k > 2) drops.push([x, y]);
      }
    }
    if (!wide) return;
    wide = Math.max(1.4, wide);
    paint(4, wide); paint(1, 0.6 * wide);
    if (!drops.length) return;
    g.beginPath();
    for (const [x, y] of drops) dot(x, y + 0.05 * r, 0.075 * r, 0.1 * r);
    paint(1); paint(4, 0.7);
  }

  // From one colour to the other between x = -1 and 1, stretched like `gradient`. In the middle lies the hue between
  // the two: a plain mix of, say, green and red is mud. Only those of slimes that are still changing their colour are
  // made anew.
  function blend(p, q, tone) {
    const from = insides.get(p.id).tones, to = insides.get(q.id).tones;
    const known = from === TONES[p.level] && to === TONES[q.level];
    const key = (p.level * TONES.length + q.level) * 5 + tone;
    if (known && blends[key]) return blends[key];
    if (known && p.level === q.level) return blends[key] = css(from[tone], 1);
    const f = g.createLinearGradient(-1, 0, 1, 0);
    f.addColorStop(0, css(from[tone], 1)); f.addColorStop(0.5, css(middle(p, q, [88, 82, 66, 93, 66][tone]), 1));
    f.addColorStop(1, css(to[tone], 1));
    if (known) blends[key] = f;
    return f;
  }
  const middle = (p, q, light) => {
    const a = HUES[p.level], way = (HUES[q.level] - a + 540) % 360 - 180;
    return rgb((a + way / 2 + 360) % 360, 80, light);
  };

  // The bright wet line that two touching slimes share in place of their outlines; it runs out into them at its ends.
  const far = [], seam = [];  // the same arrays every time
  function melted({p, q, seam: s, shown}) {
    if (!s) return;
    // A third slime can only press in from the ends.
    let from = 0, to = s.length;
    while (from < to && taken(p, q, s[from], s[from + 1])) from += 2;
    while (from < to && taken(p, q, s[to - 2], s[to - 1])) to -= 2;
    if (to - from < 6) return;
    far[from] = 0;
    for (let k = from + 2; k < to; k += 2) far[k] = far[k - 2] + Math.hypot(s[k] - s[k - 2], s[k + 1] - s[k - 1]);
    const long = far[to - 2], m = 2 * (to - from);
    // Never so wide that it reaches the highlight of the smaller one.
    const wide = shown * Math.min(0.5 + 0.017 * (p.r + q.r), 0.09 * Math.min(p.r, q.r), 0.15 * long);
    seam.length = m;
    for (let k = from, i = 0; k < to; k += 2, i += 2) {
      const h = k > from ? k - 2 : k, j = k < to - 2 ? k + 2 : k, ex = s[j] - s[h], ey = s[j + 1] - s[h + 1];
      const w = wide * Math.min(1, 4 * Math.min(far[k], long - far[k]) / long) / (Math.hypot(ex, ey) || 1);
      seam[i] = s[k] - w * ey; seam[i + 1] = s[k + 1] + w * ex;
      seam[m - i - 2] = s[k] + w * ey; seam[m - i - 1] = s[k + 1] - w * ex;
    }
    // Straight pieces: it is so thin that no corner shows.
    g.beginPath();
    g.moveTo(seam[0], seam[1]);
    for (let k = 2; k < m; k += 2) g.lineTo(seam[k], seam[k + 1]);
    g.fillStyle = seams[p.level * TONES.length + q.level] ??= css(middle(p, q, 91), 1); g.fill();
  }

  // The two old faces until they meet, then the new one, which grows to its size.
  function faces(b) {
    const {x, y, level, merge: m} = b, {old, size} = sizes(b), s = insides.get(b.id), [lx, ly] = offset(s, size);
    if (m && Math.hypot(m.ax - m.bx, m.ay - m.by) > 1.2 * old) {
      const was = m.plop ? level : level - 1;
      face(m.ax, m.ay, old, was); face(m.bx, m.by, old, was);
    } else {
      const p = outline(b), fx = x + lx / 2, fy = y + ly / 2;
      face(fx, fy, size, level, Math.min(reach(p, fx, fy, 1, 0, 2 * size), reach(p, fx, fy, -1, 0, 2 * size)));
    }
  }

  // One mood per size, always upright. room: from x to the nearer side of the skin.
  function face(x, y, r, level, room = r) {
    const u = r * (1 + Math.max(0, 25 - r) / 60);  // the small ones get bigger faces, to be readable
    const e = Math.max(0.24 * u, Math.min(0.36 * u * Math.min(1.15, room / r), (0.94 * room - 0.14 * u) / 1.5));
    const eye = 0.1 * u, w = 0.12 * u;
    y += 0.04 * u;
    const m = y + 0.2 * u;
    const arc = (x, y, r, from, to) => {
      g.moveTo(x + r * Math.cos(from), y + r * Math.sin(from));
      g.arc(x, y, r, from, to);
    };
    g.beginPath();
    for (const s of [-1, 1]) dot(x + 1.5 * s * e, m, 0.14 * u, 0.09 * u);
    g.fillStyle = CHEEK[level]; g.fill();
    // Eyes: open, happy or sleepy.
    const eyes = ['oo', 'hh', 'oo', 'ss', 'oh', 'oo', 'hh', 'oo', 'ss', 'hh'][level], open = [];
    g.fillStyle = g.strokeStyle = INK[level];
    g.lineWidth = Math.max(1.1, 0.055 * u);
    g.beginPath();  // everything filled
    for (const i of [0, 1]) {
      if (eyes[i] !== 'o') continue;
      open.push(x + (2 * i - 1) * e);
      dot(open.at(-1), y, eye, 1.15 * eye);
    }
    if (level === 0 || level === 5) dot(x, m + 0.5 * w, 0.6 * w, 0.75 * w);  // surprised
    if (level === 1 || level === 6 || level === 9) arc(x, m - 0.2 * w, 1.3 * w, 0, Math.PI);  // laughing
    g.fill();
    g.beginPath();  // everything drawn as a line
    for (const i of [0, 1]) {
      const at = x + (2 * i - 1) * e;
      if (eyes[i] === 'h') arc(at, y + 0.4 * eye, eye, 1.1 * Math.PI, 1.9 * Math.PI);
      if (eyes[i] === 's') arc(at, y - 0.3 * eye, eye, 0.1 * Math.PI, 0.9 * Math.PI);
    }
    if (level === 2 || level === 7) for (const s of [-1, 1]) arc(x + 0.7 * s * w, m, 0.7 * w, 0, Math.PI);  // a cat’s
    if (level === 3) arc(x, m, 0.6 * w, 0, Math.PI);
    if (level === 4 || level === 8) arc(x, m - 0.6 * w, 1.2 * w, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
    if (!open.length) return;
    g.beginPath();
    for (const at of open) dot(at - 0.3 * eye, y - 0.4 * eye, 0.38 * eye);
    g.fillStyle = '#FFF'; g.fill();
  }

  function splash(droplets) {
    if (!droplets.length) return;
    for (const {x, y, r, level} of droplets) {
      g.beginPath(); dot(x, y, r);
      shine(light[level], x, y, [r, 0, r]);
    }
    g.beginPath();
    for (const {x, y, r} of droplets) dot(x - 0.35 * r, y - 0.4 * r, 0.28 * r, 0.16 * r, -0.6);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fill();
  }

  function hanging(hand) {
    const {level} = hand, r = RADII[level], x = startX(level, hand.x);
    // Right above the last one while that is still in the way, but always in sight.
    const y = Math.max(spawnY(world, level, x), 2 + r - view.y / view.scale);
    if (hand.line) {
      const end = landingY(world, level, x);
      g.strokeStyle = AIM; g.lineWidth = 2; g.globalAlpha = 0.7;
      if (end - y > 2 * r) {
        g.setLineDash([1, 7]);
        g.beginPath(); g.moveTo(x, y + r); g.lineTo(x, end - r); g.stroke();
        g.setLineDash([]);
      }
      g.beginPath(); dot(x, end, r); g.stroke();
      g.globalAlpha = 1;
    }
    const p = round[level].map((v, i) => v + (i % 2 ? y : x));
    goo(p, x, y, r, [r, 0, r], TONES[level]);
    wet(p, x, y, r, [0, 0, r, 0, r], level, 1);
    face(x, y, r, level);
  }

  return {view, fit, join, paint};
}
