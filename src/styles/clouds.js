// Up in the clouds: the jar on a bank of cloud, the score in a cloud with the sun or the moon beside it, the next slime
// in a soap bubble. The slime that hangs comes by balloon.

import {JAR} from '../body.js';
import {wall} from '../draw.js';
import {HANG, STRIP, fill, line, at, oval, box, bars, heart, smile, glass, spots, trail} from '../scene.js';

const BROWN = '#6A3B1E';  // the face of sun and moon
const PUFFS = [[-34, 3, 19], [-14, -10, 24], [14, -8, 22], [35, 3, 18], [0, 8, 22]];
const WIDE = [...PUFFS, [-30, -7, 20], [30, -7, 20]];  // with room for six digits
const FLOAT = 50;     // from the slime up to the top of a balloon of full size
const AIR = 8;        // between that and the header, where there is room
const SMALL = 0.5;    // the smallest balloon

const pale = ({dark, fur}) => dark ? fur.coat : '#FFF';

// k times as big, 53 wide to each side of the middle, 34 up and 30 down.
export function cloud(g, x, y, k, colour, puffs = PUFFS) {
  g.beginPath();
  for (const [a, b, r] of puffs) {
    g.moveTo(x + (a + r) * k, y + b * k); g.arc(x + a * k, y + b * k, r * k, 0, 2 * Math.PI);
  }
  g.fillStyle = colour; g.fill();
}

// From the colour of the strip at the top edge to that of the sky.
function sky(g, {page, sky: [high, low], dark}, {w, h, top}) {
  const f = g.createLinearGradient(0, top + STRIP, 0, h);
  f.addColorStop(0, page[0]); f.addColorStop(0.16, high); f.addColorStop(1, low);
  g.fillStyle = f; g.fillRect(0, top + STRIP, w + 1, h);
  if (!dark) return;
  g.fillStyle = '#FFF';
  for (const i of [0, 1, 2]) {  // three sorts of stars
    g.beginPath();
    for (let k = i; k < h / 16; k += 3) {
      const x = k * 97 % w, y = top + 14 + k * 53 % (0.7 * h), r = 0.8 + 0.4 * i;
      g.moveTo(x + r, y); g.arc(x, y, r, 0, 2 * Math.PI);
    }
    g.globalAlpha = 0.9 - 0.2 * i; g.fill();
  }
  g.globalAlpha = 1;
}

// The sun, or the moon, stands between the header and the biggest slime that drops: its middle and how big it is. On short
// pages it is further from the edge, clear of the balloon of a slime at the wall.
function where({w, wide, top, head, y, scale}) {
  const low = top + head, k = Math.min(1.5, (y - HANG * scale - low) / 50);
  return {x: (w - wide) / 2 + 84 + 28 * (1.5 - k), y: low + 26 * k, k};
}
function sun(g, theme, {k}, state) {
  const {ui, dark} = theme;
  if (!dark) for (let i = 0; i < 10; i++) at(g, 0, 0, k, i * Math.PI / 5, () => {
    box(g, -2.6, -26, 5.2, 7.5, 2.6); fill(g, theme, ui.accent);
  });
  oval(g, 0, 0, (dark ? 20 : 16.5) * k); fill(g, theme, ui.accent, line(theme));
  if (dark) {
    g.globalAlpha = 0.14;
    for (const [a, b, r] of [[-10, -11, 3.5], [8, -13, 2.4], [13, 10, 3], [-5, 14, 2.5]]) {
      oval(g, a * k, b * k, r * k); fill(g, theme, BROWN);
    }
    g.globalAlpha = 1;
  }
  at(g, 0, -2 * k, 0.72 * k, 0, () => smile(g, BROWN, 1, state));
}

// It holds the slime by a string, and gets smaller where there is little room under the header.
function balloon(g, theme, {x, y, r}, low) {
  const {ui} = theme, k = Math.max(SMALL, Math.min(1, (y - r - low - AIR) / FLOAT)), top = y - r;
  g.strokeStyle = ui.ink; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(x, top + 2); g.quadraticCurveTo(x + 5 * k, top - 9 * k, x, top - 17 * k); g.stroke();
  at(g, x, top - 33 * k, k, 0, () => {
    heart(g, 17); fill(g, theme, ui.main, line(theme));
    oval(g, -8, -7, 3.6, 5.2); fill(g, theme, 'rgba(255,255,255,.6)');
  });
}

function bubble(g, {dark, rim}) {
  oval(g, 0, 0, 26); g.fillStyle = 'rgba(255,255,255,.25)'; g.fill();
  g.strokeStyle = dark ? rim : '#FFF'; g.lineWidth = 2.6; g.stroke();
  g.beginPath(); g.arc(0, 0, 20.5, 3.5, 4.4); g.stroke();
}

export const clouds = {
  id: 'clouds',

  paint(g, theme, place, state) {
    const {ui, dark, rim} = theme, {w, h, top, head, x, y, scale} = place, {menu, score, next} = spots(place);
    const white = pale(theme), low = top + head, free = y - low, floor = y + scale * JAR.h, sunny = where(place);
    sky(g, theme, place);
    g.globalAlpha = 0.6;
    for (const [cx, cy, k] of [[4, low + 0.72 * free, 0.75], [w - 10, low + 0.55 * free, 0.9],
      [2, y + 0.45 * (floor - y), 0.9], [w - 2, y + 0.62 * (floor - y), 1]]) cloud(g, cx, cy, k, white);
    g.globalAlpha = 1;
    if (free > 170) { cloud(g, w - 88, low + 0.24 * free, 0.6, white); cloud(g, 62, low + 0.86 * free, 0.5, white); }
    at(g, sunny.x, sunny.y, 1, 0, () => sun(g, theme, sunny, state));

    const big = 0.02 * head + 0.07;
    cloud(g, score.x, top + STRIP + 34 * big + 1, big, white, WIDE);
    at(g, menu.x, menu.y, 1, 0, () => { oval(g, 0, 0, 22); fill(g, theme, ui.main, line(theme)); bars(g, ui.on); });
    at(g, next.x, next.y + 3, 1, 0, () => bubble(g, theme));

    const n = Math.round(w / 78);
    for (let i = 0; i <= n; i++) cloud(g, i * w / n, floor + 24, i % 2 ? 1.35 : 1.15, white);
    g.fillRect(0, floor + 24, w, h - floor);
    if (!dark && !theme.outline) at(g, x, y, scale, 0, () => {  // or the white wall would be lost on the white cloud
      wall(g, 3); g.globalAlpha = 0.5; g.strokeStyle = rim; g.lineWidth = 8; g.stroke(); g.globalAlpha = 1;
    });
    glass(g, theme, place, dark ? rim : '#FFF');
    if (state.hang) balloon(g, theme, state.hang, low);
  },

  parts(place, {mood, blink, hang}) {
    const {x, y, k} = where(place), r = 17 * k;
    return [{box: [x - r, y - r, 2 * r, 2 * r], key: `${mood} ${blink}`},
      trail(place, place.top + place.head - FLOAT * SMALL, hang)];
  },

  // Round the whole sheet: the canvas is bigger than it, see style.css.
  crown(g, theme, w, y, h) {
    const l = 16, r = w - 16, b = h - 16, puffs = () => {
      box(g, l, y, r - l, b - y, 30);
      const across = 4, down = Math.max(1, Math.round((b - y) / 85));
      const puff = (px, py, q) => { g.moveTo(px + q, py); g.arc(px, py, q, 0, 2 * Math.PI); };
      for (let i = 0; i <= across; i++) {
        const px = l + 20 + i * (r - l - 40) / across, out = i % across ? 8 : 0;
        puff(px, y + 22 - out, 34); puff(px, b - 20, 34);
      }
      for (let i = 1; i < down; i++) for (const px of [l + 20, r - 20]) puff(px, y + i * (b - y) / down, 34);
    };
    if (theme.outline) { puffs(); g.strokeStyle = theme.ui.ink; g.lineWidth = 2 * theme.outline; g.stroke(); }
    puffs(); fill(g, theme, theme.ui.paper);
  },

  icon(g, theme) {
    at(g, 7, -6, 0.42, 0, () => sun(g, theme, {k: 1}, {mood: 'happy'}));
    cloud(g, -2, 5, 0.36, pale(theme));
  },
};
