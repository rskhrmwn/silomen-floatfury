// Computer riders: the rivals of a race and the companions of a cruise. Each one is a real Ride with its own body, and a Driver that holds its controls.
import * as THREE from 'three';
import { at, curve, ground, height, sdist, wrap, clamp, lerp, smooth, LEN, KICKERS, HALF } from './track.js';
import { Ride } from './physics.js';
import { Body } from './body.js';
import { Trail } from './trail.js';
import { Burner } from './nitro.js';

const STEP = 1 / 120, GRABS = ['indy', 'nose', 'method'], turned = a => Math.atan2(Math.sin(a), Math.cos(a));
const corner = (r, radius) => r.corner ? r.corner(radius) * .84 : Math.sqrt(8.2 * radius) * .92;
/** The highest speed now from which every bend within sight can still be made. nerve: 1 is careful. */
function limit(r, nerve) { let v = 99; for (let x = 0; x < 84; x += 6) { const k = Math.abs(curve(r.s + x)); if (k > .004) v = Math.min(v, Math.sqrt((corner(r, 1 / k) * nerve) ** 2 + 2 * 4.6 * Math.max(0, x - 4))); } return v; }

/** Holds the controls of one ride: keeps a lane, brakes for bends, goes round other riders. */
export class Driver {
  constructor(ride, seed = Math.random() * 100) { this.ride = ride; this.lane = 1.2; this.home = 1.2; this.t = seed; this.i = {}; this.hop = null; this.rest = 4 + Math.random() * 8; this.brake = false; }
  /** others: rides to go round. want: speed to aim for, m/s. nerve: how close to the limit in bends. line: 0 to 1, how much to cut the inside of bends. */
  drive(dt, { others = [], want = 30, nerve = 1, line = 0, play = false, nitro = false }) {
    const r = this.ride; this.t += dt; const bend = curve(r.s + 6 + r.v * .7), i = this.i = { steer: 0, go: false, brake: false, jump: false, nitro: false, grab: false, shuv: false, varial: false };
    let lane = lerp(this.home + .45 * Math.sin(this.t * .31) + .25 * Math.sin(this.t * .73 + 2), -Math.sign(bend) * 2.3, line * smooth(.006, .02, Math.abs(bend)));
    let slow = 99; for (const o of others) { const gap = sdist(o.s, r.s), near = Math.abs(o.d - r.d); if (gap < -1 || gap > 5 + Math.max(0, r.v - o.v) * 1.5 || o.y > r.y + 3) continue; if (Math.abs(o.d - lane) < 1.25) { const g = r.d === o.d ? (o.d > 0 ? -1 : 1) : Math.sign(r.d - o.d); let q = o.d + g * 1.5; if (Math.abs(q) > 3.3) q = o.d - g * 1.5; lane = q; } if (gap > 0 && gap < 2.4 && near < .75) slow = Math.min(slow, o.v - .3); }
    for (const k of KICKERS) { const q = sdist(k.s, r.s); if (q > -2 && q < 10 + r.v * 1.2) { const on = play || line; if (on && Math.abs(r.d - k.d) < 1.6) { lane = k.d; } else if (Math.abs(lane - k.d) < 2.2) lane = k.d > 0 ? k.d - 2.5 : k.d + 2.5; } }      // straight over a ramp, or well clear of it
    this.lane += (clamp(lane, -3.3, 3.3) - this.lane) * (1 - Math.exp(-dt * 1.7));
    // aim at a point on the lane further on, seen from where the board will be once it has answered: it takes a moment to lean over
    const lag = .22, far = 4.5 + r.v * .62, X = r.x + r.vx * lag, Z = r.z + r.vz * lag, p = at(r.s + r.v * lag + far, this.lane), e = this.e = turned(Math.atan2(p.x - X, p.z - Z) - r.yaw - (r.turn || 0) * lag), rate = 2 * r.v * Math.sin(clamp(e, -1.2, 1.2)) / far;
    want = this.want = Math.min(want, limit(r, nerve), slow); if (r.v > want + (this.brake ? .3 : 1.6)) this.brake = true; else this.brake = false;
    if (r.air) { const far = r.toLand; if (this.trick && r.airT > .10 && far > .30) i.grab = this.trick; return i; } this.trick = r.landT > .5 && !this.hop ? null : this.trick;
    i.steer = r.v < 5 ? clamp(e * 2.4, -1, 1) : clamp(Math.atan(rate * Math.max(4.2, r.v) / 9.8) / (.698 * (r.tune?.lean || 1)) * lerp(1 / 1.75, 1, smooth(10, 20, r.v)) * 1.08, -1, 1); i.brake = this.brake; i.go = !this.brake && r.v < want; i.nitro = nitro && !this.brake && r.v < want - 2 && Math.abs(bend) < .008; if (this.brake && Math.abs(i.steer) > .3 && r.v < want + 4) i.brake = false;      // small corrections in a bend by easing off, big ones with a slide
    if (play) { // a hop with a grab now and then, on straight road
      if (this.hop !== null) { i.jump = this.hop > 0; if ((this.hop -= dt) < -.1) this.hop = null; }
      else if ((this.rest -= dt) < 0) { let flat = r.v > 7 && Math.abs(r.d) < 4 && r.wobble < .1; for (let x = 0; x < r.v * 2; x += 5) if (Math.abs(curve(r.s + x)) > .006) flat = false; if (KICKERS.some(k => Math.abs(sdist(k.s, r.s)) < 26)) flat = false; if (flat) { this.hop = .36; this.trick = GRABS[Math.random() * 3 | 0]; this.rest = 9 + Math.random() * 16; } else this.rest = .6; }
    }
    return i;
  }
}

/** One computer rider. gear: { c: character, b: board, rig, doll, deck: { root, wheel, half }, tune }. */
export class Mate {
  constructor(scene, hooks, blobOf, gear, role) {
    Object.assign(this, gear, { role, name: gear.c.name }); this.scene = scene; const r = this.ride = new Ride(); if (gear.tune) r.tune = gear.tune; this.actor = new THREE.Group(); this.board = new THREE.Group(); this.board.add(this.deck.root); this.actor.add(this.board, this.rig.root); this.rig.root.visible = true; this.blob = blobOf(); scene.add(this.actor, this.blob);
    this.body = new Body(r, hooks).wear({ actor: this.actor, board: this.board, blob: this.blob, rig: this.rig, doll: this.doll, wheel: this.deck.wheel }); this.doll.on = false; this.trail = new Trail(scene); this.jet = new Burner(scene, gear.b.flame); this.pilot = new Driver(r); this.acc = 0; this.owed = 0; this.skip = 0; this.laps = 0; this.lapS = 0; this.done = null; this.slip = 60 + Math.random() * 90; this.tank = 6 + Math.random() * 8; this.shade(false);
  }
  dispose() { this.scene.remove(this.actor, this.blob); this.actor.remove(this.rig.root); this.blob.material.dispose(); this.trail.dispose(); this.jet.dispose(); }
  shade(on) { if (this.shaded === on) return; this.shaded = on; this.actor.traverse(m => { if (m.isMesh && !m.userData.depth) m.castShadow = on; }); }
  place(s, d) { const r = this.ride; r.events.length = 0; r.reset(wrap(s), d); this.pilot.lane = this.pilot.home = d; this.pilot.brake = false; this.doll.on = false; this.rig.was = null; this.rig.t = 0; if (this.rig.cloth) this.rig.cloth.fresh = true; this.last = r.s; this.acc = this.owed = 0; this.lapS = sdist(r.s, 16); this.laps = 0; this.done = null; this.off = 0; }
  /** Metres ridden since the start line. */
  get far() { return this.laps * LEN + this.lapS; }
  /** World: { player: Ride, lead: metres the player has ridden, others: all other rides, obstacles, cam, still } */
  update(dt, w) {
    const r = this.ride; r.obstacles = w.obstacles; if (!w.still) {
      this.acc += dt; const plan = this.role === 'rival' ? this.race(dt, w) : this.follow(dt, w), i = r.float < 0 ? this.pilot.drive(dt, plan) : {};
      while (this.acc >= STEP) { this.acc -= STEP; r.step(i, STEP); if (this.role !== 'rival' && r.float < 0 && !r.air) this.keep(STEP, plan); }
      for (const o of w.others) this.touch(o); this.lapS += sdist(r.s, this.last); this.last = r.s; if (this.lapS >= LEN) { this.lapS -= LEN; this.laps++; } for (const e of r.events) this.heard?.(this, e); r.events.length = 0;
      this.off = r.float < 0 && (Math.abs(r.d) > 4.8 || r.v < .3 && plan.want > 4) ? this.off + dt : 0; if (this.off > 5) { this.off = 0; r.resume(r.s + 1, clamp(r.d, -2, 2)); }      // lost beside the road: back onto it
    } else r.pose(dt, {});
    this.draw(dt, w);
  }
  draw(dt, w) {
    const r = this.ride, c = w.cam, dx = r.x - c.position.x, dz = r.z - c.position.z, f = c.matrixWorld.elements, front = -(dx * f[8] + dz * f[10]), dist = this.dist = Math.hypot(dx, dz), seen = this.seen = front > -2.2 && dist < 320; this.front = front;
    const every = !seen ? 6 : dist > 110 ? 3 : dist > 50 ? 2 : 1; this.owed += dt; if (this.skip-- > 0 && r.float < 0 && !this.doll.on) { this.actor.position.set(r.x, r.y, r.z); this.blob.position.x = r.x; this.blob.position.z = r.z; } else { const t = Math.min(.1, this.owed); this.owed = 0; this.skip = every - 1; this.body.pose(t); if (dist < 22) this.body.drape(t); else if (this.rig.cloth) this.rig.cloth.fresh = true; }      // far off or behind the camera, a rider is posed less often
    this.actor.visible = this.blob.visible = seen; this.shade(seen && Math.hypot(r.x - w.player.x, r.z - w.player.z) < 5); this.jet.set(seen ? r : null, dt); this.trail.update(dt, seen ? this.b.trail : null, this.board, this.deck.half, r.float < 0 ? clamp((r.v - 5) / 9, 0, 1) : 0);
  }
  /** Riders do not pass through each other: they shove, both ways, but nobody falls from it. */
  touch(o) {
    const r = this.ride, dx = r.x - o.x, dz = r.z - o.z, q = dx * dx + dz * dz; if (q > .72 || q < 1e-6 || r.float >= 0 || o.float >= 0 || Math.abs(r.y - o.y) > 1.1) return; const l = Math.sqrt(q), g = (.85 - l) * .25, nx = dx / l, nz = dz / l; r.x += nx * g; r.z += nz * g; o.x -= nx * g; o.z -= nz * g; r.vx += nx * .25; r.vz += nz * .25; o.vx -= nx * .25; o.vz -= nz * .25;
  }
  /** Race pace: each rival has its own nerve. They ease off a little far ahead of the player and dig in when they are behind. */
  race(dt, w) {
    const r = this.ride, gap = this.far - w.lead, band = clamp(-gap / 160, -1, 1), ease = 1 - .33 * smooth(14, 190, gap), top = (r.tune?.top || 31) * (.90 + .06 * this.nerve) * ease; r.energy = Math.min(1, r.energy + dt / 58 * (1 + .6 * band)); if (r.energy > .62) this.burn = true; if (r.energy < .05) this.burn = false;
    const bend = Math.abs(curve(r.s)); if ((this.slip -= dt * (bend > .012 && r.v > 13 ? 3 : 0)) < 0 && !r.air && r.float < 0 && !this.done) { this.slip = 120 + 160 * Math.random() + 120 * this.nerve; r.bail('edge'); }      // everyone misjudges a bend sometimes
    return { others: w.others, want: this.done ? 13 : this.burn && ease > .97 ? (r.tune?.nitroTop || 38) : top, nerve: (.93 + .06 * this.nerve) * (ease + .05 * Math.max(0, band)), line: .7, nitro: this.burn && !this.done };
  }
  /** Company: hold a place near the player, hurry when they are fast, wait when they are slow or on the ground. */
  follow(dt, w) {
    const r = this.ride, p = w.player, gap = sdist(r.s, p.s); this.gap = gap; this.pt = (this.pt || 0) - dt; if (this.pt < 0) { this.pt = 9 + Math.random() * 10; this.spot = this.slot + (Math.random() - .5) * 5; }
    let want = p.v + (this.spot - gap) * .5; const down = p.float >= 0; if (down) want = gap < -5 ? 7 : gap > 30 ? .7 : 2.3; else if (gap > 34) want = Math.min(want, p.v * .5); want = clamp(want, 0, r.tune?.nitroTop || 38); const behind = gap < -14;
    if (gap < -190 && !this.seen) { r.resume(p.s - 60, this.pilot.home); r.v = Math.max(8, p.v); this.last = r.s; }      // left far behind and out of sight: ride back in
    this.behind = behind; if (behind && p.v > 24) r.energy = Math.max(r.energy, .3); return { others: w.others, want, nerve: behind ? 1.12 : 1.02, line: .25, play: !down && want > 6, nitro: behind && want > 30 };
  }
  /** Companions ride a little easier than physics allows, so the group stays together. */
  keep(dt, plan) {
    const r = this.ride, v = this.pilot.want; if (v === undefined) return; if (r.v < v) r.v = Math.min(v, r.v + (this.behind ? 7 : 2.2) * dt); else r.v = Math.max(v, r.v - 2.6 * dt); r.yaw += clamp(this.pilot.e, -.3, .3) * dt * 1.6;
  }
}
