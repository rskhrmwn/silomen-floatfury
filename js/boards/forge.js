// A small workshop for modelling boards in code: bevelled slabs, lofted hulls, turned wheels, tubes and light.
//
// Space of a board, in metres: +z = front, +x = left side, +y = up, and the origin is the middle of the wheel (radius .146).
// The feet stand on y = PADY at z = +-.262, about .20 wide across x, so nothing may rise above that between |z| = .17 and .35.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from '../../vendor/utils/BufferGeometryUtils.js';
import { dress, relight } from '../detail.js';
import { L } from '../coast.js';
export { THREE };
export const PADY = .049, TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { sin, cos, PI } = Math;

// ---- geometry
/** Rounded outline: points [x, y, radius]. Every outline with the same number of points and steps can be lofted with the others. */
export function ring(P, seg = 4) {
  const out = [], n = P.length;
  for (let i = 0; i < n; i++) {
    const [x, y, r = 0] = P[i], a = P[(i + n - 1) % n], b = P[(i + 1) % n], ua = [a[0] - x, a[1] - y], ub = [b[0] - x, b[1] - y], la = Math.hypot(...ua) || 1, lb = Math.hypot(...ub) || 1, k = Math.min(r, la * .49, lb * .49), p = [x + ua[0] / la * k, y + ua[1] / la * k], q = [x + ub[0] / lb * k, y + ub[1] / lb * k];
    if (!seg || !r) { for (let j = 0; j <= seg; j++) out.push([x, y]); continue; }
    for (let j = 0; j <= seg; j++) { const t = j / seg, s = 1 - t; out.push([s * s * p[0] + 2 * s * t * x + t * t * q[0], s * s * p[1] + 2 * s * t * y + t * t * q[1]]); }
  }
  return out;
}
export const mirror = P => [...P, ...P.slice().reverse().map(([x, ...r]) => [-x, ...r])];            // right half of an outline, top to bottom, made whole
const finish = (g, crease) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position; let v = 0; for (let i = 0; i < p.count; i += 3) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), d = p.getX(i + 1), e = p.getY(i + 1), f = p.getZ(i + 1), h = p.getX(i + 2), j = p.getY(i + 2), k = p.getZ(i + 2); v += a * (e * k - f * j) - b * (d * k - f * h) + c * (d * j - e * h); }
  if (v < 0) for (const n in g.attributes) { const t = g.attributes[n], s = t.itemSize, q = t.array; for (let i = 0; i < t.count; i += 3) for (let m = 0; m < s; m++) { const u = (i + 1) * s + m, w = (i + 2) * s + m, x = q[u]; q[u] = q[w]; q[w] = x; } }
  g.deleteAttribute('normal'); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2)); for (const n in g.attributes) if (n !== 'position' && n !== 'uv') g.deleteAttribute(n); return toCreasedNormals(g, crease); };
/** Skin over a row of outlines: [z, outline]. round softens both ends. */
export function loft(S, { crease = .6, round = .003, steps = 2 } = {}) {
  const back = S[0][1].reduce((s, [x, y], i, P) => { const q = P[(i + 1) % P.length]; return s + x * q[1] - q[0] * y; }, 0) < 0; S = S.map(([z, P]) => [z, back ? P.slice().reverse() : P]); const end = (s, d) => { const [z, P] = s; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = (x1 - x0) / 2, h = (y1 - y0) / 2, r = Math.min(round, w * .9, h * .9), o = []; for (let i = 1; i <= steps; i++) { const a = i / steps * PI / 2, q = r * (1 - cos(a)); o.push([z + d * r * sin(a), P.map(([x, y]) => [cx + (x - cx) * (1 - q / w), cy + (y - cy) * (1 - q / h)])]); } return o; };
  if (round) S = [...end(S[0], -1).reverse(), ...S, ...end(S[S.length - 1], 1)];
  const n = S[0][1].length, v = [], tri = (a, b, c) => v.push(...a, ...b, ...c), at = (i, j) => [S[i][1][j % n][0], S[i][1][j % n][1], S[i][0]];
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < n; j++) { const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j); tri(a, b, c); tri(a, c, d); }
  for (const [i, f] of [[0, 0], [S.length - 1, 1]]) { const P = S[i][1].map(p => new THREE.Vector2(...p)); for (const t of THREE.ShapeUtils.triangulateShape(P, [])) { const [a, b, c] = f ? t : [t[2], t[1], t[0]]; tri(at(i, a), at(i, b), at(i, c)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return finish(g, crease);
}
const shapeOf = (P, holes = [], seg = 4) => { const s = new THREE.Shape(ring(P, seg).map(p => new THREE.Vector2(...p))); for (const h of holes) s.holes.push(new THREE.Path(ring(h, seg).map(p => new THREE.Vector2(...p)))); return s; };
/** Flat outline given thickness and a bevel. axis 'x': outline in (z, y); 'y': in (x, z); 'z': in (x, y). */
export function slab(P, depth, { axis = 'x', bevel = .002, steps = 2, holes, seg = 4, crease = .6 } = {}) {
  const b = Math.min(bevel, depth * .45), g = new THREE.ExtrudeGeometry(shapeOf(P, holes, seg), { depth: depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: steps, curveSegments: 6 }).translate(0, 0, -(depth - 2 * b) / 2);
  if (axis === 'x') g.rotateY(-PI / 2); if (axis === 'y') g.rotateX(PI / 2); return finish(g, crease);
}
/** Turned on a lathe round the x axis: profile of [x, radius]. */
export function turn(P, seg = 48, crease = .6) { return finish(new THREE.LatheGeometry(P.map(([x, r]) => new THREE.Vector2(Math.max(r, 1e-5), x)), seg).rotateZ(-PI / 2), crease); }
export const hoop = (r, t, x = 0, seg = 64, k = 10) => turn([...Array(k + 1).keys()].map(i => [x + t * cos(i / k * TAU), r + t * sin(i / k * TAU)]), seg, 1.2);
export function tube(P, r, { seg = 24, k = 8, closed = false, tension = .5 } = {}) {
  const c = new THREE.CatmullRomCurve3(P.map(p => V(...p)), closed, 'catmullrom', tension), g = [finish(new THREE.TubeGeometry(c, seg, r, k, closed), 1.2)]; if (!closed) for (const q of [0, 1]) g.push(finish(new THREE.SphereGeometry(r, k, 6).translate(...c.getPoint(q)), 1.2)); return mergeGeometries(g);
}
export const ball = (r, d = 2, sx = 1, sy = 1, sz = 1) => finish(new THREE.IcosahedronGeometry(r, d).scale(sx, sy, sz), d ? 1.2 : .1);
export const pin = (r, h, axis = 'x', k = 6, r2 = r, crease = .5) => { const g = new THREE.CylinderGeometry(r2, r, h, k); if (axis === 'x') g.rotateZ(-PI / 2); if (axis === 'z') g.rotateX(PI / 2); return finish(g, crease); };
export const join = l => mergeGeometries(l);
export const move = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => { g = g.clone(); const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? V(...s) : V(s, s, s)); g.applyMatrix4(m); if (m.determinant() < 0) flip(g); return g; };
const flip = g => { for (const n in g.attributes) { const t = g.attributes[n], s = t.itemSize, q = t.array; for (let i = 0; i < t.count; i += 3) for (let m = 0; m < s; m++) { const u = (i + 1) * s + m, w = (i + 2) * s + m, x = q[u]; q[u] = q[w]; q[w] = x; } } };
export const flipX = g => move(g, 0, 0, 0, 0, 0, 0, [-1, 1, 1]), flipZ = g => move(g, 0, 0, 0, 0, 0, 0, [1, 1, -1]);
export const bothX = g => join([g, flipX(g)]), bothZ = g => join([g, flipZ(g)]), four = g => bothZ(bothX(g));
/** n copies round the wheel's axle. */
export const polar = (g, n, off = 0) => join([...Array(n).keys()].map(i => move(g, 0, 0, 0, (i + off) / n * TAU)));
/** Texture coordinates straight from the shape. 'top': u along the board, v across. 'side': u along, v up. 'wheel': angle and x. */
export const map = (g, k, su = 1 / .84, sv = k === 'top' ? 1 / .28 : 1 / .30) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (k === 'top') u.setXY(i, z * su + .5, x * sv + .5); else if (k === 'side') u.setXY(i, z * su + .5, y * sv + .5); else u.setXY(i, Math.atan2(y, z) / TAU + .5, x * 5 + .5); } return g; };
export const arc = (r, a0, a1, n, x = 0) => [...Array(n + 1).keys()].map(i => { const a = a0 + (a1 - a0) * i / n; return [x, r * sin(a), r * cos(a)]; });        // points round the wheel; 0 = front, a quarter turn = top
/** A band that follows the wheel, such as a mudguard: section outline in (x, distance from the axle). */
export function band(P, a0, a1, n = 28, { crease = .6, taper = null } = {}) {
  const S = [], R = ring(P, 3); for (let i = 0; i <= n; i++) S.push([i / n, R]); const g = loft(S, { round: 0 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getZ(i), a = a0 + (a1 - a0) * t, k = taper ? taper(t) : 1, r = p.getY(i); p.setXYZ(i, p.getX(i) * k, r * sin(a), r * cos(a)); } return finish(g, crease);
}

// ---- materials
/** Keeps a colour's hue when it gets very bright: the part above `top` is held back, so low sun does not bleach the paint. */
export const hold = (c, top, k) => `float hm = max(${c}.r, max(${c}.g, ${c}.b)); if (hm > ${top.toFixed(2)}) ${c} *= (${top.toFixed(2)} + ${k.toFixed(2)} * (hm - ${top.toFixed(2)})) / hm;`;
/** Solid material. The name picks its surface detail in detail.js (Tire, Grip, Plastic, Rail, Hub, Bumper...). */
export function solid(name, color, o = {}) {
  const { metal = 0, rough = .5, clear = 0, map, opacity = 1, rim = .05, emissive, glow = 0, vertex } = o, m = new (clear ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ name, color, metalness: metal, roughness: rough, map: map || null, side: o.side ?? THREE.FrontSide }); m.color.multiplyScalar(o.tone ?? (metal > .5 ? .92 : .78)); if (clear) { m.clearcoat = clear; m.clearcoatRoughness = .12; } if (emissive) { m.emissive.set(emissive); m.emissiveIntensity = glow; }
  if (opacity < 1) { m.transparent = true; m.opacity = opacity; m.depthWrite = false; } relight(dress(m, rim, name));
  const f = m.onBeforeCompile, k = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { f.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ ${hold('outgoingLight', metal > .5 ? 1.05 : .78, .20)} }\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'forge' + (metal > .5) + k; return m;
}
/** Light: flat, brighter than white, so the finishing pass makes it bloom. body: GLSL that sets vec3 c from p (place), u (uv), f (facing) and t (time). */
export function light(t, body, { blend = false, side = THREE.FrontSide, uniforms = {}, depth = !blend, vertex = '' } = {}) {
  return new THREE.ShaderMaterial({ transparent: blend, blending: blend ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: depth, side, toneMapped: false, uniforms: { t, ...uniforms }, vertexShader: `uniform float t; varying vec3 p, n, e; varying vec2 u; void main(){ p = position; u = uv; vec3 q = position; ${vertex} n = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(q, 1.); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float t; ${Object.keys(uniforms).map(k => `uniform ${uniforms[k].value?.isColor || uniforms[k].value?.isVector3 ? 'vec3' : 'float'} ${k};`).join(' ')} varying vec3 p, n, e; varying vec2 u; ${NOISE} void main(){ float f = abs(dot(normalize(n), normalize(e))); vec3 c = vec3(1.); ${body} ${blend ? '' : hold('c', 1.25, .22)} gl_FragColor = vec4(c, 1.); }` });
}
export const NOISE = `float h1(vec3 q){ q = fract(q * .3183099 + .1); q *= 17.; return fract(q.x * q.y * q.z * (q.x + q.y + q.z)); }
  float ns(vec3 x){ vec3 i = floor(x), w = fract(x); w = w * w * (3. - 2. * w); return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), w.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), w.x), w.y), mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), w.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), w.x), w.y), w.z); }
  float fb(vec3 x){ return ns(x) * .55 + ns(x * 2.1 + 3.) * .28 + ns(x * 4.3 + 7.) * .17; }`;
export const AMB = { uAmb: L.amb };
/** A picture drawn on a canvas, for use as a texture. */
export function paint(w, h, draw, { repeat, srgb = true } = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
export const rnd = (s = 7) => () => (s = s * 48271 % 2147483647) / 2147483647;

/** Collects parts by material, then merges each material into one mesh. */
export class Forge {
  constructor() { this.root = new THREE.Group(); this.time = { value: 0 }; this.groups = new Map(); this.wheel = this.part('Wheel'); this.frame = this.part('Frame'); }
  part(name, parent = this.root) { const g = new THREE.Group(); g.name = name; parent.add(g); this.groups.set(g, new Map()); return g; }
  add(group, mat, ...geos) { const m = this.groups.get(group); m.has(mat) || m.set(mat, []); m.get(mat).push(...geos.flat()); return this; }
  build() {
    for (const [g, m] of this.groups) for (const [mat, geos] of m) { const o = new THREE.Mesh(join(geos), mat); const lit = !mat.isShaderMaterial; o.castShadow = (lit && !mat.transparent) || !!mat.userData.casts; o.receiveShadow = lit; if (mat.transparent) o.renderOrder = mat.isShaderMaterial ? 6 : 5; g.add(o); }
    return this;
  }
}
