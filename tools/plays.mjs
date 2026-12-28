// Play log report: node tools/plays.mjs <file> [file ...]  (files downloaded from the menu)
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {STEP} from '../src/body.js';

const RAPID = 0.5;  // seconds: a drop this soon after the one before

const median = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null;
const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);
const share = (part, all, digits = 0) => all ? `${(100 * part / all).toFixed(digits)}%` : '-';
const length = seconds => seconds === null ? '-' : `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function rounds(name, all) {
  const lost = all.filter(r => r.end === 'lost');
  const gaps = all.flatMap(r => r.drops.slice(1).map((d, i) => (d[0] - r.drops[i][0]) * STEP));
  return [
    `${name}: ${all.length} rounds (${lost.length} lost, ${all.filter(r => r.end === 'left').length} left, ${all.filter(r => !r.end).length} unfinished)`,
    // Only lost rounds ran their full length.
    `  lost rounds: median length ${length(median(lost.map(r => r.time * STEP)))}, median score ${median(lost.map(r => r.score)) ?? '-'}`,
    `  all rounds: median length ${length(median(all.map(r => r.time * STEP)))}, median score ${median(all.map(r => r.score)) ?? '-'}, best ${Math.max(0, ...all.map(r => r.score))}`,
    `  biggest size: median ${median(all.map(r => r.biggest)) ?? '-'}, most ${Math.max(0, ...all.map(r => r.biggest))}; big plops per round ${all.length ? (sum(all, r => r.plops) / all.length).toFixed(2) : '-'}`,
    `  merges per size 2 to 10: ${Array.from({length: 9}, (_, i) => sum(all, r => r.merges[i + 1])).join(' ')}`,
    `  rapid drops (under ${RAPID} s): ${share(gaps.filter(g => g < RAPID).length, gaps.length)} of ${gaps.length}`,
    `  lose clock: started ${sum(all, r => r.clocks)}, survived ${sum(all, r => r.survived)}; rounds saved at least once ${all.filter(r => r.survived).length}`,
  ].join('\n');
}

// files: the parsed downloads.
export function report(files) {
  const all = files.flatMap(f => f.rounds.map(r => ({...r, device: f.device})));
  const out = [rounds('all', all)];
  for (const [name, sticky] of [['sticky', true], ['not sticky', false], ['switched mid-round', 'mixed']]) {
    const some = all.filter(r => r.sticky === sticky);
    if (some.length && some.length < all.length) out.push(rounds(name, some));
  }
  out.push('speed per phone and build (frames while slimes move):');
  for (const key of new Set(all.map(r => `${r.device}, ${r.build}`))) {
    const some = all.filter(r => `${r.device}, ${r.build}` === key), frames = sum(some, r => r.frames);
    out.push(`  ${key}: ${frames ? (sum(some, r => r.ms) / frames).toFixed(1) : '-'} ms per frame, ${share(sum(some, r => r.slow), frames, 1)} slow, ${frames} frames`);
  }
  return out.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length < 3) console.log('usage: node tools/plays.mjs <file> [file ...]');
  else console.log(report(process.argv.slice(2).map(p => JSON.parse(readFileSync(p, 'utf8')))));
}
