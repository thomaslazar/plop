// The visible texts, from lang/<code>.json. English only so far.

// no-cache: asks the server every time, or an older file could lack the texts of a new version.
let texts = {};
try {
  texts = await (await fetch(new URL('../lang/en.json', import.meta.url), {cache: 'no-cache'})).json();
} catch {}  // the game works without them; t gives the keys

export const t = (key, values = {}) => (texts[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');

// Fills in the texts that index.html names: data-t for the text of an element, data-label for one read out only.
export function translate() {
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', t(el.dataset.label));
}
