// The composer, taken from Override, with sweet styles: compose(style, n) is song n of a style, events(song, bar) its
// notes. Pure. A song is a function of its style and number, so any change to a list below, or to the order of the
// random draws, changes songs that were picked by ear. See docs/music.md.
import {mulberry32} from './rng.js';
import {melody} from './melody.js';

export const STEPS = 16;       // per bar
export const SONGS = 1000;     // of a style, then it starts over
export const PLAY_FOR = 300;   // seconds a song plays before it may change
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const mod = (a, n) => ((a % n) + n) % n;
const pick = (r, a) => a[Math.floor(r() * a.length)];
const between = (r, a, b) => a + (b - a) * r();
// X loud, x medium, o quiet, . nothing
const pattern = s => [...s.replace(/ /g, '')].map(c => c === 'X' ? 1 : c === 'x' ? 0.7 : c === 'o' ? 0.35 : 0);

// few, many: notes of the melody per half bar. fig, every: notes in a figure of the little runs, and steps per note.
// legato: bass notes held until the next one. A style without `metal` has none.
const STYLE = {
  toybox: {  // a toy band that hops along
    bpm: [112, 124], swing: [0.58, 0.62], roots: [36, 43], few: 2, many: 3, fig: [3, 4, 5, 6], every: 2, forms: 'hop',
    shapes: ['riff', 'call', 'anthem', 'stairs', 'run', 'pedal'],
    progs: [[0, 5, 3, 4], [3, 4, 2, 5], [0, 4, 5, 3], [0, 0, 3, 3], [0, 2, 3, 4], [0, 5, 1, 4], [3, 4, 0, 5]],
    kick: ['X... .... X... ....', 'X... .... X.x. ....', 'X... ..x. X... ....'],
    snare: ['.... X... .... X...', '.... X... .... X..o'],
    hat: ['x.xo x.xo x.xo x.xo', '..x. ..x. ..x. ..xo', 'xoxo xoxo xoxo xoxo'],
    metal: ['..x. ...x ..x. ....', '.... ..x. .... ..xx', '...x ..x. .... ....'],
    stab: ['.... X.x. .... X.x.', '..X. ..X. ..X. ..X.', '..X. ..Xo ..X. ..Xo'],
    bass: ['X... .... X... ....', 'X... ..x. X... ..x.', 'X... x... X... x...'],
    beds: ['glass', 'warm'], arps: ['marimba', 'kalimba', 'musicbox'],
  },
  candy: {  // fast, shiny, far too much sugar
    bpm: [146, 160], swing: [0.5, 0.5], roots: [36, 43], few: 2, many: 4, fig: [4, 6, 8], every: 1, forms: 'pop',
    shapes: ['anthem', 'riff', 'run', 'call', 'stairs'],
    progs: [[3, 4, 2, 5], [3, 4, 5, 0], [0, 4, 5, 3], [3, 0, 4, 5], [5, 3, 4, 0], [3, 2, 1, 0]],
    kick: ['X... X... X... X...', 'X... X... X... X.x.', 'X... ..X. X... ..x.'],
    snare: ['.... X... .... X...', '.... X... .... X.oo'],
    hat: ['..x. ..x. ..x. ..x.', 'ooxo ooxo ooxo ooxo', 'x.xx x.xx x.xx x.xx'],
    stab: ['X..X ..X. ..X. X...', 'X..X ..X. X..X ..X.', '..X. ..X. ..X. ..X.'],
    bass: ['..X. ..X. ..X. ..X.', 'X.xX .xX. X.xX .xX.', 'x.Xx x.Xx x.Xx x.Xx'],
    beds: ['warm', 'glass'], arps: ['bubble', 'musicbox', 'marimba'],
  },
  tea: {  // slow and cuddly, for long rounds
    bpm: [86, 98], swing: [0.58, 0.64], roots: [36, 43], few: 1, many: 3, fig: [3, 5, 6], every: 2, forms: 'hop',
    legato: true,
    shapes: ['call', 'anthem', 'long', 'riff', 'run'],
    progs: [[3, 2, 1, 0], [3, 4, 2, 5], [0, 5, 1, 4], [0, 0, 3, 3], [3, 2, 5, 0], [0, 2, 3, 4]],
    kick: ['X... ..x. ..X. ....', 'X... .... ..X. ....', 'X..x .... ..X. ....'],
    snare: ['.... X... .... X...', '.... X... .... X..o'],
    hat: ['x.xo x.xo x.xo x.xo', '..x. ..x. ..x. ..xo', 'x.x. x.xo x.x. x.xo'],
    stab: ['X... ...x ..X. ....', '.... ..X. .... ..X.', 'X... .... ..x. ....'],
    bass: ['X... ..x. X... ..x.', 'X... .... X... ....', 'X..x .... X..x ....'],
    beds: ['felt'], arps: ['kalimba', 'marimba', 'musicbox'],
  },
};
export const STYLES = Object.keys(STYLE);

// Sections: name, bars, layers, filter (0 closed to 1, or from and to). `lead!` adds bells an octave away, `up` lifts
// the whole section by two semitones.
const FORMS = {
  hop: [
    [['intro', 4, 'arp hat', [0.7, 0.85]],
      ['verse', 8, 'kick snare hat bass stab soft', 0.85],
      ['chorus', 8, 'kick snare hat metal bass stab arp lead', 1],
      ['break', 8, 'pad arp soft', [0.8, 0.85]],
      ['bridge', 4, 'kick hat bass stab arp', [0.85, 1]],
      ['chorus 2', 8, 'kick snare hat open metal bass stab arp pad lead! up', 1]],
    [['intro', 4, 'stab hat bass', [0.7, 0.85]],
      ['chorus', 8, 'kick snare hat bass stab lead', 0.95],
      ['verse', 8, 'kick snare hat metal bass stab arp', 0.85],
      ['break', 8, 'hat pad arp soft', [0.8, 0.9]],
      ['chorus 2', 8, 'kick snare hat open metal bass stab arp pad lead! up', 1]],
    [['intro', 4, 'arp pad', [0.7, 0.85]],
      ['verse', 8, 'kick snare hat bass stab arp', 0.85],
      ['chorus', 8, 'kick snare hat metal bass stab pad lead', 1],
      ['bridge', 8, 'hat bass stab soft', [0.8, 0.9]],
      ['chorus 2', 8, 'kick snare hat open metal bass stab arp pad lead! up', 1]],
  ],
  pop: [
    [['intro', 4, 'arp hat', [0.6, 0.85]],
      ['verse', 8, 'kick snare hat bass arp soft', 0.8],
      ['lift', 4, 'kick hat roll pad arp', [0.75, 1]],
      ['chorus', 8, 'kick snare hat open bass stab arp lead', 1],
      ['break', 8, 'pad arp soft', [0.75, 0.85]],
      ['lift 2', 4, 'kick hat roll pad arp', [0.75, 1]],
      ['chorus 2', 8, 'kick snare hat open bass stab pad arp lead! up', 1]],
    [['intro', 4, 'kick hat pad', [0.6, 0.85]],
      ['chorus', 8, 'kick snare hat open bass stab lead', 0.95],
      ['verse', 8, 'kick snare hat bass arp', 0.8],
      ['break', 8, 'hat pad arp soft', [0.75, 0.85]],
      ['lift', 4, 'kick hat roll pad arp', [0.75, 1]],
      ['chorus 2', 8, 'kick snare hat open bass stab pad arp lead! up', 1]],
  ],
};

// What leads into the next section, in the last bar: [instrument, step, note, level]. The other drums rest from there.
const FILLS = {
  toybox: [[12, 1], [13, 0.7], [14, 1]].map(([s, v]) => ['metal', s, 0, v]),
  candy: [0, 1, 2, 3].map(k => ['snare', 12 + k, 0, 0.5 + 0.13 * k]),
  tea: [],
};
const LEADS = {
  toybox: ['musicbox', 'toypiano', 'bells'],
  candy: ['bells', 'musicbox', 'toypiano'],
  tea: ['kalimba', 'tines', 'musicbox'],
};
const CHORDS = ['tines', 'shine', 'uke'];
const KITS = {
  toybox: {kick: ['felt'], snare: ['snap', 'brush'], hat: ['shaker'], metal: ['wood']},
  candy: {kick: ['clean', 'bouncy'], snare: ['clap', 'sweet'], hat: ['shaker', 'soft'], metal: ['wood']},
  tea: {kick: ['felt'], snare: ['brush', 'snap'], hat: ['shaker'], metal: ['wood']},
};
const REGISTER = {toybox: 79, candy: 79, tea: 76};  // where the middle of a tune lies
const TOPMOST = 91;                                 // what is higher goes down an octave

// Like cards: every entry comes up once before any repeats, and two songs in a row never share one of three or more.
function deal(style, n, key, list) {
  const size = list.length;
  const order = round => {
    const r = mulberry32(round * 613 + key.length * 97 + key.charCodeAt(0) * 31 + STYLES.indexOf(style) * 7 + 5);
    const a = list.map((_, i) => i);
    for (let i = 0; i < 5; i++) r();
    for (let i = size - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  let last = null, o;
  for (let round = 0; round <= Math.floor((n - 1) / size); round++) {
    o = order(round);
    if (size > 2 && o[0] === last) [o[0], o[1]] = [o[1], o[0]];
    last = o[size - 1];
  }
  return list[o[(n - 1) % size]];
}

// The black keys that make it sweet: III before vi is a major chord, and a second IV before I turns minor.
const bend = prog => prog.map((c, i) => {
  const next = prog[(i + 1) % 4], before = prog[(i + 3) % 4];
  return c === 2 && next === 5 ? {4: 1} : c === 3 && before === 3 && next === 0 ? {5: -1} : {};
});

// Five notes instead of seven: the fourth and the seventh move down by one, unless the chord has them.
const sweeten = (tune, prog) => tune.map((bar, b) => bar.map(x => {
  const inChord = [0, 2, 4].includes(mod(x.d - prog[b % 4], 7));
  return [3, 6].includes(mod(x.d, 7)) && !inChord ? {...x, d: x.d - 1} : x;
}));

function drums(S, D) {
  const P = {};
  for (const k of ['kick', 'snare', 'hat', 'stab', 'metal']) if (S[k]) P[k] = pattern(D(k, S[k]));
  const hat = D('hat', S.hat);
  P.hat2 = pattern(D('hat2', S.hat.filter(x => x !== hat)));  // under the melody
  P.open = pattern('.... .... .... ..X.');
  return P;
}

// Two bars, the second with another ending. Candy jumps octaves, the others step to the fifth below and back.
function bassLine(S, D, style, r) {
  const step = i => style === 'candy' ? (i % 4 === 3 ? 7 : 0) : i >= 8 && i < 12 ? -3 : 0;
  const one = pattern(D('bass', S.bass)).map((v, i) => v ? {d: step(i), v} : null);
  const turn = pick(r, [2, 4]);
  return [one, one.map((x, i) => x && i >= 12 ? {...x, d: turn} : x)];
}

// The little runs: small steps that end near the start, as a plunge back would sound like a dropped note.
function figure(S, r) {
  const n = pick(r, S.fig), fig = [0];
  for (let i = 1; i < n; i++) {
    const was = fig[i - 1];
    fig.push(pick(r, [0, 2, 4, 7, 9].filter(d =>
      d !== was && Math.abs(d - was) <= 5 && d <= 5 * (n - i) && (i < n - 1 || d))));
  }
  return fig;
}

const section = ([name, bars, layers, cut]) => ({
  name, bars, cut,
  on: Object.fromEntries(layers.split(' ').map(x => [x.replace('!', ''), x.endsWith('!') ? 2 : 1])),
});

// Song n of a style, from 1.
export function compose(style, n) {
  const S = STYLE[style], at = STYLES.indexOf(style), D = (key, list) => deal(style, n, key, list);
  const r = mulberry32(n * 7919 + at * 104729 + 17), tune = mulberry32(n * 5003 + at * 331 + 3);
  for (let i = 0; i < 5; i++) { r(); tune(); }
  // The order of all that takes r is part of the songs.
  const bpm = Math.round(between(r, ...S.bpm)), root = Math.round(between(r, ...S.roots));
  const swing = between(r, ...S.swing);
  const bass = bassLine(S, D, style, r), fig = figure(S, r), bed = pick(r, S.beds);
  const knob = {verb: between(r, 0.85, 1.15), echo: pick(r, [3, 3, 4])};

  const prog = D('progs', S.progs), sections = D('forms', FORMS[S.forms]).map(section);
  const shape = D('shapes', S.shapes), other = D('air', ['long', 'call', 'riff', 'anthem'].filter(x => x !== shape));
  const lead = D('voices', LEADS[style]), dealt = D('arps', S.arps);
  const arp = dealt === lead ? S.arps[(S.arps.indexOf(dealt) + 1) % S.arps.length] : dealt;  // never the same toy twice
  const hook = sweeten(melody(tune, prog, shape, S), prog);
  const air = sweeten(melody(tune, prog, other, {few: 1, many: 2}), prog);  // the second tune, for breaks
  return {
    style, seed: n, bpm, swing, root, prog, bend: bend(prog), P: drums(S, D), bass, legato: S.legato,
    arp: {fig, every: S.every}, hook, air, shape, sections, bars: sections.reduce((sum, x) => sum + x.bars, 0),
    lead, chords: D('chords', CHORDS), patch: {bed, arp}, knob,
    kit: Object.fromEntries(Object.entries(KITS[style]).map(([k, list]) => [k, D(`kit-${k}`, list)])),
  };
}

// Where a bar lies: section X, bar b of it, its index i, and its neighbours. Past its end a song goes on after the
// intro.
export function sectionAt(song, bar) {
  const S = song.sections, intro = S[0].bars, again = bar >= song.bars;
  if (again) bar = intro + (bar - intro) % (song.bars - intro);
  let i = 0;
  while (bar >= S[i].bars) bar -= S[i++].bars;
  return {X: S[i], b: bar, i, next: S[i + 1] ?? S[1], prev: i > 1 || !again ? S[i - 1] : S.at(-1)};
}

// The bar at which the next song takes over, asked in `bar`: the first start of a section after PLAY_FOR that leaves
// the playing song two bars to walk off.
export function changeAt(song, bar) {
  let at = Math.max(bar + 2, Math.ceil(PLAY_FOR * song.bpm / 15 / STEPS));
  while (sectionAt(song, at).b) at++;
  return at;
}

// The midi note of the key in a section.
export const keyIn = (song, X) => song.root + (X.on.up ? 2 : 0);

const into = (m, low) => {  // the same note in the octave from `low`
  while (m < low) m += 12;
  while (m >= low + 12) m -= 12;
  return m;
};
const hold = (p, s) => {  // steps until the next note
  let k = s + 1;
  while (k < STEPS && !p[k]) k++;
  return k - s;
};

// The notes of a bar: {i: instrument, s: step, len: steps, n: midi note or notes, v: level, g: a grace note just
// before}. Grace notes are thrown with dice that differ from bar to bar; with `every`, all that could ever come are in.
export function events(song, bar, every = false) {
  const {X, b, next, prev} = sectionAt(song, bar), on = X.on, P = song.P, c = song.prog[b % 4], last = b === X.bars - 1;
  const key = keyIn(song, X), dice = mulberry32(song.seed * 100003 + bar), out = [];
  const note = d => {
    const k = mod(d, 7);
    return key + 12 * Math.floor(d / 7) + MAJOR[k] + (song.bend[b % 4][k] ?? 0);
  };
  const add = (i, s, len, n, v = 1, more) => out.push({i, s, len, n, v, ...more});
  // Some layers start two bars before their section and end two bars after it, or it would sound like another song.
  const layer = x => on[x] ? 1
    : next.on[x] && b >= X.bars - 2 ? [0.35, 0.65][b - X.bars + 2]
    : prev?.on[x] && b < 2 ? [0.6, 0.3][b] : 0;
  const hatLevel = layer('hat'), arpLevel = layer('arp') * (on.lead ? 0.7 : 1);
  const padLevel = layer('pad') * (on.lead ? 0.8 : 1);
  const fill = last && next.on.kick && !on.roll ? FILLS[song.style] : [], from = fill[0]?.[1] ?? STEPS;
  const hats = on.lead ? P.hat2 : P.hat, chord = c === 4 ? [0, 2, 4] : [0, 2, 4, 6], low = into(note(c), 39);

  for (let s = 0; s < STEPS; s++) {
    const rest = s >= from, hand = 0.85 + 0.15 * dice();  // nobody hits twice alike
    if (on.kick && P.kick[s] && !rest) add('kick', s, 1, 0, P.kick[s]);
    if (on.snare && P.snare[s] && !rest) add('snare', s, 1, 0, P.snare[s] * hand);
    if (hatLevel && hats[s]) add('hat', s, 1, 0, hats[s] * hatLevel * hand);
    if (on.open && P.open[s] && !rest) add('open', s, 1, 0, 0.7);
    if (on.metal && P.metal?.[s] && !rest) add('metal', s, 1, 0, P.metal[s] * 0.8);
    for (const [i, at, n, v] of fill) if (at === s) add(i, s, 1, n, v);
    if (on.roll && s % (b < X.bars / 2 ? 4 : b < X.bars - 1 ? 2 : 1) === 0) {  // faster and louder up to the chorus
      add('snare', s, 1, 0, 0.2 + 0.5 * (b * 16 + s) / (X.bars * 16));
    }
    const line = song.bass[b % 2], bass = on.bass && line[s];
    if (bass) {
      const len = song.legato ? hold(line, s) - 0.2 : Math.min(3, hold(line, s)) * 0.8;
      add('bass', s, len, low + note(c + bass.d) - note(c), bass.v);
    }
    if (arpLevel && s % song.arp.every === 0 && !(on.lead && s % 2)) {
      const {fig, every: gap} = song.arp, k = ((b % 4) * 16 + s) / gap;
      const m = into(note(c), 60) + note(c + fig[k % fig.length]) - note(c);
      add('arp', s, gap, m, (s % 4 ? 0.75 : 1) * arpLevel * hand);
    }
    if (on.stab && P.stab[s]) {
      const notes = chord.map(k => into(note(c + k), 57)).sort((x, y) => x - y);
      add('stab', s, Math.min(3, hold(P.stab, s)), notes, P.stab[s] * hand);
    }
  }
  if (padLevel) add('pad', 0, 16, chord.map(k => into(note(c + k), 55)), padLevel);
  if (!on.bass && (prev || on.pad)) add('bass', 0, 14, low, 0.55);  // without a bass line one note is held
  if (on.lead || on.soft) sing(song, X, b, note, dice, every, add);
  if (b === 0 && bar && on.lead) add('chime', 0, 16, key, 1);
  if (last && next.on.lead) add('gliss', 8, 8, key, 0.8);  // a run up the bells into the chorus
  return out;
}

// The melody of a bar: `lead` in front, or `soft`.
function sing(song, X, b, note, dice, every, add) {
  const on = X.on, bars = on.soft && X.name === 'break' ? song.air : song.hook;
  // The octave that brings the middle of the tune closest to the register of the style.
  const all = song.hook.flat().map(h => song.root + 12 * Math.floor(h.d / 7) + MAJOR[mod(h.d, 7)] + 24)
    .sort((x, y) => x - y);
  const shift = 12 * Math.round((REGISTER[song.style] - all[all.length >> 1]) / 12);
  for (const h of bars[b % 8]) {
    const m = note(h.d + 14) + shift, high = m > TOPMOST ? m - 12 : m;
    const v = (h.s % 8 === 0 || h.len >= 4 ? 1 : h.s % 4 === 0 ? 0.9 : 0.8) * (on.lead ? 1 : 0.55);
    // now and then a little hop from the note below
    const hop = on.lead && h.s % 4 === 0 && h.len >= 2 && (dice() < 0.22 || every);
    const grace = hop ? {g: high + note(h.d + 13) - note(h.d + 14)} : null;
    add(on.lead ? 'lead' : 'soft', h.s, h.len <= 2 ? h.len * 0.8 : h.len - 0.4, high, v, grace);
    if (on.lead === 2) add('lead2', h.s, h.len, high > 84 ? high - 12 : high + 12, v * 0.8);
  }
}
