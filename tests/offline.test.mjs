// A file missing in the list of sw.js would only show up without a network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('everything the game loads is kept for offline play', () => {
  const list = read('sw.js').match(/SHELL = \[([^\]]*)\]/)[1].match(/'[^']+'/g).map(s => s.slice(1, -1));
  const needed = ['src', 'lang', 'sounds'].flatMap(dir => readdirSync(new URL(`../${dir}`, import.meta.url), {recursive: true})
    .filter(f => /\.\w+$/.test(f)).map(f => `${dir}/${f}`));
  needed.push(...[...read('index.html').matchAll(/(?:href|src)="([^":]+)"/g)].map(m => m[1]),
    ...[...read('style.css').matchAll(/url\(([^)]+)\)/g)].map(m => m[1]),
    ...JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src));
  assert.deepEqual(needed.filter(f => !list.includes(f)), []);
  for (const f of list) if (f !== './') read(f);  // one that does not exist would keep all of it from being kept
});
