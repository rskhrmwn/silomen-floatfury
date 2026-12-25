// How each character stands on the character screen. A pose is a function of time that says where the body, hands and feet are;
// strike() turns that into bone rotations with the same skeleton the ride uses.
//
// Space: the character's own, in metres. +x is their left, +y up, +z towards the camera. Rotations are [pitch, yaw, roll] in radians.
//   e: 0 to 1, how far the character has moved from standing loose into the pose. t: seconds since they walked on.
import * as THREE from 'three';
import { basis } from './rider.js';
import { RELAXED, blend } from './hands.js';
import { lerp, clamp, smooth } from './track.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4();
const rot = r => Q().setFromEuler(E.set(r[0], r[1], r[2], 'YXZ')), mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), sin = Math.sin;
/** Turn that carries the axes (a, b) at rest onto (c, d). */
const turn = (a, b, c, d) => { const f = (u, w) => { u = u.clone().normalize(); const z = u.clone().cross(w).normalize(); return Q().setFromRotationMatrix(M.makeBasis(u, z.clone().cross(u), z)); }; return f(c, d).multiply(f(a, b).invert()); };

// hand: at = wrist, from = the bone the numbers are measured from, elbow = which way the elbow points, fingers and palm = directions, curl, spread, thumb = see hands.js
// foot: at = ankle joint above the sole it stands on, toes = yaw, knee = which way the knee points
// round: take the way below also when the hand does not go to the head
// way: the point a raised hand swings through, out in front of the shoulder, so that it goes round the body and never through it
const WAY = sx => ({ at: [sx * .40, -.20, .46], elbow: [sx * .9, -.9, -.35], fingers: [sx * .25, .15, 1], palm: [-sx, .1, .15] });
const LOOSE = (sx, x = .33) => ({ from: 'Hips', at: [sx * x, .06, .06], elbow: [sx * .5, -.2, -1], fingers: [sx * .1, -1, .15], palm: [-sx, 0, 0] });
const FIST = [1.45, 1.70, .95];
const MUDRA = sx => ({ from: sx < 0 ? 'RightLowerLeg' : 'LeftLowerLeg', at: [sx * -.045, .088, -.075], elbow: [sx * .9, -.3, -.6], fingers: [sx * .42, -.10, 1], palm: [sx * -.05, 1, .1], curl: [[.42, 1.10, .32], .30, .24, .20], thumb: [1.06, .06, .08] });
export const POSES = {
  // one foot rocking the board, a peace sign by the cheek, never quite still
  kiko(t, e) {
    const b = sin(t * 5.2), h = Math.abs(sin(t * 2.6)), rock = .22 + .05 * b;
    return { hips: [-.035 + .012 * b, -.035 - .022 * h, 0], hipsR: [.02, .10, .05], spineR: [.05, .04, -.02], chestR: [.02, -.10 + .03 * b, -.09], headR: [.02 + .05 * h, -.06, .16 + .05 * b],
      right: { at: [-.15, 0, -.02], toes: -.42, knee: [-.25, 0, 1] }, left: { at: [.215, .150 - .0131 * b, .16], toes: .30, pitch: .10, knee: [.35, .1, 1] },
      rightHand: { from: 'Head', at: [-.235, -.085, .20], elbow: [-.9, -.8, -.1], fingers: [.12 + .06 * b, 1, .12], palm: [.15, -.1, 1], curl: [[.02, .04, .02], [.06, .04, .02], FIST, FIST], spread: .17, thumb: [.30, .42, .85] },
      leftHand: { from: 'Hips', at: [.270, .120, .02], elbow: [1, .1, -.55], fingers: [-.40, -.75, .55], palm: [-.70, -.1, -.65], curl: [FIST, FIST, FIST, FIST], thumb: [1.25, .24, .12] },
      board: { at: [.47, .150, .16], r: [0, .06, rock] } };
  },
  // weight on one leg, two fingers at the visor, the coat doing the talking
  aero(t, e) {
    const b = sin(t * 1.3), look = .30 * smooth(-.2, .9, sin(t * .55 + .4));
    return { hips: [-.055, -.022 + .003 * b, 0], hipsR: [0, .22, -.075], spineR: [-.02, .16, .0], chestR: [-.06 + .012 * b, .04, .07], headR: [-.05 - .02 * b, -.22 + look, -.06],
      right: { at: [-.115, 0, -.02], toes: -.25, knee: [-.2, 0, 1] }, left: { at: [.235, 0, .13], toes: .62, knee: [.55, 0, 1] },
      leftHand: { from: 'Head', at: [.225, -.045, .215], elbow: [1, -.35, -.05], fingers: [-.72, .62, -.22], palm: [-.55, -.2, -.8], curl: [.06, .10, FIST, FIST], thumb: [.30, .42, .85] },
      rightHand: { from: 'Hips', at: [-.335, -.015, .05], elbow: [-.9, 0, -.8], fingers: [.05, -1, .22], palm: [1, .05, -.25], curl: [.20, .32, .42, .52] },
      coat: [.10 + .05 * sin(t * 1.7) + .025 * sin(t * 4.1), 0, .06 * sin(t * 1.25)], hood: .03 * sin(t * 1.7), board: { at: [.60, .39, -.22], r: [0, .5, Math.PI / 2 - .06] } };
  },
  // balanced on the wheel as if it were a doorstep, one hand in the pocket, the other considering you
  rome(t, e) {
    const b = sin(t * 1.1), k = .035 * sin(t * .8) + .015 * sin(t * 1.9), nod = Math.max(0, sin(t * .62)) ** 6;
    return { ride: true, hips: [-.02 - k * .5, -.045 + .004 * b, 0], hipsR: [0, -.10, k * .4], spineR: [-.03, -.04, -.02], chestR: [-.07 + .015 * b, .06, -.035 - k * .5], headR: [.06 + .10 * nod, .10, .05],
      right: { at: [-.245, 0, 0], toes: -.30, knee: [-.35, 0, 1] }, left: { at: [.245, 0, 0], toes: .30, knee: [.35, 0, 1] },
      rightHand: { from: 'Head', at: [-.125, -.135 + .006 * sin(t * 1.6), .28], elbow: [-1.1, -.65, 1.05], fingers: [.55, .80, -.10], palm: [.45, -.2, -.85], curl: [.55, .85, 1.05, 1.2], thumb: [.25, -.05, .30] },
      leftHand: { from: 'Hips', at: [.335, .0, .05], elbow: [.9, 0, -.8], fingers: [-.05, -1, .20], palm: [-1, .05, -.2], curl: [.24, .36, .46, .55] },
      board: { at: [0, .146, 0], r: [0, 0, k] } };
  },
  // sitting on a board that has stopped bothering with the ground
  zen(t, e) {
    const f = .46 * e + .045 * sin(t * 1.35) * e, b = sin(t * 1.35 - .9), y = f + .195;
    return { sit: true, hips: [0, y + .115, -.02], hipsR: [-.04, 0, .012 * b], spineR: [.02, 0, 0], chestR: [.03 + .02 * b, 0, 0], headR: [.04 + .02 * b, 0, 0], shut: sin(t * .45 - .6) > -.55,
      right: { free: [.115, y + .075, .235], toe: [1, -.10, .35], up: [0, .75, .65], knee: [-1, .05, .55] }, left: { free: [-.105, y + .095, .305], toe: [-1, -.10, .30], up: [0, .75, .65], knee: [1, .05, .55] },
      rightHand: MUDRA(-1), leftHand: MUDRA(1),
      coat: [-.05, 0, 0], board: { at: [0, f + .146, .03], r: [.02 * b, 0, .03 * sin(t * .9)], spin: 5 } };
  },
  // two fingers at the frames, the cape finishing the sentence
  cato(t, e) {
    const b = sin(t * 1.2), look = .16 * sin(t * .5 + .6);
    return { hips: [.045, -.018 + .003 * b, 0], hipsR: [0, -.20, .06], spineR: [-.02, -.12, 0], chestR: [-.05 + .012 * b, -.04, -.05], headR: [.07 - .02 * b, .14 + look, .05],
      left: { at: [.125, 0, -.02], toes: .25, knee: [.2, 0, 1] }, right: { at: [-.235, 0, .12], toes: -.55, knee: [-.5, 0, 1] },
      rightHand: { from: 'Head', at: [-.205, -.075, .215], elbow: [-1, -.45, .05], fingers: [.72, .66, -.22], palm: [.55, -.2, -.8], curl: [.06, .12, FIST, FIST], thumb: [.30, .42, .85] },
      leftHand: { from: 'Hips', at: [.30, -.03, .06], elbow: [.9, 0, -.8], fingers: [-.05, -1, .22], palm: [-1, .05, -.25], curl: [.20, .32, .42, .52] },
      board: { at: [.62, .39, -.10], r: [0, .5, Math.PI / 2 - .06] } };
  },
  // a very good moustache, checked once more
  dario(t, e) {
    const b = sin(t * 1.6), tw = sin(t * 4.6) * smooth(-.1, .5, sin(t * .8)), brow = .05 * sin(t * .7);
    return { hips: [-.05, -.022 + .004 * b, 0], hipsR: [0, .16, -.06], spineR: [-.02, .08, 0], chestR: [-.05 + .014 * b, .03, .05], headR: [-.03 + .01 * b, -.05 + brow, .07],
      right: { at: [-.135, 0, -.02], toes: -.30, knee: [-.2, 0, 1] }, left: { at: [.225, 0, .12], toes: .55, knee: [.5, 0, 1] },
      leftHand: { from: 'Head', at: [.205, -.055 + .004 * tw, .265], elbow: [1, -.65, .25], fingers: [-.80, .62 + .10 * tw, -.26], palm: [-.45, -.25, -.85], curl: [[.50, .62, .30], [.80, .95, .5], [1.1, 1.2, .7], [1.2, 1.3, .8]], thumb: [.55, .30, .35] },
      rightHand: { from: 'Hips', at: [-.292, .115, .02], elbow: [-1, .1, -.55], fingers: [.40, -.75, .55], palm: [.70, -.1, -.65], curl: [FIST, FIST, FIST, FIST], thumb: [1.25, .24, .12] },
      board: { at: [.64, .39, -.20], r: [0, .5, Math.PI / 2 - .06] } };
  },
  // race face on, arm up, engine running
  jett(t, e) {
    const b = sin(t * 3.4), pump = Math.max(0, sin(t * 1.7)) ** 3;
    return { hips: [.02, -.045 - .010 * Math.abs(b), 0], hipsR: [.02, -.10, .02], spineR: [.0, -.06, 0], chestR: [-.05 + .015 * b, -.06, .05], headR: [-.02, .10, -.05 + .02 * b],
      right: { at: [-.225, 0, .02], toes: -.42, knee: [-.45, 0, 1] }, left: { at: [.225, 0, .0], toes: .42, knee: [.45, 0, 1] },
      rightHand: { from: 'Head', at: [-.335 + .02 * pump, .035 + .035 * pump, .06], elbow: [-1, -.25, .05], fingers: [.30, 1, -.05], palm: [.95, 0, .25], curl: [FIST, FIST, FIST, FIST], thumb: [1.25, .24, .12] },
      leftHand: { from: 'Hips', at: [.265, .155, .01], elbow: [1, .1, -.55], fingers: [-.40, -.75, .55], palm: [-.70, -.1, -.65], curl: [FIST, FIST, FIST, FIST], thumb: [1.25, .24, .12] },
      board: { at: [.62, .39, -.20], r: [0, .5, Math.PI / 2 - .06] } };
  },
  // on the wheel without seeming to notice, fist in palm, and now and then a small bow
  kenji(t, e) {
    const b = sin(t * 1.0), k = .022 * sin(t * .75) + .010 * sin(t * 1.7), bow = smooth(.55, 1, sin(t * .55 - .3));
    return { ride: true, hips: [-k * .5, -.030 + .003 * b, -.02 * bow], hipsR: [.05 * bow, 0, k * .4], spineR: [.10 * bow, 0, 0], chestR: [-.03 + .014 * b + .19 * bow, 0, -k * .6], headR: [.02 + .34 * bow, 0, 0],
      right: { at: [-.245, 0, 0], toes: -.22, knee: [-.35, 0, 1] }, left: { at: [.245, 0, 0], toes: .22, knee: [.35, 0, 1] },
      rightHand: { from: 'Chest', round: 1, at: [-.150, .085, .395], elbow: [-1, -.62, .15], fingers: [1, .05, .10], palm: [0, -.1, -1], curl: [FIST, FIST, FIST, FIST], thumb: [1.0, .30, .30] },
      leftHand: { from: 'Chest', round: 1, at: [.048, -.015, .430], elbow: [1, -.62, .15], fingers: [-.10, 1, .02], palm: [-1, -.05, -.05], curl: [.10, .10, .12, .16], thumb: [.35, .10, .30] },
      board: { at: [0, .146, 0], r: [0, 0, k] } };
  },
  // the floor is hers, so is the sky
  lola(t, e) {
    const b = sin(t * 3.6), c = Math.cos(t * 3.6);
    return { hips: [-.045 + .028 * b, -.030 + .012 * c * c, 0], hipsR: [0, .12, -.05 + .075 * b], spineR: [0, .06, .01 - .03 * b], chestR: [-.05, .03, .05 - .05 * b], headR: [-.02, -.04 + .05 * b, .05 - .03 * b],
      right: { at: [-.125, 0, -.01], toes: -.25, knee: [-.2, 0, 1] }, left: { at: [.225, 0, .12], toes: .55, knee: [.45, .1, 1] },
      rightHand: { from: 'Head', at: [-.290 - .015 * b, .165 + .02 * c, .11], elbow: [-1, -.1, -.05], fingers: [-.28 - .06 * b, 1, .08], palm: [.35, -.1, 1], curl: [[.02, .03, .02], FIST, FIST, FIST], thumb: [.50, .30, .75] },
      leftHand: { from: 'Hips', at: [.245, .125, .03], elbow: [1, .1, -.45], fingers: [-.40, -.75, .55], palm: [-.70, -.1, -.65], curl: [FIST, FIST, FIST, FIST], thumb: [1.25, .24, .12] },
      board: { at: [.66, .39, -.18], r: [0, .5, Math.PI / 2 - .06] } };
  },
  // hi. yes, you. keep up
  mika(t, e) {
    const b = sin(t * 2.2), w = sin(t * 8.4) * smooth(.0, .35, sin(t * .9 + .5));
    return { hips: [.03, -.014 + .004 * b, 0], hipsR: [0, -.08, .035], spineR: [-.01, -.03, 0], chestR: [-.03 + .012 * b, 0, -.04], headR: [.0, .02 + .04 * b, -.13],
      left: { at: [.115, 0, -.01], toes: -.10, knee: [.1, 0, 1] }, right: { at: [-.155, 0, .09], toes: .22, knee: [0, 0, 1] },
      rightHand: { from: 'Head', at: [-.310 + .018 * w, -.070, .195], elbow: [-1, -.85, -.05], fingers: [-.05 + .34 * w, 1, .10], palm: [.10, -.1, 1], curl: [.06, .05, .07, .12], spread: .10, thumb: [.10, -.25, .10] },
      leftHand: { from: 'Hips', at: [.315, .045, .075], elbow: [1, .1, -.70], fingers: [-.18, -.95, .30], palm: [-1, .05, -.15], curl: [.35, .45, .55, .65] },
      board: { at: [.58, .39, -.20], r: [0, .5, Math.PI / 2 - .06] } };
  },
  // last look of the show
  nova(t, e) {
    const b = sin(t * 1.0), look = .20 * smooth(-.3, .8, sin(t * .5));
    return { hips: [-.065, -.030 + .003 * b, 0], hipsR: [0, .20, -.085], spineR: [-.03, .10, .01], chestR: [-.09 + .012 * b, .04, .085], headR: [-.05 - .02 * b, -.16 + look, -.02],
      right: { at: [-.120, 0, -.05], toes: -.35, knee: [-.25, 0, 1] }, left: { at: [.110, 0, .22], toes: .12, knee: [.15, .1, 1] },
      rightHand: { from: 'Hips', at: [-.225, .150, .02], elbow: [-1, .1, -.45], fingers: [.40, -.75, .55], palm: [.70, -.1, -.65], curl: [FIST, FIST, FIST, FIST], thumb: [1.25, .24, .12] },
      leftHand: { from: 'Hips', at: [.400, .020 + .008 * b, -.02], elbow: [.9, .1, -.8], fingers: [.30, -1, .22], palm: [-.9, -.1, -.25], curl: [.10, .20, .30, .40], thumb: [.35, .05, .20] },
      board: { at: [.74, .39, -.26], r: [0, .5, Math.PI / 2 - .06] } };
  },
  // everyone is invited
  remy(t, e) {
    const b = sin(t * 4.2), h = Math.abs(sin(t * 2.1)), up = .025 * h, arm = sx => ({ from: 'Chest', at: [sx * .435, .055 + up + .012 * b * sx, .235], elbow: [sx * .7, -1, -.35], fingers: [sx * .62, .38, .72], palm: [sx * -.10, 1, .22], curl: [.10, .16, .22, .30], spread: .05, thumb: [.10, -.20, .15] });
    return { hips: [0, -.030 - .016 * h, 0], hipsR: [0, .04 * sin(t * 2.1), 0], spineR: [-.04, 0, 0], chestR: [-.10 - .02 * h, 0, .035 * sin(t * 2.1)], headR: [-.05 + .05 * h, .10 * sin(t * 1.05), -.05 * sin(t * 2.1)],
      right: { at: [-.185, 0, .02], toes: -.35, knee: [-.35, 0, 1] }, left: { at: [.185, 0, .02], toes: .35, knee: [.35, 0, 1] },
      rightHand: arm(-1), leftHand: arm(1), board: { at: [.66, .39, -.30], r: [0, .5, Math.PI / 2 - .06] } };
  },
  // a kiss for the back row
  ruby(t, e) {
    const b = sin(t * 1.3), k = smooth(.15, .75, sin(t * 1.15 - 1.0)), m = (a, b) => a.map((v, i) => lerp(v, b[i], k));
    return { hips: [-.055, -.022 + .003 * b, 0], hipsR: [0, .20, -.07], spineR: [-.02, .08, .01], chestR: [-.05 + .012 * b + .03 * k, .02, .06], headR: [-.03 - .05 * k, -.10, .07 - .05 * k], shut: k < .25 && sin(t * 1.15 - 1.0) > -.75,
      right: { at: [-.105, 0, -.02], toes: -.25, knee: [-.2, 0, 1] }, left: { at: [.135, 0, .15], toes: .35, knee: [.35, .1, 1] },
      rightHand: { from: 'Head', at: m([-.135, -.085, .315], [-.225, -.085, .430]), elbow: [-1, -.80, .30], fingers: m([.62, .72, -.42], [.62, .40, .68]), palm: m([.35, -.35, -1], [-.10, 1, -.45]), curl: [.12, .16, .22, .28], thumb: [.35, .20, .25] },
      leftHand: { from: 'Hips', at: [.335, -.045, .09], elbow: [1, .1, -.6], fingers: [-.10, -1, .25], palm: [-1, 0, -.2], curl: [.18, .28, .38, .48] },
      board: { at: [.70, .39, -.24], r: [0, .5, Math.PI / 2 - .06] } };
  },
};

/** Put the rig into its pose. board and wheel are the meshes to stand beside it. */
export function strike(rig, t, dt, board, wheel) {
  const R = rig.rest, D = rig.D, P = rig.P, e = 1 - Math.pow(1 - clamp((t - .12) / .75, 0, 1), 3), p = (POSES[rig.who.pose] || POSES.kiko)(t, e), kl = rig.kl, on = p.ride ? .195 : 0;
  const drop = -.10 * Math.exp(-t * 5.5) * Math.cos(t * 13);                                   // they land into the pose and settle
  const fk = (n, q) => { const u = rig.parent[n]; D[n] = q; P[n] = R[n].p.clone().sub(R[u].p).applyQuaternion(D[u]).add(P[u]); };
  D.Hips = rot(p.hipsR); P.Hips = p.sit ? V(...p.hips) : V(p.hips[0], on + R.Hips.p.y + p.hips[1] * kl + drop, p.hips[2]);
  fk('Spine', rot(p.spineR)); fk('Chest', rot(p.chestR)); const head = rot(p.headR); fk('Neck', D.Chest.clone().slerp(head, .5)); fk('Head', head);
  for (const [n, sx] of [['Right', -1], ['Left', 1]]) {
    const f = n === 'Right' ? p.right : p.left, up = V(0, 1, 0), z = V(0, 0, 1); fk(n + 'UpperLeg', D.Hips);
    const q = f.free ? turn(z, up, V(...f.toe), V(...f.up)) : rot([f.pitch || 0, f.toes, 0]), at = f.free ? V(...f.free) : V(f.at[0], on + f.at[1] + rig.sole, f.at[2]);
    rig.ik(n + 'UpperLeg', n + 'LowerLeg', n + 'Foot', at, rig.L.ul, rig.L.ll, V(...f.knee), z); D[n + 'Foot'] = D[n + 'Toes'] = q;
    const h = n === 'Right' ? p.rightHand : p.leftHand, up2 = h.from === 'Head', round = up2 || h.round, loose = LOOSE(sx, rig.who.loose), way = WAY(sx), k = p.sit ? 1 : clamp((t - (round ? .10 : .16)) / (round ? .95 : .7), 0, 1), u = k * k * (3 - 2 * k);
    fk(n + 'Shoulder', D.Chest.clone().multiply(rot([0, 0, sx * (up2 ? lerp(-.06, .20, u) : -.06)]))); fk(n + 'UpperArm', D[n + 'Shoulder']);
    const base = /Leg/.test(h.from) ? D.Hips : D[h.from], palm = (q, o) => q.clone().multiply(turn(V(sx, 0, 0), V(0, -1, 0), V(...o.fingers), V(...o.palm).addScalar(1e-4))), end = V(...h.at).applyQuaternion(base).add(P[h.from]), v = 1 - u;
    const a = V(...loose.at).applyQuaternion(D.Hips).add(P.Hips), ea = V(...loose.elbow).normalize(), eb = V(...h.elbow).normalize(), qa = palm(D.Hips, loose), qb = palm(base, h);
    if (round) {                                                                                 // hanging, out in front, up to the face: one round swing
      const m = V(...way.at).applyQuaternion(D.Chest).add(P[n + 'UpperArm'].clone().sub(V(sx * .2, 0, 0).applyQuaternion(D.Chest))), qm = palm(D.Chest, way), em = V(...way.elbow).normalize();
      a.multiplyScalar(v * v).addScaledVector(m, 2 * u * v).addScaledVector(end, u * u); ea.multiplyScalar(v * v).addScaledVector(em, 2 * u * v).addScaledVector(eb, u * u); qa.slerp(qm, u).slerp(qm.slerp(qb, u), u);
    } else { a.lerp(end, u); a.addScaledVector(V(sx, 0, 0).applyQuaternion(D.Hips), .07 * Math.sin(Math.PI * u) * (p.sit ? 0 : 1)); ea.lerp(eb, u); qa.slerp(qb, u); }
    rig.ik(n + 'UpperArm', n + 'LowerArm', n + 'Hand', a, rig.L.ua, rig.L.la, ea.applyQuaternion(D.Chest), V(0, -.35, -1).normalize()); D[n + 'Hand'] = qa;
    rig.hands.set(n, blend(RELAXED, h, u));
  }
  const c = p.coat || [.03 * sin(t * 1.6), 0, .02 * sin(t * 1.1)]; D.Coat = D.Hips.clone().multiply(rot(c)); D.Hood = D.Chest.clone().multiply(rot([p.hood || .02 * sin(t * 2), 0, 0]));
  const sw = rot([.05 * sin(t * 2.6), 0, .10 * sin(t * 2.6 + .6)]); D.Charm = D.Hips.clone().multiply(sw); D.Charm2 = D.Hips.clone().multiply(sw);
  rig.write(); rig.root.scale.set(1, 1, 1); rig.look(p.shut ? 'blink' : null, dt);
  board.position.set(...p.board.at); board.quaternion.copy(rot(p.board.r)); if (p.board.spin) wheel.rotation.x += dt * p.board.spin; wheel.scale.set(1, 1, 1);
  return p;
}
