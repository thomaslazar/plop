// The band of a song. prepare(ctx, song) computes what it needs, in short steps; instruments(ctx, song, prepared, out)
// builds a node graph of its own and plays its events. Songs share nothing, so at a change nothing can jump.
import {mulberry32} from './rng.js';
import {keyIn} from './compose.js';
import {kitHits} from './drums.js';
import {render, rest, run, voiced} from './notes.js';
import {DAMP} from './toys.js';

const hz = m => 440 * 2 ** ((m - 69) / 12);

// Held synth chords for the background. osc: [wave, cents, level, pan]. lp: [Hz at the start, peak, held, rise s, fall
// s]. amp: [rise s, fall s, held, release s].
const BEDS = {
  warm: {
    osc: [['triangle', -7, 0.51, -0.7], ['triangle', 7, 0.51, 0.7], ['sine', 0, 0.42, 0]],
    lp: [500, 1500, 1200, 0.5, 0.8], amp: [0.25, 0.5, 0.9, 0.6],
  },
  glass: {
    osc: [['triangle', -6, 0.5, -0.6], ['triangle', 6, 0.5, 0.6], ['sine', 1200, 0.12, 0]],
    lp: [2500, 4000, 3000, 0.3, 0.9], amp: [0.2, 0.6, 0.85, 0.7],
  },
};

// Levels: of a style, its parts, the chord toys, the bass, and a melody toy that is too quiet otherwise.
const TOP = {toybox: 0.54, candy: 0.54, tea: 0.58};
const TRIM = {
  toybox: {
    kick: 1.15, snare: 0.84, hat: 0.38, open: 0.5, metal: 0.26, bass: 0.88, arp: 0.56, stab: 0.7, pad: 0.5,
    lead: 1.1, soft: 1.1, lead2: 0.5, chime: 0.33, gliss: 0.41,
  },
  candy: {
    kick: 1.2, snare: 0.62, hat: 0.38, open: 0.5, metal: 0.26, bass: 0.8, arp: 0.5, stab: 0.52, pad: 0.4,
    lead: 1.05, soft: 1.05, lead2: 0.42, chime: 0.33, gliss: 0.41,
  },
  tea: {
    kick: 1.15, snare: 0.7, hat: 0.32, open: 0.45, metal: 0.26, bass: 0.95, arp: 0.56, stab: 0.6, pad: 0.45,
    lead: 1.1, soft: 1.1, lead2: 0.4, chime: 0.28, gliss: 0.35,
  },
};
const CHORDS = {tines: 1, shine: 1.13, uke: 1.18}, BASS = 1.25, LEAD = {toypiano: 1.15};
const DUCK = {toybox: 0.9, candy: 0.35, tea: 0.75};  // how far a kick pushes the chords down
const STRUM = 0.011;                                 // s from string to string

// Schedules ramps that may change their goal at any time: (from, to, goal). Firefox has no cancelAndHoldAtTime.
export function redirectable(param, value, ramp, between) {
  let points = [[0, value]];
  param.setValueAtTime(value, 0);
  const at = t => {
    const k = points.findIndex(p => p[0] > t);
    if (k < 0) return points.at(-1)[1];
    const [[t0, a], [t1, b]] = [points[k - 1], points[k]];
    return between(a, b, (t - t0) / (t1 - t0));
  };
  return (from, to, goal) => {
    const v = at(from);
    param[ramp](v, from);
    param.cancelScheduledValues(from + 1e-4);
    param[ramp](goal, to);
    points = [...points.filter(p => p[0] < from), [from, v], [to, goal]];
  };
}

const STEP = 4;    // ms of work before the page may draw a frame
const BLOCK = 20000;  // samples of the room computed in one go
const PIECES = 3;  // of the room: more would block less, but cost more while playing

export async function prepare(ctx, song) {
  const rate = ctx.sampleRate, hits = await kitHits(song, ctx), samples = await render(song, rate), notes = new Map();
  let t = performance.now();
  for (const [key, d] of samples) {
    const b = ctx.createBuffer(1, d.length, rate);
    b.copyToChannel(d, 0);
    notes.set(key, b);
    if (performance.now() - t > STEP) { await rest(); t = performance.now(); }
  }
  // The room: two seconds of fading noise.
  const r = mulberry32(song.seed + 99), n = Math.floor(rate * 1.9), room = [];
  let power = 0;
  for (let c = 0; c < 2; c++) {
    const d = new Float32Array(n);
    let y = 0;
    for (let i = 0; i < n; i++) {
      if (i % BLOCK === 0) await rest();
      const x = 1 - i / n;
      y += 0.5 * (r() * 2 - 1 - y);
      d[i] = y * x * x * x;
      power += d[i] ** 2;
    }
    room.push(d);
  }
  // A convolver blocks the page while it takes in its buffer, so the room comes in pieces that follow each other. They
  // get the level at which browsers play a whole one (`normalize`).
  const scale = 10 ** (-58 / 20) * 44100 / rate / Math.sqrt(power / (2 * n)), size = Math.ceil(n / PIECES), verb = [];
  for (let from = 0; from < n; from += size) {
    const b = ctx.createBuffer(2, Math.min(size, n - from), rate), node = ctx.createConvolver();
    for (let c = 0; c < 2; c++) {
      await rest();
      b.copyToChannel(room[c].subarray(from, from + size).map(x => x * scale), c);
    }
    await rest();
    node.normalize = false;
    node.buffer = b;
    verb.push({node, after: from / rate});
  }
  return {hits, notes, verb, r};
}

// The same for a new context with the same sample rate: only the convolvers belong to the old one.
export async function renew(ctx, {verb, ...others}) {
  const fresh = [];
  for (const {node: {buffer}, after} of verb) {
    await rest();
    const node = ctx.createConvolver();
    node.normalize = false;
    node.buffer = buffer;
    fresh.push({node, after});
  }
  return {...others, verb: fresh};
}

export function instruments(ctx, song, {hits, notes, verb, r}, out) {
  const {style, knob} = song, step = 15 / song.bpm, trim = TRIM[style];
  const all = [], live = new Set(), over = [];  // the lasting nodes; what sounds; [when it is silent, node] to unplug

  const gain = v => {
    const n = ctx.createGain();
    n.gain.value = v;
    return n;
  };
  const filter = (type, f, Q = 0.7) => {
    const n = ctx.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = Q;
    return n;
  };
  const pan = p => {
    const n = ctx.createStereoPanner();
    n.pan.value = p;
    return n;
  };
  const delay = sec => {
    const n = ctx.createDelay(2);
    n.delayTime.value = sec;
    return n;
  };
  // Always two channels: when a mix flips between mono and stereo, Firefox drops a few ms of everything.
  const share = n => {
    n.channelCount = 2;
    n.channelCountMode = 'explicit';
    all.push(n);
    return n;
  };
  const chain = (...n) => n.reduce((a, b) => a.connect(b));

  // The way out. `far` is what leaves and stays: the song gets quieter and duller as if it walked off.
  const top = share(gain(TOP[style])), farTone = share(filter('lowpass', 18000)), far = share(gain(1));
  const limiter = share(ctx.createDynamicsCompressor());
  limiter.threshold.value = -1;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.05;
  limiter.knee.value = 4;
  chain(top, farTone, limiter, far, out);
  const farLevel = redirectable(far.gain, 1, 'linearRampToValueAtTime', (a, b, x) => a + (b - a) * x);
  const farCut = redirectable(farTone.frequency, 18000, 'exponentialRampToValueAtTime', (a, b, x) => a * (b / a) ** x);
  const away = (from, to, level, cut) => {
    from = Math.max(from, ctx.currentTime);
    to = Math.max(to, from + 0.01);
    farLevel(from, to, level);
    farCut(from, to, cut);
  };

  // tone: the filter of the sections. duck: what a kick pushes down. room: its echoes. echo: left and right in turn.
  const tone = share(filter('lowpass', 18000, 0.6)), duck = share(gain(1)), echo = share(gain(1));
  tone.connect(top);
  duck.connect(tone);
  const room = share(gain(1)), wall = share(filter('highpass', 250));
  for (const {node, after} of verb) chain(room, share(delay(after)), share(node), wall);
  chain(wall, share(gain(0.55 * knob.verb)), top);
  const left = share(delay(knob.echo * step)), right = share(delay(knob.echo * step));
  chain(echo, share(filter('highpass', 400)), left, right, share(filter('lowpass', 3800)), share(gain(0.35)), left);
  for (const [d, x] of [[left, -0.6], [right, 0.6]]) chain(d, share(pan(x)), share(gain(0.3)), tone);

  const bus = (to, x, wet, back = 0) => {  // wet: into the room, back: into the echo
    const n = share(gain(1));
    chain(n, share(pan(x)), to);
    chain(n, share(gain(wet)), room);
    if (back) chain(n, share(gain(back)), echo);
    return n;
  };
  const drums = bus(top, 0, 0.06), wood = bus(top, 0.35, 0.25), bass = bus(tone, 0, 0.03);
  const arp = bus(tone, -0.3, 0.3, 0.35), stab = bus(style === 'candy' ? duck : tone, 0.22, 0.2);
  const pad = bus(duck, 0, 0.4), lead = bus(top, 0.04, 0.38, 0.35), high = bus(top, -0.15, 0.5, 0.4);

  let tape = null;
  if (!BEDS[song.patch.bed]) {
    // As from an old tape: dull on top, a slow tremolo, and the pitch wavers by a few cents.
    const reel = share(delay(0.012)), tremolo = share(gain(0.9));
    const waver = (f, depth, to) => {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      live.add(o);
      all.push(o);
      chain(o, gain(depth), to);
      o.start();
    };
    tape = share(filter('lowpass', 1500, 0.5));
    chain(tape, reel, tremolo, pad);
    waver(0.55, 0.0009, reel.delayTime);
    waver(2.3, 0.1, tremolo.gain);
  }

  const keep = n => {
    live.add(n);
    n.onended = () => { live.delete(n); n.disconnect(); };
    return n;
  };
  const unplug = (end, n) => over.push([end + 0.1, n]);  // or finished notes would go on costing

  const ring = (toy, t, m, len, v, to) => {
    const buffer = notes.get(`${toy}:${m}`);
    if (!buffer) return;  // or a source that never starts would break `close`
    const s = keep(ctx.createBufferSource()), g = gain(v), damp = DAMP[toy];
    s.buffer = buffer;
    const end = damp ? Math.min(s.buffer.duration, len + damp * 2) : s.buffer.duration;
    if (damp) g.gain.setTargetAtTime(0, t + len, damp / 4);
    chain(s, g, to);
    s.start(t);
    s.stop(t + end);
    unplug(t + end, g);
  };
  const hold = (bed, t, m, len, v, to) => {
    const {osc, lp: [f0, f1, f2, up, down], amp: [rise, fall, held, release]} = BEDS[bed];
    const f = hz(m), g = gain(0), n = filter('lowpass', f0), end = t + len + release * 2.2;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + rise);
    g.gain.setTargetAtTime(v * held, t + rise, fall / 3);
    g.gain.setTargetAtTime(0, t + Math.max(len, rise + 0.01), release / 4);
    n.frequency.setValueAtTime(f0, t);
    n.frequency.linearRampToValueAtTime(f1, t + up);
    n.frequency.setTargetAtTime(Math.max(f2, f * 2), t + up, down / 3);  // never below the second harmonic
    chain(n, g, to);
    for (const [type, cents, level, x] of osc) {
      const o = keep(ctx.createOscillator());
      o.type = type;
      o.frequency.value = f;
      o.detune.value = cents;
      o.start(t);
      o.stop(end);
      chain(o, gain(level), ...x ? [pan(x)] : [], n);
    }
    unplug(end, g);
  };
  const strike = (kind, t, v, to = drums) => {
    const s = keep(ctx.createBufferSource()), g = gain(v);
    s.buffer = hits[kind];
    s.playbackRate.value = kind === 'kick' ? 1 : 0.97 + 0.06 * r();
    chain(s, g, to);
    s.start(t);
    unplug(t + s.buffer.duration * 1.1, g);
  };
  // Eight bells upwards, louder and louder, `gap` seconds apart.
  const climb = (t, v, key, gap) =>
    run(key).forEach((m, k) => ring('bells', t + k * gap, m, 1, v * (0.4 + 0.07 * k), high));

  // By instrument: (time, level, seconds, note or notes, event).
  const PLAY = {
    kick(t, v) {
      strike('kick', t, v);
      if (v <= 0.9) return;
      const p = duck.gain;
      p.cancelScheduledValues(t);
      p.setValueAtTime(1, t);
      p.linearRampToValueAtTime(DUCK[style], t + 0.012);
      p.linearRampToValueAtTime(1, t + 0.24);
    },
    snare(t, v) { strike('snare', t, v); },
    hat(t, v) { strike('hat', t, v); },
    open(t, v) { strike('open', t, v); },
    metal(t, v) { strike('metal', t, v, wood); },
    bass(t, v, len, m) { ring('round', t, m, len, v * BASS, bass); },
    arp(t, v, len, m) { ring(song.patch.arp, t, m, len, v, arp); },
    stab(t, v, len, chord, {s}) {
      const toy = song.chords, strings = voiced(song, chord), last = strings.length - 1, level = v * 0.5 * CHORDS[toy];
      strings.forEach((m, k) => {
        if (toy !== 'uke') return ring(toy, t + k * 0.004, m, len, level, stab);
        // Strummed around the beat, between the beats upwards, the first string loudest.
        const j = s % 4 ? last - k : k;
        ring(toy, t + (j - last / 2) * STRUM, m, len, level * (1 - 0.07 * j), stab);
      });
    },
    pad(t, v, len, chord) {
      const {bed} = song.patch;
      chord.forEach((m, k) => BEDS[bed] ? hold(bed, t, m, len, v * 0.3, pad)
        : ring(bed, t + k * 0.07, m, len, v * 0.8 * (1 - 0.08 * k), tape));  // a rolled chord that fades
    },
    lead(t, v, len, m, {g}) {
      if (g) ring(song.lead, t - 0.06, g, 0.05, v * 0.6, lead);
      ring(song.lead, t, m, len, v, lead);
    },
    soft(t, v, len, m) { ring(song.lead, t, m, len, v, lead); },
    lead2(t, v, len, m) { ring('bells', t, m, len, v, high); },
    chime(t, v, len, key) {
      run(key).reverse().forEach((m, k) => ring('bells', t + k * 0.055, m, 1, v * (1 - k * 0.09), high));
    },
    gliss(t, v, len, key) { climb(t, v, key, step); },
  };

  const late = s => s % 2 ? 2 * song.swing - 1 : 0;
  let closed = false, key = song.root;
  return {
    // Plays an event of the composer, whose step starts at `time`.
    play(e, time) {
      if (closed) return;
      for (let i = over.length; i--;) {
        if (over[i][0] < ctx.currentTime) over.splice(i, 1)[0][1].disconnect();
      }
      const sings = e.i === 'lead' || e.i === 'soft', v = e.v * (trim[e.i] ?? 1) * (sings ? LEAD[song.lead] ?? 1 : 1);
      PLAY[e.i](time + late(e.s) * step, v, e.len * step, e.n, e);
    },
    // At the start of every bar, with sectionAt: moves the filter through it.
    cut(time, {X, b, prev, next}) {
      const end = (Y, k) => Array.isArray(Y.cut) ? Y.cut[k] : Y.cut, f = c => 200 * 2 ** (c * 6.5), q = tone.frequency;
      const at = k => k === 0 && prev ? (end(prev, 1) + end(X, 0)) / 2
        : k === X.bars ? (end(X, 1) + end(next, 0)) / 2
        : end(X, 0) + (end(X, 1) - end(X, 0)) * k / X.bars;
      q.setValueAtTime(f(at(b)), time);
      q.exponentialRampToValueAtTime(f(at(b + 1)), time + 16 * step - 0.002);
      key = keyIn(song, X);
    },
    leave(from, to) { away(from, to, 0, 300); },
    stay(at) { away(at, at + 0.3, 1, 18000); },
    // A little run of bells on top, in the key that sounds now.
    bells(time) { if (!closed) climb(time, trim.chime, key, 0.06); },
    close() {
      closed = true;
      for (const n of live) { n.stop(); n.disconnect(); }
      for (const n of all) n.disconnect();
    },
  };
}
