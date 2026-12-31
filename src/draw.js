// Draws the game: slimes as wet, see-through jelly, and the line. No game rules here; the jar is in scene.js.
// The light inside, the bubbles and the highlight are not painted on: they are worked out in every frame from the live
// outline, and what is inside swings a little behind the skin.

import {JAR, RADII, STEP, outline, threads, spawnY, landingY, startX, setSize} from './body.js';
import {createEars, moveEars, withEars, withOldEars} from './ears.js';

// Smallest to biggest: cyan, pink, yellow, violet, lime, red, blue, orange, mint, raspberry.
const HUES = [190, 332, 47, 268, 80, 3, 216, 27, 158, 338];
const DEEP = [,,,,,,,,, 0.7];  // darker than the others by this, or raspberry would look like pink
const HALO = 1.3;        // how far the light around a slime reaches, in multiples of the slime
const DROOP = 0.2;       // how far a slime of `show` with cat ears sits below the middle, share of its radius
const BLEND = 0.8;       // seconds in which a merged slime takes on its new colour; the merge itself takes 0.3
const MILK = [255, 249, 250], CREAM = 0.55;  // what it passes through on the way, and how much of it
const SWAY = 18;         // how fast what is inside swings, radians/s
const CALM = 4.5;        // how fast that dies down, per second
const SLOSH = 0.25;      // furthest the inside gets from its place, share of the radius
const FADE = 10;         // steps in which a thread appears, or goes once its slimes have let go
// Skins closer than TOUCHING touch, those further apart than PARTED do not, in jar units. In between it fades from one
// to the other, as flat neighbours can hover there.
const TOUCHING = 1.5, PARTED = 4;
const MOUTH = 0.6;       // how far apart the skins are where the goo in a notch ends, share of the smaller radius
const LEAP = 1.5;        // an edge of goo whose end is suddenly further away than this glides there, in jar units
const GLIDE = 10;        // steps in which most of that is done
const WAIST = 0.75;      // how thick a thread is in the middle at first, share of its ends
const PULSE = 1.5;       // beats of the line per second while a lose clock runs
const RISE = 34;         // how far points float up
export const FLOAT = 100;  // steps until they are gone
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
const tonesOf = theme => HUES.map((h, i) => theme.tones.map(([s, l]) => rgb(h, s, l * (DEEP[i] ?? 1))));
const INK = HUES.map(h => css(rgb(h, 60, 17), 1)), CHEEK = HUES.map(h => css(rgb((h + 348) % 360, 95, 52), 0.45));
const mix = (a, b, t) => a.map((c, i) => c.map((v, k) => v + t * (b[i][k] - v)));
// On the way from one colour to another: with milk in between, as a plain mix of, say, violet and lime is mud.
const milky = (a, b, t) => {
  const milk = CREAM * (1 - (2 * t - 1) ** 4);
  return mix(a, b, t).map(c => c.map((v, k) => v + milk * (MILK[k] - v)));
};
const length = (x, y) => Math.sqrt(x * x + y * y);  // Math.hypot costs more
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// The font of a text on a canvas, that of the style or Baloo 2. The others have one weight.
export const type = (size, font) => `${font ? 400 : 800} ${size}px "${font ?? 'Baloo 2'}", system-ui, sans-serif`;

/* ---------- shape ---------- */
// Down the left wall of the jar, along the floor and up again, o outside of it, in jar units.
export function wall(g, o) {
  const c = JAR.corner + o;
  g.beginPath();
  g.moveTo(-o, 0);
  g.arcTo(-o, JAR.h + o, c, JAR.h + o, c);
  g.arcTo(JAR.w + o, JAR.h + o, JAR.w + o, 0, c);
  g.lineTo(JAR.w + o, 0);
}

// How much two skins touch, from 1 to 0, and the sum over gaps from 0 on of how much they do not.
const touch = gap => gap <= TOUCHING ? 1 : gap >= PARTED ? 0 : 1 - smooth((gap - TOUCHING) / (PARTED - TOUCHING));
const loose = gap => {
  if (gap <= TOUCHING) return 0;
  const t = (gap - TOUCHING) / (PARTED - TOUCHING);
  return (PARTED - TOUCHING) * (t < 1 ? t * t * t * (1 - t / 2) : t - 0.5);
};

// The ellipse that fits an outline round x, y best, as the symmetric matrix [xx, xy, yy] that makes it from a circle of
// radius 1. A circle of radius r gives [r, 0, r].
export function ellipse(p, x, y) {
  let area = 0, xx = 0, xy = 0, yy = 0;
  let ax = p[p.length - 2] - x, ay = p[p.length - 1] - y;
  for (let i = 0; i < p.length; i += 2) {
    const bx = p[i] - x, by = p[i + 1] - y, c = ax * by - bx * ay;
    area += c;
    xx += c * (ax * ax + ax * bx + bx * bx);
    yy += c * (ay * ay + ay * by + by * by);
    xy += c * (2 * ax * ay + ax * by + bx * ay + 2 * bx * by);
    ax = bx; ay = by;
  }
  xx *= 2 / 3 / area; xy *= 1 / 3 / area; yy *= 2 / 3 / area;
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

// Whether x, y lies inside an outline.
export function holds(p, x, y) {
  let inside = false, ax = p[p.length - 2], ay = p[p.length - 1];
  for (let i = 0; i < p.length; i += 2) {
    const bx = p[i], by = p[i + 1];
    if (ay > y !== by > y && x < ax + (y - ay) / (by - ay) * (bx - ax)) inside = !inside;
    ax = bx; ay = by;
  }
  return inside;
}

// The point of an outline nearest to x, y, as its place in the array.
function closest(p, x, y) {
  let best = Infinity, i = 0;
  for (let k = 0; k < p.length; k += 2) {
    const d = (p[k] - x) ** 2 + (p[k + 1] - y) ** 2;
    if (d < best) { best = d; i = k; if (d < 1e-9) break; }
  }
  return i;
}

// Finds the place on the two edges at point j of an outline that is nearest to x, y. The results are in these: the
// place, how far away it is (below 0 inside) and the direction of the outline there, of any length.
let footX, footY, footGap, footDx, footDy;
function findFoot(x, y, q, j) {
  const m = q.length, h = (j || m) - 2, k = j + 2 < m ? j + 2 : 0, qx = q[j], qy = q[j + 1];
  const ax = qx - q[h], ay = qy - q[h + 1], bx = q[k] - qx, by = q[k + 1] - qy, px = x - qx, py = y - qy;
  const s = (px * ax + py * ay) / (ax * ax + ay * ay || 1), t = (px * bx + py * by) / (bx * bx + by * by || 1);
  if (s >= 0 && t <= 0) {
    // Nearest is the point itself. One of its two edges alone does not tell inside from outside there.
    const a = Math.sqrt(ax * ax + ay * ay) || 1, b = Math.sqrt(bx * bx + by * by) || 1;
    footX = qx; footY = qy; footDx = ax / a + bx / b; footDy = ay / a + by / b;
  } else {
    // On the edge before it, on the one after it, or on the nearer of the two.
    const u = s < -1 ? -1 : s, v = t > 1 ? 1 : t;
    const first = t <= 0 || s < 0 && (px - u * ax) ** 2 + (py - u * ay) ** 2 <= (px - v * bx) ** 2 + (py - v * by) ** 2;
    footX = first ? qx + u * ax : qx + v * bx; footY = first ? qy + u * ay : qy + v * by;
    footDx = first ? ax : bx; footDy = first ? ay : by;
  }
  const dx = x - footX, dy = y - footY;
  footGap = Math.sqrt(dx * dx + dy * dy);
  if (footDx * dy - footDy * dx > 0) footGap = -footGap;
}

// From point j of an outline on to the one nearest to x, y: mostly further on in the direction of `step`, but behind a
// bend it can lie back.
function nearest(q, j, x, y, step) {
  const n = q.length;
  let d = (q[j] - x) ** 2 + (q[j + 1] - y) ** 2;
  for (let tries = 0; tries < 2; tries++, step = -step) for (;;) {
    const k = (j + step + n) % n, next = (q[k] - x) ** 2 + (q[k + 1] - y) ** 2;
    if (next >= d) break;
    j = k; d = next;
  }
  return j;
}

// Follows the skins of two slimes from where they are closest, points i and j, one way round until they are `wide`
// apart, or for `most` from where they part. Returns both skins up to there as flat x, y (a and b, which end with the
// feet of the goo), the directions back along them, and how long the goo is from where they part.
export function notch(p, i, q, j, way, wide, most) {
  const m = p.length, n = q.length;
  let x = p[i], y = p[i + 1];
  findFoot(x, y, q, j);
  let fx = footX, fy = footY, gap = footGap, on = touch(gap), long = 0;
  const a = [x, y], b = [fx, fy], first = j;
  for (let left = m / 4; ; left--) {
    i = (i + 2 * way + m) % m;
    const nx = p[i], ny = p[i + 1], ex = nx - x, ey = ny - y, l = Math.sqrt(ex * ex + ey * ey) || 1;
    j = nearest(q, j, nx, ny, -2 * way);
    findFoot(nx, ny, q, j);
    const next = footGap, gx = footX - fx, gy = footY - fy, still = touch(next);
    // The length does not count where the skins touch.
    const free = on === 1 && still === 1 ? 0
      : l * (Math.abs(next - gap) > 1e-3 ? (loose(next) - loose(gap)) / (next - gap) : 1 - on);
    // Between two points, so that the goo moves evenly.
    let t = free > most - long ? (most - long) / free : 1;
    if (next > wide) t = Math.min(t, Math.max(0, (wide - gap) / (next - gap)));
    a.push(x + t * ex, y + t * ey);
    long += t * free;
    if (t < 1 || left <= 0) {
      // All points of the second skin in between, also those at a corner that no point of the first is near to.
      for (let k = first, all = n / 4; k !== j && all > 0; k = (k - 2 * way + n) % n, all--) b.push(q[k], q[k + 1]);
      b.push(fx + t * gx, fy + t * gy);
      const k = way / (length(footDx, footDy) || 1);
      return {a, b, back: [-ex / l, -ey / l, k * footDx, k * footDy], long};
    }
    x = nx; y = ny; fx += gx; fy += gy; gap = next; on = still;
  }
}

// The points of an outline from i on, one way round, for a length of `long`.
function along(p, i, way, long) {
  const out = [p[i], p[i + 1]];
  for (let left = p.length / 4; left > 0; left--) {
    const k = (i + 2 * way + p.length) % p.length, ex = p[k] - p[i], ey = p[k + 1] - p[i + 1];
    const l = length(ex, ey) || 1, t = Math.min(1, long / l);
    out.push(p[i] + t * ex, p[i + 1] + t * ey);
    if (t < 1) break;
    long -= l; i = k;
  }
  return out;
}

// What is inside a slime: `at` holds how far it is from its place and its ellipse, which swing after those of the skin.
export const createInside = (tones, vx, vy, m) => (
  {at: [0, 0, ...m], speed: [0, 0, 0, 0, 0], vx, vy, tones, from: null, age: 0, old: null, still: false});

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
// calm: less movement in everything that is not a slime. Call `setTheme` before the first picture.
export function createPainter(canvas, calm = false) {
  const g = canvas.getContext('2d');
  // CSS pixels per jar unit, where the rim starts, the lower end of the header, and the slime that hangs, in page pixels.
  const view = {scale: 1, x: 0, y: 0, high: 0, ratio: 1, hang: null};
  let font;
  const round = RADII.map((_, level) => { const b = {}; setSize(b, level); return b.rest; });
  // Of the theme: `tones` has one entry per level, and the slimes hold these very arrays, so that what is made once per
  // level is found by them: light inside, halo, colours of the skin and the bright rim, goo.
  let theme, tones, light, halos, skins, rims, blends;
  let world = null, insides = new Map(), strands = new Map(), heads = new Map(), byId, passed, gliding, reaches;

  // At any time; the next `paint` or `show` is all in the new colours.
  function setTheme(next) {
    theme = next; tones = tonesOf(theme); blends = [];
    light = tones.map(gradient); halos = theme.halo ? tones.map(glow) : [];
    skins = tones.map(skinOf); rims = tones.map(rimOf);
    for (const b of world?.bodies ?? []) {
      const s = insides.get(b.id), before = tones[b.merge?.plop ? b.level : b.level - 1];
      if (!s) continue;
      if (s.from) s.from = before;
      s.old?.forEach(half => { half.tones = before; });
      tint(s, b.level);
    }
  }
  // The points of merges; without it in Baloo 2.
  function setFont(next) { font = next; }
  const skinOf = tones => css(tones[4], theme.skin.alpha), rimOf = tones => css(tones[3], theme.shine);
  const skinWidth = r => Math.max(0.7, theme.skin.wide * r);

  // For a circle of radius 1: it is stretched to the slime when painted.
  function gradient([inner, body, edge]) {
    const f = g.createRadialGradient(0.25, 0.45, 0.1, 0, 0, 1.25);
    f.addColorStop(0, css(inner, 0.92)); f.addColorStop(0.6, css(body, 0.88)); f.addColorStop(1, css(edge, 0.92));
    return f;
  }
  function glow([, body]) {
    const f = g.createRadialGradient(0, 0, 0.7, 0, 0, HALO);
    f.addColorStop(0, css(body, theme.halo)); f.addColorStop(1, css(body, 0));
    return f;
  }

  // w and h are those of the page, `place` is what `layout` in scene.js gives.
  function fit(w, h, ratio, {scale, x, y, top, head}) {
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    Object.assign(view, {scale, ratio, x, y, high: top + head});
  }

  // Two slimes have just started to merge; call it before the next `paint`. The joined one starts with both colours.
  function join(idA, idB) {
    // The joined one also starts with the ears of both.
    heads.set(idA, {...createEars(), old: [idA, idB].map(id => heads.get(id)?.ears)});
    heads.delete(idB);
    const a = insides.get(idA), b = insides.get(idB);
    if (!a || !b) return insides.delete(idA);  // not painted yet
    a.old = [a, b].map(({tones, at}) => ({tones, m: at.slice(2)}));
    a.from = mix(a.tones, b.tones, 0.5);
    a.age = 0;
    insides.delete(idB);
  }

  // Paints everything, `steps` physics steps after the last time. `danger` is that of core.js, `time` the steps played,
  // and floats are the points of merges as {x, y, points, age}. `cats` tells from the id of a slime whether it has cat
  // ears, `hand.cat` whether the hanging one has. Returns whether something inside, or an ear, still moves.
  function paint({world: now, hand, droplets, floats, danger, time, cats}, steps) {
    if (now !== world) { world = now; insides = new Map(); strands = new Map(); heads = new Map(); }
    if (!world.sticky) strands.clear();  // at once, without fading
    const {bodies} = world;
    byId = new Map(bodies.map(b => [b.id, b]));
    for (const id of insides.keys()) if (!byId.has(id)) insides.delete(id);
    let moving = false;
    for (const b of bodies) moving = follow(b, steps) || moving;
    moving = prick(cats, steps) || moving;
    reaches = bodies.map(b => insides.get(b.id).far);
    const growing = spin(steps);
    passed = steps; gliding = false;

    const hung = place(hand), {scale, x, y} = view;
    view.hang = {x: x + scale * hung[0], y: y + scale * hung[1], r: scale * RADII[hand.level]};
    clear();
    g.lineCap = g.lineJoin = 'round';
    if (theme.halo) shineAll(hand.level, hung);
    limit(danger.share, time);
    for (const t of strands.values()) web(t);
    // With ears the small ones come last, so that no ear covers them.
    for (const b of heads.size ? [...bodies].sort((a, b) => b.r - a.r) : bodies) slime(b);
    for (const b of bodies) faces(b, danger.ids.includes(b.id));
    splash(droplets);
    hanging(hand, hung);
    for (const f of floats) points(f);
    return moving || growing || gliding;
  }
  const clear = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    toJar();
  };
  // Back to jar units. Cheaper than save and restore.
  const toJar = () => {
    const {scale, ratio, x, y} = view;
    g.setTransform(scale * ratio, 0, 0, scale * ratio, x * ratio, y * ratio);
  };

  function follow(b, steps) {
    let s = insides.get(b.id);
    if (s?.still && b.asleep && !s.from) return false;
    const p = outline(b), m = ellipse(p, b.x, b.y);
    if (!s) insides.set(b.id, s = createInside(tones[b.level], b.vx, b.vy, m));
    s.shape = m;
    s.far = 0;  // its furthest point, squared
    for (let i = 0; i < p.length; i += 2) s.far = Math.max(s.far, (p[i] - b.x) ** 2 + (p[i + 1] - b.y) ** 2);
    sway(s, m, b.vx, b.vy, steps);
    if (!b.merge) s.old = null;
    if (s.from) {
      s.age += steps * STEP;
      tint(s, b.level);
    }
    return !s.still || !!s.from;
  }
  // Moves the ears of all slimes that have some, and returns whether one still moves.
  function prick(cats, steps) {
    for (const [id, head] of heads) {
      // The ears of two that merge lie down first, also when the new slime has none.
      if (!cats?.(id) && !(byId.get(id)?.merge && head.old?.some(Boolean)) || !byId.has(id)) heads.delete(id);
    }
    let moving = false;
    if (cats) for (const b of world.bodies) {
      if (!cats(b.id)) continue;
      if (!heads.has(b.id)) heads.set(b.id, createEars());
      moving = moveEars(heads.get(b.id), b, world.bodies, steps, calm) || moving;
    }
    return moving;
  }
  // The colours of a slime, which is on the way from those it had before for a while.
  function tint(s, level) {
    const t = smooth(s.age / BLEND);
    if (t === 1) s.from = null;
    s.tones = s.from ? milky(s.from, tones[level], t) : tones[level];
  }

  // The light around all slimes. It ends at the glass, but above the rim it is free.
  function shineAll(level, [x, y]) {
    const far = 1e4;
    g.save();
    wall(g, 0.5);
    g.lineTo(far, 0); g.lineTo(far, -far); g.lineTo(-far, -far); g.lineTo(-far, 0);
    g.clip();
    for (const b of world.bodies) {
      const s = insides.get(b.id);
      halo(b.x, b.y, s.shape, s.tones);
    }
    halo(x, y, [RADII[level], 0, RADII[level]], tones[level]);
    g.restore();
  }
  function halo(x, y, [xx, xy, yy], own) {
    g.transform(xx, xy, xy, yy, x, y);
    g.beginPath(); g.arc(0, 0, HALO, 0, TAU);
    g.fillStyle = halos[tones.indexOf(own)] ?? glow(own); g.fill();
    toJar();
  }

  // The line. While a lose clock runs it pulses, faintly at first: many clocks stop again soon.
  function limit(share, time) {
    const beat = Math.min(1, 4 * share) * (calm ? 1 : 0.5 - 0.5 * Math.cos(TAU * PULSE * time * STEP));
    g.setLineDash([5, 8]);
    g.globalAlpha = 0.55 + 0.45 * beat; g.strokeStyle = theme.line; g.lineWidth = 1.6 + 2.4 * beat;
    g.beginPath(); g.moveTo(8, JAR.line); g.lineTo(JAR.w - 8, JAR.line); g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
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
      const j = (i + 2) % m, x = p[j] - p[h], y = p[j + 1] - p[h + 1], k = d / (length(x, y) || 1);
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
    const k = 1 / (1 + length(x, y) / (SLOSH * r));
    return [k * x, k * y];
  };

  function slime(b) {
    const s = insides.get(b.id), p = outline(b), {merge: m} = b, {old, size} = sizes(b), [lx, ly] = offset(s, size);
    const head = heads.get(b.id);
    const eared = head && (m ? head.old && withOldEars(p, m, old, head.old) : withEars(p, b.x, b.y, size, head.ears));
    goo(eared?.outline ?? p, b.x + lx, b.y + ly, size, s.at.slice(2), s.tones, () => {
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
    insideEars(eared);
    if (!m) return wet(p, b.x, b.y, size, s.at, b.id, 1);
    // The old highlights go before the new one comes.
    const t = smooth(m.t / 0.6);
    for (const [x, y] of [[m.ax, m.ay], [m.bx, m.by]]) wet(p, x, y, old, [0, 0, old, 0, old], b.id, 1 - t, 1.1 * old);
    wet(p, b.x, b.y, size, s.at, b.id, smooth((m.t - 0.4) / 0.5));
  }

  // The goo itself, x, y being where its light is. `more` may paint on it before the rim.
  function goo(p, x, y, r, m, own, more) {
    const known = tones.indexOf(own);
    skin(p);
    shine(light[known] ?? gradient(own), x, y, m);
    more?.();
    g.strokeStyle = skins[known] ?? skinOf(own); g.lineWidth = skinWidth(r);
    g.stroke();
    if (!theme.shine) return;
    skin(inset(p, 0.075 * r));
    g.strokeStyle = rims[known] ?? rimOf(own); g.lineWidth = 0.085 * r;
    g.stroke();
  }

  function insideEars(eared) {
    if (!eared?.insides.length) return;
    g.fillStyle = theme.fur.inner; g.globalAlpha = 0.85;
    for (const p of eared.insides) { skin(p); g.fill(); }
    g.globalAlpha = 1;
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
      const d = length(dx, dy) || 1;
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
    dot(x + 0.8 * mx, y + 0.8 * my, 0.34 * length(bx - ax, by - ay), 0.11 * length(mx, my),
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
      const p = byId.get(a), q = byId.get(b), key = a * 2 ** 26 + b;
      const {shown = 0, ways = []} = strands.get(key) ?? {};
      strands.set(key, {p, q, ax: ax - p.x, ay: ay - p.y, bx: bx - q.x, by: by - q.y, strength: t.strength,
        shown, ways, fresh: true, snapped: false});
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
    const {bodies} = world;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i], dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy < reaches[i] && b !== p && b !== q && holds(outline(b), x, y)) return true;
    }
    return false;
  }

  // The goo between two slimes, all of it behind them: it fills the notches on both sides of the place where they
  // touch, and is drawn out to a thread when they part.
  function web(t) {
    const {p, q, strength, shown, snapped} = t, r = Math.min(p.r, q.r), P = outline(p), Q = outline(q);
    if (!shown) return;
    const i = closest(P, p.x + t.ax, p.y + t.ay), j = closest(Q, q.x + t.bx, q.y + t.by);
    const ax = P[i], ay = P[i + 1], bx = Q[j], by = Q[j + 1], dx = bx - ax, dy = by - ay;
    const h = nearest(Q, j, ax, ay, 2);  // where the walk along the skins starts
    findFoot(ax, ay, Q, h);
    const gap = Math.max(0, footGap);
    if (gap > PARTED) for (const k of [0.25, 0.5, 0.75]) if (taken(p, q, ax + k * dx, ay + k * dy)) return;
    const size = shown * r, apart = smooth((gap - TOUCHING) / (0.4 * r));
    const side = way => {
      const s = notch(P, i, Q, h, way, gap + MOUTH * size, size * (0.4 + 0.5 * strength));
      if (!apart) return s;
      // Further apart, all of the second skin is nearest to its tip, so the goo needs a foot of its own there.
      const [x, y] = s.b.slice(-2), own = along(Q, j, -way, size * (0.2 + 0.4 * strength)), n = own.length;
      own[n - 2] = x + apart * (own[n - 2] - x); own[n - 1] = y + apart * (own[n - 1] - y);
      s.b = own;
      return s;
    };
    const one = side(1), two = side(-1);
    // From one slime to the other: along the thread once there is one.
    const whole = (1 - apart) / (length(q.x - p.x, q.y - p.y) || 1), part = apart / (length(dx, dy) || 1);
    let ux = whole * (q.x - p.x) + part * dx, uy = whole * (q.y - p.y) + part * dy;
    const d = length(ux, uy) || 1, x = (ax + bx) / 2, y = (ay + by) / 2, way = Math.max(0.3 * r, gap / 2);
    ux /= d; uy /= d;
    // The colours change straight across it.
    const paint = (tone, wide) => {
      const colour = blend(p, q, tone);
      if (typeof colour === 'string') {  // one and the same
        if (wide) { g.strokeStyle = colour; g.lineWidth = wide; g.stroke(); } else { g.fillStyle = colour; g.fill(); }
        return;
      }
      g.transform(way * ux, way * uy, -way * uy, way * ux, x, y);
      if (wide) { g.strokeStyle = colour; g.lineWidth = wide / way; g.stroke(); }
      else { g.fillStyle = colour; g.fill(); }
      toJar();
    };
    const edge = skinWidth(r);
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
    const rim = ({a, b, back, long}) => {
      const x0 = a[a.length - 2], y0 = a[a.length - 1], x3 = b[b.length - 2], y3 = b[b.length - 1];
      const h = 0.4 * long;
      let x1 = x0 + h * back[0], y1 = y0 + h * back[1], x2 = x3 + h * back[2], y2 = y3 + h * back[3];
      if (apart) {
        const wide = (ux * (y0 + y3 - 2 * y) - uy * (x0 + x3 - 2 * x)) / 2, c = (4 * WAIST * strength - 1) / 3 * wide;
        x1 += apart * (ax + 0.4 * dx - c * uy - x1); y1 += apart * (ay + 0.4 * dy + c * ux - y1);
        x2 += apart * (ax + 0.6 * dx - c * uy - x2); y2 += apart * (ay + 0.6 * dy + c * ux - y2);
      }
      return [x0, y0, x1, y1, x2, y2, x3, y3];
    };
    const e = glide(t, 0, rim(one)), f = glide(t, 1, rim(two)), back = s => {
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
  }

  // Among many neighbours the place where an edge ends can leap from one frame to the next: a third slime moves in, or
  // the skins touch in another place. The edge then glides from where it was. The two slimes have to be slow, or it
  // would lag behind them. `ways` holds where each edge belongs, seen from the centres, and how far off it is.
  function glide({p, q, ways}, i, edge) {
    let way = ways[i], most = 0;
    if (!way) way = ways[i] = {to: null, off: null};
    const {to} = way, slow = p.vx * p.vx + p.vy * p.vy < 3600 && q.vx * q.vx + q.vy * q.vy < 3600;
    const leap = (k, o) => Math.abs(edge[k] - o.x - to[k]) + Math.abs(edge[k + 1] - o.y - to[k + 1]) > LEAP;
    const leaps = to && slow && (leap(0, p) || leap(6, q));
    if (leaps) way.off ??= [0, 0, 0, 0, 0, 0, 0, 0];
    if (!to) way.to = edge.slice();
    const {off} = way, left = off && Math.exp(-3 * passed / GLIDE);
    for (let k = 0; k < 8; k++) {
      const o = k < 4 ? p : q, at = edge[k] - (k % 2 ? o.y : o.x);
      if (off) {
        off[k] = (off[k] + (leaps ? to[k] - at : 0)) * left;
        most = Math.max(most, Math.abs(off[k]));
        edge[k] += off[k];
      }
      way.to[k] = at;
    }
    if (most < 0.1) way.off = null;
    else gliding = true;
    return edge;
  }

  // From one colour to the other between x = -1 and 1, stretched like `gradient`. In the middle lies the hue between
  // the two: a plain mix of, say, green and red is mud. Only those of slimes that are still changing their colour are
  // made anew.
  function blend(p, q, tone) {
    const from = insides.get(p.id).tones, to = insides.get(q.id).tones;
    const known = from === tones[p.level] && to === tones[q.level];
    const key = (p.level * tones.length + q.level) * 5 + tone;
    if (known && blends[key]) return blends[key];
    if (known && p.level === q.level) return blends[key] = css(from[tone], 1);
    const f = g.createLinearGradient(-1, 0, 1, 0);
    f.addColorStop(0, css(from[tone], 1));
    f.addColorStop(0.5, css(middle(p, q, theme.between[tone === 4 ? 1 : 0]), 1));
    f.addColorStop(1, css(to[tone], 1));
    if (known) blends[key] = f;
    return f;
  }
  const middle = (p, q, light) => {
    const a = HUES[p.level], way = (HUES[q.level] - a + 540) % 360 - 180;
    return rgb((a + way / 2 + 360) % 360, theme.middle, light);
  };

  // The two old faces until they meet, then the new one, which grows to its size.
  function faces(b, worried) {
    const {x, y, level, merge: m} = b, {old, size} = sizes(b), s = insides.get(b.id), [lx, ly] = offset(s, size);
    if (m && length(m.ax - m.bx, m.ay - m.by) > 1.2 * old) {
      const was = m.plop ? level : level - 1;
      face(m.ax, m.ay, old, was, old, worried); face(m.bx, m.by, old, was, old, worried);
    } else {
      const p = outline(b), fx = x + lx / 2, fy = y + ly / 2;
      const room = Math.min(reach(p, fx, fy, 1, 0, 2 * size), reach(p, fx, fy, -1, 0, 2 * size));
      face(fx, fy, size, level, room, worried);
    }
  }

  // One mood per size, always upright, but above the line all look worried. room: from x to the nearer side of the skin.
  function face(x, y, r, level, room = r, worried = false) {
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
    g.fillStyle = theme.cheek ?? CHEEK[level]; g.fill();
    // Eyes: open, happy or sleepy.
    const eyes = worried ? 'oo' : ['oo', 'hh', 'oo', 'ss', 'oh', 'oo', 'hh', 'oo', 'ss', 'hh'][level], open = [];
    g.fillStyle = g.strokeStyle = INK[level];
    g.lineWidth = Math.max(1.1, 0.055 * u);
    g.beginPath();  // everything filled
    for (const i of [0, 1]) {
      if (eyes[i] !== 'o') continue;
      open.push(x + (2 * i - 1) * e);
      dot(open.at(-1), y, eye, 1.15 * eye);
    }
    const mouth = worried ? null : level;
    if (mouth === 0 || mouth === 5) dot(x, m + 0.5 * w, 0.6 * w, 0.75 * w);  // surprised
    if (mouth === 1 || mouth === 6 || mouth === 9) arc(x, m - 0.2 * w, 1.3 * w, 0, Math.PI);  // laughing
    g.fill();
    g.beginPath();  // everything drawn as a line
    for (const i of [0, 1]) {
      const at = x + (2 * i - 1) * e;
      if (eyes[i] === 'h') arc(at, y + 0.4 * eye, eye, 1.1 * Math.PI, 1.9 * Math.PI);
      if (eyes[i] === 's') arc(at, y - 0.3 * eye, eye, 0.1 * Math.PI, 0.9 * Math.PI);
    }
    if (mouth === 2 || mouth === 7) for (const s of [-1, 1]) arc(x + 0.7 * s * w, m, 0.7 * w, 0, Math.PI);  // a cat’s
    if (mouth === 3) arc(x, m, 0.6 * w, 0, Math.PI);
    if (mouth === 4 || mouth === 8) arc(x, m - 0.6 * w, 1.2 * w, 0.15 * Math.PI, 0.85 * Math.PI);
    if (worried) {
      arc(x, m + 1.1 * w, 1.1 * w, 1.2 * Math.PI, 1.8 * Math.PI);
      for (const s of [-1, 1]) {  // brows, up in the middle
        g.moveTo(x + s * (e - 0.9 * eye), y - 2.5 * eye); g.lineTo(x + s * (e + 1.1 * eye), y - 1.6 * eye);
      }
    }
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

  // The points of a merge, on their way up.
  function points({x, y, points: n, age}) {
    const t = age / FLOAT;
    g.globalAlpha = 1 - smooth(2 * t - 1);
    g.font = type(16 + Math.min(16, n / 4), font); g.textAlign = 'center';
    g.strokeStyle = '#FFF'; g.lineWidth = 4; g.fillStyle = INK[9];
    x = Math.min(Math.max(x, 25), JAR.w - 25); y -= calm ? 0 : RISE * t * (2 - t);
    g.strokeText(`+${n}`, x, y); g.fillText(`+${n}`, x, y);
    g.globalAlpha = 1;
  }

  // A slime at rest that is not in the jar.
  function single(level, x, y, cat) {
    const r = RADII[level], p = round[level].map((v, i) => v + (i % 2 ? y : x));
    const eared = cat ? withEars(p, x, y, r, createEars().ears) : null;
    goo(eared?.outline ?? p, x, y, r, [r, 0, r], tones[level]);
    insideEars(eared);
    wet(p, x, y, r, [0, 0, r, 0, r], level, 1);
    face(x, y, r, level);
  }

  // For a canvas of its own, `size` CSS pixels wide and high: nothing but one slime, `small` its radius there. The light
  // around it needs HALO times that. `cat`: with cat ears, for which it sits a little lower.
  function show(level, size, ratio, small, cat = false) {
    canvas.width = canvas.height = Math.round(size * ratio);
    Object.assign(view, {scale: small / RADII[level], ratio, x: size / 2, y: size / 2 + (cat ? DROOP * small : 0)});
    clear();
    g.lineCap = g.lineJoin = 'round';
    const r = RADII[level];
    if (theme.halo) halo(0, 0, [r, 0, r], tones[level]);
    single(level, 0, 0, cat);
  }

  // Where the hanging slime is: right above the last one while that is still in the way, but always under the header.
  function place({level, x}) {
    x = startX(level, x);
    return [x, Math.max(spawnY(world, level, x), HALO * RADII[level] + (view.high - view.y) / view.scale)];
  }
  function hanging({level, line, cat}, [x, y]) {
    const r = RADII[level];
    if (line) {
      const end = landingY(world, level, x);
      g.strokeStyle = theme.line; g.lineWidth = 2; g.globalAlpha = 0.7;
      if (end - y > 2 * r) {
        g.setLineDash([1, 7]);
        g.beginPath(); g.moveTo(x, y + r); g.lineTo(x, end - r); g.stroke();
        g.setLineDash([]);
      }
      g.beginPath(); dot(x, end, r); g.stroke();
      g.globalAlpha = 1;
    }
    single(level, x, y, cat);
  }

  return {view, setTheme, setFont, fit, join, paint, show};
}
