// The board roster. Every board is modelled in code by the functions in js/boards/, built the first time it is asked for.
// To add one: write a function there that returns a Forge, and give it an entry here and a picture in assets/boards/<id>.jpg.
//
// tier:  stock, common, rare or special: the colour of its card and label
// stats: how it rides, 1 to 10; the five add up to 20, 24, 32 and 42 by tier. See js/stats.js
// flame: colours of the nitro jets, [outer, core], and of the light on the road
// trail: colours of the light it leaves on the road at speed, [near, far], and how long that is in metres
export const TIERS = { stock: 'Original', common: 'Common', rare: 'Rare', special: 'Special' };
export const BOARDS = [
  { id: 'original', name: 'Original', tier: 'stock', line: 'Where everyone starts.', stats: { speed: 4, carve: 4, turn: 4, grip: 4, air: 4 } },
  { id: 'timber', name: 'Timber', tier: 'common', line: 'Bent maple, brass and one good tyre.', stats: { speed: 4, carve: 7, turn: 5, grip: 4, air: 4 }, from: () => import('./boards/common.js') },
  { id: 'gator', name: 'Gator', tier: 'common', line: 'Thick hide. Bites the road.', stats: { speed: 4, carve: 4, turn: 4, grip: 8, air: 4 }, from: () => import('./boards/common.js') },
  { id: 'overtime', name: 'Overtime', tier: 'common', line: 'Borrowed from the night shift.', stats: { speed: 7, carve: 4, turn: 4, grip: 5, air: 4 }, from: () => import('./boards/common.js') },
  { id: 'jelly', name: 'Jelly', tier: 'common', line: 'Nothing to hide.', stats: { speed: 4, carve: 4, turn: 5, grip: 4, air: 7 }, from: () => import('./boards/common.js') },
  { id: 'ronin', name: 'Ronin', tier: 'rare', line: 'Folded steel, still warm from the forge.', stats: { speed: 6, carve: 8, turn: 7, grip: 6, air: 5 }, from: () => import('./boards/rare.js'), flame: [[2.9, .42, .03], [3.6, 2.2, .7], [.75, .14, .01]], trail: [[2.4, .50, .04], [.9, .02, .02], 1.5] },
  { id: 'zero', name: 'Zero', tier: 'rare', line: 'A wheel with nothing in the middle.', stats: { speed: 8, carve: 5, turn: 6, grip: 7, air: 6 }, from: () => import('./boards/rare.js'), flame: [[1.0, .16, 2.9], [1.4, 2.4, 3.6], [.22, .05, .75]], trail: [[.05, 1.3, 2.2], [.8, .10, 2.0], 1.5] },
  { id: 'supernova', name: 'Supernova', tier: 'special', line: 'Someone caught a star and put a deck on it.', stats: { speed: 9, carve: 8, turn: 8, grip: 9, air: 8 }, from: () => import('./boards/special.js'), flame: [[2.6, .22, .95], [3.8, 2.2, .8], [.65, .10, .22]], trail: [[3.0, 1.2, .22], [1.5, .08, 1.3], 2.6] },
];
export const boardById = id => BOARDS.find(b => b.id === id) || BOARDS[0];
const KEY = 'ff.board', built = {};
export const chosenBoard = () => { try { return boardById(localStorage.getItem(KEY)); } catch { return BOARDS[0]; } };
export const chooseBoard = id => { try { localStorage.setItem(KEY, id); } catch {} };
/** The model of a board: { root, wheel, step(dt, { v, boost }) }. */
export const forge = b => built[b.id] ??= b.from().then(m => { const f = m[b.id](); f.root.rotation.y = -Math.PI / 2; return { root: f.root, wheel: f.wheel, step(dt, s) { f.time.value = (f.time.value + dt) % 600; f.tick?.(dt, s); } }; }).catch(e => { delete built[b.id]; throw e; });
