// Nitro: blue canisters on the road, and what a boost looks like: jets behind the board, light on the road, streaks at the edges of the view.
// How fast a boost is and how long a full tank lasts live in physics.js (NITRO).
import * as THREE from 'three';
import { at, LEN, KICKERS, sdist } from './track.js';
const FILL = .25, BACK = 40, REACH = 1.15;                  // share of a tank in one canister; seconds until it returns; how close counts as a pick-up
const LANES = [1.2, -1.8, 2.3, 0, -2.4, 1.7, -.8];          // metres right of the centre line, taken in turn
const SPIN = `uniform float time; mat3 turn(float id){ float a = time * 1.9 + id * 1.3; mat3 y = mat3(cos(a), 0., -sin(a), 0., 1., 0., sin(a), 0., cos(a)), z = mat3(cos(.21), -sin(.21), 0., sin(.21), cos(.21), 0., 0., 0., 1.); return y * z; } float bob(float id){ return .07 * sin(time * 2.4 + id * 1.7); }`;
const BODY = `${SPIN} uniform float grow; varying vec3 n, v, p; void main(){ float id = float(gl_InstanceID); mat3 r = turn(id); p = position; vec4 w = instanceMatrix * vec4(r * (position + normal * grow), 1.); w.y += bob(id); vec4 e = modelViewMatrix * w; n = normalize(normalMatrix * (r * normal)); v = normalize(-e.xyz); gl_Position = projectionMatrix * e; }`;
const bottle = () => new THREE.LatheGeometry([[0, -.31], [.09, -.295], [.155, -.245], [.18, -.17], [.18, .09], [.155, .165], [.09, .215], [.05, .225], [.05, .25], [.12, .252], [.12, .292], [.05, .295], [.05, .33], [0, .33]].map(q => new THREE.Vector2(...q)), 20);
const glow = o => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...o });
// Two jets, a bright one inside a wide one; they point backwards along -z.
function jets({ time, on, A, B }) {
  const cone = new THREE.CylinderGeometry(.03, .5, 1, 18, 12, true).rotateX(Math.PI / 2).translate(0, 0, -.5), jet = new THREE.Group(), flames = [[.58, 1.7, 0], [.27, 1.15, 1]].map(([w, l, core]) => { const m = new THREE.Mesh(cone, glow({ side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time, on, A, B, core: { value: core } },
      vertexShader: `uniform float time, on; varying float k; varying vec3 n, v; varying float a; void main(){ k = -position.z; vec3 q = position; float fat = sin(3.1416 * pow(clamp(k, 0., 1.), .55)); q.xy = normalize(q.xy + 1e-5) * (.08 + .92 * fat) * .5; a = atan(q.y, q.x); q.xy += k * k * .16 * vec2(sin(time * 41. + k * 9.), cos(time * 53. + k * 7.)); vec4 e = modelViewMatrix * vec4(q, 1.); n = normalize(normalMatrix * vec3(position.xy, 0.)); v = normalize(-e.xyz); gl_Position = projectionMatrix * e; }`,
      fragmentShader: `uniform float time, on, core; uniform vec3 A, B; varying float k, a; varying vec3 n, v; void main(){ float f = abs(dot(normalize(n), normalize(v))), lick = .72 + .28 * sin(a * 3. + k * 16. - time * 60.) * sin(a * 2. - time * 23.); float s = pow(1. - k, 1.35) * smoothstep(0., .5, f) * lick * on; vec3 c = mix(A, B, core * (1. - k)); gl_FragColor = vec4(c * s, 1.); }` })); m.scale.set(w, w, l); m.userData.len = l; jet.add(m); return m; }); jet.rotation.order = 'YXZ'; jet.children.forEach(m => { m.renderOrder = 5; m.frustumCulled = false; }); return { jet, flames };
}
const aim = (jet, flames, r, k) => { const hx = Math.sin(r.yaw), hz = Math.cos(r.yaw); jet.position.set(r.x - hx * .36, r.y + .19, r.z - hz * .36); jet.rotation.set(-r.slope.x, r.yaw, 0); for (const f of flames) f.scale.z = f.userData.len * (.35 + .65 * k) * (.9 + .2 * Math.random()); };
const BLUE = [[.02, .50, 2.9], [1.3, 2.4, 3.6], [.01, .20, .75]];
/** The jets alone, for a computer rider. */
export class Burner {
  constructor(scene, [a, b] = BLUE) { this.u = { time: { value: 0 }, on: { value: 0 }, A: { value: new THREE.Vector3(...a) }, B: { value: new THREE.Vector3(...b) } }; Object.assign(this, jets(this.u)); this.jet.visible = false; scene.add(this.jet); }
  set(r, dt) { const k = r && r.float < 0 ? r.boost : 0; this.u.time.value += dt; this.u.on.value = k; if (this.jet.visible = k > .01) aim(this.jet, this.flames, r, k); }
  dispose() { this.jet.removeFromParent(); for (const f of this.flames) { f.geometry.dispose(); f.material.dispose(); } }
}
export class Nitro {
  constructor(scene, calm) {
    this.list = []; this.got = 0; this.u = { time: { value: 0 }, on: { value: 0 } }; const { time, on } = this.u; this.c = { A: { value: new THREE.Vector3() }, B: { value: new THREE.Vector3() }, C: { value: new THREE.Vector3() } }; const { A, B, C } = this.c; this.tint();
    for (let g = 0, i = 0; g < 25; g++) { const s = LEN * (g + .97) / 25; if (g % 2 || KICKERS.some(k => Math.abs(sdist(k.s, s)) < 13)) continue; const p = at(s, LANES[i++ % LANES.length]); this.list.push({ s, x: p.x, y: p.y + .82, z: p.z, on: true, t: 1 }); }      // in the gaps between rows of volts
    const n = this.list.length, geo = bottle();
    this.cans = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: { time, grow: { value: 0 } }, vertexShader: BODY, fragmentShader: `varying vec3 n, v, p; void main(){ float f = max(dot(normalize(n), normalize(v)), 0.), band = step(abs(abs(p.y + .04) - .115), .02), cap = step(.216, p.y); vec3 c = mix(vec3(.0, .10, .75), vec3(.02, .62, 1.75), smoothstep(.15, .85, f)); c = mix(c, vec3(1.15, 1.3, 1.4) * (.55 + .45 * f), band); c = mix(c, vec3(.5, .56, .66) * (.35 + .65 * f), cap); c += vec3(.8, 1., 1.1) * smoothstep(.93, .985, f) * .7; gl_FragColor = vec4(c, 1.); }` }), n);
    this.ink = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { time, grow: { value: .024 } }, vertexShader: BODY, fragmentShader: 'void main(){ gl_FragColor = vec4(.006, .008, .013, 1.); }' }), n);
    this.halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), glow({ uniforms: { time }, vertexShader: `${SPIN} varying vec2 q; varying float id; void main(){ q = position.xy; id = float(gl_InstanceID); float s = length(instanceMatrix[0].xyz); vec4 e = modelViewMatrix * vec4(instanceMatrix[3].xyz + vec3(0., bob(id), 0.), 1.); e.xy += q * s * .78; e.z -= .25; gl_Position = projectionMatrix * e; }`,
      fragmentShader: `uniform float time; varying vec2 q; varying float id; void main(){ float r = length(q), k = fract(time * .55 + id * .37), ring = smoothstep(.055, 0., abs(r - .35 - .6 * k)) * (1. - k); float a = smoothstep(1., .1, r) * .62 + ring * .8; if (a < .01) discard; gl_FragColor = vec4(.03, .55, 1.7, a); }` }), n);
    this.ink.instanceMatrix = this.halo.instanceMatrix = this.cans.instanceMatrix;
    Object.assign(this, jets({ time, on, A, B }));
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.2).rotateX(-Math.PI / 2), glow({ blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, uniforms: { time, on, C }, vertexShader: 'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float time, on; uniform vec3 C; varying vec2 q; void main(){ float a = smoothstep(1., 0., length(q)); gl_FragColor = vec4(C * a * a * on * (.88 + .12 * sin(time * 47.)), 1.); }' }));
    this.rush = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glow({ depthTest: false, blending: THREE.AdditiveBlending, uniforms: { time, on, asp: { value: 1 }, still: { value: calm ? 1 : 0 } }, vertexShader: 'varying vec2 q; void main(){ q = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform float time, on, asp, still; varying vec2 q; float h(float x){ return fract(sin(x * 91.7) * 43758.5); } void main(){ vec2 p = q * vec2(max(asp, .7), 1.) - vec2(0., -.1); float r = length(p), e = length(q), a = atan(p.y, p.x) * 23., c = floor(a), s = 0.; for (int i = 0; i < 2; i++) { float o = c + float(i) * 151., z = h(o), t = fract(z * 7. - time * (1.6 + z) + r * .55); s += step(.52, h(o + 9.)) * smoothstep(.5, .1, abs(fract(a) - .5)) * smoothstep(.0, .5, t) * smoothstep(1., .85, t); a += 7.37; c = floor(a); } vec3 k = vec3(.45, .85, 1.3) * s * smoothstep(.62, 1.35, e) * .22 * (1. - still) + vec3(.0, .10, .34) * smoothstep(.75, 1.45, e); gl_FragColor = vec4(k * on, 1.); }` }));
    this.halo.renderOrder = 4; this.pool.renderOrder = 2; this.rush.renderOrder = 99; this.pool.rotation.order = 'YXZ';
    this.all = [this.cans, this.ink, this.halo, this.jet, this.pool, this.rush]; for (const o of this.all) { o.traverse(m => m.frustumCulled = false); scene.add(o); } this.m = new THREE.Matrix4(); this.list.forEach((_, i) => this.write(i)); this.burn(null);
  }
  dispose() { for (const o of this.all) { o.removeFromParent(); o.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); if (m.isInstancedMesh) m.dispose(); }); } }
  write(i) { const b = this.list[i], k = b.on ? 1.4 * Math.min(1, b.t) : 0; this.m.makeScale(k, k, k).setPosition(b.x, b.y, b.z); this.cans.setMatrixAt(i, this.m); this.cans.instanceMatrix.needsUpdate = true; }
  /** Colours of the jets and of their light on the road; blue unless the board brings its own. */
  tint([a, b, c] = BLUE) { this.c.A.value.fromArray(a); this.c.B.value.fromArray(b); this.c.C.value.fromArray(c); }
  show(v) { this.cans.visible = this.ink.visible = this.halo.visible = v; }
  /** Every canister back on the road. */
  restock() { this.list.forEach((b, i) => { if (!b.on) { b.on = true; b.t = 0; this.write(i); } }); }
  /** Pick-ups. The whole step since the last frame is tested, so a canister is not skipped at speed. */
  update(dt, r, hit) {
    const px = this.px ?? r.x, pz = this.pz ?? r.z; let ex = r.x - px, ez = r.z - pz, q = ex * ex + ez * ez; this.px = r.x; this.pz = r.z; if (q > 25) ex = ez = q = 0;
    this.list.forEach((b, i) => {
      if (!b.on) { if ((b.t += dt) > BACK) { b.on = true; b.t = 0; } return; } if (b.t < 1) { b.t = Math.min(1, b.t + dt * 2); this.write(i); }
      const k = q ? Math.min(1, Math.max(0, ((b.x - r.x + ex) * ex + (b.z - r.z + ez) * ez) / q)) : 1, dx = b.x - (r.x - ex + ex * k), dz = b.z - (r.z - ez + ez * k);
      if (dx * dx + dz * dz < REACH * REACH && b.y > r.y - .4 && b.y < r.y + 2.3 && r.float < 0) { b.on = false; b.t = 0; this.write(i); this.got++; r.energy = Math.min(1, r.energy + FILL); hit(b); }
    });
  }
  /** The look of the boost, each frame; r is the ride, or null for none. */
  burn(r, dt = 0, asp = 1) {
    this.u.time.value += dt; const k = r ? r.boost : 0, v = k > .01; this.u.on.value = k; this.jet.visible = this.pool.visible = this.rush.visible = v; if (!v) return;
    const hx = Math.sin(r.yaw), hz = Math.cos(r.yaw); aim(this.jet, this.flames, r, k);
    this.pool.position.set(r.x - hx * .9, r.y + .03, r.z - hz * .9); this.pool.rotation.set(-r.slope.x, r.yaw, 0); this.rush.material.uniforms.asp.value = asp;
  }
}
