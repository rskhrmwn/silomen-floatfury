// Where things go along the streets of the two city maps. Shared by the road paint (zebra crossings) and the buildings.
import { MAP, LEN, KICKERS, BENDS, sdist } from '../track.js';
/** Side streets: gaps in the rows of houses, as { s: middle, w: half width }. They keep clear of bends and ramps. */
export function sideStreets() {
  const out = []; for (let s = 64; s < LEN - 30; s += 2) { if (out.length && s - out[out.length - 1].s < 88) continue; if (BENDS.some(b => s > b.s0 - 9 && s < b.s1 + 9) || KICKERS.some(k => Math.abs(sdist(s, k.s)) < 13)) continue; out.push({ s, w: MAP === 'city' ? 3.4 : 4 }); }
  return out;
}
/** Open squares: { s0, s1, side: 1 right, -1 left }. */
export const SQUARES = { downtown: [{ s0: 336, s1: 386, side: 1 }, { s0: 930, s1: 992, side: -1 }], city: [{ s0: 716, s1: 760, side: 1 }] };
