// The scenery behind the slimes, on a canvas of its own: the page, a style (src/styles/), the jar and the row of sizes.
// It is painted once, and later only the parts of it that change.

import {JAR, RADII} from './body.js';
import {roll} from './core.js';
import {createPainter, type, wall} from './draw.js';

/* ---------- layout ---------- */
// All in CSS pixels.
const BESIDE = 22;             // between the jar and the edge of the page
const HEAD = 54, TALL = 84;    // height of the header, on short screens and where there is room
const HEADER = 375;            // width of the header, at least, on pages that have it
const FACE = 48;               // from the header down to the mouth, at least
const BARE = 10, ROW = 42;     // under the jar, without the row of sizes and with it
const ROOMY = 10;              // how much more than ROW it may get
const EDGE = 11;               // between the inside of the jar and the row
export const HANG = 2 * RADII[4] + 3;  // the biggest slime that drops reaches this far over the rim, in jar units
export const STRIP = 8;        // of the solid colour at the top edge, see #topbar in style.css

// Where everything goes on a page of that size: the rim and the scale of the jar, the width and height of the header,
// and the row of sizes, or null where the jar would have to shrink for it. `safe` is what the phone covers at the top and
// the bottom.
export function layout(w, h, {top, bottom}) {
  const free = h - top - bottom - HEAD - FACE;
  const fits = under => Math.min((w - 2 * BESIDE) / JAR.w, (free - under) / (JAR.h + HANG));
  const row = fits(ROW) === fits(BARE), scale = Math.max(0.1, fits(BARE));
  const spare = Math.max(0, free - (row ? ROW : BARE) - scale * (JAR.h + HANG));
  const more = row ? Math.min(ROOMY, spare / 3) : 0, under = (row ? ROW : BARE) + more;
  const wide = Math.min(w, Math.max(HEADER, scale * JAR.w + 2 * BESIDE));
  return {w, h, top, wide, scale, x: (w - scale * JAR.w) / 2, y: h - bottom - under - scale * JAR.h,
    head: HEAD + Math.min(TALL - HEAD, spare - more),
    row: row ? {y: h - bottom - under + EDGE, h: under - EDGE - 2} : null};
}

// How many sizes the player has made: those that drop, the stored number if it makes sense, or the biggest in the jar.
export function knownSizes(stored, bodies) {
  const n = Number(stored);
  return Math.max(5, Number.isInteger(n) && n <= RADII.length ? n : 0, ...bodies.map(b => b.level + 1));
}

// Where a style paints the pictures behind the header: the middle of the menu button, of the two lines with the scores
// and of the next slime, which is up to 48 px wide with its light. The same places are in style.css.
export function spots({w, top, wide, head}) {
  const left = (w - wide) / 2;
  return {menu: {x: left + 37, y: top + 39}, score: {x: w / 2, y: top + 12 + 0.265 * head},
    next: {x: left + wide - 49.5, y: top + 34}};
}
// The middle of each place in the row of sizes, and its width.
export function slots({row, scale, x}) {
  const w = (scale * JAR.w + 10) / RADII.length;
  return RADII.map((_, i) => ({x: x - 5 + w * (i + 0.5), y: row.y + row.h / 2, w}));
}

// For `parts`: the box, from y = `from` down to the rim, of what goes with the slime that hangs, wherever that is.
export function trail({w, scale, y}, from, hang) {
  return {box: [0, from, w, y - RADII[0] * scale / 2 - from],
    key: hang && `${hang.x.toFixed(1)} ${hang.y.toFixed(1)} ${hang.r}`};
}

/* ---------- drawing helpers ---------- */
const TAU = 2 * Math.PI;
export const INKY = '#40263A';  // eyes on light colours
// Calls draw with x, y as the origin, turned and k times as big.
export function at(g, x, y, k, turn, draw) {
  g.save(); g.translate(x, y); g.rotate(turn); g.scale(k, k); draw(); g.restore();
}
// Fills the path, with a line round it.
export function fill(g, theme, colour, edge) {
  g.fillStyle = colour; g.fill();
  if (edge) { g.strokeStyle = edge; g.lineWidth = theme.outline || 2; g.stroke(); }
}
// The colour of the line round scenery, 0 in themes without.
export const line = theme => theme.outline ? theme.ui.ink : 0;
export function oval(g, x, y, a, b = a) { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, TAU); }
// A box with round corners, those at the top and those at the bottom.
export function box(g, x, y, w, h, top, bottom = top) {
  g.beginPath(); g.moveTo(x + top, y);
  g.arcTo(x + w, y, x + w, y + h, top); g.arcTo(x + w, y + h, x, y + h, bottom);
  g.arcTo(x, y + h, x, y, bottom); g.arcTo(x, y, x + w, y, top);
  g.closePath();
}
// The three lines of the menu button, round the origin.
export function bars(g, colour) {
  g.strokeStyle = colour; g.lineWidth = 3.4;
  g.beginPath();
  for (const y of [-6, 0, 6]) { g.moveTo(-8, y); g.lineTo(8, y); }
  g.stroke();
}
// Paths round the origin.
export function star(g, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? 0.55 * r : r;
    g.lineTo(q * Math.cos(a), q * Math.sin(a));
  }
  g.closePath();
}
export function heart(g, r) {
  g.beginPath(); g.moveTo(0, r);
  g.bezierCurveTo(-1.9 * r, -0.3 * r, -0.8 * r, -1.35 * r, 0, -0.45 * r);
  g.bezierCurveTo(0.8 * r, -1.35 * r, 1.9 * r, -0.3 * r, 0, r);
  g.closePath();
}
// A face k times as big for things that are not slimes, round the origin, in the mood of the state.
export function smile(g, colour, k, {mood, blink}) {
  g.fillStyle = 'rgba(255,90,130,.42)';
  g.beginPath();
  for (const i of [-1, 1]) { g.moveTo(19.5 * i * k, 6 * k); g.ellipse(15 * i * k, 6 * k, 4.5 * k, 3 * k, 0, 0, TAU); }
  g.fill();
  g.fillStyle = g.strokeStyle = colour; g.lineWidth = 2 * k;
  for (const i of [-1, 1]) {
    if (mood === 'plop' || blink) {
      g.beginPath();
      if (mood === 'plop') g.arc(8.5 * i * k, 2 * k, 3.4 * k, 1.1 * Math.PI, 1.9 * Math.PI);
      else g.arc(8.5 * i * k, -1.5 * k, 3.4 * k, 0.1 * Math.PI, 0.9 * Math.PI);
      g.stroke();
    } else { oval(g, 8.5 * i * k, 0, 2.6 * k, 3.2 * k); g.fill(); }
  }
  if (mood === 'worried') { oval(g, 0, 7 * k, 2.2 * k, 2.6 * k); g.fill(); return; }
  g.beginPath(); g.arc(0, 3 * k, 4 * k, 0.3, Math.PI - 0.3); g.stroke();
}
export function glass(g, theme, {scale, x, y}, rim = theme.rim) {
  g.save();
  g.translate(x, y); g.scale(scale, scale);
  wall(g, 3);
  g.fillStyle = theme.glass; g.fill();
  if (theme.outline) { g.strokeStyle = theme.ui.ink; g.lineWidth = 5 + 2 * theme.outline; g.stroke(); }
  g.strokeStyle = rim; g.lineWidth = 5; g.stroke();
  g.restore();
}

/* ---------- the scene ---------- */
const BLINK = 150;     // ms the eyes are closed
const SWING = 2.2;     // how fast the tail sways, radians/s
const CROWN = 52;      // px over a sheet for what it wears, as in style.css

// A style (src/styles/) is
//   id: also its name in lang/ and in style.css, where [data-style=id] sets what it changes in the header and the sheets.
//   font: for texts on a canvas, if it is not Baloo 2. The page takes it from --font in style.css.
//   paint(g, theme, place, state): everything between the page and the row of sizes: the scenery, the jar (`glass`) and
//     what lies behind the header (`spots`).
//   parts(place, state): what changes, as a list of {box: [x, y, w, h], key}. A box is painted again when its key has
//     changed. It holds all that changes with the key, stays where it is until the next `fit`, and ends above the row of
//     sizes (`place.row.y`), which is not painted again with it.
//   crown(g, theme, w, y, h): what a sheet wears, on a canvas w wide and h high, with the top edge of the sheet at y.
//   icon(g, theme): its picture in the menu, round the origin on a disc with a radius of 25.
// `place` is what `layout` gives. The state is {look, mood, blink, sway, hang}: look and sway from -1 to 1, for eyes and
// for what swings, and the slime that hangs as {x, y, r} in page pixels, or null while none does.
// calm: `sway` stays 0.
export function createScene(canvas, calm = false) {
  const g = canvas.getContext('2d', {alpha: false}), stamp = document.createElement('canvas');
  const painter = createPainter(stamp);
  let place, ratio, theme, style;
  let last = {};  // what is on the canvas, `keys` those of the parts; without `known` all of it is painted again
  let phase = 0, before = 0, blinks = 0, blinkAt = 0;

  function fit(next, dots) {
    place = next; ratio = dots; last = {};
    canvas.width = Math.round(place.w * ratio); canvas.height = Math.round(place.h * ratio);
  }
  function setTheme(next) { theme = next; painter.setTheme(theme); last = {}; }
  function setStyle(next) { style = next; last = {}; }

  // mood is 'happy', 'worried' or 'plop', x where the slime hangs in jar units, known how many sizes have been made, hang
  // as in the state, now the time in ms.
  function paint({x, mood, known, moving, hang = null}, now) {
    if (!place) return;
    if (moving && !calm) phase += SWING * Math.min(100, now - before) / 1000;
    before = now;
    if (now >= blinkAt + BLINK) blinkAt = now + 4000 + 3000 * roll(2, blinks++);
    const state = {look: Math.round(20 * (x / JAR.w - 0.5)) / 10, mood, blink: now >= blinkAt,
      sway: Math.round(10 * Math.sin(phase)) / 10, hang};
    const parts = style.parts(place, state), all = last.known !== known;
    const due = all ? [] : parts.filter(({key}, i) => key !== last.keys[i]);
    if (!all && !due.length) return;
    last = {known, keys: parts.map(p => p.key)};
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.save();
    if (!all) {
      g.beginPath();
      // Whole pixels, or the edges of the boxes would show in time.
      for (const [x, y, w, h] of due.map(({box}) => box.map(v => v * ratio))) {
        const l = Math.floor(x), t = Math.floor(y);
        g.rect(l, t, Math.ceil(x + w) - l, Math.ceil(y + h) - t);
      }
      g.clip();
    }
    g.scale(ratio, ratio);
    g.lineCap = g.lineJoin = 'round';
    page();
    style.paint(g, theme, place, state);
    if (all && place.row) sizes(known);
    g.restore();
  }

  // On the canvas of a sheet that is open.
  function crown(sheet, dots) {
    const c = sheet.getContext('2d'), {clientWidth: w, clientHeight: h} = sheet;
    sheet.width = Math.round(w * dots); sheet.height = Math.round(h * dots);
    c.scale(dots, dots);
    c.lineCap = c.lineJoin = 'round';
    style.crown(c, theme, w, CROWN, h);
  }

  function page() {
    const f = g.createLinearGradient(0, place.top + STRIP, 0, place.h);
    f.addColorStop(0, theme.page[0]); f.addColorStop(1, theme.page[1]);
    g.fillStyle = f; g.fillRect(0, 0, place.w + 1, place.h + 1);
  }

  // All ten sizes from small to big, a “?” for those never made.
  function sizes(known) {
    const places = slots(place), most = Math.min(16, place.row.h / 2);
    for (let level = 0; level < RADII.length; level++) {
      const r = most * (0.62 + 0.042 * level), {x, y} = places[level], size = 3 * r;
      if (level < known) {
        painter.show(level, size, ratio, r);
        g.drawImage(stamp, x - size / 2, y - size / 2, size, size);
        continue;
      }
      oval(g, x, y, r);
      g.globalAlpha = 0.35; fill(g, theme, theme.ui.ink); g.globalAlpha = 1;
      g.font = type(1.35 * r, style.font); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = theme.dark ? theme.page[1] : '#FFF'; g.fillText('?', x, y + 0.1 * r);
    }
  }

  return {fit, setTheme, setStyle, paint, crown};
}
