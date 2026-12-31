// Which slimes are cats: the choice of the player and the occasional cats of a round. Pure; ears.js has the ears.
import {roll} from './core.js';

export const CATS = ['none', 'some', 'all'];
// Seeds of their own, or the draws of the slimes that drop would also choose the cats, and those the heirs.
const SEED = 0x0CA75EED, HEIR = 0x2CA7BABE;

// The stored choice. Without one the ears go with the style.
export const catsFrom = (stored, style) => CATS.includes(stored) ? stored : style === 'cat' ? 'some' : 'none';

// Whether the slime that drops with this id is one of the occasional cats.
export const isLucky = (seed, id) => roll(seed ^ SEED, id) < 1 / 12;

// Passes the ears on when two slimes merge, of which `id` stays and `gone` goes: the new one takes after either of them,
// so the share of cats does not grow with every merge.
export function inherit(herd, seed, id, gone) {
  const heir = herd.has(roll(seed ^ HEIR, gone) < 0.5 ? id : gone);
  herd.delete(gone);
  if (heir) herd.add(id); else herd.delete(id);
}

// The ids of the occasional cats among the slimes of a saved round; older ones have none.
export const herdFrom = (data, bodies) => (
  new Set(Array.isArray(data) ? bodies.map(b => b.id).filter(id => data.includes(id)) : []));
