// The road of each map: a closed loop that joins up with itself. Centre line, slope, the land around it, and "what is under the wheel" queries.
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const ROAD = 4.3, HALF = 7.6, KERB = 0;            // half road width; how far out you can ride before you are off the edge
// ---- noise
const h1 = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }, h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
export const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(h2(X, Y), h2(X + 1, Y), u), lerp(h2(X, Y + 1), h2(X + 1, Y + 1), u), v); };
export const fbm = (x, y, o = 4) => { let s = 0, a = .5, w = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); w += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; } return s / w; };
export const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// ---- centre line: [length, degrees], + turns right. The turns add up to a full circle, so the road closes. The sea is always on the left.
// One plan per map. The loop runs clockwise, so whatever lies outside it is on the left.
const PLANS = {
  coast: [[46, 0], [50.3, -52.8], [60, 0], [31.1, -32.8], [64.2, 0], [52.4, -54.8], [46, 0], [95.4, 107.2], [46, 0], [101.7, 103.2], [60, 0], [43.2, -38.8], [100, 0], [96.7, 77.2], [50.3, 0], [68.5, 53.2], [127.6, 0], [49.2, -42.8], [46, 0], [62.8, 55.2], [80, 0], [82.2, 91.2], [46, 0], [94.5, 95.2]],
  downtown: [[67.2, 0], [49.5, 62.1], [34.1, 0], [49.2, 62.1], [59.2, 0], [47.8, -72.4], [65.4, 0], [51.1, -72.4], [65, 0], [49.4, 62.1], [98.1, 0], [71.9, 93.1], [126.6, 0], [68.3, 93.1], [102.9, 0], [46.6, -56.9], [59.6, 0], [69.5, 103.4], [99.5, 0], [39.7, -56.9], [75.1, 0], [58.3, 80.7], [95.8, 0], [50.2, 62.1]],
  beach: [[62.5, 0], [40.1, 32], [46.8, 0], [74.8, 45.1], [60.7, 0], [75.5, 46.2], [34.8, 0], [43.6, 42.7], [95.2, 0], [57, -40.8], [82.8, 0], [55.6, 58.5], [87.7, 0], [45, 42.8], [29, 0], [66.8, 71.2], [66.3, 0], [46, -29.5], [29.8, 0], [64.3, -44.5], [24.9, 0], [70.7, 68.5], [43.4, 0], [51.9, 46.5], [56.9, 0], [83.1, 53.7], [53.7, 0], [51, -32.3]],
  city: [[60.1, 0], [80, 85.3], [94.4, 0], [59.6, -80.5], [58, 0], [68.1, 71.1], [53.6, 0], [42.8, 47.4], [48.4, 0], [43.1, 61.6], [44.3, 0], [42, -56.8], [72.2, 0], [56.2, 71.1], [100.2, 0], [73.6, 104.2], [62, 0], [34.3, -42.6], [35.8, 0], [46.2, -56.8], [108.8, 0], [88.4, 104.2], [28.3, 0], [35.5, 47.4], [55.5, 0], [32.3, -42.6], [32.1, 0], [44.3, 47.4]],
};
export let MAP = 'coast';
export const LEN = 1600;                                     // one lap. The road texture repeats evenly over this length, so keep it a multiple of 800
for (const k in PLANS) { const t = PLANS[k].reduce((a, q) => a + q[0], 0); for (const q of PLANS[k]) q[0] *= LEN / t; }
export const wrap = s => ((s % LEN) + LEN) % LEN;            // any distance -> 0..LEN
export const ahead = (from, to) => wrap(to - from);          // metres forward along the road
export const sdist = (a, b) => { const q = wrap(a - b); return q > LEN / 2 ? q - LEN : q; };      // signed, the short way round
export const BENDS = [];                                     // the sharper turns: { s0, s1, a: degrees, r: radius }
const DS = .5, N = LEN / DS, line = () => new Float64Array(N + 1), X = line(), Z = line(), Y = line(), A = line(), K = line();      // entry N is entry 0 again
const HEIGHTS = {                                            // road height by distance, w = one turn per lap
  coast: (s, w) => 27 + 12.5 * Math.cos(w * (s - 40)) + 4.2 * Math.sin(3 * w * s + 1.1) + 1.1 * Math.sin(8 * w * s),
  downtown: (s, w) => 22 + 7 * Math.cos(w * (s - 60)) + 2.4 * Math.sin(3 * w * s + .6) + .7 * Math.sin(7 * w * s),
  beach: (s, w) => 3.6 + 1.0 * Math.cos(w * (s - 40)) + .75 * Math.sin(4 * w * s + 1.1) + .2 * Math.sin(9 * w * s),
  city: (s, w) => 14 + 4.5 * Math.cos(w * (s - 200)) + 1.9 * Math.sin(4 * w * s + .4) + .5 * Math.sin(8 * w * s),
};
function layOut() {
  const PLAN = PLANS[MAP], high = HEIGHTS[MAP]; BENDS.length = 0; { let s = 0; for (const [l, a] of PLAN) { if (Math.abs(a) > 40) BENDS.push({ s0: s, s1: s + l, a, r: l / Math.abs(a) * 57.3 }); s += l; } }
  let k = new Float64Array(N), s0 = 0; for (const [l, a] of PLAN) { for (let i = Math.ceil(s0 / DS); i < N && i * DS < s0 + l; i++) k[i] = -a / 57.2958 / l; s0 += l; }
  for (let p = 0; p < 3; p++) { const o = new Float64Array(N), r = 12; for (let i = 0; i < N; i++) { let t = 0; for (let j = -r; j <= r; j++) t += k[(i + j + N) % N]; o[i] = t / (2 * r + 1); } k = o; }
  const fix = (-2 * Math.PI - k.reduce((a, b) => a + b, 0) * DS) / LEN; for (let i = 0; i <= N; i++) K[i] = k[i % N] + fix;
  let a = .05, x = 0, z = 0; for (let i = 0; i <= N; i++) { A[i] = a; X[i] = x; Z[i] = z; a += K[i] * DS; x += Math.sin(a) * DS; z += Math.cos(a) * DS; }
  const ex = X[N], ez = Z[N], w = 2 * Math.PI / LEN; for (let i = 0; i <= N; i++) { const s = i * DS; X[i] -= ex * i / N; Z[i] -= ez * i / N; Y[i] = high(s, w); }     // the last few metres of closing error are spread over the whole lap
}
const samp = (a, s) => { const q = wrap(s) / DS, i = Math.min(N - 1, Math.floor(q)); return lerp(a[i], a[i + 1], q - i); };
export const curve = s => samp(K, s), roadY = s => samp(Y, s);
export function at(s, d = 0) { const a = samp(A, s), tx = Math.sin(a), tz = Math.cos(a); return { x: samp(X, s) - tz * d, z: samp(Z, s) + tx * d, y: samp(Y, s), tx, tz, a }; }      // d metres to the right
export function nearest(x, z, hint = -1) {
  let b = 1e18, bi = 0; const near = hint >= 0, h = Math.round(hint / DS), a0 = near ? h - 50 : 0, a1 = near ? h + 50 : N, st = near ? 4 : 10, m = i => ((i % N) + N) % N, D = i => (X[i] - x) ** 2 + (Z[i] - z) ** 2;
  for (let i = a0; i < a1; i += st) { const k = m(i), q = D(k); if (q < b) { b = q; bi = k; } }
  const c = bi; for (let i = c - st; i <= c + st; i++) { const k = m(i), q = D(k); if (q < b) { b = q; bi = k; } }
  const tx = Math.sin(A[bi]), tz = Math.cos(A[bi]), dx = x - X[bi], dz = z - Z[bi], u = clamp(dx * tx + dz * tz, -DS, DS); return { s: wrap(bi * DS + u), d: -dx * tz + dz * tx, r: Math.sqrt(b), over: dx * tx + dz * tz };
}
export const START = 16;                                      // the start line, metres along the road
/** True where a thing meant for `d` metres off the road at one place does not land on another stretch of the loop. */
export const clearOf = (x, z, d) => nearest(x, z).r > Math.min(Math.abs(d), 9.5) - .6;
// ---- the land beside the road, by distance d from the centre line
const round = f => s => { s = wrap(s); return lerp(f(s), f(s - LEN), smooth(LEN - 70, LEN, s)); };           // make a function of distance join up at the start line
const SUNX = .414, SUNZ = .910, sunny = round(s => { const a = samp(A, s); return smooth(-.15, .55, -Math.cos(a) * SUNX + Math.sin(a) * SUNZ); });      // 1 where the sun stands behind the inland hill: keep the hill low there, so the road stays lit
export const cliffy = round(s => smooth(.46, .60, noise(s * .017 + 3.7, 1.5)) * (1 - sunny(s)));                  // 1 where the uphill side is a rock wall
const edge = round(s => 9.2 + 9 * smooth(.35, .8, noise(s * .021 + 40, 7)));                        // where the sea side starts to fall away
/** Maps with a raised, level pavement on both sides. */ export const STREETS = () => MAP === 'downtown' || MAP === 'city';
export function side(s, d, x, z) {
  const e = Math.abs(d); if (e < ROAD + .1) return -.018 * Math.max(0, e - 2) * .3; if (STREETS()) return .15; const n = fbm(x * .09, z * .09, 3) - .5, f = fbm(x * .5, z * .5, 2) - .5;
  if (MAP === 'beach') {
    if (d > 0) return e < 24 ? .15 : .15 + 26 * (1 - Math.exp(-.016 * (e - 24))) * smooth(24, 60, e) + n * Math.min(7, (e - 24) * .25) + f * .15;      // promenade and a flat strip for the houses, then hills
    const y = roadY(s), w = 36 + 9 * (noise(s * .03, 2) - .5) * 2; return e < 8.4 ? .15 : lerp(-.45, -y - .9, smooth(8.6, w, e) ** .8) - .06 * Math.max(0, e - w) + (n * .7 + f * .18) * smooth(8.6, 12, e) * smooth(w, w - 9, e);
  }
  if (d > 0) { const c = cliffy(s), q = Math.max(0, e - 7.4), dip = -.22 * smooth(ROAD, 5.6, e) * smooth(8.6, 6.4, e); const rock = 7.5 * smooth(7.6, 12.5, e) + .42 * Math.max(0, e - 11), sn = sunny(s), top = lerp(34, 15, sn), hill = top * (1 - Math.exp(-lerp(.36, .15, sn) * q / top)); return dip + lerp(hill, rock, c) + n * Math.min(7, q * .45) + f * .22 * smooth(4.8, 7, e); }
  const E = edge(s), berm = .34 * smooth(4.9, 6.6, e) * smooth(E + .5, E - 2, e), q = Math.max(0, e - E); return berm + n * .7 * smooth(5, 9, e) + f * .20 * smooth(4.8, 7, e) - (.62 * q + 2.2 * smooth(0, 5, q)) + n * Math.min(12, q * .5);
}
export const RAMP = { L: 3.4, W: 1.5, H: .62 };
export const KICKERS = [];                                   // jump ramps: { s, d, and the point at() gives }
const RAMPS = { coast: [[222, 1.2], [735, -1.2], [1075, 1.2], [1322, -1.1]], downtown: [[236, 1.2], [592, -1.2], [775, 1.2], [1232, -1.1]], beach: [[255, 1.2], [490, -1.2], [775, 1.2], [1386, -1.1]], city: [[190, 1.2], [448, -1.2], [875, 1.2], [1232, -1.1]] };
export const grid = { x0: 0, z0: 0, n: 0, m: 0, c: 2, h: null };
export function buildGrid(margin = 190) {                    // the wide landscape on a 2 m grid, softened away from the road
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < N; i += 4) { a = Math.min(a, X[i]); b = Math.max(b, X[i]); c = Math.min(c, Z[i]); d = Math.max(d, Z[i]); }
  const g = grid, C = g.c, bump = { coast: 14, beach: 5 }[MAP] || 0; g.x0 = a - margin; g.z0 = c - margin * .8; g.n = Math.ceil((b - a + margin * 2) / C); g.m = Math.ceil((d - c + margin * 1.8) / C); const n = g.n, m = g.m, H = new Float32Array(n * m), D = new Float32Array(n * m), S = new Float32Array(n * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const x = g.x0 + i * C, z = g.z0 + j * C, q = nearest(x, z), k = j * n + i; const far = Math.abs(q.over) > 2 ? Math.sign(q.d || 1) * Math.max(Math.abs(q.d), q.r * .8) : q.d; H[k] = Math.max(-14, roadY(q.s) + side(q.s, far, x, z)); D[k] = q.r; S[k] = q.s; }
  let B = H.slice(); for (let p = 0; p < 6; p++) { const o = new Float32Array(n * m), r = 5; for (let j = 0; j < m; j++) { let t = 0; for (let i = -r; i <= r; i++) t += B[j * n + clamp(i, 0, n - 1)]; for (let i = 0; i < n; i++) { o[j * n + i] = t / (2 * r + 1); t += B[j * n + Math.min(n - 1, i + r + 1)] - B[j * n + Math.max(0, i - r)]; } } const v = new Float32Array(n * m); for (let i = 0; i < n; i++) { let t = 0; for (let j = -r; j <= r; j++) t += o[clamp(j, 0, m - 1) * n + i]; for (let j = 0; j < m; j++) { v[j * n + i] = t / (2 * r + 1); t += o[Math.min(m - 1, j + r + 1) * n + i] - o[Math.max(0, j - r) * n + i]; } } B = v; }
  for (let k = 0; k < H.length; k++) { const w = smooth(16, 46, D[k]), i = k % n, j = (k / n) | 0, x = g.x0 + i * C, z = g.z0 + j * C; H[k] = lerp(H[k], B[k] + (fbm(x * .03, z * .03, 5) - .5) * bump + (fbm(x * .16, z * .16, 2) - .5) * bump / 7, w); }
  g.h = H; g.d = D; g.s = S; return g;
}
const EX = 13;                                               // inside this distance the ground is exact, outside it is read from the grid
export function height(x, z, hint = -1) {
  const q = nearest(x, z, hint), e = q.r, near = e < EX + 3 ? roadY(q.s) + side(q.s, q.d, x, z) : 0; if (e < EX || !grid.h) return near;
  const g = grid, u = clamp((x - g.x0) / g.c, 0, g.n - 1.001), v = clamp((z - g.z0) / g.c, 0, g.m - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * g.n + i, h = lerp(lerp(g.h[k], g.h[k + 1], a), lerp(g.h[k + g.n], g.h[k + g.n + 1], a), b); return e < EX + 3 ? lerp(near, h, (e - EX) / 3) : h;
}
export function ground(x, z, hint = -1) {                   // -> height, kind of surface and track coordinates
  const q = nearest(x, z, hint), e = Math.abs(q.d); let h = roadY(q.s) + side(q.s, q.d, x, z), kind = e <= ROAD + .05 ? 'road' : MAP === 'coast' ? 'dirt' : 'walk';
  for (const k of KICKERS) { const dx = x - k.x, dz = z - k.z; if (dx * dx + dz * dz > 9) continue; const w = dx * k.tx + dz * k.tz, u = -dx * k.tz + dz * k.tx; if (Math.abs(w) <= RAMP.L / 2 && Math.abs(u) <= RAMP.W) { h += RAMP.H * Math.pow((w + RAMP.L / 2) / RAMP.L, 1.6); kind = 'ramp'; } }
  return { h, kind, s: q.s, d: q.d, base: roadY(q.s) };
}
/** How far out the walls stand on maps lined with houses or a sea wall; 0 where the roadside is open. */
export const wallAt = () => MAP === 'coast' ? 0 : 8.0;
/** Keep a point between the walls. Returns the wall's normal and how deep the point was, or null. */
export function fence(p, hint = -1, room = 0) {
  const w = wallAt(); if (!w) return null; const q = nearest(p.x, p.z, hint), over = Math.abs(q.d) - (w - room); if (over <= 0) return null;
  const a = samp(A, q.s), g = Math.sign(q.d), nx = Math.cos(a) * g, nz = -Math.sin(a) * g; p.x += nx * over; p.z += nz * over; return { nx, nz, over };
}
/** Make another map current. Everything in this file, and the arrays it exports, then describes that map. */
export function setMap(id) { MAP = PLANS[id] ? id : 'coast'; layOut(); grid.h = null; KICKERS.length = 0; for (const [s, d] of RAMPS[MAP]) KICKERS.push({ s, d, ...at(s, d) }); }
setMap('coast');
