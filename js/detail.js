// Surface detail. Every material gets a real texture (weave, leather grain, rock, sand...) projected from three sides in the
// model's own space, so no UVs are needed and the pattern stays glued to the cloth while the character moves.
import * as THREE from 'three';
import { L } from './coast.js';
const AMB = `uniform vec3 uAmb[6]; uniform float uMood; vec3 amb(vec3 n) { vec3 q = n * n; return q.x * (n.x > 0. ? uAmb[0] : uAmb[1]) + q.y * (n.y > 0. ? uAmb[2] : uAmb[3]) + q.z * (n.z > 0. ? uAmb[4] : uAmb[5]); }\n`;

const S = 256;
function tile(seed) {                                       // tileable value noise, period p cells across the tile
  const t = new Float32Array(4096); let s = seed; for (let i = 0; i < 4096; i++) { s = (s * 48271) % 2147483647; t[i] = s / 2147483647; }
  return (x, y, p) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), h = (i, j) => t[((((i % p) + p) % p) * 57 + (((j % p) + p) % p) * 131 + p * 7) & 4095]; const q = h(X, Y), r = h(X + 1, Y), c = h(X, Y + 1), d = h(X + 1, Y + 1); return q + (r - q) * u + (c - q) * v + (q - r - c + d) * u * v; };
}
const n1 = tile(17), n2 = tile(91);
const fbm = (u, v, p, o = 4, n = n1) => { let a = .5, s = 0, w = 0; for (let i = 0; i < o; i++) { s += a * n(u * p, v * p, p); w += a; a *= .5; p *= 2; } return s / w; };
function cells(u, v, p) {                                  // distance between the two nearest feature points: leather, cracks
  const X = Math.floor(u * p), Y = Math.floor(v * p); let a = 9, b = 9;
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx = X + i, cy = Y + j, dx = cx + n1(cx + .0, cy + .0, p) - u * p, dy = cy + n2(cx + .0, cy + .0, p) - v * p, d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return b - a;
}
const T = Math.PI * 2, tri = x => Math.abs(((x % 1) + 1) % 1 - .5) * 2;
const HEIGHT = {
  twill: (u, v) => { const d = tri(u * 32 + v * 32), y = .5 + .5 * Math.sin(T * (u * 32 - v * 32) * 2); return .62 * d + .18 * y * d + .25 * fbm(u, v, 24, 2); },
  nylon: (u, v) => { const a = tri(u * 40), b = tri(v * 40), k = (Math.floor(u * 40) + Math.floor(v * 40)) % 2; return .42 * (k ? a : b) + .22 * Math.max(tri(u * 5) > .94 ? 1 : 0, tri(v * 5) > .94 ? 1 : 0) + .36 * fbm(u, v, 16, 3); },
  crumple: (u, v) => { const w = fbm(u, v, 3, 3, n2) * 1.3; return .7 * Math.abs(fbm(u + w * .16, v, 4, 3) - .5) * 3 + .3 * fbm(u, v, 6, 3); },
  rib: u => .5 + .5 * Math.sin(T * u * 24),
  leather: (u, v) => Math.min(1, cells(u, v, 20) * 1.8) * .75 + .25 * fbm(u, v, 16, 3),
  fine: (u, v) => .6 * fbm(u, v, 48, 2) + .4 * fbm(u, v, 10, 3),
  clay: (u, v) => fbm(u, v, 5, 5),
  sand: (u, v) => { const r = .5 + .5 * Math.sin(T * (v * 7 + .55 * fbm(u, v, 3, 3))); return .50 * r + .50 * fbm(u, v, 56, 2, n2); },
  rock: (u, v) => { const c = cells(u + .05 * fbm(u, v, 6, 3), v, 5); return .55 * Math.min(1, c * 2.4) + .45 * fbm(u, v, 8, 5); },
  leaf: (u, v) => .45 * Math.min(1, cells(u, v, 12) * 1.5) + .55 * fbm(u, v, 9, 4),
  bark: (u, v) => { const k = Math.pow(tri(v * 9 + .20 * fbm(u, v, 5, 2)), .6); return .65 * k + .35 * fbm(u * 1, v, 20, 3); },
  hair: (u, v) => fbm(u, 0, 64, 2) * .6 + .4 * fbm(u, v * 1, 40, 1),
};
const cache = {};
/** RG: slope of the height field, B: height, A: spare. Mip levels average the slope away, so detail fades instead of shimmering. */
function texture(kind) {
  if (cache[kind]) return cache[kind]; const h = new Float32Array(S * S), d = new Uint8Array(S * S * 4), f = HEIGHT[kind]; let lo = 9, hi = -9;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = h[j * S + i] = f(i / S, j / S); if (x < lo) lo = x; if (x > hi) hi = x; }
  const g = (i, j) => (h[((j + S) % S) * S + (i + S) % S] - lo) / (hi - lo); let av = 0; for (let k = 0; k < S * S; k++) av += (h[k] - lo) / (hi - lo) / (S * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) d.set([127.5 + 127.5 * Math.max(-1, Math.min(1, (g(i + 1, j) - g(i - 1, j)) * 1.6)), 127.5 + 127.5 * Math.max(-1, Math.min(1, (g(i, j + 1) - g(i, j - 1)) * 1.6)), 255 * Math.max(0, Math.min(1, .5 + g(i, j) - av)), 255], (j * S + i) * 4);
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return cache[kind] = t;
}
// kind, repeats per metre, bump, colour variation, broad colour mottling, [second layer: kind, repeats, bump]
const SURF = {
  Jacket: ['nylon', 9, .55, .16, .10, 'crumple', 3.2, .55], JacketRib: ['twill', 12, .8, .22, .05], Pants: ['twill', 7, .85, .34, .12, 'crumple', 2.6, .5], PantsRib: ['twill', 10, .9, .25, .05], Pack: ['nylon', 8, .9, .28, .08, 'clay', 5, .3], PackTrim: ['twill', 14, .9, .3, .05], HelmetInner: ['fine', 8, .6, .2, .1],
  Shoe: ['leather', 11, .5, .10, .08], ShoeGrey: ['leather', 14, .6, .12, .06], Sole: ['fine', 10, .5, .10, .08], Helmet: ['fine', 3, .10, .07, .05], Skin: ['fine', 14, .10, .05, .07], Hair: ['hair', 5, .9, .45, .15],
  Tire: ['fine', 14, .9, .30, .14], Grip: ['fine', 22, 1.6, .5, .1], Plastic: ['fine', 14, .5, .15, .08], Bumper: ['fine', 14, .5, .12, .05], Rail: ['fine', 9, .25, .12, .05], Hub: ['fine', 9, .25, .12, .05],
  Berry: ['fine', .8, .22, .10, .16, 'clay', .35, .25], Melon: ['fine', 1, .3, .12, .14], MelonRind: ['clay', .5, .3, .12, .2], MelonPith: ['fine', 1, .3, .08, .08], Pine: ['clay', .8, .4, .16, .2], Seed: ['fine', 2, .2, .1, .1],
  Bush: ['leaf', 1.2, .55, .22, .30, 'clay', .5, .5], Leaf: ['leaf', .8, .30, .16, .22], LeafDark: ['leaf', .8, .45, .20, .22], GrassTop: ['leaf', .8, .8, .3, .3, 'clay', .3, .7], Trunk: ['bark', .55, 1.0, .34, .20], Rock: ['rock', .30, 1.1, .34, .30, 'clay', .9, .5], RockPink: ['rock', .12, 1.0, .28, .28, 'clay', .5, .5],
  Rope: ['twill', 6, 1, .3, .1], Inside: ['clay', 1, .3, .2, .2], White: ['fine', 1.4, .22, .06, .06], Cream: ['fine', 1.4, .22, .07, .07], Pink: ['fine', 1.4, .22, .07, .07], Blue: ['fine', 1.4, .22, .07, .07], Yellow: ['fine', 1.4, .22, .07, .07], Orange: ['fine', 1.4, .22, .07, .07], Purple: ['fine', 1.4, .22, .07, .07],
  Sand: ['sand', .42, .60, .20, .22, 'clay', .10, .4], Deck: ['fine', 3, .35, .16, .16],
};
const CLOTH = /Jacket|Pants|Pack/, WOOD = /^Wood|^Post/;

/** Painted look for the rider: flat planes of colour, crisp steps from warm light to plum shadow, uneven brush edges. */
const SPEC = { Kiko_Artwork: [30, .10], Steel: [50, .9], Orange_Anodised: [50, .7], Helmet: [60, .5], Hair: [34, .16], Cup: [40, .35], CupPlate: [40, .5], CupDisc: [50, .7], Buckle: [30, .9], Chain: [30, .9], Boot: [26, .16], BootDark: [26, .1], Face: [30, .10], Skin: [30, .10], Tag: [30, .4] };
const SCALE = { Kiko_Artwork: 0, Steel: 0, Orange_Anodised: 0, Face: 0, Hair: 26, Helmet: 13, Skin: 17, Stitch: 0, Jacket: 8, JacketTrim: 9, Shorts: 7, Tee: 8, Boot: 13, Sock: 10 }, WEAR = /^(Jacket|JacketTrim|Boot|BootSole|Pack|PackTrim|Shorts)$/;
export function paint(m) {
  const n = m.name, art = /_Artwork|^Solid|^Visor/.test(n), sp = SPEC[n] || (/_Gloss|^Solid/.test(n) ? [40, .45] : art && n !== 'Visor' ? SPEC.Kiko_Artwork : null), k = SCALE[n] ?? (art ? 0 : 16), wear = WEAR.test(n), face = n === 'Face', skin = n === 'Skin' || face;
  m.onBeforeCompile = sh => {
    sh.uniforms.uAmb = L.amb; sh.uniforms.uMood = L.mood; sh.uniforms.dtC = { value: texture('clay') }; sh.uniforms.dtF = { value: texture('fine') };
    sh.vertexShader = 'varying vec3 vBP, vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position;').replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvWN = normalize((vec4(transformedNormal, 0.) * viewMatrix).xyz);');
    sh.fragmentShader = AMB + `varying vec3 vBP, vWN; uniform sampler2D dtC, dtF;
      vec3 h33(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
      vec2 dab(vec3 p){ vec3 i = floor(p), f = fract(p); float a = 9.; vec3 id; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){ vec3 g = vec3(x,y,z), o = h33(i+g); vec3 r = g+o-f; float d = max(abs(r.x)*.9+abs(r.y)*.35, abs(r.z)+abs(r.y)*.5); if(d<a){ a = d; id = o; } } return vec2(id.x, id.y); }\n` + sh.fragmentShader.replace('#include <opaque_fragment>', `{
      vec3 al = diffuseColor.rgb, V = normalize(vViewPosition), wn = normalize(vWN); float lit = .7, nl = .7; vec3 L = vec3(0.,1.,0.);
      vec2 c = ${k ? `dab(vBP * vec3(${k}., ${(k * .62).toFixed(1)}, ${k}.))` : 'vec2(.5)'}; float br = texture2D(dtF, vBP.xy * 7. + vBP.zz * 5.).z - .5;
      #if NUM_DIR_LIGHTS > 0
      L = directionalLights[0].direction; nl = dot(normal, L); lit = dot(reflectedLight.directDiffuse, vec3(1.)) / max(dot(al * directionalLights[0].color, vec3(1.)) * RECIPROCAL_PI, 1e-4);
      ${face ? 'lit = mix(lit, nl * .9 + .16, .88);' : skin ? 'lit = max(lit, (nl - .15) * .55);' : ''}
      #endif
      float q = lit + (c.x - .5) * ${skin ? '.08' : '.15'} + br * .10; float b1 = smoothstep(.13, .175, q), b2 = smoothstep(.56, .61, q);
      vec3 A = al * (1. + (c.y - .5) * ${skin ? '.04' : '.13'});
      ${wear ? 'float w1 = texture2D(dtC, vBP.xy * 1.9 + vBP.z).z, w2 = texture2D(dtF, vBP.zy * 3.1 + vBP.x).z; float sc = smoothstep(.74, .755, w1 * .62 + w2 * .42); A = mix(A, A * 1.35 + vec3(.05, .022, .012), sc * .5);' : ''}
      vec3 sunC = vec3(0.);
      #if NUM_DIR_LIGHTS > 0
      sunC = directionalLights[0].color * RECIPROCAL_PI;
      #endif
      // bounced light from the street, in flat planes; the sun lands on top in two crisp steps
      vec3 wq = normalize(wn + (vec3(c.x, c.y, c.x * c.y * 2.) - .5) * ${skin ? '.18' : '.42'}), a0 = amb(wq), aM = (uAmb[0] + uAmb[1] + uAmb[2] + uAmb[3] + uAmb[4] + uAmb[5]) / 6.; float am = dot(aM, vec3(.3,.6,.1));
      a0 = mix(a0, a0 * dot(a0, vec3(.3,.6,.1)) / max(am, 1e-3), .30) + aM * .12;
      vec3 F = ${skin ? 'vec3(.90,1.12,1.32)' : 'vec3(1.)'}, col = A * a0 * F * 1.15 + A * sunC * mix(vec3(0.), mix(vec3(.36,.29,.27), vec3(.66,.65,.63), b2) * ${skin ? 'vec3(.86,1.08,1.25)' : 'vec3(1.)'}, b1);
      col += al * sunC * vec3(.18,.05,.02) * (b1 - smoothstep(.20, .30, q)) * .8;                                   // warm line where light turns into shadow
      ${sp ? `vec3 Hh = normalize(L + V); float s1 = pow(saturate(dot(normal, Hh)), ${sp[0]}.); col += sunC * smoothstep(.38, .46, s1 + br * .15) * ${(sp[1] * .55).toFixed(2)} * b1; vec3 rw = normalize((vec4(reflect(-V, normal), 0.) * viewMatrix).xyz); vec3 ar = amb(rw); float ak = dot(ar, vec3(.33)); col += ar * smoothstep(.9, 1.15, ak / max(dot(aM, vec3(.33)), 1e-3) + br * .3) * ${(sp[1] * .30).toFixed(3)};` : ''}
      float rm = 1. - saturate(dot(V, normal)); col += (al * .8 + .10) * (amb(wn) * .9 + sunC * .5 * smoothstep(-.1, .5, dot(normalize(L - V * .6), normal))) * smoothstep(.70, .76, rm + br * .08);
      outgoingLight = col; }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'paint' + n; m.flatShading = false; return m;
}

/** Dress a material: detail texture, soft rim, cloth fuzz, and light glowing through skin and leaves. */
export function dress(m, rim = .22, name = m.name) {
  const s = SURF[name], wood = WOOD.test(name), cloth = CLOTH.test(name), skin = name === 'Skin', leaf = /Leaf|Bush|Grass/.test(name), cloud = name === 'Cloud', sand = name === 'Sand', two = s && s[5];
  m.onBeforeCompile = sh => {
    if (s) { sh.uniforms.dt1 = { value: texture(s[0]) }; sh.uniforms.dtC = { value: texture('clay') }; if (two) sh.uniforms.dt2 = { value: texture(s[5]) }; }
    sh.vertexShader = 'varying vec3 vBP, vBN, vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position; vBN = normal; vWN = normalize(mat3(modelMatrix) * normal);');
    let f = 'varying vec3 vBP, vBN, vWN;\n' + (s ? `uniform sampler2D dt1, dtC; ${two ? 'uniform sampler2D dt2;' : ''}
      vec3 triW() { vec3 w = pow(abs(normalize(vBN)), vec3(5.)); return w / (w.x + w.y + w.z); }
      vec4 triS(sampler2D t, float k, vec3 w) { vec3 p = vBP * k; vec3 a = texture2D(t, p.zy).xyz, b = texture2D(t, p.xz).xyz, c = texture2D(t, p.xy).xyz; vec2 ga = a.xy*2.-1., gb = b.xy*2.-1., gc = c.xy*2.-1.;
        return vec4(vec3(0., ga.y, ga.x)*w.x + vec3(gb.x, 0., gb.y)*w.y + vec3(gc.x, gc.y, 0.)*w.z, a.z*w.x + b.z*w.y + c.z*w.z); }
      vec4 dA; vec3 dG;\n` : '') + sh.fragmentShader;
    if (s) {
      f = f.replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 w = triW(); dA = triS(dt1, ${s[1].toFixed(3)}, w); dG = dA.xyz * ${s[2].toFixed(3)};
          ${two ? `vec4 b = triS(dt2, ${s[6].toFixed(3)}, w); dG += b.xyz * ${s[7].toFixed(3)}; dA.w = mix(dA.w, b.w, .3);` : ''}
          float mt = triS(dtC, ${(s[1] * .11).toFixed(4)}, w).w - .5; float cv = (dA.w - .5) * 2.; ${sand ? 'float gm = smoothstep(.02, .16, diffuseColor.g - diffuseColor.r); dG = mix(dG, triS(dtC, .55, w).xyz * 1.1, gm); dA.w = mix(dA.w, triS(dtC, .9, w).w, gm); cv = (dA.w - .5) * mix(2., 3.2, gm);' : ''}
          diffuseColor.rgb *= 1. + cv * ${s[3].toFixed(3)}; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(.72,.66,.86), vec3(1.22,1.16,.96), smoothstep(-.35,.35,mt)), ${(s[4] * 2.6).toFixed(3)}); }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - (dA.w - .5) * ${(s[3] * 1.2).toFixed(3)}, .06, 1.);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (!(dot(normal, normal) > .5)) normal = normalize(vNormal);
        { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float hx = dot(dG, dFdx(vBP)), hy = dot(dG, dFdy(vBP)); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); vec3 g = sign(det) * (hx * r1 + hy * r2); vec3 nn = abs(det) * normal - g * .55 * faceDirection; float nl2 = dot(nn, nn); if (nl2 > 1e-20) normal = nn / sqrt(nl2); }`);
    }
    f = f.replace('#include <opaque_fragment>', `{ vec3 V = normalize(vViewPosition); float nv = saturate(dot(V, normal)); vec3 up = normalize((viewMatrix * vec4(0.,1.,0.,0.)).xyz); float sky = .5 + .5 * dot(normal, up);
      float rimK = pow(1. - nv, 4.); if (!(dot(outgoingLight, vec3(1.)) < 60.)) outgoingLight = diffuseColor.rgb * .8;                        // a bad highlight never reaches the glow pass
      outgoingLight += rimK * ${rim.toFixed(3)} * mix(vec3(.42,.66,1.), diffuseColor.rgb * 1.5, .75) * (.15 + .80 * sky);
      ${cloth ? 'outgoingLight += pow(1. - nv, 2.) * diffuseColor.rgb * .16 * (.4 + .6 * sky);' : ''}
      #if NUM_DIR_LIGHTS > 0
      vec3 L = directionalLights[0].direction; float nl = dot(normal, L);
      ${skin ? 'outgoingLight += diffuseColor.rgb * vec3(1., .26, .14) * (.55 * smoothstep(-.45, .15, nl) * (1. - smoothstep(.0, .55, nl)) + .10);' : ''}
      ${leaf ? 'outgoingLight += diffuseColor.rgb * vec3(1.15, 1.1, .35) * .42 * pow(saturate(dot(-V, L) * .5 + .5), 2.) * (.35 + .65 * saturate(-nl + .3));' : ''}
      #endif
      ${cloud ? 'outgoingLight = mix(vec3(.62,.72,.95), vec3(1.12,1.07,1.02), smoothstep(-.35,.75, dot(normal, L) * .6 + sky * .7 - .35)) + rimK * .25;' : ''}
      ${sand ? 'outgoingLight += vec3(1.,.93,.8) * step(.985, fract(sin(dot(floor(vBP.xz * 90.), vec2(12.9,78.2))) * 43758.5)) * .16 * saturate(1. - length(vViewPosition) / 14.);' : ''}
      }\n#include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'dress' + rim + name + (s ? 1 : 0); return m;
}

/** Standard materials that move through the street (the board): bounced light comes from the probes, reflections from the painted sky. */
export function relight(m) {
  const f = m.onBeforeCompile, k = m.customProgramCacheKey?.() ?? ''; m.onBeforeCompile = (sh, r) => { f?.call(m, sh, r); sh.uniforms.uAmb = L.amb; sh.uniforms.uMood = L.mood;
    sh.fragmentShader = AMB + sh.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { vec3 wn = normalize((vec4(normal, 0.) * viewMatrix).xyz), rw = normalize((vec4(reflect(-normalize(vViewPosition), normal), 0.) * viewMatrix).xyz); irradiance = amb(wn) * PI; iblIrradiance = vec3(0.); radiance = mix(radiance * saturate(rw.y * 2. + .3), amb(rw) * 1.2, .6); }`); };
  m.customProgramCacheKey = () => 'relight' + k; return m;
}
