// The three ways to play, who rides along, and how a ride is scored.
import { CHARACTERS } from './characters.js';
import { BOARDS } from './boards.js';

export const LAPS = 5;                                       // length of a race
// counts: how many computer riders the player can choose from; word: the label beside that choice
export const MODES = [
  { id: 'one', name: 'One Life', line: 'Ride as far as you can. The first fall ends it.' },
  { id: 'race', name: 'Race', line: `${LAPS} laps. They are not here to wave.`, counts: [2, 3, 4], start: 3, word: 'Rivals', hint: 'A new line-up every race' },
  { id: 'cruise', name: 'Cruise', line: 'No clock, no game over. The crew waits if you fall.', counts: [2, 3, 4, 0], start: 2, word: 'Riding with', hint: 'Tap a face to swap riders' },
];
const get = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
export const chosenMode = () => MODES.find(m => m.id === get('ff.mode')) || MODES[0];
export const chooseMode = m => put('ff.mode', m.id);
export const countOf = m => { const n = +get('ff.count.' + m.id, m.start); return m.counts?.includes(n) ? n : m.start || 0; };
export const setCount = (m, n) => put('ff.count.' + m.id, n);
export const bestOf = id => +get('ff.top.' + id, 0) || 0;
/** Remember a result if it beats the old one. low: smaller is better. Returns true for a new best. */
export function keepBest(id, v, low = false) { const old = bestOf(id); if (old && (low ? v >= old : v <= old)) return false; put('ff.top.' + id, v); return true; }

const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Four riders at random: never the player's own character, never the same one twice, and people from the last line-up only when nobody else is left. */
export function lineUp(me, last = []) { const all = mix(CHARACTERS.filter(c => c !== me)); return [...all.filter(c => !last.includes(c)), ...all.filter(c => last.includes(c))].slice(0, 4); }
/** Someone else for place i of a line-up. */
export function swap(list, i, me) { const out = CHARACTERS.filter(c => c !== me && !list.includes(c)); list[i] = out[Math.random() * out.length | 0]; }
const RANK = ['stock', 'common', 'rare', 'special'];
/** Boards for the others: mixed, but at most one tier away from the player's, so nobody is hopeless. */
export function boardsFor(mine, n) { const near = BOARDS.filter(b => b !== mine && Math.abs(RANK.indexOf(b.tier) - RANK.indexOf(mine.tier)) <= 1), a = mix(near); return Array.from({ length: n }, (_, i) => a[i % a.length]); }

/** The score of one ride, kept apart by where the points came from. In One Life every 30 seconds without a fall raise the multiplier by half. */
export class Book {
  constructor(grows) { this.grows = grows; this.total = 0; this.by = { ride: 0, trick: 0, carve: 0, slide: 0, pick: 0 }; this.n = { trick: 0, chain: 0, slide: 0 }; this.t = 0; this.m = 0; this.mult = 1; this.part = 0; }
  gain(kind, n) { const v = Math.round(n * this.mult); this.by[kind] += v; this.total += v; return v; }
  /** Time and metres pass. Returns the new multiplier when it goes up. */
  ride(dt, metres) { this.t += dt; if (!this.grows) return 0; this.m += metres; this.part += metres; if (this.part >= 1) { const n = Math.floor(this.part); this.part -= n; this.gain('ride', n); } const m = Math.min(10, 1 + .5 * Math.floor(this.t / 30)); if (m > this.mult) { this.mult = m; return m; } return 0; }
}
