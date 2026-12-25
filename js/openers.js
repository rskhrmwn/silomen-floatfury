// Opening artworks: one is picked at random, framed for the screen it is on, and kept moving while the game loads.
// A plain script on purpose: it runs before the 3D code has arrived. It owns everything inside #load; main.js and opening.js only call window.ffOpen.
(() => {
  const root = document.getElementById('load'), stage = document.getElementById('art'), block = root?.querySelector('.m'); if (!stage || !block) return;
  const DIR = 'assets/openers/', A = 16 / 9, SLANT = Math.tan(12 * Math.PI / 180), KEY = 'ff.openers', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // heads: [left, top, right, bottom] as a share of the picture. No crop may cut one, and the logo may not cover one.
  // tall: which heads go in the upper and the lower panel on an upright screen (pad: the same, for tablets). more: other things worth a close-up. side: where the logo sits best on a wide screen. flip: the cut between the panels falls the other way, clear of a head. A lower panel written as two lists is split in two.
  const ART = [
    { id: 'crew', flip: true, side: 'r', heads: [[.18, .125, .35, .41], [.395, .175, .455, .295], [.535, .03, .62, .145], [.71, .155, .80, .33]], tall: [[0, 1], [2, 3]] },
    { id: 'steps', flip: true, side: 'l', heads: [[.255, .05, .385, .23], [.415, .18, .50, .32], [.55, .01, .645, .22], [.685, .20, .78, .33]], tall: [[0, 1], [2, 3]] },
    { id: 'lobby', side: 'r', heads: [[.24, .06, .315, .205], [.37, .035, .51, .20], [.525, .115, .61, .215], [.70, .20, .80, .345]], tall: [[0, 1], [2, 3]] },
    { id: 'roof', flip: true, side: 'r', heads: [[.12, .26, .285, .46], [.235, .01, .335, .18], [.485, .01, .59, .20], [.71, .16, .87, .36]], tall: [[0, 1], [2, 3]] },
    { id: 'storm', side: 'l', heads: [[.475, .01, .59, .20], [.18, .11, .30, .29]], more: [[.46, .60, .88, .92]], tall: [[0], [1]] },
    { id: 'club', side: 'r', heads: [[.055, .17, .225, .41], [.53, .245, .59, .345], [.755, .21, .84, .35]], tall: [[0], [1, 2]] },
    { id: 'splash', side: 'l', heads: [[.01, .10, .26, .37], [.585, .195, .66, .31], [.835, .22, .895, .32]], tall: [[0], [1, 2]] },
    { id: 'bowl', side: 'r', heads: [[.30, .01, .415, .21], [.695, .355, .785, .48], [.785, .185, .94, .345]], tall: [[0], [1, 2]] },
    { id: 'ramp', side: 'l', heads: [[.48, .035, .57, .165], [.08, .185, .185, .345], [.80, .215, .90, .35]], more: [[.22, .58, .735, .92]], tall: [[0], [[1], [2]]] },
  ];
  /** The smallest file that still gives every pixel of this screen its own pixel of artwork, close-ups included. */
  let plain = false;                                       // a size that fails to load falls back to the middle one
  // JPEG only: the artifact host cannot review AVIF and then blocks the game for everyone outside
  const file = (a, p) => { const net = navigator.connection, need = p.w * Math.min(devicePixelRatio || 1, 3) * (p.wide ? 1.4 : 2.3), w = plain ? 2560 : net && (net.saveData || /2g|3g/.test(net.effectiveType || '')) ? 1920 : [1920, 2560].find(w => w >= need * .92) || (Math.min(innerWidth, innerHeight) < 500 ? 2560 : 3840); return `${DIR}${a.id}${w === 2560 ? '' : '-' + w}.jpg`; };
  const nap = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), box = (a, k) => typeof k === 'string' ? a.more[+k[1]] : a.heads[k];
  const el = (cls, into) => { const e = document.createElement('div'); e.className = cls; into.append(e); return e; };

  /** The widest crop of the picture, shaped like the panel, that holds the wanted heads whole and never cuts another one. ui: the logo, in shares of the panel. */
  function frame(ar, a, want, { top = .04, foot = .04, ui = null, cut = null, twice = .3, ml = .05, mr = .05, snug = 0 } = {}) {
    const wm = Math.min(1, ar / A), wanted = want.map(k => box(a, k)), rest = a.heads.filter(h => !wanted.includes(h)); let best = null;
    const cx = (Math.min(...wanted.map(b => b[0])) + Math.max(...wanted.map(b => b[2]))) / 2, cy = (Math.min(...wanted.map(b => b[1])) + Math.max(...wanted.map(b => b[3]))) / 2;
    for (let i = snug; i < 16; i++) {
      const w = wm * (1 - i * .045), h = w * A / ar, nx = Math.ceil((1 - w) / .02), ny = Math.ceil((1 - h) / .025);
      for (let j = 0; j <= nx; j++) for (let k = 0; k <= ny; k++) {
        const x = nx ? (1 - w) * j / nx : 0, y = ny ? (1 - h) * k / ny : 0, to = b => [(b[0] - x) / w, (b[1] - y) / h, (b[2] - x) / w, (b[3] - y) / h]; let c = i * .16;
        const under = r => { if (!ui) return 0; const ox = Math.min(r[2], ui[2]) - Math.max(r[0], ui[0]), oy = Math.min(r[3], ui[3]) - Math.max(r[1], ui[1]); return ox > 0 && oy > 0 ? 12 + 60 * Math.min(ox, oy) : 0; };
        for (const b of wanted) { const r = to(b), lid = cut ? Math.max(cut(r[0]), cut(r[2])) : 0, t = b[1] < .03 && y < .001 ? lid - .02 : lid + top, soft = !a.heads.includes(b); c += 90 * (Math.max(0, ml - r[0]) + Math.max(0, t - r[1]) + Math.max(0, r[2] - 1 + mr) + Math.max(0, r[3] - 1 + foot)) + (soft ? .1 : 1) * under(r); if (r[0] < 0 || r[2] > 1 || r[1] < lid - .02 || r[3] > 1) c += 25; }
        for (const b of rest) { const r = to(b), lid = cut ? Math.min(cut(clamp(r[0], 0, 1)), cut(clamp(r[2], 0, 1))) : 0; if (r[2] < 0 || r[0] > 1 || r[3] < lid || r[1] > 1) continue; c += r[0] >= .02 && r[2] <= .98 && r[1] >= (cut ? Math.max(cut(r[0]), cut(r[2])) : 0) && r[3] <= 1 - foot ? twice + under(r) : 14; }
        c += 1.6 * Math.abs((cx - x) / w - .5) + 1.2 * Math.abs((cy - y) / h - .40);
        if (!best || c < best.c) best = { c, x, y, w, h };
      }
    }
    return best;
  }
  /** Two ends of a slow camera move. Both stay inside the crop, and every head in the crop stays inside both. */
  function move(f, a, want, kind, top = .015, foot = .015) {
    const seen = [...a.heads.filter(b => b[2] > f.x && b[0] < f.x + f.w && b[3] > f.y && b[1] < f.y + f.h), ...want.filter(k => typeof k === 'string').map(k => box(a, k))], lim = i => seen.map(b => b[i]), m = .012;
    const l = Math.min(...lim(0)) - m, r = Math.max(...lim(2)) + m, t = Math.min(...lim(1)), b = Math.max(...lim(3)), z = clamp(Math.max(.9, (r - l) / f.w, (b - t) / f.h / (1 - top - foot)), .9, 1), W = f.w * z, H = f.h * z;
    const span = (lo, hi, from, to) => { lo = Math.max(lo, from); hi = Math.min(hi, to); return lo > hi ? [clamp((lo + hi) / 2, from, to)].concat(clamp((lo + hi) / 2, from, to)) : [lo, hi]; };
    const [x0, x1] = span(r - W, l, f.x, f.x + f.w - W), [y0, y1] = span(b - H * (1 - foot), t < .03 ? f.y : t - H * top, f.y, f.y + f.h - H), at = (u, v) => ({ x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * v, w: W, h: H });
    return { in: [f, at(.5, .4)], out: [at(.5, .4), f], left: [at(1, .3), at(0, .6)], right: [at(0, .6), at(1, .3)], rise: [at(.3, 1), at(.7, 0)] }[kind];
  }
  /** Put the picture in a holder of pw by ph pixels and let it travel between two crops. */
  function shoot(hold, src, pw, [a, b], ms, loop = true) {
    const im = new Image(); im.alt = ''; im.draggable = false; im.src = src; const full = pw / Math.min(a.w, b.w); im.style.cssText = `width:${full}px;height:${full / A}px`; hold.append(im);
    const t = f => { const s = pw / f.w; return `translate(${-f.x * s}px,${-f.y * s / A}px) scale(${s / full})`; }; im.style.transform = t(calm ? b : a);
    if (!calm) im.animate([{ transform: t(a) }, { transform: t(b) }], { duration: ms, iterations: loop ? Infinity : 1, direction: loop ? 'alternate' : 'normal', easing: loop ? 'linear' : 'cubic-bezier(.2,.6,.3,1)', fill: 'both' });
  }

  function place() {                                        // where the logo and the panels go on this screen
    const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight, s = getComputedStyle(root), safe = k => parseFloat(s['padding' + k]) || 0, BAR = 58, ratio = 1.6;
    if (w / h > .8) {
      const lw = Math.min(w * (h < 480 ? .25 : w / h < 1.25 ? .44 : .33), (h * .60 - BAR) * ratio, 600), mx = Math.max(w * .035, 20), y = h - Math.max(h * .045, 14) - safe('Bottom') - lw / ratio - BAR;
      return { wide: true, w, h, ah: w / h >= 1.55 ? h : w / 1.62, lw, y, l: mx + safe('Left'), r: w - lw - mx - safe('Right'), lh: lw / ratio + BAR };
    }
    const lw = Math.min(w * .82, h * .42, 640), lh = lw / ratio + BAR, y = h - lh - Math.max(h * .026, 18) - safe('Bottom');
    return { wide: false, w, h, lw, lh, y, l: (w - lw) / 2, ah: y + lw / ratio * .24 };
  }

  let cur = null, last = null;
  function compose(a, first) {
    const p = place(), src = file(a, p), layer = el('op-shot', stage), kinds = ['in', 'out', 'left', 'right', 'rise'], kind = last?.id === a.id ? last.kind : kinds[Math.random() * kinds.length | 0];
    const set = { id: a.id, kind, src, panels: [], layer }, ease = 'cubic-bezier(.12,.86,.22,1)'; let logoX = p.l; root.classList.toggle('op-tall', !p.wide);
    if (p.wide) {
      const ph = p.ah, d = ph < p.h - 2 ? p.w * .05 : 0, ar = p.w / ph, all = a.heads.map((_, i) => i), pad = .02, on = X => [X / p.w - pad, p.y / ph - .06, (X + p.lw) / p.w + pad, (p.y + p.lh) / ph + pad];
      const L = frame(ar, a, all, { ui: on(p.l), foot: d / ph + .02 }), R = frame(ar, a, all, { ui: on(p.r), foot: d / ph + .02 }); mid = (p.w - p.lw) / 2, C = frame(ar, a, all, { ui: on(mid), foot: d / ph + .02 }); L.c += a.side === 'l' ? 0 : 3; R.c += a.side === 'r' ? 0 : 3; C.c += 5; const f = [L, R, C].reduce((m, k) => k.c < m.c ? k : m); logoX = f === L ? p.l : f === R ? p.r : mid;
      root.style.setProperty('--sx', f === L ? '0%' : f === R ? '100%' : '50%');
      if (d) { const e = el('op-edge', layer); e.style.cssText = `height:${ph + 6}px;clip-path:polygon(0 0,100% 0,100% ${ph - d + 5}px,0 ${ph + 5}px)`; }
      const pane = el('op-pane', layer), hold = el('op-hold', pane); if (d) pane.style.cssText = `height:${ph}px;clip-path:polygon(0 0,100% 0,100% ${ph - d}px,0 ${ph}px)`;
      const cam = k => move(f, a, all, k, .015, d / ph + .01); shoot(hold, src, p.w, cam(kind), 13000); set.panels.push({ x: 0, y: 0, w: p.w, h: ph, f, want: all, cam, top: () => 0, bot: u => ph - d * u / p.w });
      if (first && !calm) {                                 // three slanted close-ups first; they split apart and uncover the whole picture
        hold.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: 720, fill: 'both' }); hold.animate([{ transform: 'scale(1.3)' }, { transform: 'none' }], { duration: 950, delay: 880, easing: ease, fill: 'both' });
        const spots = [...a.heads, ...(a.more || [])].slice(0, 4); if (spots.length > 3) spots.splice(1 + (Math.random() * 2 | 0), 1); const n = spots.length, over = p.h * SLANT, sw = (p.w + over) / n;
        spots.sort((m, k) => m[0] - k[0]).forEach((b, i) => {
          const s = el('op-strip', layer); s.style.cssText = `left:${-over / 2 + i * sw}px;width:${sw + 1}px`; const inn = el('op-hold', el('op-lean', s)), pw = sw + over; inn.parentNode.style.cssText = `left:${-over / 2}px;width:${pw}px`;
          const eye = .5 + (i ? i === n - 1 ? -1 : 0 : 1) * over / 4 / pw, ar2 = pw / p.h, H = clamp((b[3] - b[1]) * 1.75, .34, 1), W = Math.min(H * ar2 / A, 1), g = z => { const w = W * z, h = w * A / ar2; return { w, h, x: clamp((b[0] + b[2]) / 2 - w * eye, 0, 1 - w), y: clamp((b[1] + b[3]) / 2 - h * .45, 0, Math.max(0, 1 - h)) }; };
          shoot(inn, src, pw, [g(1), g(.86)], 1500, false); const up = i % 2 ? 1 : -1, off = `translateY(${up * 104}%) skewX(-12deg)`, home = 'translateY(0) skewX(-12deg)', gone = `translateX(${(i - (n - 1) / 2 || .35) * 330}%) skewX(-12deg)`;
          s.animate([{ transform: off, easing: ease }, { transform: home, offset: .36 }, { transform: home, offset: .62, easing: 'cubic-bezier(.7,0,.8,.4)' }, { transform: i === (n - 1) / 2 ? `translateY(${up * -104}%) skewX(-12deg)` : gone }], { duration: 1420, delay: i * 80, fill: 'both' }).onfinish = () => s.remove();
        });
      }
    } else {
      const two = p.w / p.h <= .8, sets = two ? (p.w > 600 && a.pad) || a.tall : [a.heads.map((_, i) => i)], n = sets.length, d = p.w * .05, opp = { in: 'out', out: 'in', left: 'right', right: 'left', rise: 'in' };
      sets.forEach((row, i) => {
        const y0 = i ? p.ah * .5 - d / 2 : 0, y1 = i === n - 1 ? p.ah + d / 2 : p.ah * .5 + d / 2, ph = y1 - y0, g = 6, far = i ? 104 : -104, W = p.w, lean = ph * SLANT;
        const top = x => i ? g + d * (a.flip ? x / W : 1 - x / W) : 0, bot = x => ph - d * (a.flip ? 1 - x / W : x / W);     // the row's slanted edges, in its own pixels
        const shape = (l, r, l2, r2, x, grow) => `polygon(${l - x}px ${top(l) - (i ? grow : 0)}px,${r - x}px ${top(r) - (i ? grow : 0)}px,${r2 - x}px ${bot(r2) + grow}px,${l2 - x}px ${bot(l2) + grow}px)`;
        const slide = el('op-slide', layer); slide.style.cssText = `top:${y0}px;height:${ph + g}px;z-index:${n - i}`; el('op-edge', slide).style.clipPath = shape(0, W, 0, W, 0, g - 1);
        const split = Array.isArray(row[0]), m = W / 2, cells = split ? [[row[0], 0, m + lean / 2 - g / 2, 0, m - lean / 2 - g / 2], [row[1], m + lean / 2 + g / 2, W, m - lean / 2 + g / 2, W]] : [[row, 0, W, 0, W]];
        cells.forEach(([want, l, r, l2, r2], c) => {
          const x = Math.min(l, l2), w = Math.max(r, r2) - x, side = lean / w * .55 + .04, ui = [(p.l - x) / w - .02, (p.y - y0) / ph - .02, (p.l + p.lw - x) / w + .02, 2];
          const f = frame(w / ph, a, want, { top: .025, foot: d / ph + .02, ui, twice: 5, cut: i ? u => top(x + u * w) / ph : null, ml: split && c ? side : .05, mr: split && !c ? side : .05, snug: split ? 7 : 0 });
          const pane = el('op-pane', slide); pane.style.cssText = `left:${x}px;right:auto;width:${w}px;height:${ph}px;clip-path:${shape(l, r, l2, r2, x, 0)}`;
          const hold = el('op-hold', pane), cam = k => move(f, a, want, k, i ? d / ph * .6 : .015, d / ph + .01); shoot(hold, src, w, cam(i ? opp[kind] : kind), 13000); set.panels.push({ x, y: y0, w, h: ph, f, want, cam, top: u => top(x + u), bot: u => bot(x + u) });
          if (first && !calm) hold.animate([{ transform: `translateX(${-far * .55}%) scale(1.35)` }, { transform: 'none' }], { duration: 1150, delay: 60 + i * 150, easing: ease, fill: 'both' });
        });
        if (first && !calm) slide.animate([{ transform: `translateX(${far}%)` }, { transform: 'none' }], { duration: 720, delay: 60 + i * 150, easing: ease, fill: 'both' });
      });
    }
    block.style.cssText = `left:${logoX}px;top:${p.y}px;width:${p.lw}px;transform:none`; set.logo = [logoX, p.y, p.lw, p.lh]; set.p = p; const was = cur?.layer, clocks = layer.getAnimations({ subtree: true }); for (const m of clocks) m.pause();      // nothing moves until every picture is ready to paint
    set.ready = Promise.race([Promise.all([...layer.querySelectorAll('img')].map(m => m.decode().catch(() => { }))), nap(1500)]).then(() => { was?.remove(); for (const m of clocks) m.play(); }); cur = last = set; return set;
  }

  // ---- which one: every artwork is seen once before any comes back
  const picked = a => { try { const s = (localStorage.getItem(KEY) || '').split(',').filter(i => ART.some(b => b.id === i)); if (!s.includes(a.id)) s.push(a.id); localStorage.setItem(KEY, (s.length >= ART.length ? [a.id] : s).join()); } catch { } return a; };
  function pick() {
    const ask = new URLSearchParams(location.search).get('open'), forced = ART.find(a => a.id === ask); if (forced) return forced; let seen = []; try { seen = (localStorage.getItem(KEY) || '').split(','); } catch { }
    const left = ART.filter(a => !seen.includes(a.id) && a.id !== last?.id), from = left.length ? left : ART.filter(a => a.id !== last?.id); return from[Math.random() * from.length | 0];
  }
  const load = src => { const im = new Image(); im.fetchPriority = 'high'; im.src = src; return im.decode(); };
  const fetchArt = async a => { const p = place(); try { await load(file(a, p)); } catch (e) { if (plain) throw e; plain = true; try { await load(file(a, p)); } catch (x) { plain = false; throw x; } } return a; };

  let shown = 0, settled = false, timer = 0, going = false; const logo = root.querySelector('.lg');
  const start = wait => { if (going) return; going = true; root.classList.remove('op-wait'); if (!calm) for (const m of logo.getAnimations({ subtree: true })) m.currentTime = -wait; };
  const seat = () => { const p = place(); block.style.cssText = `left:${p.l}px;top:${p.y}px;width:${p.lw}px;transform:none`; };
  /** On a slow connection the next artwork takes over, behind a pair of slabs. */
  async function next() {
    if (settled) return; let a; try { a = await fetchArt(pick()); } catch { return; } if (settled) return; const slabs = [el('op-slab op-lime', stage), el('op-slab', stage)], S = ' skewX(-12deg)';
    const go = (x, y, e) => Promise.all(slabs.map((s, i) => s.animate([{ transform: `translateX(${x}%)${S}` }, { transform: `translateX(${y}%)${S}` }], { duration: 380, delay: (x < 0 ? i : 1 - i) * 80, easing: e, fill: 'both' }).finished));
    if (!calm) await go(-115, 0, 'cubic-bezier(.5,0,.2,1)'); const s = compose(picked(a), false); stage.append(...slabs); await s.ready; if (!calm) await go(0, 115, 'cubic-bezier(.6,0,.3,1)'); slabs.forEach(s => s.remove()); timer = setTimeout(next, 7000);
  }
  root.classList.add('op-wait'); seat(); const slow = setTimeout(() => start(0), 2200);
  const ready = fetchArt(pick()).then(async a => { clearTimeout(slow); if (root.dataset.gone) return; picked(a); const s = compose(a, true), p = s.p; await s.ready; if (root.dataset.gone) return; shown = performance.now(); root.classList.add('op-lit'); start(p.wide ? 780 : 260); if (!settled) timer = setTimeout(next, 8500); }).catch(e => { console.warn('opening artwork', e); start(0); });
  let rs = 0; addEventListener('resize', () => { if (root.dataset.gone) return; clearTimeout(rs); rs = setTimeout(() => cur ? compose(ART.find(a => a.id === cur.id), false) : seat(), 80); });

  window.ffOpen = {
    settle() { settled = true; clearTimeout(timer); },       // the download is over: heavy work follows, so no more changes of picture
    /** Resolves once the artwork and logo have had their moment. A press skips the rest. */
    async hold() {
      this.settle(); await Promise.race([ready, nap(1500)]); const until = shown ? shown + 4600 : 3000, rest = Math.max(0, until - performance.now()); if (!rest) return;
      let tap; await Promise.race([nap(rest), new Promise(r => { tap = r; addEventListener('pointerdown', r); addEventListener('keydown', r); })]); removeEventListener('pointerdown', tap); removeEventListener('keydown', tap);
    },
    leave() { if (!calm) stage.animate([{ transform: 'none' }, { transform: 'scale(1.14)' }], { duration: 620, easing: 'cubic-bezier(.6,0,.9,.5)', fill: 'forwards' }); },
    end() { root.dataset.gone = 1; clearTimeout(timer); stage.replaceChildren(); cur = null; },
    ART, compose, get shot() { return cur; },
  };
})();
