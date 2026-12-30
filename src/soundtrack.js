// What the game remembers of its sounds, read from the texts in storage, and when the music holds its breath. Pure.

import {SONGS, STYLES} from './music/compose.js';

// A volume, 0 to 100, or `other` for nonsense.
export const volumeFrom = (text, other) => /^\d+$/.test(text) && +text <= 100 ? +text : other;

// Whether the music is on. sound: the switch of the pops, which counts for those who used it before there was music.
export const musicFrom = (text, sound) => (text ?? sound) !== 'off';

export const styleFrom = text => STYLES.includes(text) ? text : 'tea';

// The number of the next song of each style.
export function songsFrom(text) {
  let data;
  try { data = JSON.parse(text); } catch {}  // broken JSON
  const valid = n => Number.isInteger(n) && n >= 1 && n <= SONGS;
  return Object.fromEntries(STYLES.map(style => [style, valid(data?.[style]) ? data[style] : 1]));
}

export const songAfter = n => n % SONGS + 1;

// Whether the music is muffled from now on, or null: as before. warned: a warning is due. A slime that has only just come
// back below the line keeps its clock for a moment, so one that rocks there does not open the music again and again.
export function muffled({over, clocks}, warned) {
  if (over || warned) return true;
  return Object.keys(clocks).length ? null : false;
}
