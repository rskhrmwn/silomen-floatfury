// What riders and boards are good at, and what that does to the ride. No dependencies, so rivals and companions can use it too:
//   const r = new Ride(); r.tune = tuneFor(character, board);
//
// Every rider in characters.js and every board in boards.js has `stats`, each from 1 to 10.
// Riders: 5 is average and everyone adds up to 25, so nobody is simply better. Boards: Original is 4 in everything, and each tier adds up to more than the one before.
export const STATS = [
  { id: 'speed', name: 'Speed' },          // top speed, push, top speed on nitro
  { id: 'carve', name: 'Carving' },        // deeper lean, keeps speed through bends, linked carves push the board on and stay linked for longer
  { id: 'turn', name: 'Turning' },         // tighter turns, quicker to change direction
  { id: 'grip', name: 'Stability' },       // holds the line at high speed, wobbles less, takes harder knocks before a fall
  { id: 'air', name: 'Air' },              // higher jumps, faster spins and tricks, more forgiving landings
];
const RIDER = 5, BOARD = 4, SHARE = .6;    // the middle of each scale, and how much a point on a board counts next to a point on a rider
/** The numbers physics.js rides with. A rider of all fives on the Original board gets the plain ride. */
export function tuneFor(c, b) {
  const e = {}; for (const { id } of STATS) e[id] = (c?.stats?.[id] ?? RIDER) - RIDER + SHARE * ((b?.stats?.[id] ?? BOARD) - BOARD);
  const k = 1 + .018 * e.speed;
  return {
    speed: k, top: 31 * k, nitroTop: 38 * k, push: 1 + .03 * e.speed,
    lean: 1 + .02 * e.carve, keep: 1 - .08 * e.carve, pump: .10 * e.carve, link: 2.3 * (1 + .06 * e.carve),
    turn: 1 + .035 * e.turn, quick: 1 + .05 * e.turn,
    hold: 1 + .035 * e.grip, grip: 1 + .06 * e.grip, slip: Math.max(0, -e.grip) / 4, calm: 1 + .08 * e.grip, tough: 1 + .04 * e.grip,
    pop: 1 + .025 * e.air, spin: 1 + .035 * e.air, flick: 1 + .035 * e.air, land: 1.05 + .035 * e.air,
  };
}
export const PLAIN = tuneFor();
