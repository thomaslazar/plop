// The styles in the order of the menu. A new one is imported and listed here, and gets its colours for the header and
// the sheets, if any, in style.css under [data-style=…].

import {cat} from './cat.js';
import {clouds} from './clouds.js';
import {diary} from './diary.js';
import {goo} from './goo.js';
import {sweets} from './sweets.js';
import {cosy} from './window.js';

export const STYLES = [sweets, clouds, goo, cat, diary, cosy];

// The style of that name, the jar cat for anything unknown.
export const styleOf = id => STYLES.find(s => s.id === id) ?? cat;
