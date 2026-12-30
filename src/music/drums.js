// Drum hits, computed before a song starts, with their distortion and room inside: one hit can then never push another
// one, or the bass, down. kitHits(song, ctx) gives the hits of a song as AudioBuffers.
import {rest} from './notes.js';
import {mulberry32} from './rng.js';

// len: s. tones: [Hz at the start, Hz at the end, s of the slide, level, hold s, fade s, attack s]. noise: [Hz, Q,
// level, fade s, start s, hold s]. curve: how hard the distortion is driven, pg: the level into it. eq: filters after
// it. room: [s, shape, level, highpass, lowpass] of an echo after all that.
const lp = f => ['lowpass', f], hp = f => ['highpass', f];
const HITS = {
  kick: {
    felt: {
      len: 0.5, tones: [[150, 58, 0.022, 1, 0.02, 0.04, 0.002], [420, 260, 0.012, 0.22, 0, 0.014, 0.001]],
      noise: [[900, 0.7, 0.16, 0.008]], curve: 1.3, eq: [lp(3000)],
    },
    clean: {
      len: 0.4, tones: [[260, 50, 0.016, 1, 0.025, 0.03]], noise: [[4500, 1, 0.25, 0.004]], curve: 1.6, eq: [lp(8000)],
    },
    bouncy: {
      len: 0.45, tones: [[300, 56, 0.024, 1, 0.02, 0.04]], noise: [[2500, 1, 0.2, 0.004]], curve: 1.5, eq: [lp(6000)],
    },
  },
  snare: {
    snap: {
      len: 0.4, noise: [[2300, 3, 0.9, 0.012], [1500, 2.5, 0.5, 0.012, 0.004], [4200, 1.5, 0.3, 0.005]],
      curve: 1.1, pg: 0.6, eq: [hp(700), lp(9000)], room: [0.25, 2, 0.3, 700, 7000],
    },
    brush: {
      len: 0.35, tones: [[230, 190, 0.01, 0.16, 0, 0.02]], noise: [[4200, 0.5, 0.8, 0.035], [2200, 0.8, 0.35, 0.02]],
      curve: 1.1, pg: 0.6, eq: [hp(250), lp(9000)], room: [0.2, 2, 0.15, 700, 7000],
    },
    clap: {
      len: 0.5, noise: [[2200, 0.8, 0.8, 0.004, 0], [2200, 0.8, 0.8, 0.004, 0.01], [2200, 0.8, 0.8, 0.004, 0.02],
        [2600, 0.7, 0.9, 0.045, 0.03]],
      curve: 1.4, eq: [hp(500), lp(10000)], room: [0.3, 2, 0.25, 700, 8000],
    },
    sweet: {
      len: 0.5, tones: [[300, 215, 0.012, 0.35, 0, 0.025]], noise: [[4500, 0.6, 0.9, 0.045], [2300, 1, 0.5, 0.02]],
      curve: 1.6, eq: [hp(170), lp(11000)], room: [0.3, 2, 0.2, 700, 8000],
    },
  },
  hat: {
    shaker: {
      len: 0.16, noise: [[7000, 0.9, 0.35, 0.008, 0, 0.006], [7800, 0.9, 0.8, 0.013, 0.014, 0.008]],
      eq: [hp(4000), lp(12000)],
    },
    soft: {len: 0.12, noise: [[9000, 0.6, 0.8, 0.012]], eq: [hp(6000), lp(12500)]},
  },
  open: {
    shaker: {len: 0.4, noise: [[7500, 0.8, 0.8, 0.05, 0, 0.02]], eq: [hp(4500), lp(12000)]},
    soft: {len: 0.4, noise: [[9000, 0.6, 0.8, 0.06]], eq: [hp(6000), lp(12500)]},
  },
  metal: {
    wood: {
      len: 0.2, tones: [[1090, 1040, 0.004, 0.8, 0, 0.012, 0.0005], [2650, 2600, 0.003, 0.35, 0, 0.006, 0.0005]],
      noise: [[2000, 1, 0.25, 0.003]], eq: [hp(500), lp(7000)], room: [0.2, 2, 0.12, 700, 6000],
    },
  },
};

// The same recipe, a little different in every song.
function vary(recipe, isKick, r) {
  const x = a => 1 + (r() * 2 - 1) * a, q = structuredClone(recipe);
  const end = x(0.08), top = x(0.2), slide = x(0.25), long = x(0.2), bright = x(0.18);
  for (const t of q.tones ?? []) {
    t[0] *= isKick && t[0] !== t[1] ? top : end;
    t[1] *= end;
    t[2] *= slide;
    t[4] *= long;
    t[5] *= long;
  }
  for (const n of q.noise) n[3] *= long;
  if (q.curve) q.curve *= x(0.3);
  for (const e of q.eq) if (e[0] === 'lowpass') e[1] *= bright;
  if (q.room) q.room[2] *= x(0.3);
  return q;
}

export async function kitHits(song, ctx) {
  const {kick, snare, hat, metal} = song.kit, hits = {};
  // In turn and with a rest: setting all up at once would block the page for 40 ms.
  for (const [kind, id] of Object.entries({kick, snare, hat, open: hat, ...song.P.metal && {metal}})) {
    const name = [...kind + id + song.style].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7);
    const seed = song.seed * 7919 + name >>> 0, isKick = kind === 'kick';
    const d = await build(vary(HITS[kind][id], isKick, mulberry32(seed)), isKick, seed, ctx.sampleRate);
    hits[kind] = ctx.createBuffer(1, d.length, ctx.sampleRate);
    hits[kind].copyToChannel(d, 0);
    await rest();
  }
  return hits;
}

// Odd harmonics only, which sounds round.
const soft = k => {
  const c = Float32Array.from({length: 4097}, (_, i) => Math.tanh(k * (i / 2048 - 1)));
  const top = c.reduce((m, y) => Math.max(m, Math.abs(y)), 0);
  return c.map(y => y / top);
};
const noiseFrom = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

async function build(p, isKick, seed, rate) {
  const n = Math.ceil(rate * p.len), c = new OfflineAudioContext(1, n, rate), r = noiseFrom(seed);
  const gain = v => {
    const g = c.createGain();
    g.gain.value = v;
    return g;
  };
  const filter = (type, f, Q = 0.7) => {
    const b = c.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = Q;
    return b;
  };
  const hiss = c.createBuffer(1, n, rate), h = hiss.getChannelData(0), pre = gain(1), post = gain(1);
  for (let i = 0; i < n; i++) h[i] = r() * 2 - 1;
  await rest();

  for (const [f0, f1, slide, v, hold, fade, attack = 0] of p.tones ?? []) {
    const o = c.createOscillator(), g = gain(0);
    o.frequency.setValueAtTime(f0, 0);
    o.frequency.setTargetAtTime(f1, 0, slide);
    g.gain.setValueAtTime(attack ? 0 : v, 0);
    if (attack) g.gain.linearRampToValueAtTime(v, attack);
    g.gain.setTargetAtTime(0, attack + hold, fade);
    o.connect(g).connect(pre);
    o.start(0);
  }
  for (const [f, Q, v, fade, at = 0, hold = 0] of p.noise) {
    const s = c.createBufferSource(), g = gain(0);
    s.buffer = hiss;
    s.loop = true;
    g.gain.setValueAtTime(v, at);
    g.gain.setTargetAtTime(0, at + hold, fade);
    s.connect(filter('bandpass', f, Q)).connect(g).connect(pre);
    s.start(0, r() * p.len * 0.5);
  }

  let x = pre;
  if (p.curve) {
    const w = c.createWaveShaper();
    w.curve = soft(p.curve);
    w.oversample = '4x';
    x = x.connect(gain(p.pg ?? 1)).connect(w);
  }
  for (const e of p.eq) x = x.connect(filter(...e));
  x = x.connect(filter('highpass', 25));
  x.connect(post);
  if (p.room) {
    const [sec, shape, v, high, low] = p.room, m = Math.floor(rate * sec), echo = c.createConvolver();
    const b = c.createBuffer(1, m, rate), d = b.getChannelData(0);
    for (let i = 0; i < m; i++) d[i] = (r() * 2 - 1) * (1 - i / m) ** shape * Math.min(1, (m - i) / 440);
    echo.buffer = b;
    x.connect(echo).connect(filter('highpass', high)).connect(filter('lowpass', low)).connect(gain(v)).connect(post);
  }
  post.connect(c.destination);
  const d = (await c.startRendering()).getChannelData(0);
  level(d, isKick, rate);
  return d;
}

// Fades the end out and makes every hit equally loud, so that instruments.js can set levels per kind. Highs count more;
// for kicks everything above 250 Hz counts four times, because that is all a phone plays of them.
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
    } else {
      low += a1500 * (d[i] - low);
      e += (d[i] + 0.6 * (d[i] - low)) ** 2;
    }
  }
  const g = (isKick ? 0.33 : 0.3) / Math.sqrt(e / (0.1 * rate));
  for (let i = 0; i < n; i++) d[i] *= g;
}
