// Loose cloth and long hair: capes, coats, skirts, braids. Each sheet is a lattice of small bones the model brings along (tools/rig-cast/rig.mjs).
// Every point knows where the body would carry it. It is pulled there by a soft spring, trails in the wind, and is pushed out of legs, arms, trunk and ground.
// So cloth can swing as far as it likes but always ends up on the outside of the body. Row 0 is sewn on; the rows below it are free.
//
// Settings per sheet, in characters.js under cloth:
//   side: 'back' stays behind the trunk, 'front' stays before it, 'round' goes round the legs
//   hang: 0 to 1, how much it falls straight down instead of tilting with the body. k: spring. wind: how far it trails. narrow, set: draws it in and back. knit: how much neighbours move together
import * as THREE from 'three';
import { clamp, lerp } from './track.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), a = V(), b = V(), c = V(), d = V(), e = V(), q = Q(), q2 = Q(), UP = V(0, 1, 0);
const BASE = { side: 'round', hang: .35, k: 70, damp: .42, wind: .5, pad: .02, narrow: 1, set: 0, arms: .058, knit: .30 };
export class Cloth {
  constructor(rig, data) {
    this.rig = rig; this.names = Object.keys(rig.b); this.q = {}; this.p = {}; for (const n of this.names) { this.q[n] = Q(); this.p[n] = V(); this[n] = null; }
    this.inv = {}; for (const n of this.names) this.inv[n] = rig.rest[n].q.clone().invert();
    const [bw, bz, bh] = rig.who.trunk; this.trunk = { bw, bz, bh }; this.legs = rig.who.legs || [.09, .07]; this.t = 0; this.last = V(); this.vel = V(); this.acc = V(); this.fresh = true;
    this.sheets = data.map(s => { const o = { ...BASE, ...(rig.who.cloth?.[s.id] || {}) }, R = s.rows, N = s.cols; return { ...s, o, n: s.nodes.map((m, i) => { const r = Math.floor(i / N), up = i - N, p = V(...m.p), f = r / (R - 1), rest = p.clone(); if (r) { rest.x *= lerp(1, o.narrow, Math.min(1, f * 2)); rest.z -= o.set * Math.min(1, f * 2); } return { r, f, i, up, top: i % N, p, rest, w: Object.entries(m.w), bone: r ? rig.cl[`Cl_${s.id}_${i % N}_${r}`] : null, x: V(), goal: V(), o: V(), v: V(), q: Q(), ph: (i % N) * .9 + r * 1.3 }; }) }; });
    const H = rig.rest.Hips.p, N = rig.rest.Neck.p; for (const s of this.sheets) for (const n of s.n) { c.copy(N).sub(H); d.copy(n.rest).sub(H); n.lim = d.z - c.z * clamp(d.dot(c) / c.lengthSq(), -.25, 1); }   // how far before or behind the trunk it was modelled
    for (const s of this.sheets) for (const n of s.n) if (n.r) { const u = s.n[n.up]; n.len = n.rest.distanceTo(u.rest); n.dir = n.p.clone().sub(u.p).normalize(); }
  }
  /** Where the bones stand now, in the rig's own space. */
  skeleton() { const { rig, p: P, q: R } = this; for (const n of this.names) { const o = rig.b[n], u = rig.parent[n]; if (u) { R[n].copy(R[u]).multiply(o.quaternion); P[n].copy(o.position).applyQuaternion(R[u]).add(P[u]); } else { R[n].copy(o.quaternion); P[n].copy(o.position); } } }
  carry(n, out) { out.set(0, 0, 0); let W = 0; n.q.set(0, 0, 0, 0); for (const [m, w] of n.w) { q.copy(this.q[m]).multiply(this.inv[m]); a.copy(n.rest).sub(this.rig.rest[m].p).applyQuaternion(q).add(this.p[m]); out.addScaledVector(a, w); W += w; const s = n.q.x * q.x + n.q.y * q.y + n.q.z * q.z + n.q.w * q.w < 0 ? -w : w; n.q.x += q.x * s; n.q.y += q.y * s; n.q.z += q.z * s; n.q.w += q.w * s; } out.divideScalar(W); n.q.normalize(); return out; }
  yaw(n) { a.set(0, 0, 1).applyQuaternion(n); if (a.x * a.x + a.z * a.z < .12) a.set(0, a.y > 0 ? -1 : 1, 0).applyQuaternion(n); return Math.atan2(a.x, a.z); }
  /** floor(x, z, y): lowest height allowed there, in the rig's space. at: the object that carries the rig in the world. */
  step(dt, at, floor) {
    if (dt <= 0) return; this.skeleton(); this.t += dt; const { P = this.p } = this, yaw = at.quaternion, back = q2.copy(yaw).invert().clone();
    c.copy(P.Hips).applyQuaternion(yaw).add(at.position); const jump = this.fresh || c.distanceTo(this.last) > 2.5; d.copy(c).sub(this.last).divideScalar(dt); this.last.copy(c); if (jump) { d.set(0, 0, 0); this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); }
    d.clampLength(0, 26); e.copy(d).sub(this.vel).divideScalar(dt).clampLength(0, 34); this.acc.lerp(e, 1 - Math.exp(-dt * 14)); this.vel.lerp(d, 1 - Math.exp(-dt * 16)); const v = this.vel.clone().applyQuaternion(back), ac = this.acc.clone().applyQuaternion(back), sp = v.length(), t = this.t;
    const caps = this.capsules(), n = Math.max(1, Math.min(3, Math.ceil(dt * 90))), h = dt / n;
    for (const s of this.sheets) {
      const o = s.o;
      for (const m of s.n) { this.carry(m, m.goal); if (!m.r) { m.x.copy(m.goal); continue; } const u = s.n[m.top], hg = o.hang * Math.pow(m.f, .6); if (hg) { const ref = o.side === 'round' ? 'Hips' : 'Chest', y = this.yaw(this.q[ref]); q.setFromAxisAngle(UP, y); a.copy(m.rest).sub(u.rest).applyQuaternion(q).add(u.goal); m.goal.lerp(a, hg); m.q.slerp(q, hg * .8); } if (jump) { m.o.set(0, 0, 0); m.v.set(0, 0, 0); } if (jump) m.x.copy(m.goal); }
      for (let i = 0; i < n; i++) { if (s.cols > 2) this.knit(s); for (const m of s.n) {
        if (!m.r) continue; const f = m.f, w = o.wind * f, fl = sp * .16 * w;
        const ax = -v.x * w * 1.15 + fl * Math.sin(t * 10.5 + m.ph) * 2.2 - ac.x * .32 * f + .5 * f * Math.sin(t * 1.3 + m.ph * .4), ay = sp * w * .22 + fl * Math.sin(t * 13.1 - m.ph * 1.2) * 2 - ac.y * .22 * f - v.y * w * .6, az = -v.z * w * 1.15 + fl * Math.sin(t * 8.7 - m.ph) * 2.4 - ac.z * .32 * f + .4 * f * Math.sin(t * 1.7 + m.ph * .5);
        const K = o.k * lerp(1.9, 1, f), D = 2 * o.damp * Math.sqrt(K), dv = 1 / (1 + D * h); m.v.x = (m.v.x + (ax - K * m.o.x) * h) * dv; m.v.y = (m.v.y + (ay - K * m.o.y) * h) * dv; m.v.z = (m.v.z + (az - K * m.o.z) * h) * dv; m.v.clampLength(0, 7);
        b.copy(m.o); m.o.addScaledVector(m.v, h); m.x.copy(m.goal).add(m.o); const u = s.n[m.up];
        for (let k = 0; k < 2; k++) { d.copy(m.x).sub(u.x); const l = d.length(), max = m.len * 1.06; if (l > max) m.x.copy(u.x).addScaledVector(d, max / l); this.out(m, s, caps, floor); }
        m.o.copy(m.x).sub(m.goal); m.v.lerp(d.copy(m.o).sub(b).divideScalar(h), .6);
      } }
      for (const m of s.n) if (m.r) { const u = s.n[m.up]; d.copy(m.x).sub(u.x).normalize(); e.copy(m.dir).applyQuaternion(m.q); q.setFromUnitVectors(e, d); m.bone.position.copy(m.x); m.bone.quaternion.copy(q).multiply(m.q); }
    }
    this.fresh = false;
  }
  /** Threads run sideways too: a point follows its neighbours in the row and the one above, so a knee lifts a fold, not a single corner. */
  knit(s) {
    const N = s.cols; for (const m of s.n) if (m.r) { const c = m.top, l = s.n[m.i - c + (c ? c - 1 : s.ring ? N - 1 : 0)], r = s.n[m.i - c + (c < N - 1 ? c + 1 : s.ring ? 0 : c)], u = s.n[m.up]; m.k ??= V(); m.k.copy(l.o).add(r.o).multiplyScalar(.5); if (u.r) m.k.lerp(u.o, .25); }
    for (const m of s.n) if (m.r) m.o.lerp(m.k, s.o.knit);
  }
  capsules() {
    const P = this.p, [th, sh] = this.legs, sit = V(0, -.02, -.045).applyQuaternion(this.q.Hips), L = [{ leg: 1, a: P.LeftUpperLeg.clone().add(sit), b: P.RightUpperLeg.clone().add(sit), r: this.trunk.bh * .62 }]; for (const n of ['Left', 'Right']) { L.push({ leg: 1, a: P[n + 'UpperLeg'], b: P[n + 'LowerLeg'], r: th }, { leg: 1, a: P[n + 'LowerLeg'], b: P[n + 'Foot'], r: sh }); const w = P[n + 'Hand'], f = P[n + 'LowerArm'], tip = w.clone().sub(f).multiplyScalar(.55).add(w); L.push({ a: P[n + 'UpperArm'], b: f, r: 1.15 }, { a: f, b: tip, r: 1 }); }
    for (const k of L) { k.d = k.b.clone().sub(k.a); k.l = k.d.lengthSq(); } return L;
  }
  /** Move a point out of everything solid. */
  out(m, s, caps, floor) {
    const { o } = s, { p: P, trunk: T } = this, x = m.x, face = o.side === 'back' ? -1 : o.side === 'front' ? 1 : 0;
    if (face) {                                                // behind or before the trunk, never in it
      c.copy(P.Neck).sub(P.Hips); const u = clamp(d.copy(x).sub(P.Hips).dot(c) / c.lengthSq(), -.25, 1); q.copy(this.q.Hips).slerp(this.q.Chest, clamp(u * 1.6, 0, 1)); a.copy(P.Hips).addScaledVector(c, u); d.copy(x).sub(a).applyQuaternion(q2.copy(q).invert());
      const w = T.bw * lerp(1, .72, clamp((u - .8) / .2, 0, 1)), k = Math.abs(d.x) / w; if (k < 1.0) { const e1 = face * Math.min(face * T.bz + T.bh * Math.sqrt(1 - k * k) + o.pad, face * m.lim); if ((d.z - e1) * face < 0) { d.z = e1; x.copy(d.applyQuaternion(q)).add(a); } }
      e.set(0, 0, face).applyQuaternion(this.q.Chest);
    }
    for (const k of caps) {
      const r = (k.leg ? k.r : k.r * o.arms) + o.pad; d.copy(x).sub(k.a); const u = clamp(d.dot(k.d) / k.l, 0, 1); d.addScaledVector(k.d, -u); let l = d.length(); if (l >= r) continue;
      if (l < 1e-4) d.set(0, 0, face || 1); else d.divideScalar(l); if (face) { d.addScaledVector(e, 1.3).normalize(); const g = a.copy(x).sub(k.a).addScaledVector(k.d, -u), B = g.dot(d), D = B * B - g.lengthSq() + r * r; x.addScaledVector(d, D > 0 ? -B + Math.sqrt(D) : r - l); } else x.addScaledVector(d, r - l);
    }
    const f = floor(x.x, x.z); if (x.y < f) { const g = f - x.y; x.y = f; d.set(x.x - P.Hips.x, 0, x.z - P.Hips.z); const l = d.length() || 1; x.addScaledVector(d, Math.min(.35 * g, .10) / l); }
  }
}
