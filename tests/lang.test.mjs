// Whether a text sounds right, only a reader can tell. These find texts that are missing or lack their number.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {langFrom} from '../src/lang.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const en = JSON.parse(read('lang/en.json')), de = JSON.parse(read('lang/de.json'));

test('every text is there in both languages, with the same numbers in it', () => {
  assert.deepEqual(Object.keys(de), Object.keys(en));
  const numbers = text => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const key of Object.keys(en)) assert.deepEqual(numbers(de[key]), numbers(en[key]), key);
  for (const [, key] of read('index.html').matchAll(/data-(?:t|label)="(\w+)"/g)) assert.ok(en[key], key);
});

test('the language is the chosen one, else one the phone asks for, else English', () => {
  assert.equal(langFrom('en', ['de-DE']), 'en');
  assert.equal(langFrom(null, ['de-AT', 'en']), 'de');
  assert.equal(langFrom(null, ['fr-FR', 'de']), 'de');
  assert.equal(langFrom('toString', ['ja']), 'en');
  assert.equal(langFrom(null, undefined), 'en');
});
