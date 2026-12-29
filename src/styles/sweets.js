// The sweet shop: the jar on a counter under a striped awning, the score on a hanging sign, the next slime under a glass
// dome and a wrapped sweet as menu button.

import {JAR} from '../body.js';
import {fill, line, at, oval, box, bars, glass, spots, trail} from '../scene.js';

const STRIPE = 22;  // px, of the wallpaper
const POLE = 10;    // from the top of the page to the pole of the awning, just under the strip at the top edge
const BOW = 16;     // how far the bow stands out over a slime

// A striped awning: n stripes that hang down h and end round.
function awning(g, theme, x, y, w, h, n) {
  const {main, soft} = theme.ui, q = w / n;
  for (let i = 0; i < n; i++) {
    box(g, x + i * q, y, q, h + q / 2, 0, q / 2); fill(g, theme, i % 2 ? soft : main, line(theme));
  }
}
// A round sweet in its paper, round the origin.
function sweet(g, theme, r) {
  const {main, accent} = theme.ui;
  for (const i of [-1, 1]) {
    g.beginPath(); g.moveTo(0.8 * i * r, 0); g.lineTo(1.52 * i * r, -0.54 * r);
    g.quadraticCurveTo(1.28 * i * r, 0, 1.52 * i * r, 0.54 * r); g.closePath();
    fill(g, theme, accent, line(theme));
  }
  oval(g, 0, 0, r); fill(g, theme, main, line(theme));
}

// Stripes with sweets between them, down to the counter.
function wallpaper(g, theme, {w, top}, floor) {
  const from = w / 2 % (2 * STRIPE) - 2.5 * STRIPE;
  g.globalAlpha = theme.dark ? 0.35 : 0.5; g.fillStyle = theme.ui.paper;
  for (let x = from; x < w; x += 2 * STRIPE) g.fillRect(x, top + POLE, STRIPE, floor - top - POLE);
  g.beginPath();
  for (let x = from + 1.5 * STRIPE, i = 0; x < w; x += 2 * STRIPE, i++) {
    for (let y = top + (i % 2 ? 130 : 175); y < floor - 20; y += 90) {
      g.moveTo(x + 4.5, y); g.ellipse(x, y, 4.5, 4.5, 0, 0, 2 * Math.PI);
      for (const d of [-1, 1]) {
        g.moveTo(x + 4 * d, y); g.lineTo(x + 8.5 * d, y - 3.5); g.lineTo(x + 8.5 * d, y + 3.5);
      }
    }
  }
  g.globalAlpha = 0.3; fill(g, theme, theme.rim); g.globalAlpha = 1;
}

function sign(g, theme, x, y, top, head) {
  const {ui, rim} = theme, w = 2 * head + 24, h = 0.47 * head + 21;
  g.strokeStyle = ui.ink; g.lineWidth = 2.5;
  g.beginPath();
  for (const i of [-0.32, 0.32]) { g.moveTo(x + i * w, top); g.lineTo(x + i * w, y); }
  g.stroke();
  at(g, x, y, 1, 0, () => {
    box(g, 1 - w / 2, 3 - h / 2, w, h, 17); fill(g, theme, 'rgba(26,16,40,.13)');
    box(g, -w / 2, -h / 2, w, h, 17); fill(g, theme, ui.paper, line(theme));
    box(g, 3.5 - w / 2, 3.5 - h / 2, w - 7, h - 7, 13.5);
    g.strokeStyle = rim; g.lineWidth = 1.6; g.stroke();
  });
}

// A board on the wall with a lollipop and a jar full of sweets. The origin is on it, i is -1 for the mirrored one.
function shelf(g, theme, i) {
  const {ui, rim, wood} = theme, colours = [ui.main, ui.accent, ui.second], edge = line(theme);
  g.strokeStyle = rim; g.lineWidth = 3.5;
  g.beginPath(); g.moveTo(27 * i, 0); g.lineTo(27 * i, -30); g.stroke();
  oval(g, 27 * i, -40, 13); fill(g, theme, colours[1 - i], edge);
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3;
  g.beginPath(); g.arc(27 * i, -40, 6.5, 0, 4.4); g.stroke();
  box(g, -13 * i - 19, -42, 38, 42, 8); fill(g, theme, theme.glass);
  for (const [k, [x, y]] of [[-11, -7], [0, -7], [11, -7], [-6, -17], [6, -17], [-11, -26], [1, -27]].entries()) {
    oval(g, x - 13 * i, y, 5.8); fill(g, theme, colours[k % 3]);
  }
  box(g, -13 * i - 19, -42, 38, 42, 8); g.strokeStyle = edge || rim; g.lineWidth = 2.5; g.stroke();
  box(g, -13 * i - 16, -49, 32, 9, 4); fill(g, theme, colours[1 + i], edge);
  box(g, -44, 0, 88, 8, 4); fill(g, theme, wood, edge);
}

// Round the middle of the next slime.
function dome(g, theme) {
  const {rim, wood, ui} = theme;
  g.beginPath(); g.moveTo(-23, 22); g.lineTo(-23, 0); g.arc(0, 0, 23, Math.PI, 0); g.lineTo(23, 22); g.closePath();
  g.fillStyle = 'rgba(255,255,255,.3)'; g.fill();
  if (theme.outline) { g.strokeStyle = ui.ink; g.lineWidth = 3 + 2 * theme.outline; g.stroke(); }
  g.strokeStyle = rim; g.lineWidth = 3; g.stroke();
  oval(g, 0, -25, 4); fill(g, theme, ui.accent, line(theme));
  box(g, -29, 18, 58, 8, 4); fill(g, theme, wood, line(theme));
}

// Tied to the top of the slime that hangs.
function bow(g, theme, {x, y, r}) {
  const {second, accent} = theme.ui;
  at(g, x, y - r + 1, 0.55 + 0.012 * r, 0, () => {
    for (const i of [-1, 1]) {
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(10 * i, -16, 21 * i, -8); g.quadraticCurveTo(21 * i, 8, 0, 0);
      g.closePath(); fill(g, theme, second, line(theme));
    }
    oval(g, 0, -2, 5); fill(g, theme, accent, line(theme));
  });
}

export const sweets = {
  id: 'sweets',

  paint(g, theme, place, {hang}) {
    const {ui, wood, dark} = theme, {w, h, top, head, x, y, scale} = place, {menu, score, next} = spots(place);
    const counter = y + scale * JAR.h - 12;
    wallpaper(g, theme, place, counter);
    box(g, -9, counter, w + 18, h - counter + 9, 0); fill(g, theme, wood, line(theme));
    g.fillStyle = dark ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.35)'; g.fillRect(0, counter + theme.outline / 2, w, 5);

    // Only where there is room for them between the header and the jar.
    const free = y - top - head;
    if (free > 170) {
      at(g, x + 52, top + head + 0.42 * free, 1, 0, () => shelf(g, theme, 1));
      at(g, x + scale * JAR.w - 52, top + head + 0.66 * free, 1, 0, () => shelf(g, theme, -1));
    }

    const n = 2 * Math.round(w / 58) + 1, pole = top + POLE;
    awning(g, theme, 0, pole + 3, w, 0.1 * head, n);
    box(g, -9, pole, w + 18, 6, 3); fill(g, theme, wood, line(theme));
    // Score and next slime hang lower, as in style.css; the sweet keeps to the button, which must not get near a slime.
    sign(g, theme, score.x, top + 0.63 * head + 4, pole + 3, head);
    at(g, menu.x, menu.y + 10, 1, 0, () => { sweet(g, theme, 18.5); bars(g, ui.on); });
    at(g, next.x, next.y + 12, 1, 0, () => dome(g, theme));

    glass(g, theme, place);
    for (const cx of [x - 3 * scale, x + scale * JAR.w + 3 * scale]) {
      box(g, cx - 9, y - 9, 18, 16, 7.9); fill(g, theme, ui.accent, line(theme));
    }
    if (hang) bow(g, theme, hang);
  },

  parts: (place, {hang}) => [trail(place, place.top + place.head - BOW, hang)],

  crown(g, theme, w, y) {
    awning(g, theme, -4, y - 24, w + 8, 18, 9);
    box(g, 0, y - 28, w, 7, 3.5); fill(g, theme, theme.wood, line(theme));
  },

  icon(g, theme) { at(g, 0, 0, 1, -0.35, () => sweet(g, theme, 12)); },
};
