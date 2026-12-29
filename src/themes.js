// The four themes, as data. Pure: src/draw.js paints with them, src/ui.js sets the colours of the page.
//   page: its colour at the top and at the bottom; both are also in style.css, for the moment before any script runs.
//   glass, rim, line: the inside of the jar, its wall, and the line with the aim.
//   tones: saturation and lightness of a slime: light inside, body, towards the skin, bright rim, skin.
//   skin: opacity and width of the skin, as a share of the radius. shine: opacity of the bright rim inside it.
//   halo: opacity of the light around a slime.
//   middle, between: the goo halfway between two colours: its saturation, and the lightness of its inside and its edge.
//   cheek: one colour for the cheeks of all slimes; without it each has its own.
//   outline: width of the lines round scenery. ui: `on` is the text on `main`, `ink` that on all the others.
export const THEMES = {
  jelly: {
    page: ['#FFF1F5', '#FFCBDB'], glass: 'rgba(255,255,255,.72)', rim: '#F08BAC', line: '#D25A78',
    tones: [[98, 80], [90, 66], [80, 53], [100, 91], [80, 47]], skin: {alpha: 0.75, wide: 0.03}, shine: 0.6, halo: 0,
    middle: 80, between: [82, 66], outline: 0,
    sky: ['#BFEBFA', '#FFE3EE'], wood: '#F3B08E', fur: {coat: '#FFF7F0', inner: '#FF9DB8', edge: '#F08BAC'},
    ui: {main: '#D6336C', deep: '#B82C60', on: '#FFFFFF', second: '#58C6DC', accent: '#FFC247', ink: '#6A2445',
      paper: '#FFFFFF', soft: '#FFDCE8'},
    dark: false},
  book: {
    page: ['#FFF3D6', '#FBDDA4'], glass: 'rgba(255,254,246,.82)', rim: '#B98A5E', line: '#C2502A',
    tones: [[95, 75], [92, 69], [80, 60], [95, 80], [65, 36]], skin: {alpha: 1, wide: 0.055}, shine: 0, halo: 0,
    middle: 80, between: [69, 36], outline: 2, cheek: 'rgba(246,49,82,.5)',
    sky: ['#BFE3DC', '#FFF0C9'], wood: '#C98F57', fur: {coat: '#F2B56B', inner: '#B5363F', edge: '#55351F'},
    ui: {main: '#BF4F1E', deep: '#99390F', on: '#FFFFFF', second: '#4DA394', accent: '#F4B52E', ink: '#55351F',
      paper: '#FFFBF0', soft: '#F9E3B9'},
    dark: false},
  day: {
    page: ['#F8F5FF', '#D9D1FF'], glass: 'rgba(255,255,255,.78)', rim: '#A399EA', line: '#C2489A',
    tones: [[100, 90], [96, 68], [90, 56], [100, 93], [90, 60]], skin: {alpha: 0.9, wide: 0.03}, shine: 0.35, halo: 0.5,
    middle: 80, between: [68, 60], outline: 0,
    sky: ['#CFE9FF', '#F3E2FF'], wood: '#BDA9EE', fur: {coat: '#C6BAFF', inner: '#FF9DB8', edge: '#A399EA'},
    ui: {main: '#7656DE', deep: '#5237B0', on: '#FFFFFF', second: '#4CCBE8', accent: '#FF86C4', ink: '#3D3180',
      paper: '#FFFFFF', soft: '#E7E0FF'},
    dark: false},
  night: {
    page: ['#25235C', '#10102F'], glass: 'rgba(18,18,56,.72)', rim: '#98A3FF', line: '#FF9CCB',
    tones: [[95, 66], [88, 48], [85, 27], [100, 80], [100, 72]], skin: {alpha: 0.95, wide: 0.035}, shine: 0, halo: 0.55,
    middle: 40, between: [48, 72], outline: 0,
    sky: ['#17174A', '#4A3A85'], wood: '#4D458F', fur: {coat: '#5A53A6', inner: '#FFD36B', edge: '#A8A2F5'},
    ui: {main: '#A99DFF', deep: '#6F62D0', on: '#17153F', second: '#5BD6E6', accent: '#FFD36B', ink: '#F0EDFF',
      paper: '#2F2D6B', soft: '#413F8A'},
    dark: true},
};

// The theme of that name, Fruit jelly for anything unknown.
export function themeOf(id) {
  if (!Object.hasOwn(THEMES, id)) id = 'jelly';
  return {id, ...THEMES[id]};
}
