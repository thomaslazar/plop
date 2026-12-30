// The toys: every note is computed once, from how the real thing vibrates, and then only played back. All are sums of
// dying partials. Nothing may buzz, so no bright overtones that keep ringing: see docs/music.md. Pure.
import {mulberry32} from './rng.js';

const hz = m => 440 * 2 ** ((m - 69) / 12);

// len: s. partials: [ratio, level, fade in s at C5]. hard: noise of the stroke [level, Hz, fade s]. rise: s until it is
// up. damp: s after which a released note is gone; without it a note rings on.
const TOYS = {
  musicbox: {
    len: 2, hard: [0.1, 5000, 0.002],
    partials: [[1, 1, 0.55], [1.0012, 0.5, 0.5], [2, 0.1, 0.3], [3.01, 0.05, 0.16], [6.27, 0.16, 0.05]],
  },
  bells: {
    len: 1.8, hard: [0.06, 6500, 0.002],
    partials: [[1, 1, 0.5], [1.0015, 0.5, 0.45], [2.756, 0.3, 0.16], [5.404, 0.14, 0.06], [8.93, 0.05, 0.025]],
  },
  toypiano: {
    len: 1.2, damp: 0.2, hard: [0.35, 2600, 0.004],
    partials: [[1, 1, 0.3], [2.01, 0.4, 0.2], [2.76, 0.22, 0.13], [4.1, 0.2, 0.07], [5.42, 0.16, 0.05],
      [8.9, 0.07, 0.02]],
  },
  kalimba: {
    len: 1.4, hard: [0.3, 900, 0.006],
    partials: [[1, 1, 0.33], [1.0015, 0.35, 0.3], [2, 0.12, 0.16], [5.6, 0.13, 0.035], [9.8, 0.05, 0.015]],
  },
  marimba: {len: 0.9, hard: [0.22, 1300, 0.004], partials: [[1, 1, 0.15], [3.95, 0.32, 0.045], [9.4, 0.1, 0.014]]},
  bubble: {len: 0.45},
  round: {len: 1.8, damp: 0.16, rise: 0.012, partials: [[1, 1, 0.45], [2, 0.45, 0.25], [3, 0.16, 0.13]]},  // the bass
  tines: {  // soft keys
    len: 1.8, damp: 0.25, hard: [0.06, 1500, 0.004],
    partials: [[1, 1, 0.5], [2, 0.22, 0.35], [3, 0.06, 0.2], [7.1, 0.07, 0.05]],
  },
  shine: {  // bright keys
    len: 1.2, damp: 0.18, hard: [0.05, 2500, 0.003],
    partials: [[1, 1, 0.3], [1.002, 0.4, 0.28], [2, 0.3, 0.14], [4, 0.1, 0.05], [7.1, 0.08, 0.03]],
  },
  felt: {  // a piano with felt on its hammers, for the background
    len: 3.2, rise: 0.014, hard: [0.04, 350, 0.012],
    partials: [[1, 1, 0.6], [1.0018, 0.45, 0.55], [2, 0.22, 0.32], [3, 0.07, 0.18], [4, 0.025, 0.1]],
  },
  // A nylon string, also a sum of partials and not a delay line: so every harmonic gets the level and the fade of the
  // real thing. Highs die within tens of ms, and the same note always has the same colour. More in `plucked`.
  uke: {
    len: 1.5, damp: 0.25, rise: 0.003, hard: [0.04, 1800, 0.004],
    n: 12, spot: 0.36, soft: 2200, fade: 0.32, loss: [3, 5], twin: 3,
    body: [[290, 70, 1.1], [580, 120, 0.8], [1150, 250, 0.4]], knock: [[290, 0.2, 0.035], [580, 0.1, 0.02]],
  },
};
export const DAMP = Object.fromEntries(Object.entries(TOYS).map(([name, P]) => [name, P.damp ?? 0]));

// The partials of a string. n: harmonics. spot: where the finger plucks, as a share of the string. soft: Hz above which
// the finger rounds them off. fade: s of the fundamental, loss: faster fading per kHz and per kHz ** 2. twin: how many
// harmonics have a second, slower, slightly detuned one, as the string also swings sideways. body: [Hz, width in Hz,
// gain] that the box strengthens. knock: [Hz, level, fade s] of the box itself, the same for every note.
function plucked({n, spot, soft, fade, loss, twin, body, knock}, f) {
  const partials = [];
  for (let i = 1; i <= n && f * i < 9000; i++) {
    const fi = f * i, k = fi / 1000, gone = 1 / (1 / fade + loss[0] * k + loss[1] * k * k);
    let box = 1;
    for (const [at, wide, gain] of body) box += gain / (1 + ((fi - at) / wide) ** 2);
    const v = Math.sin(Math.PI * i * spot) / i / (1 + (fi / soft) ** 2) * box;
    partials.push([i, v, gone]);
    if (i <= twin) partials.push([i * 1.0012, v * 0.35, gone * 1.5]);
  }
  for (const [at, v, gone] of knock) partials.push([at / f, v, gone]);
  return partials;
}

// short: how much shorter the partials are than given.
function ring(d, f, partials, short, rate) {
  for (const [ratio, v, fade] of partials) {
    const w = 2 * Math.PI * f * ratio / rate;
    if (w > 2.4) continue;  // too close to what the sample rate can hold
    // Each sample of a dying sine follows from the last two, which is far cheaper than Math.sin.
    const g = Math.exp(-1 / (rate * fade * short)), k = 2 * g * Math.cos(w), g2 = g * g;
    const end = Math.min(d.length, rate * fade * short * 11);
    let y1 = 0, y2 = -v * Math.sin(w) / g;
    for (let i = 0; i < end; i++) {
      const y = k * y1 - g2 * y2;
      y2 = y1;
      y1 = y;
      d[i] += y;
    }
  }
}

function stroke(d, [v, cut, fade], rate, r) {
  const a = 1 - Math.exp(-2 * Math.PI * cut / rate);
  let y = 0, z = 0;
  for (let i = 0; i < fade * 8 * rate; i++) {
    y += a * (r() * 2 - 1 - y);
    z += a * 0.3 * (y - z);
    d[i] += v * 2.5 * (y - z) * Math.exp(-i / (fade * rate));
  }
}

function bubble(d, f, rate) {  // a drop that jumps up to its note
  let ph = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / rate;
    ph += 2 * Math.PI * f * (1 - 0.4 * Math.exp(-t / 0.012)) / rate;
    d[i] = (Math.sin(ph) + 0.18 * Math.sin(2 * ph) * Math.exp(-t / 0.03))
      * Math.min(1, t / 0.002) * Math.exp(-t / 0.07);
  }
}

// Makes every note of every toy equally loud: the loudest 80 ms, highs counting more. Fades the end out.
function level(d, rate) {
  const a = 1 - Math.exp(-2 * Math.PI * 900 / rate), span = Math.floor(0.08 * rate), tail = Math.floor(0.03 * rate);
  const e = new Float32Array(d.length);
  let low = 0, sum = 0, most = 1e-9;
  for (let i = 0; i < d.length; i++) {
    low += a * (d[i] - low);
    e[i] = (d[i] + 0.5 * (d[i] - low)) ** 2;
    sum += e[i];
    if (i >= span) sum -= e[i - span];
    most = Math.max(most, sum);
  }
  const g = 0.25 / Math.sqrt(most / span);
  for (let i = 0; i < d.length; i++) d[i] *= g * Math.min(1, (d.length - i) / tail);
}

// The samples of midi note m on a toy.
export function note(name, m, rate) {
  const P = TOYS[name], f = hz(m), d = new Float32Array(Math.ceil(P.len * rate));
  if (name === 'bubble') bubble(d, f, rate);
  else {
    const string = name === 'uke', up = (P.rise ?? 0) * rate;
    // High notes of struck toys are shorter; a string has its own rule in `loss`.
    ring(d, f, string ? plucked(P, f) : P.partials, string ? 1 : (523 / f) ** 0.5, rate);
    for (let i = 0; i < up; i++) d[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / up);
    if (P.hard) stroke(d, P.hard, rate, mulberry32(m * 977 + name.length * 31));
  }
  level(d, rate);
  return d;
}
