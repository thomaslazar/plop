// Goo all over: it runs down from the top, with the score in the middle and the menu and the next slime in two equal
// drops beside it, and it covers the ground. The slime that hangs is on a string of it.

import {JAR} from '../body.js';
import {fill, line, at, oval, box, bars, smile, glass, spots, trail} from '../scene.js';

const STRIP = 8;    // of the solid colour at the top edge, see #topbar in style.css: the goo begins right under it
const DROP = 31;    // half the width of the drops with the menu and the next slime
const ASIDE = 12.5; // how far the next slime moves to the side, so that both are as far from the edge

// What runs down from y: a list of [left, right, how far], from left to right. Between them the goo is `thick`,
// and its corners have the radius c.
function drips(g, x, end, y, thick, c, list) {
  g.beginPath(); g.moveTo(x + c, y); g.quadraticCurveTo(x, y, x, y + c); g.lineTo(x, y + thick);
  let from = x;
  for (const [l, r, far] of list) {
    const k = (r - l) / 2, round = Math.min(3, (l - from) / 2);
    if (l > from) {
      g.lineTo(l - round, y + thick); g.quadraticCurveTo(l, y + thick, l, y + thick + round);
    }
    g.lineTo(l, y + far - k);
    g.bezierCurveTo(l, y + far + 0.33 * k, r, y + far + 0.33 * k, r, y + far - k);
    g.lineTo(r, y + thick + 3); g.quadraticCurveTo(r, y + thick, r + 3, y + thick);
    from = r + 3;
  }
  g.lineTo(end - c, y + thick); g.quadraticCurveTo(end, y + thick, end, y + thick - c);
  g.lineTo(end, y + c); g.quadraticCurveTo(end, y, end - c, y); g.closePath();
}
// Thin ones that fill the room from l to r, k times as long as on a low header.
function thin(l, r, k, seed) {
  const n = Math.max(1, Math.round((r - l) / 24)), w = (r - l) / n;
  return Array.from({length: n}, (_, i) => (
    [l + i * w + 2.5, l + (i + 1) * w - 2.5, k * [42, 27, 52, 34][(i + seed) % 4]]));
}

// They rise beside and behind the jar.
function bubbles(g, theme, {w, top, head}, floor) {
  g.beginPath();
  for (let y = top + head + 60, i = 0; y < floor - 40; y += 31, i++) {
    const x = (i * 137 + 24) % w, r = 4 + i * 5 % 8;
    g.moveTo(x + r, y); g.arc(x, y, r, 0, 2 * Math.PI);
    g.moveTo(x - 0.15 * r, y - 0.6 * r); g.arc(x, y, 0.62 * r, 4.4, 3.3, true);
  }
  g.globalAlpha = 0.4; g.strokeStyle = theme.rim; g.lineWidth = 1.8; g.stroke(); g.globalAlpha = 1;
}

// Where the goo in the middle ends, and half its width.
const middle = ({top, head}) => ({low: top + STRIP + 1.25 * head + 8, half: 0.98 * head + 13});

// From the goo in the middle to the slime, thinner the longer it is. It starts out of sight behind the goo.
function string(g, theme, place, {x, y, r}) {
  const {low, half} = middle(place), m = place.w / 2, d = Math.max(-0.5, Math.min(0.5, (x - m) / 260)) * half;
  const ax = m + d, ay = low - 26, dx = x - ax, dy = y - ay, long = Math.hypot(dx, dy) || 1;
  const tx = x - dx / long * 0.85 * r, ty = y - dy / long * 0.85 * r, nx = -dy / long, ny = dx / long;
  const thinnest = Math.max(1.8, 4.5 - long / 90), cx = (ax + tx) / 2, cy = (ay + ty) / 2 + 0.1 * Math.abs(dx);
  const wide = 17, foot = 4 + 0.16 * r;
  g.beginPath();
  g.moveTo(ax + wide * nx, ay + wide * ny);
  g.quadraticCurveTo(cx + thinnest * nx, cy + thinnest * ny, tx + foot * nx, ty + foot * ny);
  g.lineTo(tx - foot * nx, ty - foot * ny);
  g.quadraticCurveTo(cx - thinnest * nx, cy - thinnest * ny, ax - wide * nx, ay - wide * ny);
  g.closePath(); fill(g, theme, theme.ui.main, line(theme));
}

// A blob of slime that sits on y = 0.
function blob(g, theme, colour, r) {
  g.beginPath(); g.moveTo(-1.1 * r, 0);
  g.bezierCurveTo(-1.35 * r, -2.3 * r, 1.35 * r, -2.3 * r, 1.1 * r, 0); g.closePath();
  fill(g, theme, colour, line(theme));
  at(g, -0.42 * r, -1.32 * r, 1, -0.5, () => {
    oval(g, 0, 0, 0.24 * r, 0.11 * r); fill(g, theme, 'rgba(255,255,255,.7)');
  });
  at(g, 0, -0.78 * r, 1, 0, () => smile(g, '#40263A', r / 24, {mood: 'happy'}));
}

export const goo = {
  id: 'goo',

  paint(g, theme, place, {hang}) {
    const {ui} = theme, {w, h, top, head, x, y, scale, row} = place, {menu, next} = spots(place);
    const edge = line(theme), from = top + STRIP, far = head / 54, right = next.x + ASIDE, lower = 0.3 * head - 15;  // as in style.css
    const {low, half} = middle(place), m = w / 2, floor = y + scale * JAR.h;
    bubbles(g, theme, place, floor);
    if (hang) string(g, theme, place, hang);

    const drop = 86 + lower;
    drips(g, -5, w + 5, from, 11, 0, [
      ...(menu.x > 60 ? thin(0, menu.x - DROP - 3, far, 0) : []), [menu.x - DROP, menu.x + DROP, drop],
      ...thin(menu.x + DROP + 3, m - half - 3, far, 0), [m - half, m + half, low - from],
      ...thin(m + half + 3, right - DROP - 3, far, 2), [right - DROP, right + DROP, drop],
      ...(menu.x > 60 ? thin(right + DROP + 3, w, far, 2) : [])]);
    fill(g, theme, ui.main, edge);
    g.fillStyle = 'rgba(255,255,255,.3)';
    for (const [cx, wide] of [[menu.x, 34], [m, 0.8 * half], [right, 34]]) {
      box(g, cx - wide / 2, from + 4, wide, 4.5, 2.2); g.fill();
    }
    at(g, menu.x, menu.y + lower, 1, 0, () => {
      oval(g, 0, 0, 20.5); fill(g, theme, ui.on, edge);
      bars(g, theme.dark ? ui.main : ui.deep);
    });
    oval(g, right, menu.y + lower, 20.5); fill(g, theme, ui.on, edge);

    // The ground, over the whole width.
    const hill = floor - 26;
    g.beginPath(); g.moveTo(-6, h + 6); g.lineTo(-6, hill);
    g.bezierCurveTo(0.06 * w, hill - 14, 0.09 * w, hill + 18, 0.22 * w, hill + 18);
    g.bezierCurveTo(0.4 * w, hill + 14, 0.64 * w, hill + 24, 0.8 * w, hill + 18);
    g.bezierCurveTo(0.92 * w, hill + 16, 0.93 * w, hill - 20, w + 6, hill - 6);
    g.lineTo(w + 6, h + 6); g.closePath(); fill(g, theme, ui.main, edge);
    if (row) { box(g, 11, row.y - 1, w - 22, row.h + 1, row.h / 2); fill(g, theme, ui.on, edge); }

    glass(g, theme, place, ui.second);
    // It drips from both ends of the wall too, but hardly into the jar.
    for (const i of [-1, 1]) at(g, i < 0 ? x : x + scale * JAR.w, y - 6, 1, 0, () => {
      g.scale(-i, 1);  // now the jar is to the right
      drips(g, -11, 40, 0, 10, 4.5, [[-11, 1, 40 - 8 * i], [5, 16, 24 + 3 * i], [21, 31, 17 - 2 * i]]);
      fill(g, theme, ui.second, edge);
    });
  },

  // The slime never hangs higher than the lower end of the header, but a string to the side reaches over that a little.
  parts: (place, {hang}) => [trail(place, place.top + place.head - 14, hang)],

  crown(g, theme, w, y) {
    const {main, second, accent} = theme.ui;
    at(g, 50, y + 3, 1, -0.06, () => blob(g, theme, accent, 21));
    at(g, w - 48, y + 3, 1, 0.06, () => blob(g, theme, second, 15));
    const q = (w - 104) / 9, small = [14, 18, 15, 17, 14, 18, 15, 19, 14];
    // Inside the round corners of the card.
    g.save(); box(g, 0, y, w, 60, 35.9, 0); g.clip();
    drips(g, -4, w + 4, y - 1, 4.5, 0, [[11, 29, 34], [32, 49, 22],
      ...small.map((far, i) => [52 + i * q + 1.5, 52 + (i + 1) * q - 1.5, far]), [w - 49, w - 32, 24], [w - 29, w - 11, 30]]);
    fill(g, theme, main, line(theme));
    g.restore();
  },

  icon(g, theme) {
    const {main} = theme.ui;
    drips(g, -16, 16, -15, 9, 3, [[-14, -6, 20], [-3, 6, 32], [9, 15, 16]]); fill(g, theme, main, line(theme));
  },
};
