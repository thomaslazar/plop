// The sticker diary: a dotted page with the jar stuck on it, the score on a taped note and a photo of the next slime.

import {JAR} from '../body.js';
import {wall} from '../draw.js';
import {fill, at, box, bars, star, heart, glass, spots, slots} from '../scene.js';

const WHITE = '#FFF';           // photos and the edges of stickers are white in every theme
const SHADE = 'rgba(26,16,40,.15)';  // round what lies on the page, instead of a shadow, which would cost a blur
const DOTS = 20, STRIPE = 12;   // px from dot to dot on the page, and from stripe to stripe on a tape

const line = theme => theme.outline ? theme.ui.ink : 0;

// Washi tape round the origin.
function tape(g, colour, w, h = 18) {
  g.globalAlpha = 0.85; g.fillStyle = colour; g.fillRect(-w / 2, -h / 2, w, h);
  g.globalAlpha = 0.4; g.fillStyle = '#FFF';
  for (let x = 5 - w / 2; x < w / 2 - 4; x += STRIPE) g.fillRect(x, -h / 2, 5, h);
  g.globalAlpha = 1;
}
// Something flat lying on the page, round the origin.
function paper(g, theme, w, h, r, colour) {
  box(g, 1 - w / 2, 3 - h / 2, w, h, r); fill(g, theme, SHADE);
  box(g, -w / 2, -h / 2, w, h, r); fill(g, theme, colour, line(theme));
}
// A shape with the white edge of a sticker: `shape` makes the path for a radius.
function sticker(g, theme, shape, r, colour) {
  shape(g, r);
  g.strokeStyle = SHADE; g.lineWidth = 8.5; g.stroke();
  g.strokeStyle = WHITE; g.lineWidth = 6; g.stroke();
  fill(g, theme, colour, line(theme));
}

function page(g, {page, rim}, {w, h, top}) {
  g.fillStyle = page[0]; g.fillRect(0, 0, w + 1, h + 1);  // that of the strip at the top edge
  g.beginPath();
  for (let y = top + 18; y < h; y += DOTS) { g.moveTo(w / 2 % DOTS, y); g.lineTo(w, y); }
  g.setLineDash([0.01, DOTS - 0.01]);  // with round ends these are dots
  g.globalAlpha = 0.45; g.strokeStyle = rim; g.lineWidth = 2.8; g.stroke();
  g.globalAlpha = 1; g.setLineDash([]);
}

function jar(g, theme, place) {
  const {x, y, scale} = place;
  g.save();
  g.translate(x, y); g.scale(scale, scale);
  wall(g, 3);
  g.strokeStyle = SHADE; g.lineWidth = 17; g.stroke();
  g.strokeStyle = WHITE; g.lineWidth = 14; g.stroke();
  g.fillStyle = theme.page[0]; g.fill();  // or the white would show through the glass
  g.restore();
  glass(g, theme, place, theme.ui.main);
}

// Little lines beside the slime that hangs, as if it could hardly wait.
function cheer(g, {ui}, {x, y, r}) {
  g.strokeStyle = ui.ink; g.lineWidth = 2;
  g.beginPath();
  for (const i of [-1, 1]) for (const d of [-0.28, 0.2]) {
    g.moveTo(x + i * (r + 8), y + d * r); g.lineTo(x + i * (r + 17), y + 1.6 * d * r);
  }
  g.stroke();
}

export const diary = {
  id: 'diary',
  font: 'Patrick Hand',

  paint(g, theme, place, {hang}) {
    const {ui, rim, page: [, deep]} = theme, {x, y, scale, top, head, row} = place, {menu, score, next} = spots(place);
    const right = x + scale * JAR.w, low = top + head, free = y - low;
    const big = Math.min(1.7, Math.max(1.05, free / 130));
    page(g, theme, place);

    for (const [shape, px, py, r, turn, colour] of [
      [star, x + 12, low + 0.24 * free, 9, 0.2, ui.accent], [heart, x + 48, low + 0.52 * free, 8, -0.3, ui.main],
      [star, x + 6, low + 0.72 * free, 6.5, -0.2, ui.accent], [heart, right - 74, low + 0.36 * free, 6, 0.2, ui.main],
      [heart, right - 16, low + 0.5 * free, 7, 0.3, ui.second], [star, right - 2, low + 0.74 * free, 9.5, 0.3, ui.accent],
    ]) at(g, px, py, big, turn, () => sticker(g, theme, shape, r, colour));

    // The texts and the slime on these three are those of the header, moved to match in style.css.
    const tall = 0.53 * head + 31;
    at(g, score.x, score.y + 17, 1, -0.035, () => {
      paper(g, theme, 184, tall, 4, ui.soft);
      g.globalAlpha = 0.6; g.strokeStyle = rim; g.lineWidth = 1;
      g.beginPath();
      for (const d of [-41, -21, -1]) { const v = tall / 2 + d - 6; g.moveTo(-82, v); g.lineTo(82, v); }
      g.stroke();
    });
    for (const i of [-1, 1]) {
      at(g, score.x + 88 * i, score.y + 29 - tall / 2 - 3 * i, 1, 0.6 * i, () => tape(g, ui.second, 32, 13));
    }
    at(g, next.x, next.y + 20, 1, 0.06, () => {
      paper(g, theme, 62, 76, 3, WHITE);
      g.fillStyle = deep; g.fillRect(-26, -34, 52, 46);
    });
    at(g, next.x + 4, top + 18, 1, 0.1, () => tape(g, ui.accent, 42, 14));
    at(g, menu.x, menu.y, 1, -0.1, () => {
      sticker(g, theme, (g, r) => box(g, -r, -r, 2 * r, 2 * r, 12), 22, ui.main);
      bars(g, ui.on);
    });

    jar(g, theme, place);
    at(g, x - 4, y - 1, 1, -0.75, () => tape(g, ui.second, 42, 16));
    at(g, right + 4, y - 1, 1, 0.75, () => tape(g, ui.accent, 42, 16));
    if (hang) cheer(g, theme, hang);

    // The row of sizes becomes one of stamps.
    if (row) for (const [i, s] of slots(place).entries()) {
      const w = s.w - 3, h = Math.min(36, row.h + 1), y = s.y + 1 - h / 2;
      g.fillStyle = i % 2 && !theme.dark ? deep : ui.soft; g.fillRect(s.x - w / 2, y, w, h);
      g.setLineDash([0.01, 4]); g.strokeStyle = rim; g.lineWidth = 2; g.strokeRect(s.x - w / 2, y, w, h);
      g.setLineDash([]);
    }
  },

  // The lines move with the slime, which hangs anywhere between the header and the rim.
  parts({w, top, head, y}, {hang}) {
    const key = hang && `${hang.x.toFixed(1)} ${hang.y.toFixed(1)} ${hang.r}`;
    return [{box: [0, top + head, w, y - top - head], key}];
  },

  crown(g, theme, w, y) {
    const {second, accent, main} = theme.ui;
    at(g, w / 2, y, 1, -0.03, () => tape(g, second, 110, 26));
    at(g, 20, y + 26, 1, -0.3, () => sticker(g, theme, star, 9, accent));
    at(g, w - 21, y + 28, 1, 0.3, () => sticker(g, theme, heart, 9, main));
  },

  icon(g, theme) {
    const {ui} = theme;
    at(g, 0, 2, 1, -0.1, () => {
      paper(g, theme, 27, 29, 3, WHITE);
      g.fillStyle = ui.soft; g.fillRect(-10, -11, 20, 18);
      at(g, 0, -1, 1, 0, () => { star(g, 6); fill(g, theme, ui.accent, line(theme)); });
    });
    at(g, 0, -13, 1, 0.1, () => tape(g, ui.second, 20, 8));
  },
};
