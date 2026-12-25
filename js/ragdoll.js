// Falls. The body is a set of joints held together by bones, thrown with the speed of the ride and stopped by the real ground, so where it
// goes is physics. What makes it a person and not a puppet is that it has muscles: at every moment it has a posture in mind (reach for the
// ground, tuck and roll, spread out to slide, lie, get up) and each joint pulls towards that posture as hard as a body could.
//
//   fly:   turns towards the fall, eyes up, arms out to meet the ground
//   roll:  the arms give, the chin goes down and the body rolls over one shoulder (fast falls only)
//   slide: arms and legs open out and friction does the rest
//   lie:   a breath on the ground
//   rise:  up onto a hand, a knee, both feet. The board rolls back to them, and the ride goes on from there
import * as THREE from 'three';
import { height, fence, nearest, wallAt, at, HALF, clamp, lerp, smooth } from './track.js';
import { basis } from './rider.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), M = new THREE.Matrix4(), UP = V(0, 1, 0);
const frame = (y, z) => { y = y.clone().normalize(); z = z.clone().addScaledVector(y, -z.dot(y)); if (z.lengthSq() < 1e-6) z.set(.3, .2, 1).addScaledVector(y, -(y.x * .3 + y.y * .2 + y.z)); z.normalize(); return Q().setFromRotationMatrix(M.makeBasis(y.clone().cross(z), y, z)); };
const turnX = a => Q().setFromAxisAngle(V(1, 0, 0), a);
const J = { hip: 'Hips', mid: 'Chest', neck: 'Neck', head: 'Head', Ls: 'LeftUpperArm', Rs: 'RightUpperArm', Le: 'LeftLowerArm', Re: 'RightLowerArm', Lh: 'LeftHand', Rh: 'RightHand', Lp: 'LeftUpperLeg', Rp: 'RightUpperLeg', Lk: 'LeftLowerLeg', Rk: 'RightLowerLeg', Lf: 'LeftFoot', Rf: 'RightFoot' }, KEYS = Object.keys(J), N = KEYS.length, AT = Object.fromEntries(KEYS.map((k, i) => [k, i]));
const RAD = { hip: .15, mid: .16, neck: .12, head: .15, Ls: .10, Rs: .10, Le: .065, Re: .065, Lh: .045, Rh: .045, Lp: .12, Rp: .12, Lk: .075, Rk: .075, Lf: .085, Rf: .085 };
const MASS = { hip: 11, mid: 12, neck: 6, head: 5, Ls: 4, Rs: 4, Lp: 6.5, Rp: 6.5, Lk: 4, Rk: 4, Le: 2.2, Re: 2.2, Lh: 1.2, Rh: 1.2, Lf: 1.6, Rf: 1.6 }, TOTAL = KEYS.reduce((a, k) => a + MASS[k], 0);
const LIMB = /^[LR][ehkf]$/, G = 12.5, HZ = 200;

// ---- postures in the body's own space: hips at the origin, y up the spine, z the way the chest faces, x to the body's left.
// bend: the back, in radians forward. nod: the head. hands: from the shoulder, feet: from the hip joint, in arm and leg lengths. elbow, knee: which way they point.
const POSTURE = {
  reach: { bend: .12, nod: -.45, hands: [[.10, .52, .66], [-.16, .40, .72]], elbow: [.75, -.35, .1], feet: [[.12, -.84, -.30], [-.10, -.70, -.52]], knee: [.25, .1, 1] },
  give: { bend: .55, nod: .35, hands: [[.12, .34, .42], [-.08, .16, .40]], elbow: [.9, -.3, .1], feet: [[.06, -.62, .20], [-.05, -.52, .24]], knee: [.2, .1, 1] },
  tuck: { bend: 1.15, nod: .75, hands: [[-.10, -.36, .52], [.10, -.30, .50]], elbow: [.8, -.4, .1], feet: [[.03, -.36, .42], [-.04, -.30, .46]], knee: [.22, .5, 1] },
  open: { bend: .16, nod: .30, hands: [[.72, .34, .22], [-.78, -.22, .24]], elbow: [.4, -.8, -.4], feet: [[.26, -.88, .08], [-.20, -.62, .34]], knee: [.5, .1, 1] },
  back: { bend: .10, nod: .16, hands: [[.52, -.62, .02], [-.62, .16, .10]], elbow: [.7, -.4, -.5], feet: [[.18, -.94, .02], [-.14, -.66, .36]], knee: [.35, .1, 1] },
  front: { bend: .02, nod: -.06, hands: [[.44, .46, .22], [-.52, -.36, .10]], elbow: [.9, -.2, -.1], feet: [[.16, -.95, .0], [-.22, -.74, .22]], knee: [.8, .1, .7] },
};
// ---- getting up, step by step, in the space of the ground: z = where they face, y = height, in metres for a .82 m leg
// hip, lean (of the back, forward), hands: a place, or null for hanging loose; feet: ankles
const FROM_BACK = [
  { t: .46, hip: [0, .16, 0], lean: -.18, nod: .35, hands: [[.20, .36, .34], [-.30, .06, -.24]], feet: [[.13, .10, .56], [-.15, .10, .40]] },
  { t: .40, hip: [.02, .36, .20], lean: .60, nod: -.05, hands: [[.17, .52, .52], [-.32, .06, .12]], feet: [[.14, .10, .50], [-.15, .12, -.14]] },
], FROM_FRONT = [
  { t: .46, hip: [0, .38, -.30], lean: 1.22, nod: -.35, hands: [[.23, .06, .36], [-.23, .06, .34]], feet: [[.13, .13, -.62], [-.14, .13, -.60]] },
  { t: .42, hip: [0, .44, .02], lean: .72, nod: -.20, hands: [[.18, .52, .40], [-.30, .06, .38]], feet: [[.14, .10, .34], [-.14, .13, -.36]] },
], UPRIGHT = [
  { t: .40, hip: [0, .66, .10], lean: .74, nod: -.25, hands: [[.19, .50, .34], [-.19, .50, .32]], feet: [[.14, .10, .24], [-.17, .10, .04]] },
  { t: .42, hip: [0, .885, .12], lean: .10, nod: 0, hands: [null, null], feet: [[.14, .10, .20], [-.17, .10, .08]] },
];

export class Ragdoll {
  constructor(rig) {
    this.rig = rig; const p = k => rig.rest[J[k]].p, link = (a, b, s = 1, min = 0) => ({ a, b, l: p(a).distanceTo(p(b)), s, min }); this.on = false;
    this.links = [['hip', 'mid'], ['mid', 'neck'], ['hip', 'Lp'], ['hip', 'Rp'], ['Lp', 'Rp'], ['mid', 'Lp'], ['mid', 'Rp'], ['neck', 'Ls'], ['neck', 'Rs'], ['Ls', 'Rs'], ['mid', 'Ls'], ['mid', 'Rs'], ['neck', 'head'], ['Ls', 'Le'], ['Rs', 'Re'], ['Le', 'Lh'], ['Re', 'Rh'], ['Lp', 'Lk'], ['Rp', 'Rk'], ['Lk', 'Lf'], ['Rk', 'Rf']].map(([a, b]) => link(a, b));
    // how far joints fold: closer than this share of the straight length they push back
    for (const [a, b, k] of [['hip', 'neck', .74], ['Lp', 'Lf', .42], ['Rp', 'Rf', .42], ['Ls', 'Lh', .36], ['Rs', 'Rh', .36], ['head', 'Ls', .80], ['head', 'Rs', .80], ['head', 'mid', .80], ['Lk', 'Rk', .55], ['Lk', 'neck', .46], ['Rk', 'neck', .46], ['Lf', 'Rf', .55], ['Lh', 'Rh', .10]]) this.links.push({ ...link(a, b, .6), min: k });
    this.goal = KEYS.map(() => V()); this.shape = {}; for (const n in POSTURE) this.shape[n] = this.posture(POSTURE[n]); this.R = Q(); this.w = V();
  }
  /** Joint positions for a body with its hips at `at`, turned by q. Shared by the postures and the steps of getting up. */
  figure({ at = V(), q = Q(), bend = 0, nod = 0, hand, foot, elbow = [.8, -.3, -.2], knee = [.2, .1, 1] }) {
    const R = this.rig.rest, rp = k => R[J[k]].p, L = this.rig.L, o = {}, rel = (a, b, r) => rp(a).clone().sub(rp(b)).applyQuaternion(r), low = q.clone().multiply(turnX(bend * .35)), top = q.clone().multiply(turnX(bend)), hd = q.clone().multiply(turnX(bend + nod));
    o.hip = at.clone(); o.mid = rel('mid', 'hip', low).add(o.hip); o.neck = rel('neck', 'mid', top).add(o.mid); o.head = rel('head', 'neck', top.clone().slerp(hd, .6)).add(o.neck);
    const two = (a, b, l1, l2, pole) => { const d = b.clone().sub(a), l = clamp(d.length(), Math.abs(l1 - l2) + .03, (l1 + l2) * .995); d.normalize(); const c = clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1), pp = pole.addScaledVector(d, -pole.dot(d)).normalize(); return [a.clone().addScaledVector(d, l1 * c).addScaledVector(pp, l1 * Math.sqrt(1 - c * c)), a.clone().addScaledVector(d, l)]; };
    for (const [s, sx, i] of [['L', 1, 0], ['R', -1, 1]]) {
      o[s + 's'] = rel(s + 's', 'mid', top).add(o.mid); o[s + 'p'] = rel(s + 'p', 'hip', q).add(o.hip);
      [o[s + 'e'], o[s + 'h']] = two(o[s + 's'], hand(i, o[s + 's'], top), L.ua, L.la, V(sx * elbow[0], elbow[1], elbow[2]).applyQuaternion(top)); [o[s + 'k'], o[s + 'f']] = two(o[s + 'p'], foot(i, o[s + 'p'], q), L.ul, L.ll, V(sx * knee[0], knee[1], knee[2]).applyQuaternion(q));
    }
    return KEYS.map(k => o[k]);
  }
  posture(p) { const L = this.rig.L, a = L.ua + L.la, l = L.ul + L.ll; return this.figure({ bend: p.bend, nod: p.nod, elbow: p.elbow, knee: p.knee, hand: (i, s) => V(...p.hands[i]).multiplyScalar(a).applyQuaternion(turnX(p.bend * .5)).add(s), foot: (i, h) => V(...p.feet[i]).multiplyScalar(l).add(h) }); }

  /** Let go: joints start where the rig has them. m = world matrix of the rig, v = speed, side = the shoulder they go over, 1 left or -1 right */
  start(m, v, side) {
    this.p = {}; this.o = {}; const h = 1 / HZ, lead = v.clone().setY(0); this.dir = lead.lengthSq() > .04 ? lead.normalize() : V(0, 0, 1).transformDirection(m); this.side = side; const c = this.rig.P.Hips.clone().applyMatrix4(m), trip = UP.clone().cross(this.dir).multiplyScalar(1.1 + v.length() * .05);        // the board stops first, so the feet do too
    for (const k in J) { const q = (this.rig.P[J[k]] || this.rig.rest[J[k]].p).clone().applyMatrix4(m), u = v.clone().add(trip.clone().cross(q.clone().sub(c))); this.p[k] = q; this.o[k] = q.clone().addScaledVector(u, -h); }
    this.shape.now = this.shape.reach.map(g => g.clone()); this.R.copy(Q().setFromRotationMatrix(M.extractRotation(m)).multiply(this.rig.D.Chest)); this.on = true; this.t = this.acc = this.hit = 0; this.v = v.clone(); this.hint = -1; this.phase = 'fly'; this.pt = 0; this.touch = 0; this.speed0 = v.length(); this.still = 0; this.done = false; this.brace = 0; this.feetFlat = 0;
  }
  to(phase) { this.phase = phase; this.pt = 0; }
  step(dt) {
    this.rig.adt = dt; this.pt += dt; this.t += dt; if (this.phase === 'rise') { this.rise(dt); return this.p.hip; }
    this.think(dt); this.verge(dt); this.acc += Math.min(dt, .05); const h = 1 / HZ; while (this.acc >= h) { this.acc -= h; this.sub(h); }
    this.v = this.p.hip.clone().sub(this.o.hip).divideScalar(h); return this.p.hip;
  }
  /** Decide what the body is trying to do. */
  think(dt) {
    const sp = this.w && this.cv ? Math.hypot(this.cv.x, this.cv.z) : this.speed0, S = this.shape; let a = S.reach, b = S.reach, k = 0; this.roll = 0; this.grip = 7.5; this.pull = 190; this.aim = 0;
    if (this.phase === 'fly') { this.aim = 1; this.pull = 150; b = S.give; k = this.touch ? smooth(0, .10, this.touch) : 0; if (this.touch) this.touch += dt; if (this.touch > .09 || this.pt > 2.2) { this.rolls = sp > 7 ? .50 + .018 * Math.min(sp, 20) : 0; this.to(this.rolls ? 'roll' : 'slide'); } }
    if (this.phase === 'roll') { a = S.give; b = S.tuck; k = smooth(0, .14, this.pt); this.roll = smooth(this.rolls, this.rolls - .25, this.pt); this.grip = 2.6; this.pull = 260; if (this.pt > this.rolls || sp < 4) this.to('slide'); }
    if (this.phase === 'slide') { a = this.touch && this.rolls ? S.tuck : S.give; b = S.open; k = smooth(0, .30, this.pt); this.pull = 200; this.grip = 8.5; this.still = sp < .9 ? this.still + dt : 0; if (this.still > .10 || this.pt > 2.6) this.to('lie'); }
    if (this.phase === 'lie') { const up = V(0, 0, 1).applyQuaternion(this.R).y; this.facing ??= up > -.15 ? 1 : -1; a = S.open; b = this.facing > 0 ? S.back : S.front; k = smooth(0, .3, this.pt); this.pull = 55; this.grip = 10; this.flat = 1; if (this.pt > .55) this.wake(); } else { this.facing = null; this.flat = 0; }
    this.brace = lerp(this.brace, this.phase === 'fly' ? 1 : this.phase === 'slide' ? .35 : 0, 1 - Math.exp(-dt * 14));
    const g = 1 - Math.exp(-dt * 26); S.now.forEach((n, i) => { const x = lerp(a[i].x, b[i].x, k), y = lerp(a[i].y, b[i].y, k), z = lerp(a[i].z, b[i].z, k); n.x += (x - n.x) * g; n.y += (y - n.y) * g; n.z += (z - n.z) * g; });
  }
  /** On open road the grass bank catches a body that leaves it, so nobody ends up down at the sea. */
  verge(dt) {
    if (wallAt()) return; const c = this.p.hip, n = nearest(c.x, c.z, this.hint), out = Math.abs(n.d) - HALF - .3; if (out <= 0) return; const a = at(n.s).a, g = Math.sign(n.d), nx = -Math.cos(a) * g, nz = Math.sin(a) * g, h = 1 / HZ, vn = this.cv ? this.cv.x * nx + this.cv.z * nz : 0, dv = vn * (Math.exp(-dt * Math.min(out * 3, 9)) - 1) - Math.min(out * 7, 16) * dt; for (const k of KEYS) { this.o[k].x -= nx * dv * h; this.o[k].z -= nz * dv * h; }
  }
  sub(h) {
    const { p, o, goal, w } = this, S = this.shape.now;
    // ---- how the body as a whole moves: middle, turn, and the best fit of the posture onto the joints
    let cx = 0, cy = 0, cz = 0, vx = 0, vy = 0, vz = 0, gx = 0, gy = 0, gz = 0;
    KEYS.forEach((k, i) => { const m = MASS[k] / TOTAL, a = p[k], b = o[k], g = S[i]; cx += a.x * m; cy += a.y * m; cz += a.z * m; vx += (a.x - b.x) * m / h; vy += (a.y - b.y) * m / h; vz += (a.z - b.z) * m / h; gx += g.x * m; gy += g.y * m; gz += g.z * m; });
    (this.cv ??= V()).set(vx, vy, vz); this.fit(S, cx, cy, cz, gx, gy, gz);
    let lx = 0, ly = 0, lz = 0, xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0;
    for (const k of KEYS) { const m = MASS[k], a = p[k], b = o[k], rx = a.x - cx, ry = a.y - cy, rz = a.z - cz, ux = (a.x - b.x) / h - vx, uy = (a.y - b.y) / h - vy, uz = (a.z - b.z) / h - vz; lx += m * (ry * uz - rz * uy); ly += m * (rz * ux - rx * uz); lz += m * (rx * uy - ry * ux); xx += m * (ry * ry + rz * rz); yy += m * (rx * rx + rz * rz); zz += m * (rx * rx + ry * ry); xy -= m * rx * ry; xz -= m * rx * rz; yz -= m * ry * rz; }
    w.set(lx, ly, lz).applyMatrix3(I3.set(xx, xy, xz, xy, yy, yz, xz, yz, zz).invert());
    // ---- turning: in the air they twist to meet the ground, on the ground momentum carries the roll
    const al = AL.set(0, 0, 0);
    if (this.aim) { const over = clamp(.55 + this.t * 1.5, 0, 1.35), want = frame(this.dir.clone().multiplyScalar(Math.sin(over)).addScaledVector(UP, Math.cos(over)), this.dir.clone().multiplyScalar(Math.cos(over)).addScaledVector(UP, -Math.sin(over))).multiply(Q().setFromAxisAngle(UP, this.side * .45)), d = want.multiply(this.R.clone().invert()); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); al.set(d.x, d.y, d.z).multiplyScalar(2 * 46).addScaledVector(w, -8).clampLength(0, 42); if (this.touch) al.multiplyScalar(.25); }
    else if (this.roll) { const ax = UP.clone().cross(this.dir).addScaledVector(this.dir, this.side * -.35).normalize(), sp = Math.hypot(vx, vz), now = w.dot(ax); al.copy(ax).multiplyScalar(clamp(clamp(sp / .62, 0, 11.5) - now, -4, 12) * 11 * this.roll).add(AX.copy(w).addScaledVector(ax, -now).multiplyScalar(-5)); }
    else if (this.phase !== 'fly') al.copy(w).multiplyScalar(this.flat ? -7 : -2.2);
    if (this.flat) { const f = V(0, 0, this.facing).applyQuaternion(this.R); al.addScaledVector(f.cross(UP), 22); }                       // settle flat, never balanced on an edge
    const K = this.pull, C = 1.7 * Math.sqrt(K), dr = Math.exp(-h * .10);
    KEYS.forEach((k, i) => {
      const a = p[k], b = o[k], g = goal[i], rx = a.x - cx, ry = a.y - cy, rz = a.z - cz, ux = (a.x - b.x) / h, uy = (a.y - b.y) / h, uz = (a.z - b.z) / h, soft = LIMB.test(k) ? .8 : 1;
      const ax = K * soft * (g.x - a.x) - C * (ux - vx - (w.y * rz - w.z * ry)) + al.y * rz - al.z * ry, ay = K * soft * (g.y - a.y) - C * (uy - vy - (w.z * rx - w.x * rz)) + al.z * rx - al.x * rz - G, az = K * soft * (g.z - a.z) - C * (uz - vz - (w.x * ry - w.y * rx)) + al.x * ry - al.y * rx;
      b.copy(a); a.x += (ux + ax * h) * h * dr; a.y += (uy + ay * h) * h * dr; a.z += (uz + az * h) * h * dr;
    });
    this.hold(6); this.ground(h); this.hold(2);
  }
  /** Turn and place the posture so that it lies as close to the joints as it can (Mueller's rotation extraction). */
  fit(S, cx, cy, cz, gx, gy, gz) {
    const A = FIT.fill(0); KEYS.forEach((k, i) => { const m = MASS[k], a = this.p[k], g = S[i], x = a.x - cx, y = a.y - cy, z = a.z - cz, u = g.x - gx, v = g.y - gy, w = g.z - gz; A[0] += m * x * u; A[1] += m * y * u; A[2] += m * z * u; A[3] += m * x * v; A[4] += m * y * v; A[5] += m * z * v; A[6] += m * x * w; A[7] += m * y * w; A[8] += m * z * w; });
    for (let it = 0; it < 4; it++) { E0.set(1, 0, 0).applyQuaternion(this.R); E1.set(0, 1, 0).applyQuaternion(this.R); E2.set(0, 0, 1).applyQuaternion(this.R); A0.set(A[0], A[1], A[2]); A1.set(A[3], A[4], A[5]); A2.set(A[6], A[7], A[8]); const d = Math.abs(E0.dot(A0) + E1.dot(A1) + E2.dot(A2)) + 1e-6; AX.copy(E0).cross(A0).add(E1.cross(A1)).add(E2.cross(A2)).divideScalar(d); const l = AX.length(); if (l < 1e-6) break; this.R.premultiply(TQ.setFromAxisAngle(AX.divideScalar(l), Math.min(l, .5))).normalize(); }
    this.goal.forEach((q, i) => { q.set(S[i].x - gx, S[i].y - gy, S[i].z - gz).applyQuaternion(this.R); q.x += cx; q.y += cy; q.z += cz; });
  }
  /** Bones keep their length, joints fold only the way they can, and limbs stay outside the body. */
  hold(n) {
    const { p } = this;
    for (let it = 0; it < n; it++) {
      for (const c of this.links) { const a = p[c.a], b = p[c.b], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5, t = c.min ? Math.max(l, c.l * c.min) : c.l; if (t === l) continue; const wa = 1 / MASS[c.a], wb = 1 / MASS[c.b], e = (l - t) / l * c.s / (wa + wb); a.x += dx * e * wa; a.y += dy * e * wa; a.z += dz * e * wa; b.x -= dx * e * wb; b.y -= dy * e * wb; b.z -= dz * e * wb; }
      const ax = AX.copy(p.neck).sub(p.hip), l2 = ax.lengthSq(); for (const [k, r] of BODY) { const a = p[k], u = clamp(((a.x - p.hip.x) * ax.x + (a.y - p.hip.y) * ax.y + (a.z - p.hip.z) * ax.z) / l2, 0, 1), dx = a.x - p.hip.x - ax.x * u, dy = a.y - p.hip.y - ax.y * u, dz = a.z - p.hip.z - ax.z * u, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5; if (l < r) { const e = (r - l) / l * .6; a.x += dx * e; a.y += dy * e; a.z += dz * e; } }
    }
    const lat = E0.copy(p.Lp).sub(p.Rp), f = E1.copy(lat).cross(E2.copy(p.mid).sub(p.hip)).normalize(), sh = A0.copy(p.Ls).sub(p.Rs).cross(E2.copy(p.neck).sub(p.mid)).normalize();       // knees fold forward, elbows back
    for (const s of ['L', 'R']) { const k = p[s + 'k'], a = p[s + 'p'], b = p[s + 'f'], d = (k.x - (a.x + b.x) / 2) * f.x + (k.y - (a.y + b.y) / 2) * f.y + (k.z - (a.z + b.z) / 2) * f.z; if (d < .02) { k.addScaledVector(f, (.02 - d) * .3); b.addScaledVector(f, -(.02 - d) * .3); }
      const e = p[s + 'e'], c = p[s + 's'], g = p[s + 'h'], q = (e.x - (c.x + g.x) / 2) * sh.x + (e.y - (c.y + g.y) / 2) * sh.y + (e.z - (c.z + g.z) / 2) * sh.z; if (q > .02) { e.addScaledVector(sh, (.02 - q) * .2); g.addScaledVector(sh, (q - .02) * .2); } }
  }
  ground(h) {
    const { p, o } = this;
    for (const k of KEYS) { const w = fence(p[k], this.hint, RAD[k]); if (w) { const a = p[k], b = o[k], vn = (a.x - b.x) * w.nx + (a.z - b.z) * w.nz; if (vn < 0) { b.x += 1.12 * vn * w.nx; b.z += 1.12 * vn * w.nz; if (-vn / h > 2.5) { this.hit = Math.max(this.hit, -vn / h); this.touch ||= .001; } } } }
    for (const k of KEYS) {
      const a = p[k], b = o[k], g = height(a.x, a.z, this.hint) + RAD[k]; if (a.y >= g) continue;
      const e = .22, n = E0.set(height(a.x - e, a.z, this.hint) - height(a.x + e, a.z, this.hint), 2 * e, height(a.x, a.z - e, this.hint) - height(a.x, a.z + e, this.hint)).normalize(), pen = (g - a.y) * n.y, vx = a.x - b.x, vy = a.y - b.y, vz = a.z - b.z, vn = vx * n.x + vy * n.y + vz * n.z; a.addScaledVector(n, pen);
      const tx = vx - vn * n.x, ty = vy - vn * n.y, tz = vz - vn * n.z, tl = Math.hypot(tx, ty, tz) || 1e-9, fr = Math.max(0, 1 - ((this.phase === 'roll' ? .10 : .30) * Math.max(-vn, 0) + this.grip * h * h) / tl), bo = vn < 0 ? -vn * .05 : vn; b.set(a.x - tx * fr - n.x * bo, a.y - ty * fr - n.y * bo, a.z - tz * fr - n.z * bo); if (-vn / h > 2.2) this.hit = Math.max(this.hit, -vn / h);
      if (k !== 'Lf' && k !== 'Rf' && this.phase === 'fly') this.touch ||= .001;
    }
  }

  // ---- getting up
  wake() {
    const p = this.p, back = this.facing > 0, f = (back ? p.Lf.clone().add(p.Rf).multiplyScalar(.5).sub(p.neck) : p.neck.clone().sub(p.hip)).setY(0).normalize(); this.face = Math.atan2(f.x, f.z); this.from = KEYS.map(k => p[k].clone()); this.base = p.hip.clone(); this.steps = [...(back ? FROM_BACK : FROM_FRONT), ...UPRIGHT]; this.i = 0; this.last = this.from; this.next = this.pose(this.steps[0]); this.to('rise'); this.len = this.steps.reduce((a, s) => a + s.t, 0); this.rt = 0; this.turnTo ??= this.face;
  }
  pose(s) {                                                    // a step of getting up, as joints in the world; they turn towards the road while they rise
    const k = this.i / Math.max(1, this.steps.length - 1), dy = Math.atan2(Math.sin(this.turnTo - this.face), Math.cos(this.turnTo - this.face)), yaw = this.face + dy * smooth(.2, 1, k), q = Q().setFromAxisAngle(UP, yaw), u = this.rig.kl / .82, put = a => { const v = V(a[0] * u, 0, a[2] * u).applyQuaternion(q).add(this.base); v.y = height(v.x, v.z) + a[1] * u; return v; }, a = this.rig.L.ua + this.rig.L.la;
    return this.figure({ at: put(s.hip), q: q.clone().multiply(turnX(s.lean * .75)), bend: s.lean * .5, nod: s.nod - s.lean * .25, elbow: [.6, -.2, -.8], knee: [.25, .2, 1], foot: i => put(s.feet[i]), hand: (i, sh) => s.hands[i] ? put(s.hands[i]) : V((i ? -1 : 1) * .24, -.93, .16).multiplyScalar(a).applyQuaternion(q).add(sh) });
  }
  rise(dt) {
    this.rt += dt; const { p, o } = this; let s = this.steps[this.i]; if (this.pt > s.t && this.i < this.steps.length - 1) { this.pt -= s.t; this.i++; this.last = this.next; s = this.steps[this.i]; this.next = this.pose(s); }
    const x = clamp(this.pt / s.t, 0, 1), k = x * x * (3 - 2 * x), f = 1 - Math.exp(-dt * 24);
    KEYS.forEach((n, i) => { const late = LIMB.test(n) ? smooth(0, .8, x) : k, a = this.last[i], b = this.next[i], q = p[n], lift = /^[LR][hf]$/.test(n) ? .07 * Math.sin(Math.PI * late) * Math.min(1, a.distanceTo(b) * 3) : 0; q.x += (lerp(a.x, b.x, late) - q.x) * f; q.y += (lerp(a.y, b.y, late) + lift - q.y) * f; q.z += (lerp(a.z, b.z, late) - q.z) * f; }); this.hold(6);
    for (const n of KEYS) { const g = height(p[n].x, p[n].z) + RAD[n] * .9; if (p[n].y < g) p[n].y = g; o[n].copy(p[n]); } this.v.set(0, 0, 0); this.feetFlat = smooth(.55, 1.05, this.rt); this.done = this.rt > this.len + .05;
  }

  /** write the joints into the rig; org = world position of the rig's root (no rotation) */
  apply(org) {
    const { rig, p } = this, R = rig.rest, D = rig.D, P = rig.P, rp = k => R[J[k]].p, sub = (a, b) => p[a].clone().sub(p[b]), rsub = (a, b) => rp(a).clone().sub(rp(b)), Z = V(0, 0, 1);
    const f0 = sub('Lp', 'Rp').cross(sub('mid', 'hip')), f1 = sub('Ls', 'Rs').cross(sub('neck', 'mid')), Dh = frame(sub('mid', 'hip'), f0).multiply(frame(rsub('mid', 'hip'), Z).invert()), Dc = frame(sub('neck', 'mid'), f1).multiply(frame(rsub('neck', 'mid'), Z).invert()), hq = frame(sub('head', 'neck'), f1).multiply(frame(rsub('head', 'neck'), Z).invert()); D.Hips = Dh; D.Spine = Dh.clone().slerp(Dc, .5); D.Chest = Dc; D.Neck = Dc.clone().slerp(hq, .5); D.Head = hq; for (const k in J) P[J[k]] = p[k].clone().sub(org);
    const bone = (a, b, pole, rest) => frame(sub(b, a), pole).multiply(frame(rsub(b, a), rest).invert()), fold = (a, m, b, straight) => { const d = p[m].clone().sub(p[a].clone().add(p[b]).multiplyScalar(.5)), l = d.length(); return straight.normalize().multiplyScalar(1 - smooth(.03, .10, l)).addScaledVector(d, smooth(.03, .10, l) / (l || 1)); };
    const ep = V(0, -.35, -1).normalize(), br = this.brace;
    for (const [n, s, sx] of [['Left', 'L', 1], ['Right', 'R', -1]]) {
      const kf = fold(s + 'p', s + 'k', s + 'f', f0.clone()), ef = fold(s + 's', s + 'e', s + 'h', ep.clone().applyQuaternion(Dc)); D[n + 'UpperLeg'] = bone(s + 'p', s + 'k', kf, Z); D[n + 'LowerLeg'] = bone(s + 'k', s + 'f', kf, Z);
      const toe = kf.clone().setY(0); D[n + 'Foot'] = D[n + 'LowerLeg'].clone().multiply(turnX(.45)); if (this.feetFlat && toe.lengthSq() > .01) D[n + 'Foot'].slerp(Q().setFromAxisAngle(UP, Math.atan2(toe.x, toe.z)), this.feetFlat); D[n + 'Toes'] = D[n + 'Foot'].clone();
      D[n + 'Shoulder'] = Dc.clone(); rig.armFall(n, sx, P[n + 'Hand'].clone(), ef.clone()); const prop = this.phase === 'rise' && p[s + 'h'].y - height(p[s + 'h'].x, p[s + 'h'].z) < .12 ? 1 : 0, bend = this[s + 'w'] = lerp(this[s + 'w'] || 0, Math.max(br, prop) * 1.05 - .08, .25);
      D[n + 'Hand'] = D[n + 'LowerArm'].clone().multiply(Q().setFromAxisAngle(Z, sx * bend)); const c = lerp(.55, .10, Math.max(0, bend)); rig.hands.set(n, { curl: [c * .8, c, c * 1.1, c * 1.2], spread: .06 * bend, thumb: [.40, .10 - .25 * bend, .2] });
    }
    D.Pack = Dc.clone(); D.Coat = Dh.clone(); D.Hood = Dc.clone(); D.Side = hq.clone(); D.Charm = Dh.clone(); D.Charm2 = Dh.clone(); rig.chain.forEach((n, i) => { D[n] = (i ? D[rig.chain[i - 1]] : hq).clone().slerp(Dc, .3); });
    rig.write(); rig.root.scale.set(1, 1, 1);
  }
}
const I3 = new THREE.Matrix3(), AL = V(), AX = V(), FIT = new Float64Array(9), E0 = V(), E1 = V(), E2 = V(), A0 = V(), A1 = V(), A2 = V(), TQ = Q(), BODY = [['Le', .17], ['Re', .17], ['Lh', .16], ['Rh', .16], ['Lk', .17], ['Rk', .17]];

/** The loose board: a heavy slab with a wheel through it, held in shape by the same fitting as the body. It tumbles, slides and comes to rest on its wheel or on its side. */
const SLAB = [[.38, .03, .11], [.38, .03, -.11], [-.38, .03, .11], [-.38, .03, -.11], [.10, -.146, .07], [.10, -.146, -.07], [-.10, -.146, .07], [-.10, -.146, -.07], [0, .13, .07], [0, .13, -.07], [.36, -.06, 0], [-.36, -.06, 0]].map(a => V(...a));
export class LooseBoard {
  start(p, q, v) { this.p = p.clone(); this.q = q.clone(); this.v = v.clone(); this.w = V((Math.random() - .5) * 5, (Math.random() - .5) * 6, 0).applyQuaternion(q).add(UP.clone().cross(v).multiplyScalar(.25)); this.home = null; }
  step(dt) {
    if (this.home) return this.back(dt); const n = Math.max(1, Math.ceil(dt * 200)), h = dt / n, r = V(), u = V(), nrm = V();
    for (let i = 0; i < n; i++) {
      this.v.y -= G * h; this.p.addScaledVector(this.v, h); const l = this.w.length(); if (l > .01) this.q.premultiply(TQ.setFromAxisAngle(AX.copy(this.w).divideScalar(l), l * h)).normalize(); const f = fence(this.p, -1, .25); if (f) { const vn = this.v.x * f.nx + this.v.z * f.nz; if (vn < 0) { this.v.x -= 1.35 * vn * f.nx; this.v.z -= 1.35 * vn * f.nz; this.w.y += (Math.random() - .5) * 4; } }
      for (const s of SLAB) {                                  // each corner that meets the ground pushes back, off centre, which is what makes it tumble
        r.copy(s).applyQuaternion(this.q); const x = this.p.x + r.x, z = this.p.z + r.z, g = height(x, z), pen = g - this.p.y - r.y; if (pen <= 0) continue; const e = .2; nrm.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); this.p.addScaledVector(nrm, pen * .4);
        u.copy(this.w).cross(r).add(this.v); const vn = u.dot(nrm), im = (d, j) => { this.v.addScaledVector(d, j); this.w.addScaledVector(AX.copy(r).cross(d), j / .032); }, eff = d => 1 / (1 + AX.copy(r).cross(d).lengthSq() / .032);
        if (vn < 0) { const j = -vn * (vn < -1 ? 1.28 : 1) * eff(nrm); im(nrm, j); u.addScaledVector(nrm, -vn); const t = u.length(); if (t > 1e-3) { u.divideScalar(t); im(u, -Math.min(.38 * j + 1.4 * h, t * eff(u))); } }
      }
      this.w.multiplyScalar(Math.exp(-h * .5)).clampLength(0, 22); if (this.v.lengthSq() < .05) { this.v.multiplyScalar(Math.exp(-h * 5)); this.w.multiplyScalar(Math.exp(-h * 8)); }
    }
  }
  /** Come back to the rider: right itself, roll over the ground to `p` and stop there. */
  recall(p, q, time) { this.home = { p0: this.p.clone(), q0: this.q.clone(), p: p.clone(), q: q.clone(), t: 0, time }; }
  back(dt) {
    const m = this.home; m.t += dt; const x = clamp(m.t / m.time, 0, 1), k = 1 - (1 - x) ** 3 * (1 + 3 * x * .0); this.p.lerpVectors(m.p0, m.p, smooth(.12, 1, x)); const g = height(this.p.x, this.p.z) + .146, up = smooth(0, .35, x); this.p.y = lerp(m.p0.y, g, up) + .16 * Math.sin(Math.PI * up);
    this.q.copy(m.q0).slerp(m.q, smooth(0, .45, x)); this.rolled = m.p0.distanceTo(m.p) * smooth(.12, 1, x);
  }
}
