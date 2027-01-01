// The visible texts, from lang/<code>.json, and which language they are in.

const LANGS = ['en', 'de'];
// Both at the start, so that a switch works at once and without a network. no-cache: asks the server every time, or an
// older file could lack the texts of a new version.
const all = Object.fromEntries(await Promise.all(LANGS.map(async code => {
  try {
    return [code, await (await fetch(new URL(`../lang/${code}.json`, import.meta.url), {cache: 'no-cache'})).json()];
  } catch { return [code, {}]; }  // the game works without them; t gives the English text or the key
})));
let lang = 'en';

// The language chosen before, else the first one of the phone that there is, else English.
export const langFrom = (stored, wanted = []) => LANGS.includes(stored) ? stored
  : wanted.map(l => String(l).slice(0, 2).toLowerCase()).find(l => LANGS.includes(l)) ?? 'en';

export const t = (key, values = {}) =>
  (all[lang][key] ?? all.en[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');

// Fills in the texts that index.html names: data-t for the text of an element, data-label for one read out only.
export function translate(code) {
  document.documentElement.lang = lang = code;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', t(el.dataset.label));
}
