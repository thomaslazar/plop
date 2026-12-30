// The seeded random numbers of the music. Another generator would work, but every song would come out different from
// the ones that were tuned by ear.
export function mulberry32(a) {
  return () => {
    a = (a | 0) + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
