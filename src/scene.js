// The scenery behind the slimes, on a canvas of its own: the page, a style (src/styles/), the jar and the row of sizes.
// It is painted once, and later only the parts of it that change.

import {JAR, RADII} from './body.js';
import {roll} from './core.js';
import {createPainter, wall} from './draw.js';

/* ---------- layout ---------- */
// All in CSS pixels.
const BESIDE = 22;             // between the jar and the edge of the page
const HEAD = 54, TALL = 84;    // height of the header, on short screens and where there is room
const FACE = 48;               // from the header down to the mouth, at least
const BARE = 10, ROW = 42;     // under the jar, without the row of sizes and with it
const ROOMY = 10;              // how much more than ROW it may get
const EDGE = 11;               // between the inside of the jar and the row
export const HANG = 2 * RADII[4] + 3;  // the biggest slime that drops reaches this far over the rim, in jar units
const STRIP = 8;               // of the solid colour at the top edge, see #topbar in style.css

// Where everything goes on a page of that size: the rim and the scale of the jar, the height of the header, and the row
// of sizes, or null where the jar would have to shrink for it. `safe` is what the phone covers at the top and the bottom.
export function layout(w, h, {top, bottom}) {
  const free = h - top - bottom - HEAD - FACE;
  const fits = under => Math.min((w - 2 * BESIDE) / JAR.w, (free - under) / (JAR.h + HANG));
  const row = fits(ROW) === fits(BARE), scale = Math.max(0.1, fits(BARE));
  const spare = Math.max(0, free - (row ? ROW : BARE) - scale * (JAR.h + HANG));
  const more = row ? Math.min(ROOMY, spare / 3) : 0, under = (row ? ROW : BARE) + more;
  return {w, h, top, scale, x: (w - scale * JAR.w) / 2, y: h - bottom - under - scale * JAR.h,
    head: HEAD + Math.min(TALL - HEAD, spare - more),
    row: row ? {y: h - bottom - under + EDGE, h: under - EDGE - 2} : null};
}

// How many sizes the player has made: those that drop, the stored number if it makes sense, or the biggest in the jar.
export function knownSizes(stored, bodies) {
  const n = Number(stored);
  return Math.max(5, Number.isInteger(n) && n <= RADII.length ? n : 0, ...bodies.map(b => b.level + 1));
}

/* ---------- drawing helpers ---------- */
const TAU = 2 * Math.PI;
// Fills the path, with a line round it.
export function fill(g, theme, colour, edge) {
  g.fillStyle = colour; g.fill();
  if (edge) { g.strokeStyle = edge; g.lineWidth = theme.outline || 2; g.stroke(); }
}
export function oval(g, x, y, a, b = a) { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, TAU); }
// A box with round corners, those at the top and those at the bottom.
export function box(g, x, y, w, h, top, bottom = top) {
  g.beginPath(); g.moveTo(x + top, y);
  g.arcTo(x + w, y, x + w, y + h, top); g.arcTo(x + w, y + h, x, y + h, bottom);
  g.arcTo(x, y + h, x, y, bottom); g.arcTo(x, y, x + w, y, top);
  g.closePath();
}
export function glass(g, theme, {scale, x, y}) {
  g.save();
  g.translate(x, y); g.scale(scale, scale);
  wall(g, 3);
  g.fillStyle = theme.glass; g.fill();
  if (theme.outline) { g.strokeStyle = theme.ui.ink; g.lineWidth = 5 + 2 * theme.outline; g.stroke(); }
  g.strokeStyle = theme.rim; g.lineWidth = 5; g.stroke();
  g.restore();
}

/* ---------- the scene ---------- */
const BLINK = 150;     // ms the eyes are closed
const SWING = 2.2;     // how fast the tail sways, radians/s
const CROWN = 52;      // px over a sheet for what it wears, as in style.css

// A style is {id, paint(g, theme, place, state), changing(place), crown(g, theme, w, y)}.
// `place` is what `layout` gives, the state {look, mood, blink, sway}: where the eyes look and the tail is, both -1 to 1.
// `changing` gives the boxes [x, y, w, h] that hold all that changes, `face` with look, mood and blink, and `tail` with
// sway. `crown` paints what a sheet w wide wears, behind it, with its top edge at y.
// calm: the tail stays still.
export function createScene(canvas, calm = false) {
  const g = canvas.getContext('2d', {alpha: false}), stamp = document.createElement('canvas');
  const painter = createPainter(stamp);
  let place, ratio, theme, style;
  let last = {};  // what is on the canvas; without `known` all of it is painted again
  let phase = 0, before = 0, blinks = 0, blinkAt = 0;

  function fit(next, dots) {
    place = next; ratio = dots; last = {};
    canvas.width = Math.round(place.w * ratio); canvas.height = Math.round(place.h * ratio);
  }
  function setTheme(next) { theme = next; painter.setTheme(theme); last = {}; }
  function setStyle(next) { style = next; last = {}; }

  // mood is 'happy', 'worried' or 'plop', x where the slime hangs in jar units, known how many sizes have been made, now
  // the time in ms.
  function paint({x, mood, known, moving}, now) {
    if (!place) return;
    if (moving && !calm) phase += SWING * Math.min(100, now - before) / 1000;
    before = now;
    if (now >= blinkAt + BLINK) blinkAt = now + 4000 + 3000 * roll(2, blinks++);
    const state = {look: Math.round(20 * (x / JAR.w - 0.5)) / 10, mood, blink: now >= blinkAt,
      sway: Math.round(10 * Math.sin(phase)) / 10};
    const face = `${state.look} ${mood} ${state.blink}`, all = last.known !== known;
    const parts = all ? [] : [last.face !== face && 'face', last.sway !== state.sway && 'tail'].filter(Boolean);
    last = {known, face, sway: state.sway};
    if (!all && !parts.length) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.save();
    if (!all) {
      const boxes = style.changing(place);
      g.beginPath();
      // Whole pixels, or the edges of the boxes would show in time.
      for (const [x, y, w, h] of parts.map(part => boxes[part].map(v => v * ratio))) {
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
    style.crown(c, theme, w, CROWN);
  }

  function page() {
    const f = g.createLinearGradient(0, place.top + STRIP, 0, place.h);
    f.addColorStop(0, theme.page[0]); f.addColorStop(1, theme.page[1]);
    g.fillStyle = f; g.fillRect(0, 0, place.w + 1, place.h + 1);
  }

  // All ten sizes from small to big, a “?” for those never made.
  function sizes(known) {
    const {row, scale, x} = place, wide = scale * JAR.w + 10, y = row.y + row.h / 2, most = Math.min(16, row.h / 2);
    for (let level = 0; level < RADII.length; level++) {
      const r = most * (0.62 + 0.042 * level), at = x - 5 + wide * (level + 0.5) / RADII.length, size = 3 * r;
      if (level < known) {
        painter.show(level, size, ratio, r);
        g.drawImage(stamp, at - size / 2, y - size / 2, size, size);
        continue;
      }
      oval(g, at, y, r);
      g.globalAlpha = 0.35; fill(g, theme, theme.ui.ink); g.globalAlpha = 1;
      g.font = `800 ${1.35 * r}px "Baloo 2", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = theme.dark ? theme.page[1] : '#FFF'; g.fillText('?', at, y + 0.1 * r);
    }
  }

  return {fit, setTheme, setStyle, paint, crown};
}
