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
const FOOT = 0.9;        // half the width of a bridge where it leaves a slime, share of the smaller radius
const BULGE = 0.6;       // how thick it stays in the middle while the slimes touch, share of that
const MELT = 0.3;        // how far the colours of a bridge reach into the slimes, share of the smaller radius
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
const mix = (a, b, t) => a.map((c, i) => c.map((v, k) => v + t * (b[i][k] - v)));
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/* ---------- shape ---------- */
// The ellipse that fits an outline round x, y best, as the symmetric matrix [xx, xy, yy] that makes it from a circle of
// radius 1. A circle of radius r gives [r, 0, r].
export function ellipse(p, x, y) {
  let area = 0, xx = 0, xy = 0, yy = 0;
  for (let i = 0, h = p.length - 2; i < p.length; h = i, i += 2) {
    const ax = p[h] - x, ay = p[h + 1] - y, bx = p[i] - x, by = p[i + 1] - y, c = ax * by - bx * ay;
    area += c / 2;
    xx += c * (ax * ax + ax * bx + bx * bx) / 12;
    yy += c * (ay * ay + ay * by + by * by) / 12;
    xy += c * (2 * ax * ay + ax * by + bx * ay + 2 * bx * by) / 24;
  }
  xx *= 4 / area; xy *= 4 / area; yy *= 4 / area;
  // The square root of the matrix.
  const d = Math.sqrt(Math.max(0, xx * yy - xy * xy)), t = Math.sqrt(xx + yy + 2 * d);
  return [(xx + d) / t, xy / t, (yy + d) / t];
}

// How far it is from x, y inside an outline to its skin in the direction dx, dy (of length 1), at most `most`.
export function reach(p, x, y, dx, dy, most = Infinity) {
  for (let i = 0, h = p.length - 2; i < p.length; h = i, i += 2) {
    const ax = p[h] - x, ay = p[h + 1] - y, ex = p[i] - p[h], ey = p[i + 1] - p[h + 1], c = dx * ey - dy * ex;
    const u = (ax * dy - ay * dx) / c, d = (ax * ey - ay * ex) / c;
    if (u >= 0 && u <= 1 && d > 0 && d < most) most = d;
  }
  return most;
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
  const light = TONES.map(gradient), blends = [];
  const round = RADII.map((_, level) => { const b = {}; setSize(b, level); return b.rest; });
  let page, world = null, insides = new Map(), strands = new Map();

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
  function paint({world: now, hand, droplets}, steps) {
    if (now !== world) { world = now; insides = new Map(); strands = new Map(); }
    const {bodies} = world, ids = new Set(bodies.map(b => b.id));
    for (const id of insides.keys()) if (!ids.has(id)) insides.delete(id);
    let moving = false;
    for (const b of bodies) moving = follow(b, steps) || moving;
    const growing = spin(steps);

    const {scale, ratio, x, y} = view;
    base();
    g.fillStyle = page;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(scale * ratio, 0, 0, scale * ratio, x * ratio, y * ratio);
    g.lineCap = g.lineJoin = 'round';
    jar();
    const {hold} = world.feel;
    if (!hold) for (const t of strands.values()) thread(t);
    for (const b of bodies) slime(b);
    if (hold) for (const t of strands.values()) bridge(t);
    for (const b of bodies) faces(b);
    splash(droplets);
    hanging(hand);
    return moving || growing;
  }
  const base = () => g.setTransform(1, 0, 0, 1, 0, 0);

  function follow(b, steps) {
    const m = ellipse(outline(b), b.x, b.y);
    let s = insides.get(b.id);
    if (!s) insides.set(b.id, s = createInside(b.level, b.vx, b.vy, m));
    if (s.still && b.asleep && !s.from) return false;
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
    g.save();
    g.transform(xx, xy, xy, yy, x, y);
    g.fillStyle = paint; g.fill();
    g.restore();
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
    skin(p);
    shine(light[TONES.indexOf(tones)] ?? gradient(tones), x, y, m);
    more?.();
    g.strokeStyle = css(tones[4], 0.75); g.lineWidth = Math.max(0.7, 0.03 * r);
    g.stroke();
    skin(inset(p, 0.075 * r));
    g.strokeStyle = css(tones[3], 0.6); g.lineWidth = 0.085 * r;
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
      const d = Math.hypot(dx, dy) || 1, k = Math.min(1, 0.8 * reach(p, x, y, dx / d, dy / d, most) / d);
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

  // Keeps the threads to draw, and returns whether any still grows or fades. Skins that part often touch again for a
  // step, and many threads last no longer than that: each comes and goes slowly, so that none flickers. Ends are kept
  // from the centres, as slimes move on.
  function spin(steps) {
    let growing = false;
    for (const t of threads(world)) {
      const p = body(t.a), q = body(t.b), key = `${t.a} ${t.b}`;
      strands.set(key, {p, q, ax: t.ax - p.x, ay: t.ay - p.y, bx: t.bx - q.x, by: t.by - q.y, strength: t.strength,
        shown: strands.get(key)?.shown ?? 0, fresh: true});
    }
    for (const [key, t] of strands) {
      t.shown = Math.min(1, t.shown + (t.fresh ? steps : -steps) / FADE);
      if (t.shown < 0 || t.p.merge || t.q.merge || body(t.p.id) !== t.p || body(t.q.id) !== t.q) strands.delete(key);
      else if (t.shown < 1 || !t.fresh) growing = true;
      t.fresh = false;
    }
    return growing;
  }
  const body = id => world.bodies.find(b => b.id === id);

  // A gooey neck between two slimes that have just parted, thinner the weaker it is. Its ends are hidden behind them.
  function thread({p, q, ax, ay, bx, by, strength, shown}) {
    ax += p.x; ay += p.y; bx += q.x; by += q.y;
    const d = Math.hypot(bx - ax, by - ay) || 1, wide = 0.25 * shown * Math.min(p.r, q.r);  // half as wide as the ends
    // The two corners inside a slime, on both sides of the way from its centre to the place on its skin.
    const root = (o, x, y) => {
      const d = Math.hypot(x - o.x, y - o.y) || 1, c = wide * (x - o.x) / d, s = wide * (y - o.y) / d;
      return [x - c - s, y - s + c, x - c + s, y - s - c];
    };
    const [x1, y1, x2, y2] = root(p, ax, ay), [x3, y3, x4, y4] = root(q, bx, by), mx = (ax + bx) / 2;
    const my = (ay + by) / 2, half = wide * strength * strength, nx = -(by - ay) / d * half, ny = (bx - ax) / d * half;
    const paint = g.createLinearGradient(ax, ay, bx, by);
    paint.addColorStop(0, css(insides.get(p.id).tones[1], 0.9));
    paint.addColorStop(1, css(insides.get(q.id).tones[1], 0.9));
    g.beginPath();
    g.moveTo(x1, y1);
    g.quadraticCurveTo(mx + nx, my + ny, x4, y4);
    g.lineTo(x3, y3);
    g.quadraticCurveTo(mx - nx, my - ny, x2, y2);
    g.closePath();
    g.fillStyle = paint; g.fill();
  }

  // The goo that joins two slimes for as long as they lie next to each other: it fills the corners where they touch and
  // gets thinner in the middle when they are pulled apart. It lies over their skins and fades into both, so that they
  // look grown together.
  function bridge({p, q, ax, ay, bx, by, strength, shown}) {
    const r = Math.min(p.r, q.r), k = BULGE * strength * strength;
    const [x1, y1, x2, y2] = feet(p, ax, ay, shown * r), [x3, y3, x4, y4] = feet(q, bx, by, shown * r);
    const x = (x1 + x2 + x3 + x4) / 4, y = (y1 + y2 + y3 + y4) / 4;
    // The colours change straight across it.
    let ux = y1 - y2 + y4 - y3, uy = x2 - x1 + x3 - x4;
    const l = Math.hypot(ux, uy) || 1, far = Math.abs((x3 + x4 - x1 - x2) * ux + (y3 + y4 - y1 - y2) * uy) / l / 4;
    const way = far + MELT * r, turn = (q.x - p.x) * ux + (q.y - p.y) * uy < 0 ? -way : way;
    ux *= turn / l; uy *= turn / l;
    const side = (fromX, fromY, toX, toY) =>
      g.quadraticCurveTo(x + k * ((fromX + toX) / 2 - x), y + k * ((fromY + toY) / 2 - y), toX, toY);
    // It goes on into the slime to where the colour has faded out, or its end would show.
    const end = (ax, ay, bx, by, dx, dy) => {
      g.lineTo(ax + dx + 0.2 * (bx - ax), ay + dy + 0.2 * (by - ay));
      g.lineTo(bx + dx + 0.2 * (ax - bx), by + dy + 0.2 * (ay - by));
      g.lineTo(bx, by);
    };
    const mx = ux * MELT * r / way, my = uy * MELT * r / way;
    g.beginPath();
    g.moveTo(x1, y1); side(x1, y1, x4, y4);
    end(x4, y4, x3, y3, mx, my);
    side(x3, y3, x2, y2);
    end(x2, y2, x1, y1, -mx, -my);
    g.save();
    g.transform(ux, uy, -uy, ux, x, y);
    g.fillStyle = blend(insides.get(p.id).tones, insides.get(q.id).tones, MELT * r / way); g.fill();
    g.restore();
  }

  // From one colour to the other between x = -1 and 1, stretched like `gradient`. Only those of slimes that are still
  // changing their colour are made anew. `melt` is the share that lies in each slime: a long one fades out only there.
  function blend(from, to, melt) {
    const i = TONES.indexOf(from), j = TONES.indexOf(to), known = i >= 0 && j >= 0;
    const fade = Math.max(1, Math.min(6, Math.round(13 * melt))), key = (i * TONES.length + j) * 7 + fade;
    if (known && blends[key]) return blends[key];
    const f = g.createLinearGradient(-1, 0, 1, 0);
    f.addColorStop(0, css(from[1], 0)); f.addColorStop(fade / 20, css(from[1], 0.95));
    f.addColorStop(1 - fade / 20, css(to[1], 0.95)); f.addColorStop(1, css(to[1], 0));
    if (known) blends[key] = f;
    return f;
  }

  // Two places on the skin of a slime, `wide` to both sides of the one at x, y from its centre.
  function feet(o, x, y, wide) {
    const out = outline(o), a = Math.atan2(y, x), turn = Math.min(1.1, FOOT * wide / o.r);
    return [1, -1].flatMap(side => {
      const c = Math.cos(a + side * turn), s = Math.sin(a + side * turn);
      const d = 0.97 * reach(out, o.x, o.y, c, s, 3 * o.r);
      return [o.x + d * c, o.y + d * s];
    });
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
