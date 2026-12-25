// Riding model: throttle by weight shift, steering by carving, pop, air spin and tricks.
import * as THREE from 'three';
import { ground, fence, wallAt, at, curve, HALF, KICKERS, clamp, lerp, smooth, wrap, sdist } from './track.js';
import { Spring } from './rider.js';
import { PLAIN } from './stats.js';

const G = 13.5, MAXV = 14.5, PULL = 1.22;            // PULL: the motor's steady help. The loop has no overall drop, so this keeps the pace of a downhill run
const NITRO = { push: 15, last: 4 };                            // how hard nitro it pushes, and the seconds a full tank lasts
const clear = s => { for (const k of KICKERS) { const q = sdist(s, k.s); if (q > -3.5 && q < 2.4) return wrap(k.s + 2.6); } return s; };   // never set the rider down inside a ramp
const bite = (T, v) => lerp(1.75 * T.turn, T.hold * (1 + T.turn) / 2, smooth(10, 20, v));      // how sharply a lean turns the board: Turning decides at low speed, Stability joins in at high speed
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
export const TRICKS = {
  indy: { name: 'Indy grab', hand: 'Left', p: [.02, .07, .125], yaw: .30, pts: 120, tweak: [.12, 0] },
  nose: { name: 'Nose grab', hand: 'Right', p: [-.36, .06, .03], yaw: -.18, pts: 160, tweak: [0, -.28] },
  method: { name: 'Method', hand: 'Right', p: [-.10, .07, -.125], yaw: -.35, pts: 180, tweak: [-.45, .10] },
};
export class Ride {
  constructor() { this.guide = false; this.tune = PLAIN; this.energy = 0; this.obstacles = []; this.events = []; this.lean = new Spring(0, 1.7, .82); this.pitch = new Spring(0, 2.6, .62); this.slope = new Spring(0, 6, .9); this.bank = new Spring(0, 5, .9); this.comp = new Spring(0, 6, .30); this.tuck = new Spring(0, 1.5, .85); this.slide = new Spring(0, 2.0, .78); this.reset(12); }
  reset(s, d) {
    if (d === undefined) { s = clear(s); d = .4; } this.stuck = 0; const p = at(s, d); Object.assign(this, { x: p.x, z: p.z, y: p.y, vy: 0, v: 0, yaw: Math.atan2(p.tx, p.tz), s, d, air: false, airT: 0, charge: 0, charging: false, stance: 0, spin: 0, spinRate: 0, wheel: 0, kind: 'wood', toLand: 9, slip: 0,
      varial: 0, varialT: -1, shuv: 0, shuvT: -1, grab: null, grabT: 0, grabbed: null, wobble: 0, bump: 0, float: -1, coyote: 0, combo: [], accel: 0, brake: 0, carveSide: 0, carveT: 0, chain: 0, chainT: 0, landT: 9, celebrate: 0, steer: 0, dist: 0, slopeA: 0 });
    this.free = 0; this.line = null; this.assist = 0; this.boost = 0; this.firing = false; this.vx = this.vz = 0; this.off = 0; this.tuck.x = this.tuck.v = this.slide.x = this.slide.v = this.lean.x = this.lean.v = 0;
  }
  /** The highest speed, in m/s, at which this rider can hold a bend of radius r metres at full lean, without sliding. No margin for steering late. */
  corner(r) {
    const T = this.tune, a = 9.8 * Math.tan(40 * Math.PI / 180 * T.lean); let v = Math.sqrt(a * r); for (let n = 0; n < 12; n++) v = (v + Math.sqrt(a * r * bite(T, v))) / 2; return v;
  }
  /** With guide on, the board follows the road by itself, so steering is always relative to the road: hands off means "carry on along it", not "straight ahead". The help fades as the player steers and as the speed goes up, so fast bends are still theirs to ride. */
  follow(i, dt, maxLean) {
    if (!this.guide || this.air) { this.free = 0; this.line = null; this.assist = 0; return 0; }
    const T = this.tune, v = this.v, hand = Math.min(1, Math.abs(i.steer)), lag = .22, s = this.s + v * lag; let rate = curve(s + v * .12) * v;
    if (hand > .05) { this.free = 0; this.line = null; }
    else {                                   // hands off: also straighten up and hold this line on the road
      if (this.line === null) { const p = at(this.s), out = -this.vx * p.tz + this.vz * p.tx; this.line = clamp(this.d + out * .5, -3.1, 3.1); } this.free = Math.min(1, this.free + dt / .4);
      const far = 4.5 + v * .62, p = at(s + far, this.line), e = angle(Math.atan2(p.x - this.x - this.vx * lag, p.z - this.z - this.vz * lag) - this.yaw - (this.turn || 0) * lag); rate = lerp(rate, 2 * v * Math.sin(clamp(e, -1.2, 1.2)) / far, this.free);
    }
    const lean = Math.atan(rate * Math.max(4.2, v) / (9.8 * bite(T, v))), help = lerp(1, .45, smooth(17, 25, v)), want = clamp(lean / maxLean, -.75, .75) * help * (1 - hand);
    return this.assist = lerp(this.assist, want, 1 - Math.exp(-dt * 10));
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  get lead() { return Math.cos(this.stance + this.spin) >= 0 ? 1 : -1; }
  bail(why) { if (this.float >= 0) return; this.stuck = 0; this.float = 0; this.crashS = this.s; this.combo = []; this.chain = 0; this.grab = null; this.emit('bail', { why }); }
  land(vy, h) {
    const total = this.spin, half = Math.round(total / Math.PI), err = Math.abs(total - half * Math.PI), T = this.tune, unfinished = (this.shuvT >= 0 && this.shuvT < .86) || (this.varialT >= 0 && this.varialT < .86);
    this.air = false; this.y = h; const hit = clamp(-vy, 0, 14); this.comp.v -= hit * .035; this.landT = 0; this.emit('land', { hit, kind: this.kind });
    if (unfinished || err > T.land) { this.stance += half * Math.PI; this.spin = 0; this.shuvT = this.varialT = -1; this.bail('slam'); return; }
    this.stance = angle(this.stance + half * Math.PI); this.spin = total - half * Math.PI; this.spinRate = 0;
    if (err > .55) { this.wobble = 1; this.v *= .72; } else this.wobble = Math.max(this.wobble, clamp(hit / 14 - .45 * T.calm, 0, .6));
    const list = [...this.combo]; if (Math.abs(half) > 0) list.push({ name: `${Math.abs(half) * 180}`, pts: 90 * half * half }); if (this.airT > 1.15 && list.length) list.push({ name: 'Big air', pts: Math.round(this.airT * 80) });
    if (this.shuvT >= 0) { this.shuvT = -1; } if (this.varialT >= 0) { this.stance = angle(this.stance + Math.PI); this.varialT = -1; }
    if (list.length) { const clean = err < .28, pts = Math.round(list.reduce((a, b) => a + Math.abs(b.pts), 0) * (1 + .5 * (list.length - 1)) * (clean ? 1.25 : 1)); this.emit('trick', { names: list.map(l => l.name), pts, clean }); if (pts > 350) this.celebrate = 1.2; this.v = Math.max(this.v, Math.min(T.top, this.v + .8)); }
    this.combo = [];
  }
  /** Nitro: burns while held on the ground, with something in the tank and no brake. Returns true while it pushes. */
  burn(i, dt) {
    const on = !!i.nitro && !this.air && !i.brake && this.energy > (this.firing ? 0 : .03); if (on && !this.firing) this.emit('nitro'); this.firing = on;
    if (on) { this.energy = Math.max(0, this.energy - dt / NITRO.last); const top = this.tune.nitroTop; if (this.v < top) this.v = Math.min(top, this.v + NITRO.push * dt); } this.boost += ((on ? 1 : 0) - this.boost) * (1 - Math.exp(-dt * (on ? 9 : 4))); return on;
  }
  step(i, dt, studio = false) {              // i: {steer -1..1 (+ = left), go, brake, jump, grab: false | 'indy' | 'nose' | 'method', shuv, varial}
    if (this.float >= 0) return this.crashStep(dt);
    const T = this.tune; if (!studio && this.burn(i, dt)) i = { ...i, go: true };
    this.landT += dt; this.celebrate = Math.max(0, this.celebrate - dt); this.wobble = Math.max(0, this.wobble - dt * .9 * T.calm);
    this.steer = lerp(this.steer, i.steer, 1 - Math.exp(-dt * 7 * T.quick));
    const g0 = ground(this.x, this.z, this.s); if (studio) { g0.kind = 'wood'; }
    this.s = g0.s; this.d = g0.d; if (!this.air) this.kind = g0.kind;
    const off = this.kind === 'dirt' && !this.air;
    // ---- speed: lean forward to go, sit back to brake
    this.accel = lerp(this.accel, i.go && !this.air ? 1 : 0, 1 - Math.exp(-dt * 5)); this.brake = lerp(this.brake, i.brake && !this.air ? 1 : 0, 1 - Math.exp(-dt * 6));
    if (!this.air) {
      const sl = Math.abs(this.slide.x), push = i.go ? 5.4 * T.push * Math.max(0, 1 - this.v / (MAXV * T.speed)) : 0, tk = clamp(this.tuck.x, 0, 1);      // the hill does the rest: tucking cuts the air drag
      this.v += (push - .15 - lerp(.0050, .0016, tk) / (T.speed * T.speed) * this.v * this.v * (i.go ? 1 : 1.5) - (off ? 3.2 + .16 * this.v : 0) - (i.brake ? (sl > .3 ? 0 : 6.5) : 0) - 7.5 * sl + PULL - 9.8 * 1.6 * Math.sin(this.slope.x) * (this.slope.x > 0 && this.kind === 'road' ? .55 : 1)) * dt; if (this.v > T.top && !this.firing) this.v = Math.max(T.top, this.v - 5 * dt); this.v = clamp(this.v, 0, T.nitroTop);
      if (off && this.v > 9) this.wobble = Math.min(1, this.wobble + dt * (this.v - 6) * .16 / T.calm);
    }
    if (studio) this.v = 7;
    // ---- steering: the board banks, the bank turns it
    { const want = !this.air && !studio && i.brake && Math.abs(this.steer) > .3 && (this.v > 8 || Math.abs(this.slide.x) > .3 && this.v > 5) ? Math.sign(this.steer) : 0; this.slide.step(want, dt); this.tuck.step(!this.air && i.go && !i.brake && this.v > 11 && !this.charging ? 1 - .45 * T.keep * Math.abs(this.steer) : 0, dt, i.go ? .9 : 2); }
    const loose = this.air ? 0 : T.slip * smooth(18, 25, this.v) * smooth(.35, .60, Math.abs(this.lean.x)); if (loose > 0) this.wobble = Math.max(this.wobble, .7 * loose);      // an unsteady rider starts to shake and drift wide in a hard, fast turn
    const maxLean = (13 + 27 * smooth(1, 9, this.v)) * T.lean * Math.PI / 180, help = studio ? 0 : this.follow(i, dt, maxLean), target = this.air ? 0 : clamp(this.steer + help, -1, 1) * maxLean; this.lean.step(target, dt, this.air ? 2 : 1.75 * T.quick);
    const rate = this.air ? 0 : bite(T, this.v) * 9.8 * Math.tan(this.lean.x) / Math.max(4.2, this.v) * smooth(0, 1.5, this.v) * (1 + .95 * Math.abs(this.slide.x)) * (1 + .35 * this.boost); if (!studio) this.yaw += rate * dt; this.turn = rate;
    const grip = this.air ? 0 : off ? 4.5 : (9 - 4 * Math.min(1, Math.abs(this.slide.x))) * T.grip * (1 - .5 * loose), hx = Math.sin(this.yaw), hz = Math.cos(this.yaw); this.vx = lerp(this.vx, hx * this.v, 1 - Math.exp(-dt * grip)); this.vz = lerp(this.vz, hz * this.v, 1 - Math.exp(-dt * grip)); this.slip = this.vx * hz - this.vz * hx;
    // linked carves
    const c = Math.abs(this.lean.x) > .36 && !this.air && this.v > 5 ? Math.sign(this.lean.x) : 0;
    if (c) { this.carveT += dt; if (c !== this.carveSide && this.carveT > .12) { this.chain = this.chainT > 0 ? this.chain + 1 : 1; this.chainT = T.link; this.carveSide = c; if (this.chain > 1) { this.emit('carve', { n: this.chain }); if (T.pump < 0 || this.v < T.top) this.v = Math.max(3, this.v + T.pump); } } } else this.carveT = 0;
    this.chainT -= dt; if (this.chainT < 0 && !c) { this.chain = 0; this.carveSide = 0; }
    // ---- move
    const nx = studio ? this.x : this.x + this.vx * dt, nz = studio ? this.z : this.z + this.vz * dt, g = ground(nx, nz, this.s); let h = g.h; this.coyote -= dt;
    if (!this.air && h - this.y > .45 && !studio) { this.vx *= -.35; this.vz *= -.35; this.v *= .15; this.wobble = 1; this.emit('bonk'); if ((this.stuck += 1) > 3) this.bail('stuck'); return this.pose(dt, i); }
    this.stuck = Math.max(0, (this.stuck || 0) - dt * .5); if (this.air && h - this.y > .28 && !studio) { this.vx *= -.3; this.vz *= -.3; this.v *= .3; this.emit('bonk'); return this.pose(dt, i); }
    this.x = nx; this.z = nz; this.dist += this.v * dt;
    // anticipation and pop
    if (i.jump && !this.air) { this.charging = true; this.charge = Math.min(1, this.charge + dt * 2.4); }
    else if (this.charging) { const p = this.charge; this.charging = false; this.charge = 0; if (!this.air || this.coyote > 0) { this.vy = Math.max(this.vy, 0) + (3.9 + 2.7 * p) * T.pop; this.air = true; this.airT = 0; this.y += .02; this.pitch.v += 2.6 * this.lead; this.emit('jump', { p }); } }
    if (this.air) { this.charging = this.charging && i.jump; }
    if (!this.air) {
      const vg = clamp((h - this.y) / dt, -9, 7.5), drop = this.y - h, fall = this.vyG ?? 0; this.vyG = lerp(fall, vg, 1 - Math.exp(-dt * 30));
      if (drop > .16 || (fall > 1.2 && vg < fall - 1.5 && this.v > 3)) { this.air = true; this.airT = 0; this.vy = Math.max(fall, 0) * 1.12; this.coyote = .16; this.emit('lip'); } else { this.y = h; this.vy = 0; }
    }
    if (this.air) {
      this.airT += dt; this.vy -= G * dt; this.y += this.vy * dt; const u = this.vy, dh = Math.max(0, this.y - h); this.toLand = (u + Math.sqrt(u * u + 2 * G * dh)) / G;
      this.spinRate = lerp(this.spinRate, this.steer * 9.6 * T.spin, 1 - Math.exp(-dt * 11)); if (Math.abs(i.steer) < .1 && this.toLand < .30) { const t = Math.round(this.spin / Math.PI) * Math.PI; this.spin += (t - this.spin) * (1 - Math.exp(-dt * 9)); this.spinRate *= Math.exp(-dt * 8); } this.spin += this.spinRate * dt;
      if (i.shuv && this.shuvT < 0 && this.varialT < 0 && !this.grab) { this.shuvT = 0; this.combo.push({ name: 'Shuvit 360', pts: 220 }); this.emit('flick'); }
      if (i.varial && this.varialT < 0 && this.shuvT < 0 && !this.grab) { this.varialT = 0; this.combo.push({ name: 'Body varial', pts: 200 }); this.emit('flick'); }
      const busy = (this.shuvT >= 0 && this.shuvT < 1) || (this.varialT >= 0 && this.varialT < 1);
      if (i.grab && !busy && this.toLand > .16) { if (!this.grab) { this.grab = i.grab; this.grabT = 0; } this.grabT += dt; if (this.grabT > .16 && !this.grabbed) { this.grabbed = this.grab; const k = TRICKS[this.grab]; this.combo.push({ name: k.name, pts: k.pts }); this.emit('grab'); } } else if (this.grab) { this.last = this.grab; this.grab = null; this.grabbed = null; }
      if (this.y <= h && this.vy < 4) { this.kind = g.kind; this.grab = this.grabbed = null; this.land(this.vy, h); this.vy = 0; this.vyG = 0; this.toLand = 0; }
    } else { this.toLand = 0; this.airT = 0; this.spin *= Math.exp(-dt * 10); }
    for (const k of ['shuvT', 'varialT']) if (this[k] >= 0) this[k] = Math.min(1, this[k] + dt / .56 * T.flick);
    if (!studio) this.collide(g);
    this.pose(dt, i);
  }
  collide(g) {
    this.d = g.d; this.s = g.s; const e = Math.abs(g.d), w = fence(this, this.s, .35);
    if (w) { const vn = this.vx * w.nx + this.vz * w.nz; if (vn < 0) { this.vx -= 1.25 * vn * w.nx; this.vz -= 1.25 * vn * w.nz; if (vn < -6.5 * this.tune.tough) return this.bail('edge'); if (vn < -1.5) { this.v *= .6; this.wobble = 1; this.emit('bonk'); } this.yaw += angle(Math.atan2(this.vx, this.vz) - this.yaw) * .6; } }      // along a house front: a scrape when shallow, a crash when steep
    if (e > HALF && !wallAt() || (this.wobble >= 1 && this.kind === 'dirt' && this.v > 15)) return this.bail('edge');
    for (const o of this.obstacles) { const dx = this.x - o.x, dz = this.z - o.z, r = o.r + .28, q = dx * dx + dz * dz; if (q < r * r && this.y < o.top) { const l = Math.sqrt(q) || 1, nx = dx / l, nz = dz / l, vn = this.vx * nx + this.vz * nz; this.x = o.x + nx * r; this.z = o.z + nz * r; if (vn < 0) { this.vx -= 1.4 * vn * nx; this.vz -= 1.4 * vn * nz; if (vn < -7 * this.tune.tough) return this.bail('hit'); if (vn < -2) { this.v *= .45; this.wobble = 1; this.yaw += angle(Math.atan2(this.vx, this.vz) - this.yaw) * .5; this.emit('bonk'); } } } }
  }
  pose(dt, i) {                              // board attitude: ground slope + weight shift + pop
    const f = .32, hx = Math.sin(this.yaw), hz = Math.cos(this.yaw); let sl = 0, bk = 0;
    if (!this.air) { const a = ground(this.x + hx * f, this.z + hz * f, this.s).h, b = ground(this.x - hx * f, this.z - hz * f, this.s).h; sl = clamp(Math.atan2(a - b, 2 * f), -.6, .6); if (this.kind === 'dirt') { const l = ground(this.x + hz * f, this.z - hx * f, this.s).h, r = ground(this.x - hz * f, this.z + hx * f, this.s).h; bk = clamp(Math.atan2(l - r, 2 * f), -.4, .4); } } else sl = clamp(this.vy * .035, -.22, .26);
    this.slope.step(sl, dt, this.air ? 1.6 : 6); this.bank.step(bk, dt);
    const n = this.v * dt; this.bump = !this.air && this.v > .5 ? (Math.sin(this.dist * (this.kind === 'dirt' ? 3.1 : 11)) * (this.kind === 'dirt' ? .03 : .006) + Math.sin(this.dist * 1.7) * .02) * clamp(this.v / 8, 0, 1) : 0;
    this.pitch.step((-.075 * this.accel + .20 * this.brake + (this.charge > 0 ? -.05 : 0)) , dt); this.comp.step(0, dt); this.wheel += n / .146;
  }
  crashStep(dt) {                            // the falling body moves the ride (main.js, ragdoll.js) and calls resume() once the rider is on their feet
    this.firing = false; this.boost *= Math.exp(-dt * 6); this.float += dt; this.v *= Math.exp(-dt * 1.5); this.lean.step(0, dt); this.slide.step(0, dt); this.tuck.step(0, dt); if (this.float > 11) this.resume(this.crashS - 6);
  }
  /** Where a fallen rider gets back on: the nearest good spot on the road. */
  spot(x, z) {
    const g = ground(x, z, this.s), s = wrap(g.s + .6); let d = clamp(g.d, -HALF + 1.6, HALF - 1.6); for (const k of KICKERS) { const q = sdist(s, k.s); if (q > -4 && q < 2.6 && Math.abs(d - k.d) < 2.3) d = k.d + (d < k.d ? -2.3 : 2.3) * (Math.abs(k.d + (d < k.d ? -2.3 : 2.3)) < HALF - 1.2 ? 1 : -1); }      // beside a ramp, never in it
    for (const o of this.obstacles) { const p = at(s, d); if ((p.x - o.x) ** 2 + (p.z - o.z) ** 2 < (o.r + .8) ** 2) d -= Math.sign(d || 1) * (o.r + 1.2); } return { s, d, ...at(s, d) };
  }
  resume(s, d) { const e = this.energy; this.reset(wrap(s), d); if (e !== undefined) this.energy = e; this.v = 2.5; this.vx = Math.sin(this.yaw) * 2.5; this.vz = Math.cos(this.yaw) * 2.5; this.emit('pop'); }
}
