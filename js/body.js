// A rider on a board, drawn from a Ride: the pose while riding, the fall, and the loose cloth. The player, the rivals and the companions all use this.
import * as THREE from 'three';
import { at, ground, height, clamp, smooth } from './track.js';
import { Spring, PAD } from './rider.js';
import { TRICKS } from './physics.js';
import { LooseBoard } from './ragdoll.js';

const Vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Qn = () => new THREE.Quaternion(), E = new THREE.Euler(), UPV = Vec(0, 1, 0);
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
export class Body {
  /** hooks: thud(at, hit, dirt, ride) when the falling body meets the ground, scrape(at, dirt, ride, dt) while it slides. */
  constructor(ride, hooks) { this.ride = ride; this.hooks = hooks; this.loose = new LooseBoard(); this.tweak = new Spring(0, 3, .7); this.tweak2 = new Spring(0, 3, .7); this.anim = { boardQ: Qn() }; this.gp = Vec(); this.o = Vec(); this.back = null; this.puffT = 0; }
  // actor: the group that holds rig and board; blob: the soft shadow; doll: the Ragdoll of this rig
  wear({ actor, board, blob, rig, doll, wheel }) { Object.assign(this, { actor, board, blob, rig, doll, wheel }); return this; }
  /** One frame. hurry: skip getting up after a fall. stay: remain on the ground. */
  pose(dt, { hurry = false, stay = false } = {}) { if (this.ride.float >= 0) this.crash(dt, hurry, stay); else { if (this.doll.on) { this.doll.on = false; this.actor.rotation.set(0, 0, 0); } this.stand(dt); } }
  /** A fall: the body and the board go their own ways, then find each other again. See ragdoll.js. */
  crash(dt, hurry, stay) {
    const { ride: r, doll, loose, actor, rig, board, blob, wheel } = this; if (!doll.on) {
      actor.updateMatrixWorld(true); const sp = Math.hypot(r.vx, r.vz), k = (Math.min(sp, 9) + Math.max(0, sp - 9) * .42) / (sp || 1), v = Vec(r.vx * k, clamp(r.vy, -5, 2) * .5 + .9 + sp * .035, r.vz * k), sd = r.steer ? Math.sign(r.steer) : Math.random() < .5 ? 1 : -1;
      doll.start(rig.root.matrixWorld, v, sd); loose.start(board.getWorldPosition(Vec()), board.getWorldQuaternion(Qn()), v.clone().multiplyScalar(.92).add(Vec((Math.random() - .5) * 1.6, 1.1, (Math.random() - .5) * 1.6))); rig.was = null; this.back = null;
    }
    const down = stay && doll.phase === 'lie', c = down ? doll.p.hip : doll.step(dt); loose.step(dt); if (loose.home) wheel.rotation.x += dt * 9 * (1 - clamp(loose.home.t / loose.home.time, 0, 1));
    if (doll.phase === 'lie' && !this.back) { const b = this.back = r.spot(c.x, c.z); doll.turnTo = b.a + (b.d > 0 ? 1 : -1) * 1.1; }      // they come up facing across the road, ready to step on sideways
    const back = this.back; if (doll.phase === 'rise' && !loose.home) { const p = at(back.s, back.d); loose.recall(Vec(p.x, ground(p.x, p.z, back.s).h + PAD.wheel, p.z), Qn().setFromAxisAngle(UPV, back.a + Math.PI / 2), doll.len * .92); }
    this.o.set(c.x, c.y, c.z); actor.position.copy(this.o); actor.rotation.set(0, 0, 0); doll.apply(this.o); rig.look(doll.phase === 'roll' || doll.phase === 'lie' ? 'blink' : null, dt); board.position.copy(loose.p).sub(this.o); board.quaternion.copy(loose.q); r.x = c.x; r.z = c.z; r.y = c.y - .3; r.vx = down ? 0 : doll.v.x; r.vz = down ? 0 : doll.v.z; const g = height(c.x, c.z), sp = Math.hypot(r.vx, r.vz);
    const dirt = ground(c.x, c.z, r.s).kind === 'dirt'; this.puffT -= dt; if (doll.hit > 2.5 && this.puffT < 0) { this.hooks.thud?.({ x: c.x, y: g, z: c.z }, doll.hit, dirt, r); this.puffT = .22; } doll.hit = 0; if (sp > 2 && c.y - g < .5) this.hooks.scrape?.({ x: c.x, y: g, z: c.z }, dirt, r, dt);
    blob.position.set(c.x, g + .02, c.z); blob.scale.set(1.3, 1, 1.0); blob.material.opacity = .5;
    if (!stay && back && (doll.done || (doll.phase === 'rise' && hurry))) { const far = Math.hypot(back.x - c.x, back.z - c.z); rig.keep(.42 + Math.min(.3, far * .06), .06 + Math.min(.16, far * .05)); r.resume(back.s, back.d); }
  }
  /** On the board: physics -> rig. */
  stand(dt) {
    const { ride: r, rig, actor, board, wheel, blob, anim, gp, tweak, tweak2 } = this;
    const sd = r.slide.x, vt = r.varialT >= 0 ? ease(r.varialT) * Math.PI : 0, st = r.shuvT >= 0 ? ease(r.shuvT) * Math.PI * 2 : 0, psi = r.stance + r.spin + vt, c = Math.cos(psi), lead = c >= 0 ? 1 : -1, yaw = r.yaw + psi + sd * 1.12 + Math.PI / 2;
    const kind = r.grab || r.last, T = kind ? TRICKS[kind] : null, on = r.grab ? 1 : 0; tweak.step(on && T ? T.tweak[0] : 0, dt); tweak2.step(on && T ? T.tweak[1] : 0, dt);
    const roll = r.lean.x * .92 + r.bank.x, pit = r.slope.x + r.pitch.x, att = Qn().setFromEuler(E.set(-pit, 0, -roll, 'YXZ')), rc = Qn().setFromAxisAngle(UPV, psi + Math.PI / 2), bq = rc.clone().invert().multiply(att).multiply(rc);
    bq.multiply(Qn().setFromEuler(E.set(tweak.x, 0, tweak2.x)));
    actor.position.set(r.x, r.y, r.z); actor.rotation.set(0, yaw, 0);
    const busy = (r.shuvT >= 0 && r.shuvT < .96) || (r.varialT >= 0 && r.varialT < .96);
    Object.assign(anim, { lean: r.lean.x / .645 * c, theta: (r.lean.x * (1 + .12 * Math.abs(sd)) + sd * .10) * c, tuck: r.tuck.x, slide: sd, speed: r.v, accel: r.accel, brake: r.brake, charge: r.charge, air: r.air, vy: r.vy, toLand: r.air ? r.toLand : 0, lead, look: clamp(r.steer, -1, 1), turn: c, boost: r.boost || 0, wind: r.air ? clamp(r.spinRate * .05, -.4, .4) : -r.steer * r.charge * .5, spin: r.air ? r.spinRate : 0,
      grab: on, grabHand: T?.hand, grabPoint: T ? gp.set(...T.p) : gp, grabYaw: T?.yaw || 0, feetLift: busy ? 1 : 0, wobble: r.wobble, bump: r.bump, celebrate: r.celebrate, lift: Math.max(-.02, r.comp.x), boardQ: bq, airT: r.airT, panic: false });
    rig.update(anim, dt); if (rig.was) { actor.updateMatrixWorld(true); rig.ease(dt); }
    board.position.set(0, PAD.wheel + anim.lift + (anim.boardUp || 0) * (busy ? .35 : 1), 0); board.quaternion.copy(bq).multiply(Qn().setFromAxisAngle(UPV, st - vt)); wheel.rotation.x = r.wheel * (Math.cos(psi - vt) >= 0 ? 1 : -1);
    const sq = clamp(-r.comp.x * 1.6, 0, .10) + .02; wheel.scale.set(1 + sq * .7, 1 - sq, 1 + sq * .35);     // tyre squash, side bulge
    const gh = ground(r.x, r.z, r.s).h, up = Math.max(0, r.y - gh), k = clamp(1 - up / 3.5, .15, 1); blob.position.set(r.x, gh + .012, r.z); blob.rotation.y = yaw; blob.scale.set(1.25 * (1 + up * .12), 1, .62 * (1 + up * .12)); blob.material.opacity = k * .9;
  }
  /** Cloth and hair settle on the body once it stands where it should. still: standing on the ground beside the road, not riding. */
  drape(dt, still = false) {
    const cl = this.rig.cloth; if (!cl || !this.rig.root.visible || dt <= 0) return; const p = this.actor.position, a = this.actor.rotation.y, c = Math.cos(a), s = Math.sin(a), deck = !still && !this.doll.on;
    cl.step(Math.min(dt, .05), this.actor, (x, z, y) => still ? .025 : deck && y > .32 ? -9 : Math.max(deck && Math.abs(x) < .42 && Math.abs(z) < .16 ? .225 + this.anim.lift : -9, height(p.x + x * c + z * s, p.z - x * s + z * c) - p.y + .04));
  }
}
