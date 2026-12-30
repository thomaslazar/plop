// Melodies, pure, taken from Override. Seven ways to build a tune, each with its own rhythm and its own idea of
// repetition. A melody is eight bars of {s: step, len, d: scale degree above the root of the song}; steps nobody plays
// are rests. The order in which r is drawn is part of every song: moving a pick(r, ...) changes them all.
const mod = (a, n) => ((a % n) + n) % n;
const clamp = d => Math.max(-1, Math.min(11, d));
const pick = (r, a) => a[Math.floor(r() * a.length)];
const inChord = (d, chord) => [0, 2, 4].includes(mod(d - chord, 7));
const strong = n => n.s % 8 === 0 || n.len >= 4;
const snap = (d, chord) => [0, 1, -1, 2, -2].map(k => clamp(d + k)).find(x => inChord(x, chord)) ?? d;

// Rhythms of half a bar as [step, length], with rests, by how many notes they hold.
const CELLS = {
  1: [[[0, 8]], [[0, 4]], [[4, 4]], [[2, 6]], [[0, 6]]],
  2: [[[0, 6], [6, 2]], [[0, 3], [3, 5]], [[0, 4], [4, 4]], [[2, 2], [4, 4]], [[0, 2], [6, 2]], [[0, 2], [2, 6]],
    [[0, 2], [4, 3]]],
  3: [[[0, 3], [3, 3], [6, 2]], [[0, 2], [2, 2], [4, 4]], [[0, 4], [4, 2], [6, 2]], [[2, 2], [4, 2], [6, 2]],
    [[0, 2], [3, 2], [6, 2]], [[0, 1], [2, 2], [4, 4]], [[0, 2], [2, 4], [6, 2]]],
  4: [[[0, 2], [2, 2], [4, 2], [6, 2]], [[0, 1], [1, 1], [2, 2], [4, 4]], [[0, 2], [2, 1], [3, 1], [4, 4]],
    [[0, 2], [2, 2], [4, 1], [5, 3]], [[0, 1], [2, 1], [4, 1], [6, 2]]],
};
const ENDS = [[[0, 14]], [[0, 6], [6, 8]], [[0, 4], [4, 10]], [[0, 3], [3, 3], [6, 8]], [[0, 8], [8, 6]],
  [[2, 2], [4, 10]]];
const CURVES = {
  rise: x => x,
  fall: x => 1 - x,
  arch: x => Math.sin(Math.PI * x),
  dip: x => 1 - Math.sin(Math.PI * x),
  wave: x => 0.5 + 0.5 * Math.sin(2 * Math.PI * x),
  leap: x => x < 0.6 ? 0.1 : 1,
  drop: x => x < 0.25 ? 1 : 0.3,
};
const later = cell => cell.map(([s, len]) => [s + 8, len]);
const whole = (a, b) => [...a, ...later(b)];

// Gives a rhythm its pitches, along a curve: chord tones where it counts, and no note three times in a row.
function draw(r, rhythm, chord, base, amp, curve) {
  let before, same = 0;
  return rhythm.map(([s, len], i) => {
    const x = rhythm.length > 1 ? i / (rhythm.length - 1) : 0.5;
    let d = clamp(Math.round(base + amp * curve(x) + pick(r, [-1, 0, 0, 0, 1])));
    if (strong({s, len})) d = snap(d, chord);
    same = d === before ? same + 1 : 0;
    if (same > 1) {
      d = clamp(d + pick(r, [-1, 1]));
      same = 0;
    }
    before = d;
    return {s, len, d};
  });
}
const move = (bar, k) => bar.map(n => ({...n, d: clamp(n.d + k)}));
// The same figure, bent to the chord.
const settle = (bar, chord) => bar.map(n => strong(n) ? {...n, d: snap(n.d, chord)} : {...n});
// The same figure, moved to where most of it lies in the chord.
const fit = (bar, chord) => [0, 1, -1, 2, -2, 3, -3].map(k => move(bar, k))
  .map(v => [v.filter(n => strong(n) && inChord(n.d, chord)).length, v])
  .sort((x, y) => y[0] - x[0])[0][1];

// T is the taste of the song: {few, many: notes per half bar, base, amp, curve, curve2}. P are its four chords.
const half = (r, T) => pick(r, CELLS[T.few + Math.floor(r() * (T.many - T.few + 1))]);
const close = (r, chord, base) => draw(r, pick(r, ENDS), chord, base, pick(r, [-3, -2, 2, 3]), CURVES.rise);

const SHAPES = {
  // Idea, answer, idea, ending; then the idea climbs to its peak: the sing-along chorus.
  anthem(r, P, T) {
    const a = draw(r, whole(half(r, T), half(r, T)), P[0], T.base, T.amp, T.curve);
    const b = draw(r, whole(half(r, T), half(r, T)), P[1], T.base, T.amp, T.curve2);
    return [a, b, fit(a, P[2]), close(r, P[3], T.base + 1), a, b, fit(move(a, 3), P[2]), close(r, P[3], T.base + 2)];
  },

  // One short figure with air in it, hammered; only its tail changes.
  riff(r, P, T) {
    const head = half(r, {few: 2, many: Math.max(3, T.many)}), end = half(r, {few: 1, many: 2});
    const a = draw(r, whole(head, end), P[0], T.base, T.amp, T.curve), still = r() < 0.5;
    const at = c => still ? settle(a, c) : fit(a, c);
    const tail = c => [...at(c).filter(n => n.s < 8),
      ...draw(r, later(half(r, {few: 2, many: 4})), c, T.base + 1, T.amp, T.curve2)];
    return [a, at(P[1]), at(P[2]), tail(P[3]), a, at(P[1]), at(P[2]), close(r, P[3], T.base)];
  },

  // A question on the first beat, a short gap, and an answer from another register that comes to rest.
  call(r, P, T) {
    const up = pick(r, [-4, 4, 5]), ask = pick(r, [2, 3, 3, 4].flatMap(k => CELLS[k].filter(c => c[0][0] === 0)));
    const q = draw(r, [...ask, ...pick(r, [[], [[8, 2]], [[8, 4]]])], P[0], T.base, T.amp, T.curve);
    const answer = c => draw(r, [
      ...pick(r, [[[4, 2], [6, 2]], [[6, 2]], [[0, 4], [6, 2]], [[4, 4]]]),
      ...pick(r, [[[8, 6]], [[8, 2], [10, 4]], [[8, 3], [11, 4]], [[8, 2], [10, 2], [12, 4]]]),
    ], c, clamp(T.base + up), T.amp * 0.6, T.curve2);
    const b = answer(P[1]);
    return [q, b, settle(q, P[2]), answer(P[3]), q, b, fit(move(q, 2), P[2]), close(r, P[3], T.base)];
  },

  // Few long notes in one great arc over all eight bars.
  long(r, P, T) {
    const even = pick(r, [[[0, 16]], [[0, 12], [12, 4]], [[0, 8], [8, 8]], [[0, 6], [6, 10]]]);
    const odd = pick(r, [[[0, 16]], [[0, 10], [10, 6]], [[0, 4], [4, 12]], [[0, 8], [8, 4], [12, 4]]]);
    return Array.from({length: 8}, (_, b) => draw(r, b === 7 ? [[0, 14]] : b % 2 ? odd : even, P[b % 4],
      T.base + (T.amp + 1) * T.curve(b / 7), pick(r, [-2, 1, 2]), CURVES.rise));
  },

  // The same figure one step higher (or lower) every bar, until it breaks away.
  stairs(r, P, T) {
    const k = pick(r, [-1, 1, 1, 2]), a = draw(r, whole(half(r, T), half(r, T)), P[0], k > 0 ? 1 : 7, 3, T.curve);
    const go = (by, b) => settle(move(a, by * b), P[b]);
    return [a, go(k, 1), go(k, 2), draw(r, whole(half(r, T), [[0, 6]]), P[3], T.base + 2, 3, T.curve2),
      a, go(k, 1), go(k * 2, 2), close(r, P[3], T.base)];
  },

  // A fixed low note answers every note of a moving line.
  pedal(r, P, T) {
    const top = pick(r, [[0, 4, 8, 12], [0, 3, 6, 8, 11, 14], [0, 4, 6, 8, 12]]);
    const low = pick(r, [[2, 6, 10, 14], [2, 10, 13]]).filter(s => !top.includes(s));
    const foot = snap(pick(r, [0, 0, -1]), P[0]);
    const one = (c, base, curve) => {
      const all = [...draw(r, top.map(s => [s, 1]), c, base, 4, curve), ...low.map(s => ({s, d: snap(foot, c)}))]
        .sort((x, y) => x.s - y.s);
      return all.map((n, i) => ({s: n.s, d: n.d, len: Math.min(2, (all[i + 1]?.s ?? 16) - n.s)}));
    };
    const a = one(P[0], 5, T.curve), b = one(P[1], 5, T.curve2);
    return [a, b, settle(a, P[2]), one(P[3], 6, T.curve2), a, b, one(P[2], 7, CURVES.rise),
      close(r, P[3], T.base + 2)];
  },

  // A quick run that lands on a long note.
  run(r, P, T) {
    const dir = pick(r, [-1, 1]), n = pick(r, [4, 6, 8]);
    const go = c => {
      const from = snap(dir > 0 ? 1 : 8, c);
      return Array.from({length: n}, (_, i) =>
        ({s: i * 2, len: 2, d: clamp(from + dir * (i % 4 === 3 && n > 4 ? i - 2 : i))}));
    };
    const land = (c, base) =>
      draw(r, pick(r, [[[0, 12]], [[0, 8], [8, 6]], [[0, 6], [6, 6]]]), c, base, 2, T.curve2);
    const a = go(P[0]), b = land(P[1], a.at(-1).d);
    return [a, b, settle(go(P[2]), P[2]), land(P[3], T.base), a, b, settle(go(P[2]), P[2]),
      close(r, P[3], T.base + 1)];
  },
};

// A repeat that is not a copy: one note gone, one split in two, or the last one moved.
function vary(r, bar, chord) {
  const near = (n, steps) => snap(clamp(n.d + pick(r, steps)), chord);
  if (bar.length < 2) {
    const [n] = bar;
    return n?.len >= 8 ? [{...n, len: 6}, {s: n.s + 6, len: n.len - 6, d: near(n, [-2, 2])}] : bar;
  }
  const i = 1 + Math.floor(r() * (bar.length - 1)), n = bar[i], way = r();
  if (way < 0.3 && bar.length > 3) {
    return bar.map((x, k) => k === i - 1 ? {...x, len: Math.min(x.len + n.len, n.s + n.len - x.s)} : x)
      .filter((_, k) => k !== i);
  }
  if (way < 0.7 && n.len >= 4) {
    const second = {s: n.s + 2, len: n.len - 2, d: near(n, [-2, -1, 1, 2])};
    return [...bar.slice(0, i), {...n, len: 2}, second, ...bar.slice(i + 1)];
  }
  return [...bar.slice(0, -1), {...bar.at(-1), d: near(bar.at(-1), [-3, -2, 2, 3])}];
}

// How good a draft is. want: the range it should have, in degrees.
function score(tune, P, shape, want) {
  const n = tune.flatMap((bar, b) => bar.map(x => ({...x, b}))), high = n.map(x => x.d), top = Math.max(...high);
  const steps = n.slice(1).map((x, i) => Math.abs(x.d - n[i].d));
  const share = (a, f) => a.filter(f).length / Math.max(1, a.length);
  // A peak right after the beat sounds late, and a tune that avoids beat 1 floats.
  const late = n.filter((x, i) => x.s % 4 === 1 && i && i < n.length - 1 && x.d > n[i - 1].d && x.d > n[i + 1].d);
  const ones = tune.filter(bar => bar[0]?.s === 0);
  const peaks = new Set(n.filter(x => x.d === top).map(x => x.b));
  return -3 * (late.length > 1) - 3 * (ones.length < 3)
    + 8 * share(n.filter(strong), x => inChord(x.d, P[x.b % 4]))
    - (shape === 'pedal' ? 0 : 3) * share(steps, k => k > 5)
    - 3 * Math.max(0, share(steps, k => k === 0) - 0.3)
    - 0.3 * Math.abs(top - Math.min(...high) - want)
    + (peaks.size <= 2 ? 0.5 : 0);
}

export function melody(r, prog, shape, {few, many}) {
  const names = Object.keys(CURVES), turnA = r() < 0.55, turnB = r() < 0.7;
  const T = {
    few, many, base: pick(r, [1, 2, 4, 5]), amp: pick(r, [2, 3, 4, 5, 6]),
    curve: CURVES[pick(r, names)], curve2: CURVES[pick(r, names)],
  };
  const want = pick(r, [6, 7, 9, 11]);
  let best, top = -Infinity;
  for (let i = 0; i < 40; i++) {  // few drafts on purpose: the best of hundreds is always the same kind of tune
    const tune = SHAPES[shape](r, prog, T);
    if (turnA) tune[2] = vary(r, tune[2], prog[2]);
    if (turnB) {
      const b = pick(r, [4, 5]);
      tune[b] = vary(r, tune[b], prog[b % 4]);
    }
    const end = tune[7].at(-1);
    end.d = snap(end.d, prog[3]);
    const v = score(tune, prog, shape, want);
    if (v > top) { top = v; best = tune; }
  }
  return best;
}
