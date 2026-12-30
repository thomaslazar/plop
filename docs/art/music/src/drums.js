// Drum hits, computed before a song starts, with their distortion, room and grit inside. One hit can then never push
// another one, or the bass, down. HITS: the recipes per kind. kitHits(song, ctx): the hits of one song as AudioBuffers.
import { mulberry32 } from './core.js';

/* ---------- recipes ---------- */
// len: seconds; tones: [start Hz, end Hz, pitch tau s, level, hold s, fade tau s, attack s]; noise: [Hz, Q, level, fade tau s, start s, hold s, filter];
// fm: [carrier Hz, modulator Hz, index, level, fade tau s, hold s]; roomPre / roomPost: [s, shape (0 = cut off flat), level, highpass, lowpass] before / after
// the distortion; preEq / eq: [type, Hz, Q, dB] before / after it; curve: the distortion, pg the level into it; crush: [hold every n samples, bits]
const lp = f => ['lowpass', f], hp = f => ['highpass', f], sh = (f, g) => ['highshelf', f, .7, g];
export const HITS = {
  kick: {
    felt: { len: .5, tones: [[150, 58, .022, 1, .02, .04, .002], [420, 260, .012, .22, 0, .014, .001]], noise: [[900, .7, .16, .008]], curve: ['soft', 1.3], eq: [lp(3000)] },
    clean: { len: .4, tones: [[260, 50, .016, 1, .025, .03]], noise: [[4500, 1, .25, .004]], curve: ['soft', 1.6], eq: [lp(8000)] },
    bouncy: { len: .45, tones: [[300, 56, .024, 1, .02, .04]], noise: [[2500, 1, .2, .004]], curve: ['soft', 1.5], eq: [lp(6000)] },
  },
  snare: {
    snap: { len: .4, noise: [[2300, 3, .9, .012], [1500, 2.5, .5, .012, .004], [4200, 1.5, .3, .005]], curve: ['soft', 1.1], pg: .6, eq: [hp(700), lp(9000)], roomPost: [.25, 2, .3, 700, 7000] },
    brush: { len: .35, tones: [[230, 190, .01, .16, 0, .02]], noise: [[4200, .5, .8, .035], [2200, .8, .35, .02]], curve: ['soft', 1.1], pg: .6, eq: [hp(250), lp(9000)], roomPost: [.2, 2, .15, 700, 7000] },
    clap: { len: .5, noise: [[2200, .8, .8, .004, 0], [2200, .8, .8, .004, .01], [2200, .8, .8, .004, .02], [2600, .7, .9, .045, .03]], curve: ['soft', 1.4], eq: [hp(500), lp(10000)], roomPost: [.3, 2, .25, 700, 8000] },
    sweet: { len: .5, tones: [[300, 215, .012, .35, 0, .025]], noise: [[4500, .6, .9, .045], [2300, 1, .5, .02]], curve: ['soft', 1.6], eq: [hp(170), lp(11000)], roomPost: [.3, 2, .2, 700, 8000] },
  },
  hat: {
    shaker: { len: .16, noise: [[7000, .9, .35, .008, 0, .006], [7800, .9, .8, .013, .014, .008]], eq: [hp(4000), lp(12000)] },
    soft: { len: .12, noise: [[9000, .6, .8, .012]], eq: [hp(6000), lp(12500)] },
  },
  open: {
    shaker: { len: .4, noise: [[7500, .8, .8, .05, 0, .02]], eq: [hp(4500), lp(12000)] },
    soft: { len: .4, noise: [[9000, .6, .8, .06]], eq: [hp(6000), lp(12500)] },
  },
  metal: { wood: { len: .2, tones: [[1090, 1040, .004, .8, 0, .012, .0005], [2650, 2600, .003, .35, 0, .006, .0005]], noise: [[2000, 1, .25, .003]], eq: [hp(500), lp(7000)], roomPost: [.2, 2, .12, 700, 6000] } },
};

/* ---------- a song's own hits ---------- */
// the same recipe, a little different in every song
function vary(recipe, isKick, r) {
  const x = a => 1 + (r() * 2 - 1) * a, q = structuredClone(recipe), end = x(.08), top = x(.2), sweep = x(.25), long = x(.2), bright = x(.18);
  for (const t of q.tones ?? []) {
    t[0] *= isKick && t[0] !== t[1] ? top : end;
    t[1] *= end; t[2] *= sweep; t[4] *= long; t[5] *= long;
  }
  for (const n of q.noise ?? []) n[3] *= long;
  for (const n of q.fm ?? []) { n[0] *= end; n[1] *= end; n[4] *= long; }
  if (q.curve) q.curve[1] *= x(.3);
  for (const e of q.eq ?? []) if (e[0] === 'lowpass') e[1] *= bright;
  for (const k of ['roomPre', 'roomPost']) if (q[k]) q[k][2] *= x(.3);
  return q;
}

const KEEP = 60, done = new Map();   // the hits of about ten songs, as promises
function hitOf(song, kind, id, ctx) {
  const rate = ctx.sampleRate, key = [song.style, song.seed, kind, id, rate].join();
  if (!done.has(key)) {
    if (done.size >= KEEP) done.delete(done.keys().next().value);
    const seed = song.seed * 7919 + [...kind + id + song.style].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) >>> 0, isKick = kind === 'kick';
    const hit = build(vary(HITS[kind][id], isKick, mulberry32(seed)), isKick, seed, rate).then(d => { const b = ctx.createBuffer(1, d.length, rate); b.copyToChannel(d, 0); return b; });
    done.set(key, hit);
    hit.catch(() => { if (done.get(key) === hit) done.delete(key); });   // the next song that asks tries again
  }
  return done.get(key);
}
export async function kitHits(song, ctx) {
  const k = song.kit, want = { kick: k.kick, snare: k.snare, hat: k.hat, open: k.hat, ...song.P.metal && { metal: k.metal } };
  const hits = {};
  for (const kind in want) hits[kind] = await hitOf(song, kind, want[kind], ctx);   // in turn: setting all up at once blocks the page for 40 ms
  return hits;
}

/* ---------- computing one hit ---------- */
const CURVE = {
  soft: k => x => Math.tanh(k * x),                                       // odd harmonics, round
  asym: (k, b) => x => Math.tanh(k * (x + b)) - Math.tanh(k * b),         // even and odd: thicker, like a valve; needs the 25 Hz highpass after it
  fold: (k, m) => x => (1 - m) * Math.tanh(2 * k * x) + m * Math.sin(k * x * Math.PI / 2),   // folds back: a metallic growl that changes as the hit fades
};
const table = fn => {
  const c = Float32Array.from({ length: 4097 }, (_, i) => fn(i / 2048 - 1)), top = c.reduce((m, y) => Math.max(m, Math.abs(y)), 0);
  return c.map(y => y / top);
};
const noiseFrom = seed => { let s = seed; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };

async function build(p, isKick, seed, rate) {
  const n = Math.ceil(rate * p.len), c = new OfflineAudioContext(1, n, rate), r = noiseFrom(seed);
  const gain = v => { const g = c.createGain(); g.gain.value = v; return g; };
  const filt = (type, f, Q = .7, g = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; b.gain.value = g; return b; };
  const hiss = c.createBuffer(1, n, rate), h = hiss.getChannelData(0);
  for (let i = 0; i < n; i++) h[i] = r() * 2 - 1;
  const room = ([sec, pow, lv, high, low], from, to) => {
    const m = Math.floor(rate * sec), cv = c.createConvolver(), b = c.createBuffer(1, m, rate), d = b.getChannelData(0);
    for (let i = 0; i < m; i++) d[i] = (r() * 2 - 1) * (1 - i / m) ** pow * Math.min(1, (m - i) / 440);
    cv.buffer = b;
    from.connect(cv).connect(filt('highpass', high)).connect(filt('lowpass', low)).connect(gain(lv)).connect(to);
  };

  const pre = gain(1), mix = gain(1), post = gain(1);
  for (const [f0, f1, tp, lv, hold, ta, att = 0] of p.tones ?? []) {
    const o = c.createOscillator(), g = gain(0);
    o.frequency.setValueAtTime(f0, 0); o.frequency.setTargetAtTime(f1, 0, tp);
    if (att) { g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(lv, att); } else g.gain.setValueAtTime(lv, 0);
    g.gain.setTargetAtTime(0, att + hold, ta);
    o.connect(g).connect(pre); o.start(0);
  }
  for (const [f, Q, lv, ta, at = 0, hold = 0, type = 'bandpass'] of p.noise ?? []) {
    const s = c.createBufferSource(), g = gain(0);
    s.buffer = hiss; s.loop = true;
    g.gain.setValueAtTime(lv, at); g.gain.setTargetAtTime(0, at + hold, ta);
    s.connect(filt(type, f, Q)).connect(g).connect(pre); s.start(0, r() * p.len * .5);
  }
  for (const [fc, fm, ix, lv, ta, hold = 0] of p.fm ?? []) {
    const o = c.createOscillator(), m = c.createOscillator(), g = gain(0);
    o.frequency.value = fc; m.frequency.value = fm;
    m.connect(gain(fm * ix)).connect(o.frequency);
    g.gain.setValueAtTime(lv, 0); g.gain.setTargetAtTime(0, hold, ta);
    o.connect(g).connect(pre); o.start(0); m.start(0);
  }
  pre.connect(mix);
  if (p.roomPre) room(p.roomPre, pre, mix);
  let x = mix;
  for (const e of p.preEq ?? []) x = x.connect(filt(...e));
  if (p.curve) {
    const [name, ...how] = p.curve, w = c.createWaveShaper();
    w.curve = table(CURVE[name](...how)); w.oversample = '4x';
    x = x.connect(gain(p.pg ?? 1)).connect(w);
  }
  for (const e of p.eq ?? []) x = x.connect(filt(...e));
  x = x.connect(filt('highpass', 25)); x.connect(post);
  if (p.roomPost) room(p.roomPost, x, post);
  post.connect(c.destination);
  const d = (await c.startRendering()).getChannelData(0);
  if (p.crush) crush(d, p.crush, rate);
  level(d, isKick, rate);
  return d;
}

function crush(d, [every, bits], rate) {   // recipes count samples at 44.1 kHz
  const k = Math.max(1, Math.round(every * rate / 44100)), q = 2 ** (bits - 1);
  let held = 0;
  for (let i = 0; i < d.length; i++) { if (i % k === 0) held = Math.round(d[i] * q) / q; d[i] = held; }
}

// Fades the end out and makes every hit equally loud, so that instruments.js can set levels per kind. Highs count more;
// for kicks everything above 250 Hz counts four times, because that is all a phone plays of them: a distorted kick
// levelled by its bass alone drowns the rest.
function level(d, isKick, rate) {
  const pole = f => 1 - Math.exp(-2 * Math.PI * f / rate), a250 = pole(250), a1500 = pole(1500), n = d.length;
  let e = 0, low = 0, l1 = 0, l2 = 0;
  for (let i = 0; i < n; i++) {
    d[i] *= Math.min(1, (n - i) / 660);
    if (isKick) {
      l1 += a250 * (d[i] - l1);
      const m = d[i] - l1;
      l2 += a250 * (m - l2);
      e += d[i] ** 2 + 3 * (m - l2) ** 2;
    } else { low += a1500 * (d[i] - low); e += (d[i] + .6 * (d[i] - low)) ** 2; }
  }
  const g = (isKick ? .33 : .3) / Math.sqrt(e / (.1 * rate));
  for (let i = 0; i < n; i++) d[i] *= g;
}
