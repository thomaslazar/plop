// The toys: every note computed once as a recording, from how the real thing vibrates, and then only played back.
// Struck bars and tines are sums of dying partials. No plucked strings and no whistling: the owner cannot stand them.
import { mulberry32 } from './core.js';

const hz = m => 440 * 2 ** ((m - 69) / 12);
// partials: [ratio, level, fade s at C5]; hard: noise of the stroke [level, Hz, fade s]; damp: s after which a released note is gone (0 rings on)
const BARS = {
  musicbox: { len: 2, partials: [[1, 1, .55], [1.0012, .5, .5], [2, .1, .3], [3.01, .05, .16], [6.27, .16, .05]], hard: [.1, 5000, .002] },
  bells: { len: 1.8, partials: [[1, 1, .5], [1.0015, .5, .45], [2.756, .3, .16], [5.404, .14, .06], [8.93, .05, .025]], hard: [.06, 6500, .002] },
  toypiano: { len: 1.2, damp: .2, partials: [[1, 1, .3], [2.01, .4, .2], [2.76, .22, .13], [4.1, .2, .07], [5.42, .16, .05], [8.9, .07, .02]], hard: [.35, 2600, .004] },
  kalimba: { len: 1.4, partials: [[1, 1, .33], [1.0015, .35, .3], [2, .12, .16], [5.6, .13, .035], [9.8, .05, .015]], hard: [.3, 900, .006] },
  marimba: { len: .9, partials: [[1, 1, .15], [3.95, .32, .045], [9.4, .1, .014]], hard: [.22, 1300, .004] },
  round: { len: 1.8, damp: .16, rise: .012, partials: [[1, 1, .45], [2, .45, .25], [3, .16, .13]], hard: [0, 500, .003] },
  shine: { len: 1.2, damp: .18, partials: [[1, 1, .3], [1.002, .4, .28], [2, .3, .14], [4, .1, .05], [7.1, .08, .03]], hard: [.05, 2500, .003] },
  felt: { len: 3.2, rise: .014, partials: [[1, 1, .6], [1.0018, .45, .55], [2, .22, .32], [3, .07, .18], [4, .025, .1]], hard: [.04, 350, .012] },   // a piano with felt on its hammers, for the background
  tines: { len: 1.8, damp: .25, partials: [[1, 1, .5], [2, .22, .35], [3, .06, .2], [7.1, .07, .05]], hard: [.06, 1500, .004] },
};
// Plucked nylon strings also as sums of dying partials and not as a delay line, so that every harmonic gets the
// level and the fade it has on the real thing: highs die within tens of ms, the same note always has the same colour.
// n: harmonics; spot: where the finger plucks, as a share of the string; tilt: how fast harmonics fall; soft: Hz above which the
// finger rounds them off; fade: s of the fundamental; loss: faster fading per kHz and per kHz squared; twin: how many harmonics
// have a second, slower, slightly detuned one (the string also swings sideways); body: [Hz, width Hz, gain] what the box
// strengthens; knock: [Hz, level, fade s] the box itself, the same for every note; hard: the finger leaving the string
const PLUCKS = {
  uke: { len: 1.5, damp: .25, rise: .003, n: 12, spot: .36, tilt: 1, soft: 2200, fade: .32, loss: [3, 5], twin: 3, body: [[290, 70, 1.1], [580, 120, .8], [1150, 250, .4]], knock: [[290, .2, .035], [580, .1, .02]], hard: [.04, 1800, .004] },
};
function plucked(P, f) {
  const partials = [];
  for (let n = 1; n <= P.n && f * n < 9000; n++) {
    const fn = f * n, k = fn / 1000, fade = 1 / (1 / P.fade + P.loss[0] * k + P.loss[1] * k * k);
    let box = 1; for (const [hz, wide, gain] of P.body) box += gain / (1 + ((fn - hz) / wide) ** 2);
    const lv = Math.sin(Math.PI * n * P.spot) / n ** P.tilt / (1 + (fn / P.soft) ** 2) * box;
    partials.push([n, lv, fade]); if (n <= P.twin) partials.push([n * 1.0012, lv * .35, fade * 1.5]);
  }
  for (const [hz, lv, fade] of P.knock) partials.push([hz / f, lv, fade]);
  return { ...P, partials, flat: 1 };
}
export const DAMP = Object.fromEntries([...Object.entries(BARS), ...Object.entries(PLUCKS), ['bubble', {}]].map(([k, v]) => [k, v.damp ?? 0]));

function bar(d, f, P, rate, r) {
  const slow = P.flat ? 1 : (523 / f) ** .5;   // high notes are shorter
  for (const [ratio, lv, fade] of P.partials) {
    const w = 2 * Math.PI * f * ratio / rate; if (w > 2.4) continue;
    const g = Math.exp(-1 / (rate * fade * slow)), k = 2 * g * Math.cos(w), g2 = g * g, end = Math.min(d.length, rate * fade * slow * 11); let y1 = 0, y2 = -lv * Math.sin(w) / g;
    for (let i = 0; i < end; i++) { const y = k * y1 - g2 * y2; y2 = y1; y1 = y; d[i] += y; }
  }
  if (P.rise) for (let i = 0; i < P.rise * rate; i++) d[i] *= .5 - .5 * Math.cos(Math.PI * i / (P.rise * rate));
  const [lv, hzs, fade] = P.hard, a = 1 - Math.exp(-2 * Math.PI * hzs / rate); let y = 0, z = 0;
  for (let i = 0; i < fade * 8 * rate; i++) { y += a * ((r() * 2 - 1) - y); z += a * .3 * (y - z); d[i] += lv * 2.5 * (y - z) * Math.exp(-i / (fade * rate)); }
}
function bubble(d, f, rate) {   // a drop that jumps up to its note
  let ph = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; ph += 2 * Math.PI * f * (1 - .4 * Math.exp(-t / .012)) / rate; d[i] = (Math.sin(ph) + .18 * Math.sin(2 * ph) * Math.exp(-t / .03)) * Math.min(1, t / .002) * Math.exp(-t / .07); }
}
// Every toy and every note equally loud: the loudest 80 ms, highs counting more.
function level(d, rate) {
  const a = 1 - Math.exp(-2 * Math.PI * 900 / rate), w = Math.floor(.08 * rate); let low = 0, sum = 0, top = 1e-9; const e = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) { low += a * (d[i] - low); e[i] = (d[i] + .5 * (d[i] - low)) ** 2; sum += e[i]; if (i >= w) sum -= e[i - w]; top = Math.max(top, sum); }
  const g = .25 / Math.sqrt(top / w), tail = Math.floor(.03 * rate); for (let i = 0; i < d.length; i++) d[i] *= g * Math.min(1, (d.length - i) / tail);
}
const KEEP = 420, done = new Map();
export function toy(ctx, name, m) {
  const rate = ctx.sampleRate, key = [name, m, rate].join();
  let b = done.get(key);
  if (b) return b;
  if (done.size >= KEEP) done.delete(done.keys().next().value);
  const f = hz(m), P = BARS[name] ?? (PLUCKS[name] && plucked(PLUCKS[name], f)), r = mulberry32(m * 977 + name.length * 31), len = P?.len ?? .45;
  b = ctx.createBuffer(1, Math.ceil(len * rate), rate); const d = b.getChannelData(0);
  if (P) bar(d, f, P, rate, r); else bubble(d, f, rate);
  level(d, rate); done.set(key, b); return b;
}
