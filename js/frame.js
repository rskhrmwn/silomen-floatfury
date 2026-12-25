// Finds the part of the screen the menus leave free, so the camera can put the rider or the board there on any device.
const $ = id => document.getElementById(id), box = e => e.getBoundingClientRect(), mix = (a, b, k) => a + (b - a) * k;
export const tallScreen = () => innerWidth / innerHeight < .95;      // the same border as in css/layout.css
const now = { x0: 0, x1: 1, y0: 0, y1: 1 }; let key = '';

function measure(state) {
  const W = innerWidth, H = innerHeight, tall = tallScreen(), r = { x0: 0, x1: W, y0: 0, y1: H };
  if (state === 'title') { const l = box(document.querySelector('#title .l>p')), h = box(document.querySelector('#title h1')); if (tall) { r.y0 = h.bottom; r.y1 = l.top; } else r.x0 = Math.max(h.right, box(document.querySelector('#title .row').lastElementChild).right); }
  else if (state === 'look') { r.y1 = box(document.querySelector('#lookS .bar button')).top; if (tall) r.y0 = box($('focus')).bottom; }
  else {
    const col = document.querySelector(`#${state} .l`), line = col.querySelector('.line'), next = line.nextElementSibling;
    if (tall) { r.y0 = box(line).bottom; r.y1 = box(next).top; } else r.x0 = box(col).right;
  }
  return { x0: r.x0 / W, x1: r.x1 / W, y0: r.y0 / H, y1: r.y1 / H };
}
/** The free area for a screen, in shares of the whole: x0, x1 from the left, y0, y1 from the top. It glides when the text above it changes. */
export function room(state, dt) {
  const k = [state, innerWidth, innerHeight].join(), m = measure(state), f = k === key ? 1 - Math.exp(-dt * 9) : 1; key = k;
  for (const i in now) now[i] = mix(now[i], m[i], f); return now;
}
