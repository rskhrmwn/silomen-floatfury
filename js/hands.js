// Fingers and thumb. A hand shape is { curl: [index, middle, ring, little], spread, thumb: [under, close, bend] }, all in radians.
//   curl:   how far a finger folds at the knuckle; the two joints after it follow. Or [knuckle, middle joint, tip] to set each.
//   spread: opens index and middle into a V.
//   thumb:  under = swings below the palm, close = swings across towards the little finger, bend = folds its own two joints.
import * as THREE from 'three';
import { lerp } from './track.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), X = V(1, 0, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
export const FINGERS = ['Index', 'Middle', 'Ring', 'Little'], SIDES = [['Right', -1], ['Left', 1]];
export const RELAXED = { curl: [.24, .34, .42, .50], spread: 0, thumb: [.45, .16, .22] };
const three = c => Array.isArray(c) ? c : [c, c * 1.12, c * .62];
export const blend = (a, b, k) => ({ curl: a.curl.map((c, i) => { const u = three(c), w = three(b.curl[i]); return u.map((x, j) => lerp(x, w[j], k)); }), spread: lerp(a.spread || 0, b.spread || 0, k), thumb: (a.thumb || RELAXED.thumb).map((x, i) => lerp(x, (b.thumb || RELAXED.thumb)[i], k)) });
export class Hands {
  constructor(rig) {
    this.b = rig.b; this.ax = {}; const p = n => rig.rest[n].p;
    for (const [n, sx] of SIDES) for (const f of [...FINGERS, 'Thumb']) {
      const d = p(n + f + 2).clone().sub(p(n + f + 1)).normalize(), pulp = f === 'Thumb' ? V(sx * .25, -.75, -.60) : V(0, -1, 0);
      this.ax[n + f] = d.clone().cross(pulp).normalize(); if (f !== 'Thumb') this.ax[n + f + 'fan'] = Math.atan2(d.z, Math.abs(d.x)) * sx;
    }
  }
  set(n, h) {
    const sx = n === 'Left' ? 1 : -1;
    FINGERS.forEach((f, i) => { const c = three(h.curl[i]), a = this.ax[n + f], fold = Math.min(1, Math.max(0, c[0]) / 1.4);
      this.b[n + f + 1].quaternion.setFromAxisAngle(Y, this.ax[n + f + 'fan'] * fold * .8 + (i < 2 ? sx * (i ? 1 : -1) * (h.spread || 0) : 0)).multiply(q1.setFromAxisAngle(a, c[0]));
      this.b[n + f + 2].quaternion.setFromAxisAngle(a, c[1]); this.b[n + f + 3].quaternion.setFromAxisAngle(a, c[2]); });
    const [u, c, b] = h.thumb || RELAXED.thumb, a = this.ax[n + 'Thumb'];
    this.b[n + 'Thumb1'].quaternion.setFromAxisAngle(Y, sx * c).multiply(q2.setFromAxisAngle(X, u)); this.b[n + 'Thumb2'].quaternion.setFromAxisAngle(a, b * .8); this.b[n + 'Thumb3'].quaternion.setFromAxisAngle(a, b * 1.1);
  }
}
