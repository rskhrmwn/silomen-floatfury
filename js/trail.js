// The light a rare board leaves behind at speed: two ribbons that stay where they were laid and fade with distance.
import * as THREE from 'three';
const N = 44;
export class Trail {
  constructor(scene) {
    this.u = { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, k: { value: 0 }, t: { value: 0 } }; const g = new THREE.BufferGeometry(), idx = []; this.pos = new Float32Array(N * 4 * 3); this.uv = new Float32Array(N * 4 * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2)); for (const o of [0, 2]) for (let i = 0; i < N - 1; i++) { const p = i * 4 + o, q = p + 4; idx.push(p, p + 1, q, p + 1, q + 1, q); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 a, b; uniform float k, t; varying vec2 q; void main(){ float e = 1. - abs(q.y), f = pow(max(0., 1. - q.x), 1.6); gl_FragColor = vec4(mix(a, b, smoothstep(0., .75, q.x)) * (pow(e, 3.) + .25 * e) * f * k * 1.9 * (.85 + .15 * sin(q.x * 26. + t * 30.)), 1.); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; scene.add(this.mesh); this.log = [];
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
  /** look: [near, far, length] or null. board: the group to follow. on: how strong, 0 to 1. */
  update(dt, look, board, half, on) {
    this.u.t.value += dt; const k = this.u.k; k.value += ((look ? on : 0) - k.value) * (1 - Math.exp(-dt * 4)); if (!look || k.value < .02) { this.log.length = 0; this.mesh.visible = false; return; }
    this.u.a.value.fromArray(look[0]); this.u.b.value.fromArray(look[1]); board.updateWorldMatrix(true, false); const at = (x, z) => new THREE.Vector3(z, .022, x).applyMatrix4(board.matrixWorld), L = at(.060, half), R = at(-.060, half), O = at(0, half), E = at(0, -half), last = this.log[0]; if (last && last.o.distanceTo(O) > 4) this.log.length = 0;
    const w = R.clone().sub(L).normalize().multiplyScalar(.026); this.log.unshift({ o: O, l: L, r: R, w }); let s = 0, n = 1; for (; n < this.log.length && n < N; n++) { s += this.log[n].o.distanceTo(this.log[n - 1].o); this.log[n].s = s; if (s > look[2]) { n++; break; } } this.log.length = Math.min(n, this.log.length); this.log[0].s = 0;
    for (let i = 0; i < N; i++) { const q = this.log[Math.min(i, this.log.length - 1)], x = Math.min(1, q.s / look[2]), m = 1 - .6 * x; [[q.l, -1], [q.l, 1], [q.r, -1], [q.r, 1]].forEach(([p, e], j) => { const o = i * 4 + j; this.pos[o * 3] = p.x + q.w.x * e * m; this.pos[o * 3 + 1] = p.y + q.w.y * e * m; this.pos[o * 3 + 2] = p.z + q.w.z * e * m; this.uv[o * 2] = x; this.uv[o * 2 + 1] = e; }); }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.uv.needsUpdate = true; this.mesh.visible = true;
  }
}
