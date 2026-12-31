// Which slimes are cats: the choice of the player and the occasional cats of a round. Pure; ears.js has the ears.
import {roll} from './core.js';

export const CATS = ['none', 'some', 'all'];
const SEED = 0x0CA75EED;  // or the draws of the slimes that drop would also choose the cats

// The stored choice. Without one the ears go with the style.
export const catsFrom = (stored, style) => CATS.includes(stored) ? stored : style === 'cat' ? 'some' : 'none';

// Whether the slime that drops with this id is one of the occasional cats.
export const isLucky = (seed, id) => roll(seed ^ SEED, id) < 1 / 6;

// The ids of the occasional cats among the slimes of a saved round; older ones have none.
export const herdFrom = (data, bodies) => (
  new Set(Array.isArray(data) ? bodies.map(b => b.id).filter(id => data.includes(id)) : []));
