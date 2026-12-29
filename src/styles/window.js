// The cosy window: the jar on a window sill between curtains, with a plant and a warm mug, and the day or the night
// outside. Score, menu and next slime have wooden frames, and the slime that hangs is a fruit on a string.

import {JAR} from '../body.js';
import {INKY, fill, line, at, oval, box, bars, smile, glass, spots, trail} from '../scene.js';
import {cloud} from './clouds.js';

const LEAF = '#5DBB7B';
const RING = 19.5;    // the round frames: frame and name fit into the button
const ASIDE = 12.5;   // how far the next slime moves to the side, so that both frames are as far from the edge
const SHELF = 12;     // how far the sill reaches up behind the jar
const STALK = 17;     // how far the leaves stand out over a slime

// The sides of the window are behind the walls of the jar. It goes from `left` to `right` and from `high`, right
// under the curtain rod, down to the sill. The curtains begin at `edge`, and `gap` is what they have beside the jar.
function measure({w, top, head, x, y, scale}) {
  const half = scale * JAR.w / 2 + 5, edge = Math.max(0, w / 2 - half - 33), rod = top + 0.6 * head + 40;
  return {left: w / 2 - half, right: w / 2 + half, half, edge, gap: x - 5 * scale - edge, rod, high: rod + 13,
    floor: y + scale * JAR.h};
}

function frame(g, theme, draw, wide) {
  const {ui, wood, outline} = theme;
  draw(); g.fillStyle = ui.paper; g.fill();
  if (outline) { g.strokeStyle = ui.ink; g.lineWidth = wide + 2 * outline; g.stroke(); }
  g.strokeStyle = wood; g.lineWidth = wide; g.stroke();
}

// A crescent round the origin.
function moon(g, r) {
  g.beginPath(); g.arc(0, 0, r, -1.9, 1.9);
  g.ellipse(-0.32 * r, 0, 0.72 * r, 0.946 * r, 0, Math.PI / 2, -Math.PI / 2, true); g.closePath();
}

function outside(g, theme, {w, y}, {left, right, half, high, floor}) {
  const {sky, ui, dark, rim} = theme, open = y - high, round = Math.min(half, 0.6 * (floor - high));
  const pane = () => box(g, left, high, 2 * half, floor - high, round, 0);
  const f = g.createLinearGradient(0, high, 0, floor);
  f.addColorStop(0, sky[0]); f.addColorStop(1, sky[1]);
  pane(); g.fillStyle = f; g.fill();

  const sunX = w / 2 + 0.47 * half, sunY = high + Math.min(0.66 * open, 105);
  if (dark) {
    g.beginPath();
    for (let i = 0; i < 40; i++) {
      const px = left + 14 + i * 71 % (2 * half - 28), r = 0.8 + 0.5 * (i % 3);
      const py = high + 12 + i * 47 % (open > 150 ? open - 70 : open + 60);
      const dx = Math.max(left + round - px, px - right + round, 0), dy = Math.max(high + round - py, 0);
      if (Math.hypot(dx, dy) < round - 12) { g.moveTo(px + r, py); g.arc(px, py, r, 0, 2 * Math.PI); }
    }
    g.fillStyle = '#FFF'; g.fill();
    at(g, sunX, sunY, 1, 0.25, () => { moon(g, 21); fill(g, theme, ui.accent); });
  } else {
    oval(g, sunX, sunY, 21); fill(g, theme, ui.accent, line(theme));
    g.globalAlpha = 0.9;
    cloud(g, w / 2 - 0.38 * half, high + Math.min(0.52 * open, 72), 0.62, '#FFF');
    if (open > 150) cloud(g, w / 2 + 0.2 * half, high + 0.3 * open, 0.42, '#FFF');
    g.globalAlpha = 1;
  }

  // Hills, and a little house on them where they are not all behind the jar.
  const hill = (a, b, colour) => {  // it fades behind the jar, or it would tint all of the glass
    const f = g.createLinearGradient(0, y - 10, 0, y + 110);
    f.addColorStop(0, colour); f.addColorStop(1, `${colour}00`);
    g.beginPath(); g.moveTo(left, floor); g.lineTo(left, y - a);
    g.bezierCurveTo(left + 0.6 * half, y - a - 34, w / 2 + 0.1 * half, y - b + 26, right, y - b);
    g.lineTo(right, floor); g.closePath(); g.fillStyle = f; g.fill();
  };
  if (open > 150) {
    g.globalAlpha = dark ? 0.45 : 0.4; hill(4, 44, rim); g.globalAlpha = 1;
    at(g, w / 2 - 0.36 * half, y - 31, 1.15, 0, () => {
      box(g, 8, -36, 7, 16, 1); fill(g, theme, theme.wood, line(theme));
      box(g, -17, -17, 34, 30, 2); fill(g, theme, dark ? ui.soft : ui.paper, line(theme));
      g.beginPath(); g.moveTo(-23, -15); g.lineTo(0, -36); g.lineTo(23, -15); g.closePath();
      fill(g, theme, dark ? ui.deep : ui.main, line(theme));
      box(g, -11, -10, 9, 10, 2); g.fillStyle = ui.accent; g.fill();
      box(g, 2, -10, 9, 10, 2); g.fill();
    });
    hill(26, -6, ui.paper); g.globalAlpha = 0.45; hill(26, -6, dark ? ui.deep : LEAF); g.globalAlpha = 1;
  }

  pane();
  if (theme.outline) { g.strokeStyle = ui.ink; g.lineWidth = 10 + 2 * theme.outline; g.stroke(); }
  g.strokeStyle = theme.wood; g.lineWidth = 10; g.stroke();
}

// The left one, tied together beside the jar.
function curtain(g, theme, {gap, rod, floor}, y) {
  const {main, deep, accent} = theme.ui, tie = y + 58, slim = gap - 4;
  g.beginPath(); g.moveTo(-5, rod); g.lineTo(76, rod);
  g.bezierCurveTo(78, rod + 0.45 * (tie - rod), 44, tie - 40, slim, tie);
  g.quadraticCurveTo(slim + 9, (tie + floor) / 2, slim + 3, floor); g.lineTo(-5, floor); g.closePath();
  fill(g, theme, main, line(theme));
  g.globalAlpha = 0.5; g.strokeStyle = deep; g.lineWidth = 2;
  g.beginPath();
  for (const [a, b] of [[18, 0.25], [37, 0.5], [57, 0.75]]) {
    g.moveTo(a, rod); g.bezierCurveTo(a + 1, rod + 0.45 * (tie - rod), 0.55 * a, tie - 40, b * slim, tie);
    g.quadraticCurveTo(b * (slim + 9), (tie + floor) / 2, b * (slim + 3), floor);
  }
  g.stroke(); g.globalAlpha = 1;
  box(g, -6, tie - 7, slim + 9, 13, 6); fill(g, theme, accent, line(theme));
}

// They stand on y = 0 and are up to 24 wide, but for the handle, which goes under the round corner of the jar.
function plant(g, theme, state) {
  for (const [turn, long] of [[-0.42, 24], [0.42, 24], [0, 34]]) at(g, 0, -20, 1, turn + 0.05 * state.sway, () => {
    g.beginPath(); g.moveTo(0, 2); g.quadraticCurveTo(-10, -0.6 * long, 0, -long); g.quadraticCurveTo(10, -0.6 * long, 0, 2);
    fill(g, theme, LEAF, line(theme));
  });
  box(g, -11.5, -22, 23, 22, 3, 8); fill(g, theme, theme.ui.accent, line(theme));
  at(g, 0, -13, 1, 0, () => smile(g, INKY, 0.52, state));
}
function mug(g, theme, state) {
  const {second, ink} = theme.ui, handle = () => { g.beginPath(); g.arc(-11, -10, 6, 1.4, 4.9); };
  if (theme.outline) { handle(); g.strokeStyle = ink; g.lineWidth = 4 + 2 * theme.outline; g.stroke(); }
  handle(); g.strokeStyle = second; g.lineWidth = 4; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2.5;
  g.beginPath();
  for (const d of [-4, 4]) {
    g.moveTo(d, -26); g.bezierCurveTo(d + 4 * state.sway + 2, -31, d - 4 * state.sway - 2, -35, d, -40);
  }
  g.stroke();
  box(g, -11.5, -22, 23, 22, 3, 8); fill(g, theme, second, line(theme));
  at(g, 0, -13, 1, 0, () => smile(g, INKY, 0.52, state));
}
// Where the two stand and how big they are.
function guests({w, row}, {edge, gap, floor}) {
  const k = Math.min(1.5, Math.max(1, gap / 27)), aside = edge + Math.max(13, gap / 2);
  return {k, y: floor + (row ? 9 : 6), plant: aside, mug: w - aside};
}

// A string from the rod, and the leaves of a fruit.
function stalk(g, theme, {x, y, r}, from) {
  const top = y - r + 1;
  g.strokeStyle = theme.ui.ink; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(x, from); g.lineTo(x, top); g.stroke();
  for (const i of [-1, 1]) at(g, x, top, 0.55 + 0.012 * r, 1.05 * i, () => {
    g.beginPath(); g.moveTo(0, 2); g.quadraticCurveTo(-10, -11, 0, -22); g.quadraticCurveTo(10, -11, 0, 2);
    fill(g, theme, LEAF, line(theme));
  });
}

export const cosy = {
  id: 'window',

  paint(g, theme, place, state) {
    const {ui, wood, dark} = theme, {w, h, top, head, y, row} = place, {menu, score, next} = spots(place);
    const size = measure(place), {rod, floor, edge} = size, sill = floor - SHELF;
    outside(g, theme, place, size);
    at(g, edge, 0, 1, 0, () => curtain(g, theme, size, y));
    at(g, w - edge, 0, 1, 0, () => { g.scale(-1, 1); curtain(g, theme, size, y); });
    if (state.hang) stalk(g, theme, state.hang, rod);
    box(g, edge - 9, rod - 3, w - 2 * edge + 18, 8, 4); fill(g, theme, wood, line(theme));

    box(g, -9, sill, w + 18, h - sill + 9, 0); fill(g, theme, wood, line(theme));
    g.fillStyle = dark ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.35)'; g.fillRect(0, sill + theme.outline / 2, w, 5);
    if (row) {  // a tray, so that the sizes belong together
      box(g, 11, row.y - 1, w - 22, row.h + 1, row.h / 2);
      g.globalAlpha = dark ? 0.6 : 0.5; g.fillStyle = ui.paper; g.fill(); g.globalAlpha = 1;
    }
    glass(g, theme, place);
    const {k, y: foot, plant: px, mug: mx} = guests(place, size);
    at(g, px, foot, k, 0, () => plant(g, theme, state));
    at(g, mx, foot, k, 0, () => mug(g, theme, state));

    // The texts and the next slime are moved to match in style.css.
    const wide = 2 * head + 34, tall = 0.6 * head + 16;
    frame(g, theme, () => box(g, score.x - wide / 2, top + 13, wide, tall, 16), 5);
    for (const [x, y] of [[menu.x, menu.y - 7], [next.x + ASIDE, next.y - 2]]) {
      frame(g, theme, () => oval(g, x, y, RING), 4.5);
    }
    at(g, menu.x, menu.y - 7, 0.9, 0, () => bars(g, dark ? ui.accent : ui.main));
  },

  parts(place, {mood, blink, sway, hang}) {
    const {w, top, head} = place, {k, y, plant, mug} = guests(place, measure(place));
    const key = `${mood} ${blink} ${sway}`, high = 57 * k, l = Math.max(0, plant - 17 * k), r = Math.min(w, mug + 17 * k);
    return [{box: [l, y - high, plant + 17 * k - l, high], key},
      {box: [mug - 14 * k, y - high, r - mug + 14 * k, high], key},
      trail(place, top + head - STALK, hang)];
  },

  // A string of little flags.
  crown(g, theme, w, y) {
    const {main, accent, second, ink} = theme.ui, n = 9;
    g.strokeStyle = ink; g.lineWidth = 2;
    g.beginPath(); g.moveTo(4, y - 13); g.quadraticCurveTo(w / 2, y + 13, w - 4, y - 13); g.stroke();
    for (let i = 0; i < n; i++) {
      const q = (i + 0.5) / n, x = 4 + q * (w - 8), high = y - 13 + 52 * q * (1 - q);
      at(g, x, high, 1, 0.19 * (1 - 2 * q), () => {
        g.beginPath(); g.moveTo(-12, 0); g.lineTo(12, 0); g.lineTo(0, 17); g.closePath();
        fill(g, theme, [main, accent, second][i % 3], line(theme));
      });
    }
  },

  icon(g, theme) {
    const {ui, sky, wood, dark} = theme;
    box(g, -12, -15, 24, 28, 12, 1); fill(g, theme, sky[0]);
    at(g, 0, -4, 1, 0, () => { if (dark) moon(g, 5.5); else oval(g, 0, 0, 5); fill(g, theme, ui.accent); });
    box(g, -12, -15, 24, 28, 12, 1); g.strokeStyle = line(theme) || wood; g.lineWidth = 3; g.stroke();
    for (const i of [-1, 1]) {
      g.beginPath(); g.moveTo(15 * i, -16); g.lineTo(3 * i, -16); g.quadraticCurveTo(4 * i, -1, 12 * i, 3);
      g.lineTo(13 * i, 13); g.lineTo(17 * i, 13); g.closePath(); fill(g, theme, ui.main, line(theme));
    }
    box(g, -18, 11, 36, 5, 2); fill(g, theme, wood, line(theme));
  },
};
