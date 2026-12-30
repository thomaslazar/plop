// The sounds, without a browser: first with no Web Audio at all, then with a stand-in that notes what would play.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {random} from './shape.mjs';

const file = readFileSync(new URL('../sounds/pops.wav', import.meta.url));
globalThis.fetch = async () => new Response(file);  // before the import, which loads the clips
const {EVENTS, force, warner, unlock, setHidden, setSound, quiet, sound} = await import('../src/sound.js');
await new Promise(done => setTimeout(done, 50));

// What an event asks for: [clips, dB, options] each.
function asked(event, value) {
  const calls = [];
  EVENTS[event]((...call) => calls.push(call), value, random(1));
  return calls;
}
const SIZES = [2, 3, 4, 5, 6, 7, 8, 9, 10];

test('every event sounds, for every size and force, with clips that exist', () => {
  const all = [['drop'], ['plop'], ['warn'], ['over'], ...SIZES.map(s => ['merge', s]), ...[0, 0.5, 1].map(f => ['land', f])];
  assert.deepEqual(new Set(all.map(([event]) => event)), new Set(Object.keys(EVENTS)));
  for (const [event, value] of all) {
    const calls = asked(event, value);
    assert.ok(calls.length > 0, event);
    for (const [clips, db, {rate = 1, at = 0, dull = 0} = {}] of calls) {
      assert.ok(clips.length > 0 && clips.every(c => Number.isInteger(c) && c >= 1 && c <= 9), event);
      assert.ok(db < 0 && rate > 0.1 && rate < 4 && at >= 0 && at < 3 && dull >= 0, `${event} ${db} ${rate} ${at}`);
    }
  }
});

test('merges get deeper with every size', () => {
  const mean = size => {
    const rates = asked('merge', size).map(([, , {rate}]) => rate);
    return rates.reduce((a, b) => a + b) / rates.length;
  };
  for (const size of SIZES.slice(1)) assert.ok(mean(size) < mean(size - 1), `size ${size}`);
});

test('the harder a slime lands, the louder', () => {
  const loud = [600, 900, 1200, 1500].map(speed => asked('land', force(speed))[0][1]);
  for (let i = 1; i < loud.length; i++) assert.ok(loud[i] > loud[i - 1], `${loud}`);
  assert.ok(force(0) === 0 && force(5000) === 1);
});

test('the warning waits half a second, repeats, and starts anew after the danger', () => {
  const warn = warner(), times = [];
  for (let i = 0; i <= 400; i++) if (warn(i < 200 || i >= 250, i / 100)) times.push(i / 100);
  assert.deepEqual(times, [0.5, 1.15, 1.8, 3, 3.65]);
});

test('without Web Audio nothing plays and nothing breaks', () => {
  setSound(true, 70);
  unlock({type: 'click'});
  sound('merge', 5);
  quiet();
  setHidden(true);
  setHidden(false);
  setSound(false, 0);
});

test('plays from the first tap on, but not while switched off or hidden, and thins out landings', async () => {
  const sources = [];
  let started = 0, samples = 0, now = 0;
  const param = () => ({value: 0, setTargetAtTime() {}});
  const node = extra => ({connect(to) { return this.to = to; }, disconnect() { this.to = null; }, ...extra});
  const heard = n => n === 'speaker' || !!n?.to && heard(n.to);
  globalThis.AudioContext = class {
    state = 'suspended';
    destination = 'speaker';
    get currentTime() { return now; }
    createGain() { return node({gain: param()}); }
    createDynamicsCompressor() { return node({threshold: param(), knee: param(), ratio: param(), attack: param(), release: param()}); }
    createBiquadFilter() { return node({frequency: param(), Q: param()}); }
    createBufferSource() { return node({playbackRate: param(), start() { started++; sources.push(this); }}); }
    createBuffer(_, n) { samples += n; return {getChannelData: () => new Float32Array(n)}; }
    async resume() { this.state = 'running'; }
    async suspend() { this.state = 'suspended'; }
  };
  const starts = (...what) => { const before = started; sound(...what); return started - before; };
  setSound(true, 70);
  assert.equal(starts('merge', 5), 0, 'before the tap');
  unlock({type: 'click'});
  assert.equal(samples, (file.length - 44) / 2, 'the clips are the whole file');
  assert.equal(starts('merge', 5), 2);
  setSound(false, 70);
  assert.equal(starts('merge', 5), 0, 'switched off');
  setSound(true, 70);
  setHidden(true);
  assert.equal(starts('merge', 5), 0, 'hidden');
  setHidden(false);
  const lands = () => [1, 2, 3, 4, 5].reduce(sum => sum + starts('land', 1), 0);
  assert.equal(lands(), 3);
  now = 0.05;
  assert.equal(lands(), 0);
  now = 0.2;
  assert.equal(lands(), 3);

  // What is still to come of a long sound is gone, and a new one right after it is not.
  for (const stop of [quiet, () => { setSound(false, 70); setSound(true, 70); }, () => { setHidden(true); setHidden(false); }]) {
    sources.length = 0;
    sound('over');
    stop();
    sound('merge', 5);
    await new Promise(done => setTimeout(done, 150));
    assert.deepEqual(sources.map(heard), [...Array(9).fill(false), true, true]);
  }
});
