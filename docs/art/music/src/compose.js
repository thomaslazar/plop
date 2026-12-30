// Composer, from Override's compose.js, with sweet styles: compose(style, n) is song n of a style, events(song, bar) its notes.
import { mulberry32 } from './core.js';
import { melody } from './melody.js';

export const STEPS = 16;
const MAJOR = [0, 2, 4, 5, 7, 9, 11], KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const mod = (a, n) => ((a % n) + n) % n, pick = (r, a) => a[Math.floor(r() * a.length)], between = (r, a, b) => a + (b - a) * r();
const pattern = s => [...s.replace(/ /g, '')].map(c => c === 'X' ? 1 : c === 'x' ? .7 : c === 'o' ? .35 : 0);

// Sections: name, bars, layers, filter. 'up' lifts the whole section by two semitones.
const STYLE = {
  toybox: {   // a toy band that hops along
    bpm: [112, 124], swing: [.58, .62], roots: [36, 43], few: 2, many: 3, shapes: ['riff', 'call', 'anthem', 'stairs', 'run', 'pedal'],
    progs: [[0, 5, 3, 4], [3, 4, 2, 5], [0, 4, 5, 3], [0, 0, 3, 3], [0, 2, 3, 4], [0, 5, 1, 4], [3, 4, 0, 5]],
    kick: ['X... .... X... ....', 'X... .... X.x. ....', 'X... ..x. X... ....'], snare: ['.... X... .... X...', '.... X... .... X..o'], hat: ['x.xo x.xo x.xo x.xo', '..x. ..x. ..x. ..xo', 'xoxo xoxo xoxo xoxo'],
    metal: ['..x. ...x ..x. ....', '.... ..x. .... ..xx', '...x ..x. .... ....'], stab: ['.... X.x. .... X.x.', '..X. ..X. ..X. ..X.', '..X. ..Xo ..X. ..Xo'],
    bass: ['X... .... X... ....', 'X... ..x. X... ..x.', 'X... x... X... x...'], beds: ['glass', 'warm'], arps: ['marimba', 'kalimba', 'musicbox'], fig: [3, 4, 5, 6], every: 2, forms: 'hop',
  },
  candy: {   // fast, shiny, far too much sugar
    bpm: [146, 160], swing: [.5, .5], roots: [36, 43], few: 2, many: 4, shapes: ['anthem', 'riff', 'run', 'call', 'stairs'],
    progs: [[3, 4, 2, 5], [3, 4, 5, 0], [0, 4, 5, 3], [3, 0, 4, 5], [5, 3, 4, 0], [3, 2, 1, 0]],
    kick: ['X... X... X... X...', 'X... X... X... X.x.', 'X... ..X. X... ..x.'], snare: ['.... X... .... X...', '.... X... .... X.oo'], hat: ['..x. ..x. ..x. ..x.', 'ooxo ooxo ooxo ooxo', 'x.xx x.xx x.xx x.xx'],
    stab: ['X..X ..X. ..X. X...', 'X..X ..X. X..X ..X.', '..X. ..X. ..X. ..X.'],
    bass: ['..X. ..X. ..X. ..X.', 'X.xX .xX. X.xX .xX.', 'x.Xx x.Xx x.Xx x.Xx'], beds: ['warm', 'glass'], arps: ['bubble', 'musicbox', 'marimba'], fig: [4, 6, 8], every: 1, forms: 'pop',
  },
  tea: {   // slow and cuddly, for long rounds
    bpm: [86, 98], swing: [.58, .64], roots: [36, 43], few: 1, many: 3, shapes: ['call', 'anthem', 'long', 'riff', 'run'],
    progs: [[3, 2, 1, 0], [3, 4, 2, 5], [0, 5, 1, 4], [0, 0, 3, 3], [3, 2, 5, 0], [0, 2, 3, 4]],
    kick: ['X... ..x. ..X. ....', 'X... .... ..X. ....', 'X..x .... ..X. ....'], snare: ['.... X... .... X...', '.... X... .... X..o'], hat: ['x.xo x.xo x.xo x.xo', '..x. ..x. ..x. ..xo', 'x.x. x.xo x.x. x.xo'],
    stab: ['X... ...x ..X. ....', '.... ..X. .... ..X.', 'X... .... ..x. ....'],
    bass: ['X... ..x. X... ..x.', 'X... .... X... ....', 'X..x .... X..x ....'], beds: ['warm', 'glass'], arps: ['kalimba', 'marimba', 'musicbox'], fig: [3, 5, 6], every: 2, forms: 'hop', legato: 1,
  },
};
const FORMS = {
  hop: [
    [['intro', 4, 'arp hat', [.7, .85]], ['verse', 8, 'kick snare hat bass stab soft', .85], ['chorus', 8, 'kick snare hat metal bass stab arp lead', 1], ['break', 8, 'pad arp soft', [.8, .85]], ['bridge', 4, 'kick hat bass stab arp', [.85, 1]], ['chorus 2', 8, 'kick snare hat open metal bass stab arp pad lead! up', 1]],
    [['intro', 4, 'stab hat bass', [.7, .85]], ['chorus', 8, 'kick snare hat bass stab lead', .95], ['verse', 8, 'kick snare hat metal bass stab arp', .85], ['break', 8, 'hat pad arp soft', [.8, .9]], ['chorus 2', 8, 'kick snare hat open metal bass stab arp pad lead! up', 1]],
    [['intro', 4, 'arp pad', [.7, .85]], ['verse', 8, 'kick snare hat bass stab arp', .85], ['chorus', 8, 'kick snare hat metal bass stab pad lead', 1], ['bridge', 8, 'hat bass stab soft', [.8, .9]], ['chorus 2', 8, 'kick snare hat open metal bass stab arp pad lead! up', 1]]],
  pop: [
    [['intro', 4, 'arp hat', [.6, .85]], ['verse', 8, 'kick snare hat bass arp soft', .8], ['lift', 4, 'kick hat roll pad arp', [.75, 1]], ['chorus', 8, 'kick snare hat open bass stab arp lead', 1], ['break', 8, 'pad arp soft', [.75, .85]], ['lift 2', 4, 'kick hat roll pad arp', [.75, 1]], ['chorus 2', 8, 'kick snare hat open bass stab pad arp lead! up', 1]],
    [['intro', 4, 'kick hat pad', [.6, .85]], ['chorus', 8, 'kick snare hat open bass stab lead', .95], ['verse', 8, 'kick snare hat bass arp', .8], ['break', 8, 'hat pad arp soft', [.75, .85]], ['lift', 4, 'kick hat roll pad arp', [.75, 1]], ['chorus 2', 8, 'kick snare hat open bass stab pad arp lead! up', 1]]],
};
export const STYLES = Object.keys(STYLE);
const SNARES = [0, 1, 2, 3].map(k => ['snare', 12 + k, 0, .5 + .13 * k]), WOOD = [[12, 1], [13, .7], [14, 1]].map(([s, v]) => ['metal', s, 0, v]);
const FILLS = { toybox: WOOD, candy: SNARES, tea: [] };
export const LEADS = { toybox: ['musicbox', 'toypiano', 'bells'], candy: ['bells', 'musicbox', 'toypiano'], tea: ['kalimba', 'tines', 'musicbox'] };
export const KITS = {
  toybox: { kick: ['felt'], snare: ['snap', 'brush'], hat: ['shaker'], metal: ['wood'] },
  candy: { kick: ['clean', 'bouncy'], snare: ['clap', 'sweet'], hat: ['shaker', 'soft'], metal: ['wood'] },
  tea: { kick: ['felt'], snare: ['brush', 'snap'], hat: ['shaker'], metal: ['wood'] },
};
const REGISTER = { toybox: 79, candy: 79, tea: 76 }, TOPMOST = 91;

function deal(style, seed, key, list) {   // like cards: every choice comes up once before any repeats
  const n = list.length, order = k => {
    const r = mulberry32(k * 613 + key.length * 97 + key.charCodeAt(0) * 31 + STYLES.indexOf(style) * 7 + 5), a = list.map((_, i) => i);
    for (let i = 0; i < 5; i++) r();
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  let last = null, o;
  for (let q = 0; q <= Math.floor((seed - 1) / n); q++) {
    o = order(q);
    if (n > 2 && o[0] === last) [o[0], o[1]] = [o[1], o[0]];
    last = o[n - 1];
  }
  return list[o[(seed - 1) % n]];
}
// The black keys that make it sweet: III before vi is a major chord, and a second IV before I turns minor.
const bend = prog => prog.map((c, i) => c === 2 && prog[(i + 1) % 4] === 5 ? { 4: 1 } : c === 3 && prog[(i + 3) % 4] === 3 && prog[(i + 1) % 4] === 0 ? { 5: -1 } : {});

export function compose(style, seed) {
  const r = mulberry32(seed * 7919 + STYLES.indexOf(style) * 104729 + 17), S = STYLE[style], D = (k, l) => deal(style, seed, k, l);
  for (let i = 0; i < 5; i++) r();
  const bpm = Math.round(between(r, ...S.bpm)), root = Math.round(between(r, ...S.roots)), swing = between(r, ...S.swing), prog = D('progs', S.progs), P = {};
  for (const k of ['kick', 'snare', 'hat', 'stab', 'metal']) if (S[k]) P[k] = pattern(D(k, S[k]));
  const hat = D('hat', S.hat);
  P.hat2 = pattern(D('hat2', S.hat.filter(x => x !== hat)));
  P.open = pattern('.... .... .... ..X.');
  // candy jumps octaves, the others step to the fifth below and back
  const b1 = pattern(D('bass', S.bass)).map((v, i) => v ? { d: style === 'candy' ? (i % 4 === 3 ? 7 : 0) : (i >= 8 && i < 12 ? -3 : 0), v } : null), turn = pick(r, [2, 4]);
  const bass = [b1, b1.map((x, i) => x && i >= 12 ? { ...x, d: turn } : x)];
  const n = pick(r, S.fig); let was = 0;
  const fig = Array.from({ length: n }, (_, i) => i ? was = pick(r, [0, 2, 4, 7, 9].filter(d => d !== was && Math.abs(d - was) <= 5 && d <= 5 * (n - i) && (i < n - 1 || d))) : 0);
  const sections = D('forms', FORMS[S.forms]).map(([name, bars, on, cut]) => ({ name, bars, on: Object.fromEntries(on.split(' ').map(x => [x.replace('!', ''), x.endsWith('!') ? 2 : 1])), cut }));
  const shape = D('shapes', S.shapes), other = D('air', ['long', 'call', 'riff', 'anthem'].filter(x => x !== shape)), tune = mulberry32(seed * 5003 + STYLES.indexOf(style) * 331 + 3);
  for (let i = 0; i < 5; i++) tune();
  // Five notes instead of seven: between the beats the fourth and the seventh move over, unless the chord has them.
  const sweeten = h => h.map((bar, b) => bar.map(x => [3, 6].includes(mod(x.d, 7)) && ![0, 2, 4].includes(mod(x.d - prog[b % 4], 7)) ? { ...x, d: x.d - 1 } : x));
  const lead = D('voices', LEADS[style]), dealt = D('arps', S.arps), arp = dealt === lead ? S.arps[(S.arps.indexOf(dealt) + 1) % S.arps.length] : dealt;   // never the same toy twice
  const hook = sweeten(melody(tune, prog, shape, S)), air = sweeten(melody(tune, prog, other, { few: 1, many: 2 }));
  return { style, seed, bpm, swing, root, key: KEYS[root % 12], prog, bend: bend(prog), P, bass, legato: S.legato, arp: { fig, every: S.every }, hook, air, shape, sections,
    lead, kit: Object.fromEntries(Object.entries(KITS[style]).map(([k, l]) => [k, D('kit-' + k, l)])), patch: { bed: pick(r, S.beds), arp },
    knob: { verb: between(r, .85, 1.15), echo: pick(r, [3, 3, 4]) }, bars: sections.reduce((a, x) => a + x.bars, 0) };
}

export function sectionAt(song, bar) {   // loops past the intro
  const S = song.sections, i0 = S[0].bars, again = bar >= song.bars; if (again) bar = i0 + (bar - i0) % (song.bars - i0);
  let i = 0; while (bar >= S[i].bars) bar -= S[i++].bars;
  return { X: S[i], b: bar, i, next: S[i + 1] ?? S[1], prev: i > 1 || !again ? S[i - 1] : S.at(-1) };
}
const into = (m, lo) => { while (m < lo) m += 12; while (m >= lo + 12) m -= 12; return m; };
const hold = (p, s) => { let k = s + 1; while (k < STEPS && !p[k]) k++; return k - s; };

// { i: instrument, s: step, len: steps, n: midi note or notes, v: level, g: a grace note just before }
export function events(song, bar) {
  const { X, b, next, prev } = sectionAt(song, bar), on = X.on, out = [], P = song.P, c = song.prog[b % 4], last = b === X.bars - 1, up = on.up ? 2 : 0;
  const note = (d, q = b) => { const k = mod(d, 7); return song.root + up + 12 * Math.floor(d / 7) + MAJOR[k] + (song.bend[q % 4][k] ?? 0); };
  const add = (i, s, len, n, v = 1, more) => out.push({ i, s, len, n, v, ...more });
  const lv = x => on[x] ? 1 : next.on[x] && b >= X.bars - 2 ? [.35, .65][b - X.bars + 2] : prev?.on[x] && b < 2 ? [.6, .3][b] : 0;
  const L = { hat: lv('hat'), arp: lv('arp') * (on.lead ? .7 : 1), pad: lv('pad') * (on.lead ? .8 : 1) };
  const lift = last && next.on.kick && !on.roll, fill = lift ? FILLS[song.style] : [], from = fill[0]?.[1] ?? STEPS, hats = on.lead ? P.hat2 : P.hat;
  const chord = c === 4 ? [0, 2, 4] : [0, 2, 4, 6], lowC = into(note(c), 39), dice = mulberry32(song.seed * 100003 + bar);
  for (let s = 0; s < STEPS; s++) {
    const rest = s >= from, hand = .85 + .15 * dice();
    if (on.kick && P.kick[s] && !rest) add('kick', s, 1, 0, P.kick[s]);
    if (on.snare && P.snare[s] && !rest) add('snare', s, 1, 0, P.snare[s] * hand);
    if (L.hat && hats[s]) add('hat', s, 1, 0, hats[s] * L.hat * hand);
    if (on.open && P.open[s] && !rest) add('open', s, 1, 0, .7);
    if (on.metal && P.metal?.[s] && !rest) add('metal', s, 1, 0, P.metal[s] * .8);
    for (const [i, at, n, v] of fill) if (at === s) add(i, s, 1, n, v);
    if (on.roll && s % (b < X.bars / 2 ? 4 : b < X.bars - 1 ? 2 : 1) === 0) add('snare', s, 1, 0, .2 + .5 * (b * 16 + s) / (X.bars * 16));
    const line = song.bass[b % 2], bs = on.bass && line[s];
    if (bs) add('bass', s, song.legato ? hold(line, s) - .2 : Math.min(3, hold(line, s)) * .8, lowC + note(c + bs.d) - note(c), bs.v);
    if (L.arp && s % song.arp.every === 0 && !(on.lead && s % 2)) { const k = ((b % 4) * 16 + s) / song.arp.every, f = song.arp.fig; add('arp', s, song.arp.every, into(note(c), 60) + note(c + f[k % f.length]) - note(c), (s % 4 ? .75 : 1) * L.arp * hand); }
    if (on.stab && P.stab[s]) add('stab', s, Math.min(3, hold(P.stab, s)), chord.map(k => into(note(c + k), 57)).sort((x, y) => x - y), P.stab[s] * hand);
  }
  if (L.pad) add('pad', 0, 16, chord.map(k => into(note(c + k), 55)), L.pad);
  if (!on.bass && (prev || on.pad)) add('bass', 0, 14, lowC, .55);
  if (on.lead || on.soft) {
    const raw = song.hook.flat().map(h => song.root + 12 * Math.floor(h.d / 7) + MAJOR[mod(h.d, 7)] + 24).sort((a, z) => a - z), shift = 12 * Math.round((REGISTER[song.style] - raw[raw.length >> 1]) / 12);
    const bars = on.soft && X.name === 'break' ? song.air : song.hook;
    for (const h of bars[b % 8]) {
      const m = Math.min(note(h.d + 14) + shift, 200), high = m > TOPMOST ? m - 12 : m, w = (h.s % 8 === 0 || h.len >= 4 ? 1 : h.s % 4 === 0 ? .9 : .8) * (on.lead ? 1 : .55);
      const g = on.lead && h.s % 4 === 0 && h.len >= 2 && dice() < .22 ? high + note(h.d + 13) - note(h.d + 14) : 0;   // a little hop from the note below
      add(on.lead ? 'lead' : 'soft', h.s, h.len <= 2 ? h.len * .8 : h.len - .4, high, w, g ? { g } : null);
      if (on.lead === 2) add('lead2', h.s, h.len, high > 84 ? high - 12 : high + 12, w * .8);
    }
  }
  if (b === 0 && bar && on.lead) add('chime', 0, 16, song.root + up, 1);
  if (last && next.on.lead) add('gliss', 8, 8, song.root + up, .8);   // a run up the bells into the chorus
  return out;
}
