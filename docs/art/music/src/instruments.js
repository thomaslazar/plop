// prepare(ctx, song) computes what a song needs, in short steps; instruments(...) builds its node graph and plays its events.
import { mulberry32 } from './core.js';
import { events } from './compose.js';
import { kitHits } from './drums.js';
import { toy, DAMP } from './toys.js';

const hz = m => 440 * 2 ** ((m - 69) / 12);
const BEDS = {   // osc: [wave, cents, level, pan]; lp: [Hz at the start, peak, held, rise s, fall s]; amp: [rise, fall, held, release]
  warm: { osc: [['triangle', -7, .51, -.7], ['triangle', 7, .51, .7], ['sine', 0, .42, 0]], lp: [500, 1500, 1200, .5, .8], amp: [.25, .5, .9, .6] },   // no sawtooth waves anywhere: they buzz
  glass: { osc: [['triangle', -6, .5, -.6], ['triangle', 6, .5, .6], ['sine', 1200, .12, 0]], lp: [2500, 4000, 3000, .3, .9], amp: [.2, .6, .85, .7] },
};
const STAB = { toybox: 'tines', candy: 'shine', tea: 'tines' };   // who plays the chords unless one is chosen
export const CHORDS = { tines: 1, shine: 1.13, uke: 1.18 };   // the chord players to choose from, with their levels
const STRUM = { uke: [.011, 1] };   // s from string to string, and whether offbeats are strummed upwards
const voiced = (name, ms) => STRUM[name] && ms.length < 4 ? [...ms, ms[0] + 12] : ms;   // four strings
const PADS = { tea: 'felt' };   // a slow style gets rolled piano chords that fade, not a held synth
export const padOf = song => PADS[song.style] ?? song.patch.bed;
export const stabOf = style => choice.stab ?? STAB[style];
export const TOP = { toybox: .54, candy: .54, tea: .58 };
export const TRIM = {
  toybox: { kick: 1.15, snare: .84, hat: .38, open: .5, metal: .26, bass: .88, arp: .56, stab: .7, pad: .5, lead: 1.1, soft: 1.1, lead2: .5, chime: .33, gliss: .41 },
  candy: { kick: 1.2, snare: .62, hat: .38, open: .5, metal: .26, bass: .8, arp: .5, stab: .52, pad: .4, lead: 1.05, soft: 1.05, lead2: .42, chime: .33, gliss: .41 },
  tea: { kick: 1.15, snare: .7, hat: .32, open: .45, metal: .26, bass: .95, arp: .56, stab: .6, pad: .45, lead: 1.1, soft: 1.1, lead2: .4, chime: .28, gliss: .35 },
};
const LEAD = { toypiano: 1.15 };   // evens out the singers
const DUCK = { toybox: .9, candy: .35, tea: .75 };   // how far a kick pushes the chords down

export function redirectable(param, value, ramp, between) {   // ramps that may change their goal at any time
  let points = [[0, value]];
  param.setValueAtTime(value, 0);
  const at = t => { const k = points.findIndex(p => p[0] > t); if (k < 0) return points.at(-1)[1]; const [[t0, a], [t1, b]] = [points[k - 1], points[k]]; return between(a, b, (t - t0) / (t1 - t0)); };
  return (from, to, goal) => { const v = at(from); param[ramp](v, from); param.cancelScheduledValues(from + 1e-4); param[ramp](goal, to); points = [...points.filter(p => p[0] < from), [from, v], [to, goal]]; };
}
const BASS = 1.25;
export const choice = { stab: null };
const PENTA = [0, 2, 4, 7, 9], run = n => Array.from({ length: 8 }, (_, k) => 72 + n % 12 + 12 * Math.floor(k / 5) + PENTA[k % 5]);
const uses = (song, e) => ({ pad: BEDS[padOf(song)] ? null : [padOf(song), e.n], arp: [song.patch.arp, [e.n]], lead: [song.lead, e.g ? [e.n, e.g] : [e.n]], soft: [song.lead, [e.n]], lead2: ['bells', [e.n]], chime: ['bells', run(e.n)], gliss: ['bells', run(e.n)] })[e.i];

export async function prepare(ctx, song) {
  const r = mulberry32(song.seed + 99), rest = () => new Promise(go => setTimeout(go)), hits = await kitHits(song, ctx);
  const n = Math.floor(ctx.sampleRate * 1.9), b = ctx.createBuffer(2, n, ctx.sampleRate), verb = ctx.createConvolver();
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; await rest(); for (let i = 0; i < n; i++) { const x = 1 - i / n; y += .5 * (r() * 2 - 1 - y); d[i] = y * x * x * x; } }
  await rest(); verb.buffer = b;
  let t = performance.now();
  for (let k = 0; k < song.bars; k++) for (const e of events(song, k)) { if (e.i === 'bass') toy(ctx, 'round', e.n); if (e.i === 'stab') for (const name in CHORDS) for (const m of voiced(name, e.n)) toy(ctx, name, m); const u = uses(song, e); if (u) for (const m of u[1]) { toy(ctx, u[0], m); if (performance.now() - t > 6) { await rest(); t = performance.now(); } } }
  return { hits, verb, r };
}

export function instruments(ctx, song, { hits, verb, r }, out, { solo } = {}) {
  const { style, knob } = song, step = 15 / song.bpm, trim = TRIM[style], all = [], live = new Set(), over = [];
  const gain = v => { const n = ctx.createGain(); n.gain.value = v; return n; }, filt = (type, f, Q = .7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = Q; return n; };
  const pan = p => { const n = ctx.createStereoPanner(); n.pan.value = p; return n; }, delay = sec => { const n = ctx.createDelay(2); n.delayTime.value = sec; return n; };
  const share = n => { n.channelCount = 2; n.channelCountMode = 'explicit'; all.push(n); return n; }, chain = (...n) => n.reduce((a, b) => a.connect(b));   // always two channels, for Firefox
  const top = share(gain(TOP[style])), farTone = share(filt('lowpass', 18000)), far = share(gain(1)), limiter = share(ctx.createDynamicsCompressor());
  limiter.threshold.value = -1; limiter.ratio.value = 20; limiter.attack.value = .001; limiter.release.value = .05; limiter.knee.value = 4;
  chain(top, farTone, ...solo ? [] : [limiter], far, out);
  const farLevel = redirectable(far.gain, 1, 'linearRampToValueAtTime', (a, b, x) => a + (b - a) * x), farCut = redirectable(farTone.frequency, 18000, 'exponentialRampToValueAtTime', (a, b, x) => a * (b / a) ** x);
  const away = (from, to, level, cut) => { from = Math.max(from, ctx.currentTime); to = Math.max(to, from + .01); farLevel(from, to, level); farCut(from, to, cut); };
  const tone = share(filt('lowpass', 18000, .6)), duck = share(gain(1)), echo = share(gain(1));
  tone.connect(top); duck.connect(tone); chain(share(verb), share(filt('highpass', 250)), share(gain(.55 * knob.verb)), top);
  { const l = share(delay(knob.echo * step)), q = share(delay(knob.echo * step)); chain(echo, share(filt('highpass', 400)), l, q, share(filt('lowpass', 3800)), share(gain(.35)), l); for (const [d, x] of [[l, -.6], [q, .6]]) chain(d, share(pan(x)), share(gain(.3)), tone); }
  const bus = (to, x, wet, back = 0) => { const n = share(gain(1)); chain(n, share(pan(x)), to); chain(n, share(gain(wet)), verb); if (back) chain(n, share(gain(back)), echo); return n; };
  const B = { drums: bus(top, 0, .06), wood: bus(top, .35, .25), bass: bus(tone, 0, .03), arp: bus(tone, -.3, .3, .35), stab: bus(style === 'candy' ? duck : tone, .22, .2), pad: bus(duck, 0, .4), lead: bus(top, .04, .38, .35), high: bus(top, -.15, .5, .4) };

  let tape = B.pad;
  if (!BEDS[padOf(song)]) {   // as from an old tape: dull on top, a slow tremolo, and the pitch wavers by a few cents
    const reel = share(delay(.012)), trem = share(gain(.9)), slow = (f, depth, to) => { const o = ctx.createOscillator(); o.frequency.value = f; live.add(o); all.push(o); chain(o, gain(depth), to); o.start(); };
    tape = share(filt('lowpass', 1500, .5)); chain(tape, reel, trem, B.pad); slow(.55, .0009, reel.delayTime); slow(2.3, .1, trem.gain);
  }
  const keep = n => { live.add(n); n.onended = () => { live.delete(n); n.disconnect(); }; return n; }, unplug = (end, g) => over.push([end + .1, g]);
  const ring = (name, t, m, len, v, to) => {
    const b = toy(ctx, name, m), s = keep(ctx.createBufferSource()), g = gain(v), off = DAMP[name], end = off ? Math.min(b.duration, len + off * 2) : b.duration;
    s.buffer = b; if (off) g.gain.setTargetAtTime(0, t + len, off / 4);
    chain(s, g, to); s.start(t); s.stop(t + end); unplug(t + end, g);
  };
  const bed = (name, t, m, len, v, to) => {
    const P = BEDS[name], f = hz(m), [a, d, s, rel] = P.amp, [f0, f1, f2, fa, fd] = P.lp, g = gain(0), p = g.gain, n = filt('lowpass', f0), end = t + len + rel * 2.2;
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + a); p.setTargetAtTime(v * s, t + a, d / 3); p.setTargetAtTime(0, t + Math.max(len, a + .01), rel / 4);
    n.frequency.setValueAtTime(f0, t); n.frequency.linearRampToValueAtTime(f1, t + fa); n.frequency.setTargetAtTime(Math.max(f2, f * 2), t + fa, fd / 3); chain(n, g, to);
    for (const [type, cents, lv, x] of P.osc) { const o = keep(ctx.createOscillator()); o.type = type; o.frequency.value = f; o.detune.value = cents; o.start(t); o.stop(end); chain(o, gain(lv), ...x ? [pan(x)] : [], n); }
    unplug(end, g);
  };
  const strike = (kind, t, v, to = B.drums) => { const s = keep(ctx.createBufferSource()), g = gain(v); s.buffer = hits[kind]; s.playbackRate.value = kind === 'kick' ? 1 : .97 + .06 * r(); chain(s, g, to); s.start(t); unplug(t + s.buffer.duration * 1.1, g); };
  const PLAY = {
    kick(t, v) { strike('kick', t, v); if (v > .9) { const p = duck.gain; p.cancelScheduledValues(t); p.setValueAtTime(1, t); p.linearRampToValueAtTime(DUCK[style], t + .012); p.linearRampToValueAtTime(1, t + .24); } },
    snare(t, v) { strike('snare', t, v); }, hat(t, v) { strike('hat', t, v); }, open(t, v) { strike('open', t, v); }, metal(t, v) { strike('metal', t, v, B.wood); },
    bass(t, v, len, m) { ring('round', t, m, len, v * BASS, B.bass); }, arp(t, v, len, m) { ring(song.patch.arp, t, m, len, v, B.arp); },
    stab(t, v, len, ms, e) {   // strummed ones go string by string around the beat, the first string loudest
      const name = stabOf(style), [gap, turns] = STRUM[name] ?? [.004, 0], all = voiced(name, ms), up = turns && e.s % 4 !== 0, mid = STRUM[name] ? (all.length - 1) / 2 : 0;
      all.forEach((m, k) => { const j = up ? all.length - 1 - k : k; ring(name, t + (j - mid) * gap, m, len, v * .5 * CHORDS[name] * (STRUM[name] ? 1 - .07 * j : 1), B.stab); });
    },
    pad(t, v, len, ms) { const name = padOf(song); ms.forEach((m, k) => BEDS[name] ? bed(name, t, m, len, v * .3, B.pad) : ring(name, t + k * .07, m, len, v * .8 * (1 - .08 * k), tape)); },
    lead(t, v, len, m, { g }) { if (g) ring(song.lead, t - .06, g, .05, v * .6, B.lead); ring(song.lead, t, m, len, v, B.lead); },
    soft(t, v, len, m) { ring(song.lead, t, m, len, v, B.lead); }, lead2(t, v, len, m) { ring('bells', t, m, len, v, B.high); },
    chime(t, v, len, n) { run(n).reverse().forEach((m, k) => ring('bells', t + k * .055, m, 1, v * (1 - k * .09), B.high)); },
    gliss(t, v, len, n) { run(n).forEach((m, k) => ring('bells', t + k * step, m, 1, v * (.4 + .07 * k), B.high)); },
  };
  const late = s => s % 2 === 1 ? 2 * song.swing - 1 : 0;
  let closed = false;
  return {
    play(e, time) {
      if (closed) return;
      for (let i = over.length; i--;) if (over[i][0] < ctx.currentTime) { over[i][1].disconnect(); over.splice(i, 1); }
      PLAY[e.i](time + late(e.s) * step, e.v * (trim[e.i] ?? 1) * (e.i === 'lead' || e.i === 'soft' ? LEAD[song.lead] ?? 1 : 1), e.len * step, e.n, e);
    },
    cut(time, { X, b, prev, next }) {
      const end = (Y, k) => Array.isArray(Y.cut) ? Y.cut[k] : Y.cut, f = c => 200 * 2 ** (c * 6.5), q = tone.frequency;
      const at = k => k === 0 && prev ? (end(prev, 1) + end(X, 0)) / 2 : k === X.bars ? (end(X, 1) + end(next, 0)) / 2 : end(X, 0) + (end(X, 1) - end(X, 0)) * k / X.bars;
      q.setValueAtTime(f(at(b)), time); q.exponentialRampToValueAtTime(f(at(b + 1)), time + 16 * step - .002);
    },
    leave(from, to) { away(from, to, 0, 300); }, stay(at) { away(at, at + .3, 1, 18000); },
    close() { closed = true; for (const n of live) { n.stop(); n.disconnect(); } for (const n of all) n.disconnect(); },
  };
}
