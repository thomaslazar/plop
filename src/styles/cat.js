// The jar cat: it sits behind the jar with its paws on the rim and watches the slime that hangs in front of it.

import {JAR} from '../body.js';
import {HANG, fill, at, oval, box, bars, glass, spots} from '../scene.js';

const INKY = '#40263A', DEEP = '#17153F';  // its eyes, in light themes and in dark ones
const SMILE = 55;  // from the top of the head to under the mouth

// Sizes are those of a jar 331 wide: s stretches them with the jar, k the face, which gets flatter on short screens.
// The mouth ends at `under`, right above the biggest slime that may hang there.
function measure({scale, x, y, top, head}) {
  const s = scale * JAR.w / 331, under = y - HANG * scale, k = Math.min(1.1 * s, (under - top - head) / SMILE);
  return {s, k, m: x + scale * JAR.w / 2, under, crown: under - SMILE * k, right: x + scale * JAR.w};
}

// One ear at the origin, 72 high.
function ear(g, theme) {
  const {coat, inner, edge} = theme.fur;
  g.beginPath(); g.moveTo(-32, 26); g.quadraticCurveTo(-22, -44, 0, -46); g.quadraticCurveTo(22, -44, 32, 26);
  g.closePath(); fill(g, theme, coat, edge);
  g.beginPath(); g.moveTo(-17, 18); g.quadraticCurveTo(-10, -26, 0, -28); g.quadraticCurveTo(10, -26, 17, 18);
  g.closePath(); fill(g, theme, inner);
}

// Paw prints on the page, but not behind the header or the row of sizes.
function prints(g, theme, {w, top}, floor) {
  g.beginPath();
  const dot = (x, y, a, b = a) => { g.moveTo(x + a, y); g.ellipse(x, y, a, b, 0, 0, 2 * Math.PI); };
  for (let i = 0; i < w * floor / 13000; i++) {
    const x = i * 83 % w, y = top + 90 + i * 131 % (floor - top - 90), c = Math.cos(i), s = Math.sin(i);
    dot(x - 3 * s, y + 3 * c, 5.5);
    for (const [a, b] of [[-6, -3], [0, -6], [6, -3]]) dot(x + 1.1 * (c * a - s * b), y + 1.1 * (s * a + c * b), 2.3);
  }
  g.globalAlpha = 0.3; fill(g, theme, theme.rim); g.globalAlpha = 1;
}

// It comes out behind the body, runs up beside the jar and curls over the rim.
function tail(g, theme, {y}, {s, right}, sway) {
  const x = right + 4 * s, tip = 5 * sway * s;
  g.beginPath();
  g.moveTo(x - 50 * s, y + 200 * s);
  g.bezierCurveTo(x + 8 * s, y + 160 * s, x + 8 * s, y + 60 * s, x - 4 * s, y - 5 * s);
  g.quadraticCurveTo(x - 17 * s + tip / 2, y - 50 * s, x - 1 * s + tip, y - 78 * s);
  const line = theme.outline || 2;
  g.strokeStyle = theme.fur.edge; g.lineWidth = 21 * s + 2 * line; g.stroke();
  g.strokeStyle = theme.fur.coat; g.lineWidth = 21 * s; g.stroke();
}

function face(g, theme, {s, k, m, under}, {look, mood, blink}) {
  const {fur, ui, dark} = theme, eye = dark ? DEEP : INKY;
  at(g, m, under, k, 0, () => {  // y = 0 is under the mouth
    const apart = 62 * s / k;
    for (const side of [-1, 1]) {
      const x = side * apart;
      if (blink || mood === 'plop') {
        g.strokeStyle = dark ? ui.ink : eye; g.lineWidth = 4;
        g.beginPath();
        if (mood === 'plop') g.arc(x, -13, 12, 1.12 * Math.PI, 1.88 * Math.PI);
        else g.arc(x, -21, 11, 0.2, Math.PI - 0.2);
        g.stroke();
        continue;
      }
      const px = x + 2.5 * look;
      oval(g, px, -18, 15, 18); fill(g, theme, eye);
      oval(g, px + 4 * look - 3.5, -24, 5.5); fill(g, theme, '#FFF');
      oval(g, px + 4 * look + 4, -10, 2.6); fill(g, theme, '#FFF');
    }
    if (mood === 'worried') { oval(g, 0, -4.5, 5, 5.5); fill(g, theme, ui.ink); }
    else {
      g.strokeStyle = ui.ink; g.lineWidth = 3;
      g.beginPath(); g.moveTo(-16, -11); g.quadraticCurveTo(-12, 0, 0, -9); g.quadraticCurveTo(12, 0, 16, -11);
      g.stroke();
    }
    g.beginPath(); g.moveTo(-8, -20.5); g.quadraticCurveTo(0, -25, 8, -20.5);
    g.quadraticCurveTo(6, -13, 0, -11); g.quadraticCurveTo(-6, -13, -8, -20.5);
    fill(g, theme, fur.inner);
  });
}

// Behind the header: a paw as menu button, and a fish that has the next slime in its belly.
function paw(g, theme, edge) {
  const {main, on} = theme.ui;
  for (const [x, y, b, turn] of [[-18, -19, 8, -0.44], [0, -28, 8.5, 0], [18, -19, 8, 0.44]]) {
    at(g, x, y, 1, turn, () => { oval(g, 0, 0, 7.5, b); fill(g, theme, main, edge); });
  }
  oval(g, 0, 0, 25, 22); fill(g, theme, main, edge);
  bars(g, on);
}
function fish(g, theme, edge) {
  const {second, paper} = theme.ui;
  g.beginPath(); g.moveTo(23.5, 0); g.lineTo(41.5, -15); g.quadraticCurveTo(35.5, 0, 41.5, 15); g.closePath();
  fill(g, theme, second, edge);
  oval(g, 3.5, 0, 28, 23); fill(g, theme, second, edge);
  oval(g, 0, 0, 19); fill(g, theme, paper, edge);
}

export const cat = {
  id: 'cat',

  paint(g, theme, place, state) {
    const {fur} = theme, size = measure(place), {s, k, m, under, crown} = size, {x, y, scale, row, h} = place;
    // Without the row of sizes the body goes on under the edge of the page.
    const floor = row ? y + scale * JAR.h + 9 : h + 9, side = 16;
    prints(g, theme, place, floor);
    tail(g, theme, place, size, state.sway);
    box(g, x - side, y + 21 * s, scale * JAR.w + 2 * side, floor - y - 21 * s, 120 * s, 54 * s);
    fill(g, theme, fur.coat, fur.edge);
    for (const i of [-1, 1]) at(g, m + 84 * i * s, crown + 17 * k, k, 0.32 * i, () => ear(g, theme));
    oval(g, m, crown + 92 * k, 138 * s, 92 * k); fill(g, theme, fur.coat, fur.edge);
    for (const i of [-1, 1]) {
      oval(g, m + 96 * i * s, under + 9 * k, 14 * k, 8 * k); fill(g, theme, 'rgba(255,100,140,.4)');
      g.strokeStyle = fur.edge; g.lineWidth = 2.4;
      g.beginPath();
      for (const d of [-8, 3]) {
        g.moveTo(m + 118 * i * s, under + (33 + d) * k); g.lineTo(m + 156 * i * s, under + (27 + 2.2 * d) * k);
      }
      g.stroke();
    }
    face(g, theme, size, state);
    glass(g, theme, place);
    for (const i of [-1, 1]) at(g, m + 122 * i * s, y + 3 * s, s, 0, () => {
      box(g, -27, -19, 54, 38, 18.9); fill(g, theme, fur.coat, fur.edge);
      g.lineWidth = 2.4;
      g.beginPath();
      for (const d of [-9, 9]) { g.moveTo(d, 6); g.lineTo(d, 16); }
      g.stroke();
    });
    const {menu, next} = spots(place), edge = theme.outline ? theme.ui.ink : 0;
    at(g, menu.x, menu.y + 7, 1, 0, () => paw(g, theme, edge));
    at(g, next.x, next.y, 1, 0, () => fish(g, theme, edge));
  },

  crown(g, theme, w, y) {
    for (const i of [-1, 1]) at(g, w / 2 + i * (w / 2 - 58), y - 4, 1, 0.28 * i, () => ear(g, theme));
  },

  parts(place, {look, mood, blink, sway}) {
    const {s, k, m, under, right} = measure(place), {w, y} = place, left = right - 32 * s;
    return [
      {box: [m - 82 * s, under - 38 * k, 164 * s, 39 * k], key: `${look} ${mood} ${blink}`},
      {box: [left, y - 97 * s, Math.min(62 * s, w - left), 170 * s], key: sway},
    ];
  },

  icon(g, theme) {
    const {fur, ui, dark} = theme;
    for (const i of [-1, 1]) at(g, 11 * i, -7, 0.27, 0.3 * i, () => ear(g, theme));
    oval(g, 0, 4, 18, 14); fill(g, theme, fur.coat, fur.edge);
    for (const i of [-1, 1]) {
      oval(g, 8 * i, 2, 2.6, 3.2); fill(g, theme, dark ? DEEP : INKY);
      oval(g, 12 * i, 8, 2.8, 1.7); fill(g, theme, 'rgba(255,100,140,.4)');
    }
    g.strokeStyle = ui.ink; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(-4, 6.5); g.quadraticCurveTo(-3, 10, 0, 7); g.quadraticCurveTo(3, 10, 4, 6.5); g.stroke();
  },
};
