// The small map in the corner of the ride screen: turns with the road, rider at the bottom, the way ahead in lime.
// The ground under it is painted once per map from the real landscape; the road, the rider and the line of text are drawn live.
import { MAP, STREETS, LEN, START, BENDS, at, ahead, grid, clamp, smooth, lerp } from './track.js';
import { sideStreets, SQUARES } from './build/plan.js';

const LIME = '#D6FF36', INK = '#11151D', WHITE = '#fff', BLUE = '#27B4FF', AMBER = '#FFB52E';
const PX = 2, AHEAD = 250, STEP = 4;                         // base picture: pixels per metre; metres of road shown in lime; metres between points
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const LAND = rgb('#2B313D'), SEA = rgb('#101824'), SHORE = rgb('#66778A'), LINE = rgb('#414A59'), MAIN = rgb('#5B6576'), SAND = rgb('#4A4A45'), PARK = '#3C4A22';

/** Paint the landscape: sea and shore, height lines in the hills, a street pattern in the cities. */
function paintBase() {
  const g = grid, n = g.n, m = g.m, W = (n - 1) * g.c * PX, H = (m - 1) * g.c * PX, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), im = x.createImageData(W, H), o = im.data, town = STREETS(), q = g.c * PX, gap = MAP === 'beach' ? 5 : 8, c = Math.cos(.32), t = Math.sin(.32);
  const bi = (a, k, u, v) => lerp(lerp(a[k], a[k + 1], u), lerp(a[k + n], a[k + n + 1], u), v), line = (d, w) => clamp(w - d + .5, 0, 1);      // d and w in pixels
  const near = (p, every) => Math.abs(p - Math.round(p / every) * every);
  for (let j = 0, i = 0; j < H; j++) for (let l = 0; l < W; l++, i += 4) {
    const gi = Math.floor(l / q), gj = Math.floor(j / q), u = l / q - gi, v = j / q - gj, k = gj * n + gi, off = bi(g.d, k, u, v); let r = LAND, s = LAND, a = 0;
    if (town) {                                            // blocks fade out beside the road, so no street seems to cross it where there is none
      const wx = l / PX, wz = j / PX, p = wx * c - wz * t, e = wx * t + wz * c; a = Math.max(line(near(p, 34) * PX, 1.5), line(near(e, 24) * PX, 1.5)); const b = Math.max(line(near(p, 136) * PX, 3), line(near(e, 120) * PX, 3)); s = b > .2 ? MAIN : LINE; a = Math.max(a, b) * smooth(13, 19, off);
    } else {
      const h = bi(g.h, k, u, v), dx = (g.h[k + 1] - g.h[k]) / q, dy = (g.h[k + n] - g.h[k]) / q, f = Math.hypot(dx, dy) + 1e-3, shore = line(Math.abs(h) / f, 2.5);
      r = h < 0 ? SEA : MAP === 'beach' && h < 3.4 ? SAND : LAND; if (h > gap * .6) { s = LINE; a = line(near(h, gap) / f, .9) * smooth(8, 14, off); } if (shore > 0 && Math.abs(h) < 3) { s = SHORE; a = shore; }
    }
    o[i] = lerp(r[0], s[0], a); o[i + 1] = lerp(r[1], s[1], a); o[i + 2] = lerp(r[2], s[2], a); o[i + 3] = 255;
  }
  x.putImageData(im, 0, 0); x.setTransform(PX, 0, 0, PX, -g.x0 * PX, -g.z0 * PX); x.lineCap = 'butt';
  if (town) {
    x.fillStyle = PARK; for (const b of SQUARES[MAP]) { x.beginPath(); for (let s = b.s0; s <= b.s1; s += 2) { const p = at(s, b.side * 9); x.lineTo(p.x, p.z); } for (let s = b.s1; s >= b.s0; s -= 2) { const p = at(s, b.side * 34); x.lineTo(p.x, p.z); } x.fill(); }
    x.strokeStyle = '#414A59'; x.lineWidth = 4; for (const b of sideStreets()) { const p = at(b.s, -32), e = at(b.s, 32); x.beginPath(); x.moveTo(p.x, p.z); x.lineTo(e.x, e.z); x.stroke(); }
  }
  return cv;
}

export class MiniMap {
  constructor(root) {
    this.cv = root.querySelector('canvas'); this.x = this.cv.getContext('2d'); this.turn = root.querySelector('.mmT'); this.dist = root.querySelector('.mmD'); this.left = root.querySelector('.mmL'); this.w = this.h = 0; this.wait = 0; this.said = '';
    new ResizeObserver(() => { this.w = this.cv.clientWidth; this.h = this.cv.clientHeight; const r = Math.min(3, devicePixelRatio || 1); this.cv.width = Math.round(this.w * r); this.cv.height = Math.round(this.h * r); this.wait = 0; }).observe(this.cv);
  }
  /** Call once a map's landscape is ready. */
  raise() {
    this.base = null; this.base = paintBase(); this.road = new Path2D(); for (let s = 0; s < LEN; s += STEP) { const p = at(s); this.road.lineTo(p.x, p.z); } this.road.closePath();
  }
  update(ride, dt, cells, others = []) {
    if ((this.wait -= dt) > 0 || !this.base || !this.w) return; this.wait = 1 / 32;
    this.draw(ride, cells, others); this.tell(ride.s);
  }
  draw(r, cells, others) {
    const { x, w, h } = this, q = this.cv.width / w, a = at(r.s).a, k = h / 178, c = Math.cos(a) * k, t = Math.sin(a) * k, cx = w / 2, cy = h * .80;      // k: px per metre, so about 140 m of road fits above the rider
    const world = () => x.setTransform(-c * q, -t * q, t * q, -c * q, (cx + r.x * c - r.z * t) * q, (cy + r.x * t + r.z * c) * q), put = p => [cx - (p.x - r.x) * c + (p.z - r.z) * t, cy - (p.x - r.x) * t - (p.z - r.z) * c];
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = STREETS() ? '#2B313D' : '#101824'; x.fillRect(0, 0, this.cv.width, this.cv.height);
    world(); x.imageSmoothingQuality = 'high'; x.drawImage(this.base, grid.x0, grid.z0, this.base.width / PX, this.base.height / PX);
    x.lineJoin = x.lineCap = 'round'; const pen = (p, col, px) => { x.strokeStyle = col; x.lineWidth = px / k; x.stroke(p); };
    pen(this.road, INK, 7.5); pen(this.road, '#A3ACBA', 4);
    const way = new Path2D(); way.moveTo(r.x, r.z); for (let s = 6; s <= AHEAD; s += STEP) { const p = at(r.s + s); way.lineTo(p.x, p.z); } pen(way, INK, 8.5); pen(way, LIME, 5);
    x.setTransform(q, 0, 0, q, 0, 0);
    const dot = (p, col, size) => { const [u, v] = put(p); if (u < -9 || v < -9 || u > w + 9 || v > h + 9) return; x.beginPath(); x.arc(u, v, size, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 1.5; x.strokeStyle = INK; x.stroke(); };
    for (const b of cells) if (b.on && ahead(r.s, b.s) < AHEAD) dot(b, BLUE, 2.6);
    dot(at(START), WHITE, 4.2);                            // the finish line
    for (const o of others) dot(o, AMBER, 3.9);            // rivals or companions
    x.beginPath(); x.arc(cx, cy, 15, 0, 7); x.fillStyle = 'rgba(214,255,54,.24)'; x.fill();
    x.translate(cx, cy); x.rotate(a - r.yaw); x.beginPath(); x.moveTo(0, -11); x.lineTo(8, 8); x.lineTo(0, 4); x.lineTo(-8, 8); x.closePath(); x.lineJoin = 'miter'; x.lineWidth = 3.5; x.strokeStyle = INK; x.stroke(); x.fillStyle = WHITE; x.fill();
  }
  /** The line under the map: which way the next bend goes, how far off it is, and how much of the lap is left. */
  tell(s) {
    let next = null, best = 1e9; for (const b of BENDS) { const half = (b.s1 - b.s0) * .5, d = ahead(s, b.s0 + half) - half; if (d < best) { best = d; next = b; } }
    const m = Math.max(0, Math.round(best / 10) * 10), left = ahead(s, START), near = m ? `${m} m` : 'Now', rest = `${(left / 1000).toFixed(1)} km`, all = near + rest + (next?.a > 0); if (all === this.said) return; this.said = all;
    this.dist.textContent = near; this.left.textContent = rest; this.turn.classList.toggle('l', next?.a < 0);
  }
}
