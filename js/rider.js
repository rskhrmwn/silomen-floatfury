// Procedural character animation. The rider is posed every frame from physics:
//   feet are locked to the pads by IK, the pelvis is a spring-mass above them, and the chest, arms, head, hood, pack
//   and hair each follow through on their own softer springs (anticipation, overlap, squash and settle come from these).
import * as THREE from 'three';
import { clamp, lerp, smooth } from './track.js';
import { Hands } from './hands.js';
import { Cloth } from './cloth.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const D2R = Math.PI / 180, UP = V(0, 1, 0);
const _e = new THREE.Euler(), _m = new THREE.Matrix4();
const eul = (x, y, z, o = 'YXZ') => Q().setFromEuler(_e.set(x, y, z, o));

export class Spring {                        // damped spring: f = frequency (Hz), z = damping ratio (<1 overshoots)
  constructor(x, f, z) { this.vec = typeof x !== 'number'; this.x = this.vec ? x.clone() : x; this.v = this.vec ? V() : 0; this.f = f; this.z = z; }
  step(t, dt, f = this.f, z = this.z) {
    const w = f * Math.PI * 2, n = Math.max(1, Math.ceil(dt * w / .5)), h = dt / n;
    for (let i = 0; i < n; i++) {
      if (this.vec) { this.v.addScaledVector(t.clone().sub(this.x), w * w * h).multiplyScalar(1 / (1 + 2 * z * w * h)); this.x.addScaledVector(this.v, h); }
      else { this.v = (this.v + (t - this.x) * w * w * h) / (1 + 2 * z * w * h); this.x += this.v * h; }
    }
    return this.x;
  }
}
export function basis(dir, pole) {                  // orthonormal frame: y along dir, z toward pole
  const y = dir.clone().normalize(), z = pole.clone().addScaledVector(y, -pole.dot(y)); if (z.lengthSq() < 1e-8) z.set(y.y, y.z, y.x).addScaledVector(y, -(y.y * y.x + y.z * y.y + y.x * y.z)); z.normalize();
  return Q().setFromRotationMatrix(_m.makeBasis(y.clone().cross(z), y, z));
}

// Rider space: +x = rider's left = tail of the board, -x = nose (direction of travel), +z = the way the chest faces = toe side, y up.
const _a = V(), _b = V(), _c = V(), _d = V(), _q = Q(), _r = Q();
export const PAD = { x: .262, y: .195, wheel: .146 };

export class RiderRig {
  /** gltf: a model with the bones listed in characters.js. who: its roster entry. */
  constructor(gltf, who = {}) {
    this.who = who; this.root = gltf.scene; this.b = {}; this.cl = {}; let lattice = null; this.rest = {}; this.root.updateMatrixWorld(true);
    const inv = this.root.matrixWorld.clone().invert();
    this.root.traverse(o => {
      if (o.userData.cloth) lattice = o.userData.cloth; if (o.isBone && o.name.startsWith('Cl_')) { this.cl[o.name] = o; return; }
      if (o.isBone) { this.b[o.name] = o; const p = V(), q = Q(), s = V(); _m.multiplyMatrices(inv, o.matrixWorld).decompose(p, q, s); this.rest[o.name] = { p, q, i: o.quaternion.clone() }; }
      if (o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; }
    });
    this.hands = new Hands(this); this.parent = {}; for (const n in this.b) { const p = this.b[n].parent; this.parent[n] = p && p.isBone ? p.name : null; }
    if (lattice?.length) this.cloth = new Cloth(this, lattice);
    const R = this.rest, len = (a, b) => R[a].p.distanceTo(R[b].p);
    this.L = { ua: len('RightUpperArm', 'RightLowerArm'), la: len('RightLowerArm', 'RightHand'), ul: len('RightUpperLeg', 'RightLowerLeg'), ll: len('RightLowerLeg', 'RightFoot') };
    this.kl = (this.L.ul + this.L.ll) / .82; this.ka = (this.L.ua + this.L.la) / .515; this.sole = R.RightFoot.p.y;      // the poses were tuned on .82 m legs and .515 m arms; other builds scale from there
    this.D = {}; this.P = {}; this.t = 0;
    this.s = {
      crouch: new Spring(.25, 3.2, .52), shift: new Spring(V(), 2.6, .72), lean: new Spring(0, 2.4, .72), hipYaw: new Spring(-22 * D2R, 2.6, .8), chestYaw: new Spring(-46 * D2R, 1.9, .62), flex: new Spring(.25, 2.3, .62),
      side: new Spring(0, 2.0, .6), headYaw: new Spring(-80 * D2R, 3.0, .85), headPitch: new Spring(0, 2.5, .8), handR: new Spring(V(-.40, -.10, .22), 2.1, .55), handL: new Spring(V(.44, -.05, -.05), 1.8, .50),
      pack: new Spring(0, 3.1, .28), packZ: new Spring(0, 2.8, .28), hood: new Spring(0, 2.6, .25), hair: new Spring(0, 3.6, .25), hairX: new Spring(0, 3.6, .25), tuck: new Spring(0, 4.2, .75), grab: new Spring(0, 4, .9), feet: new Spring(0, 7, .9), stretch: new Spring(0, 5, .4),
    };
    this.prev = { v: V(), p: V() }; this.acc = V();
    this.chain = ['Hair', 'Hair2', 'Hair3', 'Hair4'].filter(n => R[n]); const end = V(0, 1.140, -.196); this.cp = this.chain.map((n, i) => i < 3 && R[this.chain[i + 1]] ? R[this.chain[i + 1]].p.clone() : end.clone()); this.cv = this.cp.map(() => V()); this.cl = this.chain.map((n, i) => this.cp[i].distanceTo(R[n].p)); this.cr = this.chain.map((n, i) => this.cp[i].clone().sub(R[n].p).normalize());
    this.face = null; this.blink = 2; this.faces = {};
    this.s.coat = new Spring(0, 2.4, .32); this.s.coatZ = new Spring(0, 2.2, .32); this.s.side = this.s.side; this.s.lockX = new Spring(0, 2.6, .3); this.s.charm = new Spring(0, 1.9, .10); this.s.charmZ = new Spring(0, 1.8, .10);
  }
  impact(v) { this.s.crouch.v += v * 1.05; this.s.flex.v += v * .55; this.s.handR.v.y -= v * .75; this.s.handL.v.y -= v * .75; this.s.stretch.v -= v * .16; this.s.hood.v += v * .9; this.s.pack.v += v * .5; }
  launch(p) { this.s.crouch.v -= 5.5 + 3 * p; this.s.handR.v.y += 1.9; this.s.handL.v.y += 2.2; this.s.stretch.v += .55; this.s.hood.v -= 3; }

  /** a: animation state from physics. board: {roll, pitch, yaw, lift} in rider space. */
  update(a, dt) {
    const s = this.s, R = this.rest, D = this.D, P = this.P; this.t += dt; this.adt = dt; const t = this.t;
    const L = clamp(a.lean, -1, 1), sp = clamp(a.speed / 12, 0, 1), air = a.air ? 1 : 0, left = Math.max(0, L), right = Math.max(0, -L);     // L > 0: toe-side carve (left turn)
    const tk = clamp(a.tuck || 0, 0, 1) * (1 - air) * (1 - .85 * smooth(.12, .7, Math.abs(L))), sl = clamp(Math.abs(a.slide || 0), 0, 1) * (1 - air), sg = Math.sign(a.slide || 0) * a.lead;      // tuck and slide; sg > 0: chest side down
    // The body turns from the top down: eyes find the exit, shoulders open into it, hips follow, the board comes last. Between two turns it rises, then sinks into the next one.
    const M = { arms: 0, bounce: 1, loose: 1, low: 0, ...this.who.move }, ahead = clamp(((a.look || 0) * Math.sign(a.turn || 1) - L) * (1 - air), -1.2, 1.2), rate = clamp((L - (this.pL ?? L)) / Math.max(dt, 1e-3), -6, 6); this.pL = L; this.rate = lerp(this.rate || 0, rate, 1 - Math.exp(-dt * 10));
    const light = clamp(Math.abs(this.rate) * .30, 0, 1) * (1 - air) * smooth(.75, .1, Math.abs(L)), boost = (a.boost || 0) * (1 - air), calm = (1 - air) * (1 - tk) * (1 - sl) * (1 - Math.min(1, Math.abs(L) * 1.4));
    this.beat = (this.beat || 0) + dt * (2.1 + 1.5 * sp) * M.bounce, this.dr = (this.dr || 0) + dt; const pump = Math.sin(this.beat) * calm * smooth(.1, .5, sp), nz = (f, o) => (Math.sin(this.dr * f + o) + Math.sin(this.dr * f * 1.73 + o * 2.1) * .6 + Math.sin(this.dr * f * 2.71 + o * .7) * .35) / 1.95, bal = calm * lerp(1, .55, sp);
    const lead = a.lead;                                              // +1 riding normal, -1 riding switch (tail first)
    // ---- targets
    const breathe = Math.sin(t * 1.7) * .012, sway = Math.sin(t * .9) * .5 + Math.sin(t * 1.43 + 1) * .5, bob = a.bump;
    let crouch = .50 + .12 * sp + .20 * left + .32 * right + .42 * a.charge + breathe + .10 * a.brake * (1 - sl) + bob * .5 + .34 * tk + .42 * sl - .30 * light + .075 * pump + .16 * boost * (1 - tk) + M.low + .02 * nz(1.1, 3) * bal;
    const reach = air * smooth(.32, .06, a.toLand);                   // legs extend to look for the ground
    s.tuck.step(air * (a.vy > -1 ? .62 : .85) * (1 - reach) * (1 + .35 * a.grab), dt);
    if (air) crouch = lerp(.34, .10, reach) + .50 * a.grab;
    crouch = clamp(s.crouch.step(crouch, dt, a.charge > 0 ? 2.6 : air ? 3.4 : 3.2, air ? .75 : .50), -.12, 1.12);
    s.grab.step(a.grab, dt); const g = clamp(s.grab.x, 0, 1);
    const lean = s.lean.step(a.theta * .92, dt);                      // body inclination into the turn, radians
    const shift = s.shift.step(V(-.055 * a.accel * lead + .10 * a.brake * lead, 0, -.03 + .075 * left - .055 * right + .016 * nz(1.3, 0) * bal).add(V((.012 * nz(.9, 5) * bal - .07 * boost * (1 - tk) + .012 * pump) * lead, 0, 0)), dt);
    const hipYaw = s.hipYaw.step(lerp(lead > 0 ? -24 : 24, lead > 0 ? -46 : 46, tk) * D2R + (22 * L + 9 * ahead) * D2R * (1 - .6 * tk) + a.wind * .35 + .035 * nz(.8, 2) * bal, dt);
    const chestYaw = s.chestYaw.step(lerp(lead > 0 ? -48 : 40, lead > 0 ? -80 : 74, tk) * D2R + (24 * L + 24 * ahead) * D2R * (1 - .7 * tk) + a.wind * 1.0 + .06 * nz(.7, 1) * bal + (a.grab ? a.grabYaw : 0), dt);
    const flex = s.flex.step(.54 + .10 * sp + .16 * right + .02 * left + .28 * a.charge + .44 * tk + (sg > 0 ? .22 : -.16) * sl + (air ? -.10 : 0) + .30 * a.grab - .12 * light + .05 * pump + .30 * boost * (1 - tk), dt);
    const side = s.side.step((.10 * a.accel - .15 * a.brake) * lead + .030 * nz(.95, 4) * bal - .05 * ahead, dt);
    s.stretch.step(0, dt);

    // ---- pelvis over the board. The support point leans with the board; the body leans with the turn.
    const st = 1 + clamp(s.stretch.x, -.07, .07), boardQ = a.boardQ, base = V(0, a.lift, 0), hipH = lerp(.90, .52, crouch) * this.kl, tuckUp = s.tuck.x * .20;
    const pelvis = V(shift.x + .10 * sl * lead, 0, shift.z + .16 * sl * sg - .015 - .13 * crouch * (1 - .45 * left)).add(V(0, PAD.y + hipH, 0).applyQuaternion(eul(lean, 0, 0))).add(base);
    if (air) pelvis.y -= .02;
    const Dh = eul(lean * .75 + flex * .42 + crouch * .10, hipYaw, side * .6), Ds = eul(lean * .52 + flex * .95, lerp(hipYaw, chestYaw, .45), side * .85), Dc = eul(lean * .30 + flex * 1.35 + .10 * crouch, chestYaw, side);
    // ---- foot targets, carried by the board; lifted clear during board or body spins
    const feet = {}, lift = s.feet.step(a.feetLift, dt) * .20;
    for (const [n, sx] of [['Right', -1], ['Left', 1]]) {
      const front = sx * lead < 0, yaw = (sx < 0 ? -1 : 1) * (front ? 24 : 11) * D2R;
      const pitch = air ? .12 * s.tuck.x * (front ? 1 : -1) * 0 : 0, tq = boardQ.clone().multiply(eul(pitch, yaw, sx * -.055));
      const heelLift = .03 * left + .05 * a.charge * (front ? 0 : 1);
      const off = V(-.006 * sx, this.sole + PAD.y - PAD.wheel, 0).add(V(sx * PAD.x, 0, 0)), ank = V(0, 0, -.100).applyQuaternion(eul(0, yaw, 0));
      const local = off.add(ank); if (lift > .002) { local.x *= 1 - .10 * lift * 5; }
      const p = local.applyQuaternion(boardQ).add(V(0, PAD.wheel + a.lift + tuckUp * air, 0)).add(V(0, lift * (front ? 1.05 : .95), 0));
      feet[n] = { p, q: lift > .01 ? tq.slerp(eul(.25, yaw + hipYaw * .5, 0), clamp(lift * 4, 0, .8)) : tq, heelLift, yaw };
    }
    a.boardUp = tuckUp * air;
    // keep both legs within reach by lowering the pelvis, never by sliding a foot
    const maxL = (this.L.ul + this.L.ll) * .985, minL = .30;
    for (let k = 0; k < 3; k++) for (const n of ['Right', 'Left']) {
      const h = R[n + 'UpperLeg'].p.clone().sub(R.Hips.p).applyQuaternion(Dh).add(pelvis), d = h.clone().sub(feet[n].p), l = d.length();
      if (l > maxL) pelvis.addScaledVector(d.multiplyScalar(1 / l), -(l - maxL)); else if (l < minL) pelvis.addScaledVector(d.multiplyScalar(1 / l), minL - l);
    }
    // ---- body FK
    const fk = (n, q) => { const p = this.parent[n]; D[n] = q; P[n] = p ? R[n].p.clone().sub(R[p].p).applyQuaternion(D[p]).add(P[p]) : pelvis.clone(); };
    fk('Hips', Dh); fk('Spine', Ds); fk('Chest', Dc);
    const lookYaw = s.headYaw.step((lead > 0 ? -84 : 78) * D2R + a.look * 34 * D2R + .05 * nz(.45, 6) * bal + (air && Math.abs(a.spin) > .5 ? clamp(a.spin, -6, 6) * .10 : 0), dt), lookPitch = s.headPitch.step((air ? .34 * smooth(1, -4, a.vy) : .05 - .10 * tk) + .25 * a.grab, dt);
    const yawLim = clamp(lookYaw - chestYaw, -78 * D2R, 78 * D2R) + chestYaw, Dhead = eul(lookPitch + lean * .10, yawLim, side * .3 - lean * .12 * (lead > 0 ? 1 : -1));
    fk('Neck', Dc.clone().slerp(Dhead, .42)); fk('Head', Dhead);
    // ---- inertia: arms, pack, hood and hair lag behind the pelvis
    const vel = pelvis.clone().sub(this.prev.p).divideScalar(Math.max(dt, 1e-3)); if (this.t < .1) vel.set(0, 0, 0); this.prev.p.copy(pelvis);
    const ac = vel.clone().sub(this.prev.v).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 40); this.prev.v.copy(vel); this.acc.lerp(ac, 1 - Math.exp(-dt * 18));
    const wob = a.wobble * Math.sin(t * 17), wob2 = a.wobble * Math.cos(t * 13);
    // Hands ride low with soft elbows and only spread as far as balance asks: the front hand leads, the back one trails behind the hip.
    const open = clamp(.30 * sp + .75 * Math.abs(L) + .5 * a.brake + a.wobble * 2 + .5 * light, 0, 1), fr = V(.31, -.31 + M.arms, .20).lerp(V(.46, -.13, .20), open), re = V(.33, -.27 + M.arms, -.08).lerp(V(.46, -.10, -.12), open), hr = lead > 0 ? fr : re, hl = lead > 0 ? re : fr; hr.x *= -1;
    hr.add(V(.10 * left, .20 * right - .12 * left, .10 * right - .04 * left)); hl.add(V(-.05 * right, .22 * left - .14 * right, .20 * right - .16 * left));
    hr.add(V(.030 * nz(1.2, 1), .045 * nz(1.5, 2) - .035 * pump, .035 * nz(1.0, 3)).multiplyScalar(calm * M.loose)); hl.add(V(.030 * nz(1.1, 7), .050 * nz(1.35, 8) - .030 * Math.sin(this.beat - .5) * calm, .040 * nz(.9, 9)).multiplyScalar(calm * M.loose));
    hr.y -= .10 * light; hl.y -= .10 * light; hr.x += .05 * ahead; hl.x += .05 * ahead;
    if (boost > .01) { hr.lerp(V(-.30, -.30, -.26), boost * .8); hl.lerp(V(.38, -.20, -.30), boost * .8); }                   // thrown back by the push
    hr.lerp(V(-.30, -.36, -.16), a.charge * .85); hl.lerp(V(.34, -.34, -.24), a.charge * .85);                    // anticipation: arms draw back
    if (air) { const up = smooth(-5, 5, a.vy); hr.set(-.47, -.04 + .16 * up + .12 * reach, .14); hl.set(.48, .01 + .17 * up + .13 * reach, .02); hr.x += a.spin * .045; hl.x += a.spin * .045; const w = Math.min(1, a.airT * 1.6) * (1 - reach) * .07; hr.y += w * Math.sin(t * 7.5); hr.z += w * Math.cos(t * 7.5); hl.y += w * Math.sin(t * 7.5 + 2.4); hl.z += w * Math.cos(t * 7.5 + 2.4); }
    hr.y += breathe + sway * .02 + wob * .30; hl.y += -sway * .025 - wob * .32; hl.z += wob2 * .2; hr.z -= wob2 * .2;
    if (a.brake > .1) { hr.y += .12 * a.brake; hl.y += .10 * a.brake; }
    if (a.celebrate > 0) { const c = smooth(0, .25, a.celebrate) * smooth(1.2, .9, a.celebrate); hl.lerp(V(.22, .52 + .05 * Math.sin(t * 16), .08), c); }
    for (const h of [s.handR, s.handL]) h.v.addScaledVector(this.acc, -dt * .75);
    s.handR.step(hr, dt, air ? 2.6 : 2.1); s.handL.step(hl, dt, air ? 2.4 : 1.8);
    // ---- limbs
    const ik = (...q) => this.ik(...q);
    for (const n of ['Right', 'Left']) {
      const sx = n === 'Right' ? -1 : 1, f = feet[n]; P[n + 'UpperLeg'] = R[n + 'UpperLeg'].p.clone().sub(R.Hips.p).applyQuaternion(Dh).add(P.Hips);
      const toe = V(0, 0, 1).applyQuaternion(f.q), knee = toe.multiplyScalar(.8).add(V(sx * (.34 + .16 * crouch), .15, .55)).add(V(0, 0, 1).applyQuaternion(Dh).multiplyScalar(.35));
      ik(n + 'UpperLeg', n + 'LowerLeg', n + 'Foot', f.p, this.L.ul, this.L.ll, knee, V(0, 0, 1));
      D[n + 'Foot'] = f.q.clone(); D[n + 'Toes'] = f.q.clone();
      // shoulder, arm
      const hs = (n === 'Right' ? s.handR : s.handL).x, shR = R[n + 'Shoulder'].p.clone().sub(R.Chest.p).applyQuaternion(Dc).add(P.Chest), raise = clamp(hs.y * .55 + .06, -.10, .32);
      D[n + 'Shoulder'] = Dc.clone().multiply(eul(0, 0, sx * raise)); P[n + 'Shoulder'] = shR;
      P[n + 'UpperArm'] = R[n + 'UpperArm'].p.clone().sub(R[n + 'Shoulder'].p).applyQuaternion(D[n + 'Shoulder']).add(shR);
      const armQ = eul(lean * .15 + flex * .30, lerp(chestYaw, hipYaw, .15), side * .5);     // hands float in a steadier frame than the chest
      let target = hs.clone().multiplyScalar(this.ka).applyQuaternion(armQ).add(P[n + 'UpperArm']), pole = V(sx * (.45 + .25 * clamp(hs.y + .2, 0, .5)), -.75, -.50).applyQuaternion(armQ);
      if (g > .01 && a.grabHand === n) { const e = a.grabPoint.clone().applyQuaternion(boardQ).add(V(0, PAD.wheel + a.lift + a.boardUp, 0)); target.lerp(e, g * g * (3 - 2 * g)); pole.lerp(V(sx * .9, .2, .1), g); }
      if (tk > .01) { const h = this.who.tuckHands || [.065, -.33, -.205], e = V(sx * h[0], h[1], h[2]).applyQuaternion(Ds).add(P.Chest), k = smooth(.15, .9, tk) * (1 - g); target.lerp(e, k); pole.lerp(V(sx * 1.0, -.15, -.12).applyQuaternion(Dc), k); }
      if (sl > .01) { const rear = (n === 'Left') === (lead > 0), k = smooth(.25, .85, sl); if (rear) { target.lerp(V(sx * (sg > 0 ? .30 : .36), .055 + .012 * Math.sin(t * 31), sg > 0 ? .72 : -.80), k); pole.lerp(V(sx * .7, .5, sg > 0 ? -.2 : .3), k); } else { target.lerp(P[n + 'UpperArm'].clone().add(V(sx * .42, .20 + .03 * Math.sin(t * 5), sg > 0 ? -.22 : .26)), k * .85); } }
      this.arm(n, sx, target, pole);
      const flap = clamp(-(n === 'Right' ? s.handR : s.handL).v.y * .16, -.55, .55);                     // wrists drag behind the arm
      D[n + 'Hand'] = D[n + 'LowerArm'].clone().multiply(eul(0, 0, sx * -(flap - .10)));
      const grip = a.grabHand === n ? g * 1.0 : 0, idle = .05 * Math.sin(t * 2 + sx), r = this.who.relax || .35, c = r * .8 + grip + idle + .10 * a.charge - .16 * open * (1 - grip) - .12 * air * (1 - grip);
      this.hands.set(n, { spread: .05 + .10 * open + .08 * air, curl: [c * .75, c, c * 1.12, c * 1.25], thumb: [.42 + .35 * grip, .12, .20 + .3 * grip] });
    }
    // ---- secondary motion
    const lin = this.acc.clone().applyQuaternion(Dc.clone().invert());
    s.pack.v += clamp(lin.y, -25, 25) * dt * .30; s.packZ.v += clamp(lin.x + a.spin * 2, -25, 25) * dt * .22; s.hood.v += clamp(lin.y, -25, 25) * dt * .55; s.hair.v += clamp(lin.y, -25, 25) * dt * .7; s.hairX.v += clamp(-lin.x, -25, 25) * dt * .5;
    D.Pack = Ds.clone().slerp(Dc, .25).multiply(eul(clamp(s.pack.step(0, dt), -.22, .30), 0, clamp(s.packZ.step(0, dt), -.2, .2)));
    { // loose cloth and charms: wind, flutter and lag
      const li = this.acc.clone().applyQuaternion(Dh.clone().invert()), fl = sp * (.05 * Math.sin(t * 15) + .035 * Math.sin(t * 23.7 + 1)), fall = air ? clamp(-a.vy * .10, -.25, .75) : 0;
      s.coat.v += clamp(li.z, -30, 30) * dt * .35 - clamp(this.acc.y, -30, 30) * dt * .22; s.coatZ.v -= clamp(li.x, -30, 30) * dt * .3;
      D.Coat = Dh.clone().multiply(eul(clamp(s.coat.step(.06 + .26 * sp + fall, dt) + fl, -.10, 1.0), 0, clamp(s.coatZ.step(.22 * sp * lead - a.spin * .03, dt) + fl * .6, -.5, .5)));
      s.lockX.v += clamp(this.acc.y, -30, 30) * dt * -.3; D.Side = Dhead.clone().multiply(eul(clamp(s.lockX.step(.50 * sp + fall * .6, dt) + fl * 1.3, -.2, 1.0), 0, fl * .5));
      { const hang = Dh.clone().slerp(D.RightUpperLeg, .62), sw = eul(-clamp(s.charm.x * .5 + .10 + fl, 0, .9), 0, clamp(s.charmZ.x * .5 + fl, -.5, .5)); D.Charm2 = hang.clone().multiply(sw); D.Hood = Dc.clone().multiply(eul(clamp(s.hood.step(0, dt) * .6 + fl * .3, -.10, .22), 0, 0)); if (this.parent.Charm === 'Hips') D.Charm = hang.multiply(sw); }
      s.charm.v += clamp(li.z, -30, 30) * dt * 1.1; s.charmZ.v -= clamp(li.x + a.spin, -30, 30) * dt * 1.1; const cq = eul(clamp(s.charm.step(.1, dt), -1, 1) + fl * 2, chestYaw, clamp(s.charmZ.step(.5 * sp * lead, dt), -1.1, 1.1)); if (this.parent.Charm !== 'Hips') D.Charm = cq;
    }
    if (this.chain.length === 4) this.hairStep(a, dt, Dhead, sp, lead);
    this.expression(a, dt);
    this.write();
    if (this.b.Pack) { this.pk ??= this.b.Pack.position.clone(); this.b.Pack.position.copy(this.pk).add(V(0, 0, .03 + .15 * clamp(flex - .45, 0, 1) + .05 * g).applyQuaternion(R[this.parent.Pack].q.clone().invert())); }   // the strap pulls the bag in when the back rounds
    this.root.scale.set(1 / Math.sqrt(st), st, 1 / Math.sqrt(st));
  }
  /** Long hair as a hanging chain: gravity, wind from riding, inertia, and it slides over the head and back instead of through them. */
  hairStep(a, dt, Dhead, sp, lead) {
    const { P, D, rest: R } = this, root = R.Hair.p.clone().sub(R.Head.p).applyQuaternion(Dhead).add(P.Head), n = Math.max(1, Math.ceil(dt * 120)), h = Math.min(dt / n, .01), t = this.t; P.Hair = root;
    const wind = V(lead * (a.speed * a.speed * .045 + a.speed * .38), a.air ? clamp(-a.vy * 1.3, -5, 7) : 0, 0), g = a.air ? -4.5 : -9.8, head = V(0, .10, -.01).applyQuaternion(Dhead).add(P.Head), c0 = P.Neck.clone(), c1 = P.Spine.clone(), ax = c1.clone().sub(c0), al2 = ax.lengthSq(), spin = clamp(a.spin, -9, 9), prev = this.cp.map(() => V());
    for (let k = 0; k < n; k++) {
      this.cp.forEach((p, i) => {
        const f = i / 3, v = this.cv[i]; prev[i].copy(p); const rx = p.x * Math.cos(-spin * h) + p.z * Math.sin(-spin * h), rz = -p.x * Math.sin(-spin * h) + p.z * Math.cos(-spin * h); p.x = rx; p.z = rz;
        v.x += (wind.x * (.7 + .5 * f) + sp * (3.5 * Math.sin(t * 11 - i * 1.3) + 2 * Math.sin(t * 17.3 - i))) * h; v.y += (g + wind.y + sp * 3 * Math.sin(t * 13 - i * 1.5)) * h; v.z += (sp * 5 * Math.sin(t * 8.7 - i * 1.1)) * h; v.addScaledVector(this.acc, -h * .22);
        const rest = this.cr[i].clone().applyQuaternion(Dhead).multiplyScalar(this.cl[i]).add(i ? this.cp[i - 1] : root); v.addScaledVector(rest.sub(p), h * (90 * (1 - f) + 16)); v.multiplyScalar(Math.exp(-h * 5.5)); p.addScaledVector(v, h);
      });
      for (let q = 0; q < 3; q++) this.cp.forEach((p, i) => {
        const o = i ? this.cp[i - 1] : root, d = p.clone().sub(o), l = d.length() || 1; d.divideScalar(l);
        const ref = this.cr[i].clone().applyQuaternion(Dhead); if (i) ref.lerp(this.cp[i - 1].clone().sub(i > 1 ? this.cp[i - 2] : root).normalize(), .8).normalize();
        const mx = i ? .62 : .75, an = Math.acos(clamp(ref.dot(d), -1, 1)); if (an > mx) d.sub(ref.clone().multiplyScalar(Math.cos(an))).normalize().multiplyScalar(Math.sin(mx)).addScaledVector(ref, Math.cos(mx));     // each joint bends only so far, so hair curves instead of folding
        p.copy(o).addScaledVector(d, this.cl[i]);
        const e = p.clone().sub(head), m = e.length(); if (m < .150) p.addScaledVector(e, (.150 - m) / m);
        const w = clamp(p.clone().sub(c0).dot(ax) / al2, 0, 1.2), u = p.clone().sub(c0).addScaledVector(ax, -w), r = u.length(), need = lerp(.125, .200, smooth(0, .25, w)); if (r < need) p.addScaledVector(u, (need - r) / (r || 1));
      });
      this.cp.forEach((p, i) => { this.cv[i].copy(p).sub(prev[i]).divideScalar(h).clampLength(0, 9); });
    }
    this.chain.forEach((b, i) => { const o = i ? this.cp[i - 1] : root, dir = this.cp[i].clone().sub(o).normalize(), r = this.cr[i].clone().applyQuaternion(Dhead); D[b] = Q().setFromUnitVectors(r, dir).multiply(Dhead); });
  }
  expression(a, dt) { this.look(null, dt); }
  /** Eyes: open with a blink now and then, or held shut. */
  look(hold, dt) {
    if (!this.face || !this.faces.blink) return; this.blink -= dt; let e = hold || 'calm'; if (!hold && this.blink < 0) { e = 'blink'; if (this.blink < -.11) this.blink = 1.6 + Math.random() * 3.4; }
    if (this.face.map !== this.faces[e]) this.face.map = this.faces[e];
  }
  /** The trunk as a solid, oval in section and narrower at the shoulders. Moves p out to its surface, on the arm's own side; returns how far. */
  clear(p, sx, pad) {
    const { P, D } = this, [bw, bz, bh] = this.who.trunk || [.24, .03, .185], top = P.Chest, ax = _a.copy(top).sub(P.Hips), t = clamp(_b.copy(p).sub(P.Hips).dot(ax) / ax.lengthSq(), -.6, 1), up = t < 1 ? 0 : clamp(_b.copy(p).sub(top).dot(_c.copy(P.Neck).sub(top)) / _c.lengthSq(), 0, 1.3);
    const c = _b.copy(P.Hips).addScaledVector(ax, t); if (up) c.addScaledVector(_c, up); const q = _q.copy(D.Hips).slerp(D.Chest, clamp(t, 0, 1)), l = _d.copy(p).sub(c).applyQuaternion(_r.copy(q).invert());
    const fade = smooth(-.6, -.2, t) * smooth(1.3, .9, up), w = (bw * lerp(1, .68, smooth(.15, .8, up)) + pad) * fade, h = (bh + pad) * fade; if (w < .02) return 0;
    const z = l.z - bz, k = Math.sqrt((l.x / w) ** 2 + (z / h) ** 2); if (k >= 1) return 0;
    const x = l.x + sx * w * .9 * (1 - k), m = Math.max(1e-3, Math.sqrt((x / w) ** 2 + (z / h) ** 2)), f = Math.max(1, 1 / m); l.set(x * f, l.y, z * f + bz).applyQuaternion(q).add(c); const far = l.distanceTo(p); p.copy(l); return far;
  }
  /** An arm that reaches for target and goes round the trunk. The elbow has a memory: from the side it is on, it swings round the line from
   *  shoulder to hand at the pace of a real arm. So it never snaps across, however fast the plan changes, and it seeks a side clear of the trunk. */
  arm(n, sx, target, pole) {
    const { P, D, rest: R } = this, u = n + 'UpperArm', lo = n + 'LowerArm', h = n + 'Hand', { ua, la } = this.L, o = P[u], ch = D.Chest, inv = ch.clone().invert(), dt = this.adt || 0, m = (this.elbows ??= {})[n];
    // when the plan moves the hand faster than a hand moves, the rest of the way is made up over the next moments
    const plan = target.clone().sub(o).applyQuaternion(inv), t0 = (this.plans ??= {})[n]; let owe = V(), ov = V();
    if (t0 && dt) { const step = plan.clone().sub(t0.plan), most = 1.9 * dt, len = step.length(); owe = t0.owe; ov = t0.v; if (len > most) owe.addScaledVector(step, most / len - 1); const w = 11; ov.addScaledVector(owe, -w * w * dt).multiplyScalar(1 / (1 + 2 * w * dt)); owe.addScaledVector(ov, dt); target.add(owe.clone().applyQuaternion(ch)); }
    this.plans[n] = { plan, owe, v: ov }; this.clear(target, sx, .055);
    const aim = () => { const d = target.clone().sub(o), l = clamp(d.length(), Math.abs(ua - la) + .02, (ua + la) * .985); return [d.normalize(), l]; }; let [d, l] = aim();
    // the side it would like: where the pole points, or, when that runs along the arm, a side that turns with the arm and has no blind spot
    const dc = d.clone().applyQuaternion(inv), base = V(sx * .55, -.83, .05).normalize(), field = V(sx * .55, .33, -.77), side = pole.clone().normalize(); field.addScaledVector(base, -field.dot(base)).normalize().applyQuaternion(Q().setFromUnitVectors(base, dc)).applyQuaternion(ch);
    side.addScaledVector(d, -side.dot(d)); const w = smooth(.20, .60, side.length()), want = side.normalize().multiplyScalar(w).addScaledVector(field, 1.001 - w); want.addScaledVector(d, -want.dot(d)).normalize();
    // how deep elbow and forearm would sit in the trunk with the elbow on side pp
    const elbow = (pp, out) => { const c = clamp((ua * ua + l * l - la * la) / (2 * ua * l), -1, 1); return out.copy(o).addScaledVector(d, c * ua).addScaledVector(pp, Math.sqrt(1 - c * c) * ua); }, hand = o.clone().addScaledVector(d, l), e = V(), f = V(), pp = V();
    const deep = side => { elbow(side, e); return 1.6 * this.clear(f.copy(e), sx, .05) + this.clear(f.copy(e).lerp(hand, .5), sx, .045); }, turned = (from, a) => pp.copy(from).applyAxisAngle(d, a);
    let now = want.clone(); if (m && dt) { now.copy(m.side).applyQuaternion(Q().setFromUnitVectors(m.d, dc)).applyQuaternion(ch); now.addScaledVector(d, -now.dot(d)).normalize(); }
    const angle = (a, b) => Math.atan2(_c.copy(a).cross(b).dot(d), a.dot(b)), had = m && dt ? angle(want, now) : 0; let best = 0, low = 1e9;
    for (let k = 0; k <= 18; k++) for (const g of k ? [1, -1] : [1]) { const a = g * k * .13, c = 60 * deep(turned(want, a)) + .55 * Math.abs(a) + .22 * Math.abs(a - had); if (c < low) { low = c; best = a; } }
    if (m && dt) { let go = best - had; const v = clamp(go * 18, -12, 12); m.v += (v - m.v) * (1 - Math.exp(-dt * 35)); go = Math.abs(m.v * dt) > Math.abs(go) && m.v * go > 0 ? go : m.v * dt; now = turned(now, go).clone(); } else now = turned(want, best).clone();
    // what is left inside the trunk moves the hand outward a little
    elbow(now, e); let push = V(); for (const [x, y] of [[.6, 1.2], [1.3, 1]]) { const a = e.clone().lerp(hand, x), b = a.clone(); if (this.clear(b, sx, .03) > 0) push.addScaledVector(b.sub(a), y); }
    const pushed = (this.pushes ??= {})[n] ??= V(); push.applyQuaternion(inv); if (dt) pushed.lerp(push, 1 - Math.exp(-dt * 40)); else pushed.copy(push); if (pushed.lengthSq() > 1e-7) { target.add(pushed.clone().applyQuaternion(ch)); [d, l] = aim(); now.addScaledVector(d, -now.dot(d)).normalize(); }
    this.elbows[n] = { d: d.clone().applyQuaternion(inv), side: now.clone().applyQuaternion(inv), v: m ? m.v : 0 };
    const rp = V(0, -.35, -1).normalize(); this.ik(u, lo, h, target, ua, la, now, rp);
    this.share(n, sx);
  }
  /** An arm in a fall: the physics moves it, this only presses it out of the trunk at once. */
  armFall(n, sx, target, pole) {
    const u = n + 'UpperArm', lo = n + 'LowerArm', h = n + 'Hand', rp = V(0, -.35, -1).normalize(), go = () => this.ik(u, lo, h, target, this.L.ua, this.L.la, pole, rp); this.clear(target, sx, .055); go();
    for (let i = 0; i < 3; i++) {
      let hit = 0; for (const [f, w] of [[0, 1.6], [.5, 1.3], [1.35, 1]]) { const a = this.P[lo].clone().lerp(this.P[h], f), b = a.clone(); if (this.clear(b, sx, f > 1 ? .03 : .05) > .004) { hit = 1; b.sub(a); if (f < .6) pole.addScaledVector(b, 5 * w).addScaledVector(V(sx, 0, 0).applyQuaternion(this.D.Chest), .1); if (f) target.addScaledVector(b, w); } }
      if (!hit) break; go();
    }
    this.share(n, sx); this.elbows = this.plans = this.pushes = undefined;     // riding starts afresh after a fall
  }
  /** The turn of the upper arm about its own length is shared between shoulder and elbow, so the sleeve does not wring. */
  share(n, sx) {
    const { D, rest: R } = this, u = n + 'UpperArm', lo = n + 'LowerArm', ch = D.Chest;
    const along = R[lo].p.clone().sub(R[u].p).normalize(), s = D[n + 'Shoulder'] || ch, swing = s.clone().multiply(Q().setFromUnitVectors(along, along.clone().applyQuaternion(D[u]).applyQuaternion(s.clone().invert()))), t = swing.clone().invert().multiply(D[u]);
    const mid = sx * -1.05; let tw = 2 * Math.atan2(t.x * along.x + t.y * along.y + t.z * along.z, t.w) - mid; D[u] = swing.multiply(Q().setFromAxisAngle(along, mid * .5 + .5 * Math.sin(tw)));
  }
  /** Two-bone reach: points up and lo so that end lands on target, with the joint bending toward pole. */
  ik(up, lo, end, target, l1, l2, pole, restPole) {
    const { P, D, rest: R } = this;
    const o = P[up], d = target.clone().sub(o); let l = clamp(d.length(), Math.abs(l1 - l2) + .02, (l1 + l2) * .998); d.normalize();
    const c = clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1), pp = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const u = d.clone().multiplyScalar(c).addScaledVector(pp, Math.sqrt(1 - c * c)), knee = o.clone().addScaledVector(u, l1), hand = o.clone().addScaledVector(d, l), w = hand.clone().sub(knee).normalize();
    const r1 = R[lo].p.clone().sub(R[up].p), r2 = R[end].p.clone().sub(R[lo].p);
    D[up] = basis(u, pp).multiply(basis(r1, restPole).invert()); P[lo] = knee; D[lo] = basis(w, pp).multiply(basis(r2, restPole).invert()); P[end] = hand;
  }
  /** Remember how the body stands in the world right now; the next poses then grow out of it instead of jumping. */
  keep(time, hop = 0) { this.root.updateWorldMatrix(true, true); const h = this.b.Hips, q = {}; for (const n in this.b) q[n] = this.b[n].quaternion.clone(); this.was = { q, p: h.getWorldPosition(V()), h: h.getWorldQuaternion(Q()), t: 0, time, hop }; }
  ease(dt) {
    const w = this.was; if (!w) return; w.t += dt; const x = clamp(w.t / w.time, 0, 1), k = x * x * (3 - 2 * x); if (x >= 1) { this.was = null; return; }
    const h = this.b.Hips; this.root.updateWorldMatrix(true, true); for (const n in w.q) if (n !== 'Hips') this.b[n].quaternion.copy(w.q[n].clone().slerp(this.b[n].quaternion, k));
    const p = h.getWorldPosition(V()).lerp(w.p, 1 - k); p.y += w.hop * Math.sin(Math.PI * x); const q = w.h.clone().slerp(h.getWorldQuaternion(Q()), k), u = h.parent.getWorldQuaternion(Q()).invert(); h.position.copy(h.parent.worldToLocal(p)); h.quaternion.copy(u.multiply(q));
  }
  /** Turn the body directions in D into bone rotations. */
  write() {
    const { P, D, rest: R } = this;
    const W = {};
    for (const n in this.b) {
      if (!D[n]) continue; const w = D[n].clone().multiply(R[n].q); W[n] = w; const p = this.parent[n];
      this.b[n].quaternion.copy(p ? (W[p] || D[p].clone().multiply(R[p].q)).clone().invert().multiply(w) : w); if (!p) this.b[n].position.copy(P.Hips);
    }
  }
}
