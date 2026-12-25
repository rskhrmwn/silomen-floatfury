// Collectable volts, and soft round puffs for sand, splash, sparks and confetti.
import * as THREE from 'three';
import { at, LEN, KICKERS } from './track.js';
import { L } from './coast.js';
/** A volt: a fat lightning bolt, lime with an ink outline, like the badge in the HUD. `grow` makes the slightly bigger shell behind the outline. */
const boltGeo = grow => { const s = new THREE.Shape([[.06, .27], [-.155, -.045], [-.015, -.045], [-.075, -.27], [.155, .06], [.015, .06], [.115, .27]].map(p => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: .045, bevelEnabled: true, bevelSegments: 2, bevelSize: .022 + grow, bevelThickness: .022 + grow }); g.translate(0, 0, -.0225); return g; };
const VOLT_VERT = `varying vec3 n, v, m; uniform float time; void main(){ float id = float(gl_InstanceID), a = .85 * sin(time * 2.1 + id * .55); mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a)); vec3 q = position, k = normal; m = normal; q.xz = r * q.xz; k.xz = r * k.xz; vec4 w = instanceMatrix * vec4(q, 1.); w.y += .06 * sin(time * 2.2 + id * 1.7); vec4 e = modelViewMatrix * w; n = normalize(normalMatrix * k); v = normalize(-e.xyz); gl_Position = projectionMatrix * e; }`;
const voltMat = () => new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, vertexShader: VOLT_VERT, fragmentShader: `varying vec3 n, v, m; void main(){ float f = max(dot(normalize(n), normalize(v)), 0.), face = smoothstep(.75, .9, abs(m.z)); vec3 lime = vec3(.67, 1., .037); vec3 c = mix(lime * vec3(.42, .50, .5), vec3(1.02, 1.42, .05), face); c += vec3(.75, .8, .5) * smoothstep(.93, .99, f) * face * .35; gl_FragColor = vec4(c, 1.); }` });
const inkMat = u => new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, vertexShader: VOLT_VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(.006, .008, .013, 1.); }' });
export class Volts {
  constructor(scene) {
    this.list = []; const add = (s, d, y) => { const p = at(s, d); this.list.push({ x: p.x, y: p.y + y, z: p.z, a: p.a, on: true, t: 0 }); };
    for (let g = 0; g < 25; g++) { const s0 = LEN * (g + .35) / 25; if (KICKERS.some(k => Math.abs(k.s - s0 - 6) < 20)) continue; for (let i = 0; i < 6; i++) add(s0 + i * 3.1, 1.75 * Math.sin(i * .95 + g), .85); }
    for (const k of KICKERS) for (let i = 0; i < 4; i++) add(k.s + 4.2 + i * 2.3, k.d, 2.1 + .75 * Math.sin((i + .6) / 4 * Math.PI));
    this.mat = voltMat(); this.mesh = new THREE.InstancedMesh(boltGeo(0), this.mat, this.list.length); this.ink = new THREE.InstancedMesh(boltGeo(.017), inkMat(this.mat.uniforms), this.list.length); this.ink.instanceMatrix = this.mesh.instanceMatrix; for (const o of [this.mesh, this.ink]) { o.frustumCulled = false; scene.add(o); } this.m = new THREE.Matrix4(); this.list.forEach((_, i) => this.write(i)); this.got = 0;
  }
  write(i) { const b = this.list[i], k = b.on ? Math.min(1, b.t) : 0; this.m.makeRotationY(b.a + Math.PI).scale(new THREE.Vector3(k, k, k)).setPosition(b.x, b.y, b.z); this.mesh.setMatrixAt(i, this.m); this.mesh.instanceMatrix.needsUpdate = true; }
  update(dt, r, hit) {
    this.mat.uniforms.time.value += dt;
    this.list.forEach((b, i) => { if (!b.on) { b.t += dt; if (b.t > 40) { b.on = true; b.t = 0; } return; } if (b.t < 1) { b.t += dt * 2; this.write(i); } const dx = b.x - r.x, dz = b.z - r.z; if (dx * dx + dz * dz < .95 && b.y > r.y - .3 && b.y < r.y + 2.25 && r.float < 0) { b.on = false; b.t = 0; this.write(i); this.got++; hit(b); } });
  }
}
export class Puffs {
  constructor(scene, n = 420) {
    this.n = n; this.p = []; this.i = 0; const g = new THREE.PlaneGeometry(2, 2); this.fade = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('fade', this.fade);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { amb: L.amb, brush: L.brush, mood: L.mood }, vertexShader: `attribute vec2 fade; varying vec2 u, f; varying vec3 c; varying float id; void main(){ u = position.xy; f = fade; id = float(gl_InstanceID); c = instanceColor; float s = length(instanceMatrix[0].xyz); vec4 m; if (fade.y > .5) m = modelViewMatrix * instanceMatrix * vec4(position, 1.); else m = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.) + vec4(position.xy * s * 1.7, 0., 0.); gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec2 u, f; varying vec3 c; varying float id; uniform vec3 amb[6]; uniform sampler2D brush; uniform float mood; void main(){ float a = 1.; if (f.y < .5) { float n = texture2D(brush, u * .16 + id * .37).x; a = smoothstep(1., .35, length(u) + (n - .5) * .9) * f.x * .32; } if (a < .01) discard; vec3 l = (amb[0] + amb[1] + amb[2] * 1.5 + amb[4] + amb[5]) * .36 + vec3(.5,.42,.32) * (1. - mood) * .6; gl_FragColor = vec4(c * l * (f.y > .5 ? 2. : 1.3), a); }` , side: THREE.DoubleSide }), n); this.mesh.frustumCulled = false; this.m = new THREE.Matrix4(); const c = new THREE.Color('#fff');
    for (let i = 0; i < n; i++) { this.p.push({ life: 0 }); this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m); this.mesh.setColorAt(i, c); } scene.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, size, life, color, grav = 5, flat = 0) { const i = this.i = (this.i + 1) % this.n; this.p[i] = { x, y, z, vx, vy, vz, size, life, max: life, grav, flat, r: Math.random() * 6 }; this.mesh.setColorAt(i, color); this.mesh.instanceColor.needsUpdate = true; }
  update(dt) {
    const q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), e = new THREE.Euler();
    for (let i = 0; i < this.n; i++) { const p = this.p[i]; if (p.life <= 0) { if (!p.done) { this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m); p.done = true; } continue; } p.life -= dt; const d = Math.exp(-dt * (p.flat ? 2.4 : 1.6)); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = Math.max(0, p.life / p.max), g = p.size * Math.sin(Math.PI * Math.min(1, .25 + (1 - k) * .75)) ; p.r += dt * 6; q.setFromEuler(e.set(p.r, p.r * .7, 0)); this.fade.setXY(i, Math.min(1, k * 1.6), p.flat); this.fade.needsUpdate = true; this.m.compose(v.set(p.x, p.y, p.z), q, p.flat ? s.set(g, g * .7, g) : s.set(g, g, g)); this.mesh.setMatrixAt(i, this.m); }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
