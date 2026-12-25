import * as THREE from 'three';
import { assemble } from './model.js';
import { patient, pull, picture } from './net.js';
import { setMap, STREETS, fence, at, ground, height, curve, roadY, clamp, lerp, smooth, sdist, ahead, LEN, BENDS } from './track.js';
import { MAPS, chosenMap, chooseMap } from './maps.js';
import { paint, dress, relight } from './detail.js';
import { Coast, L, SUN, START } from './coast.js';
import { RiderRig, Spring, PAD } from './rider.js';
import { Ride, TRICKS } from './physics.js';
import { Volts, Puffs } from './fx.js';
import { Nitro } from './nitro.js';
import { MiniMap } from './minimap.js';
import { Post } from './post.js';
import { Ragdoll } from './ragdoll.js';
import { Sound } from './audio.js';
import { Chatter } from './chatter.js';
import { opening } from './opening.js';
import { CHARACTERS, chosen, choose, byId } from './characters.js';
import { strike } from './poses.js';
import { BOARDS, TIERS, chosenBoard, chooseBoard, forge } from './boards.js';
import { Trail } from './trail.js';
import { Body } from './body.js';
import { Mate, Driver } from './crew.js';
import { MODES, LAPS, Book, chosenMode, chooseMode, countOf, setCount, bestOf, keepBest, lineUp, swap, boardsFor } from './modes.js';
import { STATS, tuneFor } from './stats.js';
import { room, tallScreen } from './frame.js';

const $ = id => document.getElementById(id), touch = matchMedia('(pointer: coarse)').matches || (/Mac|iPad|iPhone/.test(navigator.platform) && navigator.maxTouchPoints > 1), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const Vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---- loading, with real progress
const BOARD = { file: 'assets/board/board.json', size: 1214541 }; let who = chosen();
async function getModel(file, on) {
  const m = await patient(async n => JSON.parse(await pull(file, on, n))); return patient(() => assemble(m, file.replace(/[^/]+$/, '')));
}
/** A rider's full model; if that will not come, the light one, which is a third of the size. */
const getRider = (c, on) => getModel(c.file, on).catch(e => { console.warn(e); return getModel(`assets/characters/lite/${c.id}.json`, on); });
async function fetchAll() {
  const got = [0, 0], bar = i => n => { got[i] = n; $('bar').style.width = Math.min(1, (got[0] + got[1]) / (BOARD.size + who.size)) * 100 + '%'; };
  const [b, r] = await Promise.all([getModel(BOARD.file, bar(0)), getRider(who, bar(1))]); return { board: b, rider: r };
}

const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
let scale = Math.min(devicePixelRatio, touch ? 1.6 : 2); renderer.setPixelRatio(scale); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(); let UI = 1, plates = 0;            // how much the interface grows on a large monitor, from css/layout.css
const cam = new THREE.PerspectiveCamera(60, 1, .12, 9000), post = new Post(renderer, scene, cam, touch);
function resize() { const w = innerWidth, h = innerHeight; UI = +getComputedStyle(document.documentElement).getPropertyValue('--ui') || 1; plates = 0; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } addEventListener('resize', () => { resize(); for (const b of document.querySelectorAll('#cards [aria-pressed=true],#bCards [aria-pressed=true]')) slideTo(b.parentElement, b); }); resize();

// ---- input
const keys = {}, press = {}, tch = { n: 2, steer: 0, go: false, brake: false, jump: false, grab: false, nitro: false, on: touch };
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'go', KeyW: 'go', ArrowDown: 'brake', KeyS: 'brake', Space: 'jump', KeyJ: 'indy', KeyU: 'nose', KeyI: 'method', KeyK: 'shuv', KeyL: 'varial', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyE: 'nitro' };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey) return; const k = KEYS[e.code]; if (k) { if (state === 'ride' || state === 'look') e.preventDefault(); if (!keys[k]) press[k] = true; keys[k] = true; touchUI(false); }
  if (state === 'build') return; if (state === 'pick' || state === 'boards' || state === 'maps' || state === 'modes') { const scr = { modes: [stepMode, boards, go3], pick: [step, toTitle, go], boards: [stepBoard, pick, go2], maps: [stepMap, modes, ride1] }[state], d = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code]; if (d) { e.preventDefault(); scr[0](d); } if (!e.repeat && e.code === 'Escape') scr[1](); if (!e.repeat && e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') scr[2](); if (e.code === 'KeyM') toggleMute(); return; }
  if (e.repeat) return; if (e.code === 'Enter' && state === 'title' && document.activeElement?.tagName !== 'BUTTON') pick(); if (e.code === 'Escape' && state === 'ride') pause(); else if (e.code === 'Escape' && state === 'look') toTitle(); else if (e.code === 'Escape' && state === 'pause') resume(); else if (e.code === 'Escape' && state === 'over') toTitle();
  if (e.code === 'KeyR' && state === 'ride' && mode.id !== 'one' && G.on) { ride.reset(ride.s); camInit(); } if (e.code === 'KeyM') toggleMute(); if (e.code === 'KeyT') toggleMood(); if (e.code === 'KeyC' && state === 'ride') camMode = (camMode + 1) % 3;
});
addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) keys[k] = false; }); addEventListener('visibilitychange', () => { if (document.hidden) snd.ctx?.suspend(); else if (state !== 'pause') snd.ctx?.resume(); });
for (const n of ['pointerdown', 'pointerup', 'keydown']) addEventListener(n, () => { if (state !== 'pause' && snd.ctx?.state !== 'running') snd.start(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; letGo(); if (state === 'ride' && !window.__test) pause(); });
const KINDS = ['indy', 'nose', 'method'];
function input() {
  const i = { steer: clamp((keys.left ? 1 : 0) - (keys.right ? 1 : 0) + tch.steer, -1, 1), go: !!keys.go || tch.go, brake: !!keys.brake || tch.brake, jump: !!keys.jump || tch.jump, nitro: !!keys.nitro || tch.nitro, grab: keys.indy ? 'indy' : keys.nose ? 'nose' : keys.method ? 'method' : tch.grab ? KINDS[tch.n % 3] : false, shuv: press.shuv, varial: press.varial };
  for (const k in press) press[k] = false; return i;
}
// ---- touch: a finger dragged anywhere stands in for WASD, measured from where it landed; Jump and the trick buttons are real buttons
const REACH = 58, DEAD = .22;                             // px of drag for full lock; share of it that counts as holding still
function touchUI(on) { if (tch.on === on) return; tch.on = on; document.body.classList.toggle('touch', on); if (!on) letGo(); }
let finger = null, fx = 0, fy = 0;
function drag(x, y) {
  const far = REACH * 1.2; fx = clamp(fx, x - far, x + far); fy = clamp(fy, y - far, y + far); const dx = x - fx, dy = y - fy;      // the centre trails a long drag, so turning back is always a short move
  const u = dx / REACH, v = dy / REACH, m = clamp((Math.abs(u) - DEAD) / (1 - DEAD), 0, 1); tch.steer = -Math.sign(u) * m; tch.go = v < -.35; tch.brake = v > .35;
  $('arrows').style.transform = `translate(${fx}px,${fy}px)`; const k = Math.min(1, 40 / (Math.hypot(dx, dy) || 1)); $('aK').setAttribute('cx', dx * k); $('aK').setAttribute('cy', dy * k);
  for (const [id, hot] of [['aU', tch.go], ['aD', tch.brake], ['aL', m > 0 && u < 0], ['aR', m > 0 && u > 0]]) $(id).classList.toggle('hot', hot);
}
function lift() { finger = null; tch.steer = 0; tch.go = tch.brake = false; $('arrows').classList.remove('on'); }
function letGo() { lift(); keys.left = keys.right = false; tch.jump = tch.grab = tch.nitro = false; $('tJump').classList.remove('down'); $('tNitro').classList.remove('down'); }
{
  const pad = $('steer'), hold = e => { try { e.target.setPointerCapture(e.pointerId); } catch {} };
  pad.addEventListener('pointerdown', e => { if (finger !== null) return; finger = e.pointerId; fx = e.clientX; fy = e.clientY; hold(e); drag(fx, fy); $('arrows').classList.add('on'); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === finger) drag(e.clientX, e.clientY); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, e => { if (e.pointerId === finger) lift(); });
  for (const [b, k] of [['tJump', 'jump'], ['tGrab', 'grab'], ['tNitro', 'nitro']]) { const el = $(b); el.addEventListener('pointerdown', e => { hold(e); tch[k] = true; el.classList.add('down'); if (k === 'grab') tch.n++; }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { tch[k] = false; el.classList.remove('down'); }); }
  $('tShuv').addEventListener('pointerdown', () => press.shuv = true); $('tVar').addEventListener('pointerdown', () => press.varial = true);
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touchUI(true); }, true); document.body.classList.toggle('touch', touch);
  // iOS: no magnifier, double-tap zoom, pinch or long-press menu while playing
  for (const n of ['touchstart', 'touchmove']) $('touch').addEventListener(n, e => e.preventDefault(), { passive: false }); for (const n of ['gesturestart', 'contextmenu']) addEventListener(n, e => { if (tch.on) e.preventDefault(); });
}

const slideTip = () => tch.on ? 'drag down and to the side to slide' : 'hold S and steer to slide';

// ---- actors
let state = 'load', world, rig, ride = new Ride(), board, wheel, volts, nitro, puffs, actor, camMode = 0; const snd = new Sound(), talk = new Chatter(snd);
let score = 0, best = 0, lapT = 0, lapBest = 0; try { best = +localStorage.getItem('ff.best') || 0; } catch {}
const mini = new MiniMap($('map'));
function bendCall() {                                     // a word of warning before a tight bend
  const r = ride; const near = BENDS.find(b => b.r < 56 && ahead(r.s, b.s0) < 12 + r.v * 2.1); if (near && near !== warned && r.v > 14) { warned = near; toast('Sharp bend', slideTip(), false); }
}
let warned = null; const toggleMood = () => {};
function save() { try { localStorage.setItem('ff.best', best); localStorage.setItem(lapKey(), lapBest); } catch {} }
const BLUE = new THREE.Color('#1fa8ff'), SANDC = new THREE.Color('#cdb79a'), FOAM = new THREE.Color('#cfc2b4'), CONF = ['#ff7fa8', '#ffd23c', '#3fa9f5', '#7ddc5a', '#ff9f2e', '#c58af0'].map(c => new THREE.Color(c));
/** Take down the current map and put up another one. on(share) reports progress, from 0 to 1. */
async function raise(map, on = () => {}) {
  const old = world; if (old) { scene.remove(volts.mesh, volts.ink); for (const m of [volts.mesh, volts.ink]) { m.geometry.dispose(); m.material.dispose(); m.dispose(); } nitro.dispose(); old.dispose(); }
  setMap(map.id); place = map; snd.sea = STREETS() ? 0 : 1; snd.place = map.id; doll && (doll.on = false); disband(); world = new Coast(scene, renderer, touch ? 0 : 1); post.town = world; ride.obstacles = world.obstacles; volts = new Volts(scene); nitro = new Nitro(scene, calm); nitro.tint(gear.flame); STAGE.s = map.stage; ride.events.length = 0; ride.reset(map.title); on(.05); await world.build(k => on(.05 + .85 * k)); mini.raise();
  world.environments(renderer); world.apply(scene); world.bakeShadow(renderer, cam, [actor, volts.mesh, puffs.mesh]); world.update(0, cam, true); on(.95); if (!window.__test) await renderer.compileAsync?.(scene, cam); on(1); try { lapBest = +localStorage.getItem(lapKey()) || 0; } catch {}
}
let place = chosenMap(); const lapKey = () => place.id === 'coast' ? 'ff.lap' : 'ff.lap.' + place.id;
function build(g) {
  const nice = o => o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; relight(dress(m.material, .05)); if (/light|Headlight|LampGlow/i.test(m.material.name)) m.material.toneMapped = false; } });
  actor = new THREE.Group(); scene.add(actor); board = new THREE.Group(); const bm = g.board.scene; bm.rotation.y = -Math.PI / 2; board.add(bm); wheel = bm.getObjectByName('Wheel'); nice(bm); bm.traverse(m => { if (!m.isMesh) return; const n = m.material.name; if (n === 'Bumper') { m.material.color.set('#aeb2ba'); m.material.metalness = .85; m.material.roughness = .34; } if (n === 'Rail') { m.material.color.set('#2b2c31'); m.material.metalness = .6; m.material.roughness = .42; } }); actor.add(board); decks.original = { root: bm, wheel, half: .378 }; trailR = new Trail(scene); enlist(g.rider, who); useRider(who);
  puffs = new Puffs(scene);
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(8,5,14,.62)'); gr.addColorStop(.5, 'rgba(8,5,14,.26)'); gr.addColorStop(1, 'rgba(8,5,14,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); blob.renderOrder = 1; scene.add(blob);
}
const decks = {}, coming = {}; let gear = chosenBoard(), deck = null, trailR;      // boards ready to ride, by id; the one in use, and its model
/** Have a board built, once; later calls get the same promise. */
function bring(b) {
  if (decks[b.id]) return Promise.resolve(decks[b.id]);
  return coming[b.id] ??= forge(b).then(async d => { d.root.updateMatrixWorld(true); const x = new THREE.Box3().setFromObject(d.root); d.half = Math.max(-x.min.x, x.max.x); if (!window.__test) await renderer.compileAsync?.(d.root, cam, scene); return decks[b.id] = d; }).finally(() => delete coming[b.id]);
}
/** Put a built board under the rider. */
function useBoard(b) { const d = decks[b.id]; if (deck !== d) { const m = board.children[0]; if (m) board.remove(m); board.add(d.root); } gear = b; deck = d; const r = wheel.rotation.x; wheel = d.wheel; wheel.rotation.x = r; wheel.scale.set(1, 1, 1); nitro?.tint(b.flame); ride.tune = tuneFor(who, gear); }
const cast = {}, wait = {};                              // characters ready to ride, and those still on their way, by id
/** Dress a loaded model and give it its rig. */
const enlist = (gltf, c) => cast[c.id] = dressUp(gltf, c);
function dressUp(gltf, c) {
  const r = new RiderRig(gltf, c), sheer = [];
  gltf.scene.traverse(m => { if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const k = m.material; if (k.map) k.map.anisotropy = 8; if (c.tone && !k.userData.toned) { k.color.multiplyScalar(c.tone); k.userData.toned = true; } if (k.transparent) sheer.push(m); if (k.name === 'Face') r.face = k; paint(k); });
  for (const m of sheer) {                               // see-through cloth: its depth goes down first, so only the nearest layer shows and folds do not flicker
    const d = new THREE.SkinnedMesh(m.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, transparent: true })); d.bind(m.skeleton, m.bindMatrix); d.frustumCulled = false; d.renderOrder = 2; d.userData.depth = true; m.parent.add(d); d.position.copy(m.position); d.quaternion.copy(m.quaternion); d.scale.copy(m.scale); m.material.depthWrite = true; m.renderOrder = 3; }
  if (c.blink && r.face) picture(c.blink).then(im => { const x = new THREE.Texture(im); x.needsUpdate = true; x.flipY = false; x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; renderer.initTexture(x); r.faces = { calm: r.face.map, blink: x }; }).catch(e => console.warn(e));      // without it the eyes just stay open
  return { rig: r, doll: new Ragdoll(r) };
}
/** Fetch a character once; later calls get the same promise. on(share) reports progress. */
function summon(c, on) {
  if (cast[c.id]) return Promise.resolve(cast[c.id]); const w = wait[c.id] ??= { on: null }; if (on) w.on = on;
  return w.p ??= getRider(c, n => w.on?.(Math.min(1, n / c.size))).then(async g => { const m = enlist(g, c); if (!window.__test) await renderer.compileAsync?.(m.rig.root, cam, scene); return m; }).finally(() => delete wait[c.id]);
}
/** Put a loaded character on the board. */
function useRider(c) { const m = cast[c.id]; if (m.rig.cloth) m.rig.cloth.fresh = true; if (rig) actor.remove(rig.root); who = c; rig = m.rig; doll = m.doll; doll.on = false; rig.t = 0; actor.add(rig.root); $('riderName').textContent = c.name; ride.tune = tuneFor(who, gear); }

// ---- stats, on the rider and board screens: five bars, the strongest ones lit
function showStats(id, st) {
  const el = $(id), top = Math.max(...STATS.map(s => st[s.id])), even = STATS.every(s => st[s.id] === top); if (!el.firstChild) for (const s of STATS) { const d = document.createElement('div'), n = document.createElement('dt'), v = document.createElement('dd'); n.textContent = s.name; v.append(document.createElement('b'), document.createElement('i')); d.append(n, v); el.append(d); }
  STATS.forEach((s, i) => { const d = el.children[i], v = st[s.id]; d.classList.toggle('best', !even && v === top); d.querySelector('b').textContent = v; d.querySelector('i').style.setProperty('--v', v); });
}

/** Bring the chosen card of a sliding row to its middle. */
const slideTo = (row, b) => row.scrollTo?.({ left: b.offsetLeft - row.clientWidth / 2 + b.offsetWidth / 2, behavior: calm ? 'auto' : 'smooth' });
// ---- character screen
const STAGE = { s: 220, d: -1.4, yaw: 0, t: 0, turn: 0, off: -.45 }; let cur = who;
function placeStage() { const p = at(STAGE.s, STAGE.d); STAGE.p = Vec(p.x, ground(p.x, p.z, STAGE.s).h, p.z); STAGE.yaw = Math.atan2(SUN.x, SUN.z) + STAGE.off; }
function pick() { if (!place) return maps(); disband(); ride.reset(STAGE.s); placeStage(); wire(false); useBoard(gear); show('pick'); cur = null; select(who); $('ride1').focus({ preventScroll: true }); document.activeElement?.blur(); }
function select(c) {
  if (cur === c) return; cur = c; STAGE.t = 0; STAGE.turn = 0; $('pName').textContent = c.name; $('pLine').textContent = c.line; showStats('pStats', c.stats); $('pName').parentElement.animate?.([{ transform: 'translateX(-34px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: calm ? 0 : 260, easing: 'cubic-bezier(.2,.9,.3,1)' });
  for (const b of $('cards').children) { const on = b.dataset.id === c.id; b.setAttribute('aria-pressed', on); if (on) slideTo($('cards'), b); } const ok = !!cast[c.id]; rig.root.visible = board.visible = ok; $('ride1').disabled = !ok; $('pWait').hidden = ok; $('pWait').textContent = `${c.name} is on the way`;
  if (ok) { useRider(c); return; }
  summon(c, k => { if (cur === c) $('pWait').textContent = `${c.name} is on the way, ${Math.round(k * 100)}%`; }).then(() => { if (cur !== c) return; cur = null; if (state === 'pick') select(c); }).catch(e => { console.error(e); if (cur === c) $('pWait').textContent = `${c.name} did not load. Tap the card to try again.`; if (cur === c) cur = null; });
}
const step = d => select(CHARACTERS[(CHARACTERS.indexOf(cur || who) + d + CHARACTERS.length) % CHARACTERS.length]);
function go() { if (cur && cast[cur.id]) { choose(cur.id); boards(); } }

// ---- board screen: the board alone, turning on its wheel
let eye = null;
function boards() { if (!place) return maps(); disband(); ride.reset(STAGE.s); placeStage(); wire(false); rig.root.visible = false; board.visible = true; show('boards'); eye = null; STAGE.turn = 0; view2(gear); document.activeElement?.blur(); }
function view2(b) {
  if (eye === b) return; eye = b; STAGE.t = STAGE.turn = 0; $('bName').textContent = b.name; $('bLine').textContent = b.line; showStats('bStats', b.stats); $('bTier').textContent = TIERS[b.tier]; $('boards').dataset.tier = b.tier; $('bName').parentElement.animate?.([{ transform: 'translateX(-34px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: calm ? 0 : 260, easing: 'cubic-bezier(.2,.9,.3,1)' });
  for (const k of $('bCards').children) { const on = k.dataset.id === b.id; k.setAttribute('aria-pressed', on); if (on) slideTo($('bCards'), k); } const ok = !!decks[b.id]; board.visible = ok; $('ride3').disabled = !ok; $('bWait').hidden = ok; $('bWait').textContent = `${b.name} is on the way`; if (ok) return useBoard(b);
  setTimeout(() => bring(b).then(() => { if (eye !== b) return; eye = null; if (state === 'boards') view2(b); }).catch(e => { console.error(e); if (eye === b) { $('bWait').textContent = `${b.name} did not load. Tap the card to try again.`; eye = null; } }), 30);
}
const stepBoard = d => view2(BOARDS[(BOARDS.indexOf(eye || gear) + d + BOARDS.length) % BOARDS.length]);
function go2() { if (eye && decks[eye.id]) { chooseBoard(eye.id); modes(); } }
function stageBoard(dt) {
  STAGE.t += dt; if (orbit.drag === null) STAGE.turn += dt * (calm ? 0 : .30); const t = STAGE.t, x = clamp(t / .8, 0, 1), k = calm ? 0 : Math.pow(2, -10 * x) * (1 - x), hover = TIERS[gear.tier] === 'Special' ? .05 : 0, s = calm ? 0 : 1; if (doll.on) doll.on = false;      // it drops in with a spin that dies away fast, then keeps turning
  actor.position.copy(STAGE.p); actor.rotation.set(0, STAGE.yaw + STAGE.turn + .25 - k * 5.5, 0); board.position.set(0, PAD.wheel + hover + s * hover * .3 * Math.sin(t * 1.3) + k * .55, 0); board.quaternion.setFromEuler(E.set(.03 * Math.sin(t * .9) * s, 0, (.05 * Math.sin(t * .7) + .02 * Math.sin(t * 1.7)) * s - k * .6)); wheel.rotation.x += dt * (.9 * s + k * 30); wheel.scale.set(1, 1, 1);
  blob.position.copy(STAGE.p); blob.position.y += .012; blob.rotation.y = actor.rotation.y; blob.scale.set(1.05, 1, .5); blob.material.opacity = board.visible ? .8 * (1 - k) : 0;
}

// ---- map screen: a picture of each map; the map itself is built once it is chosen
let want = null;
function maps() { disband(); rig.root.visible = board.visible = true; cur = who; const sb = chosenBoard(); if (decks[sb.id]) useBoard(sb); $('mNote').textContent = ''; show('maps'); const m = place || chosenMap(); want = null; view(m); document.activeElement?.blur(); }
function view(m) {
  if (want === m) return; want = m; $('mName').textContent = m.name; $('mLine').textContent = m.line; for (const i of $('mPics').children) i.classList.toggle('on', i.dataset.id === m.id); for (const b of $('mCards').children) b.setAttribute('aria-pressed', b.dataset.id === m.id);
  $('mName').parentElement.animate?.([{ transform: 'translateX(-34px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: calm ? 0 : 260, easing: 'cubic-bezier(.2,.9,.3,1)' });
}
const stepMap = d => view(MAPS[(MAPS.indexOf(want) + d + MAPS.length) % MAPS.length]);
async function ride1() {
  const m = want, old = place; if (state !== 'maps' || !m) return; const bar = k => $('mBar').style.width = k * 100 + '%'; $('mNote').textContent = '';
  if (m !== place) { bar(0); $('mWait').textContent = `Building ${m.name}`; show('build'); await new Promise(r => setTimeout(r, 60));
    try { await raise(m, bar); chooseMap(m.id); }
    catch (e) { console.error(e); $('mNote').textContent = `${m.name} did not load. Check the connection and try again.`; try { if (old) await raise(old, bar); } catch (x) { console.error(x); place = null; } return show('maps'); } }
  ride.reset(START); await setOff();
}
/** Neighbours on the character screen come in quietly, one at a time, never while someone is riding. Only a few stay in memory; the one furthest away goes first. */
const KEEP = touch ? 3 : 7, dud = {};
const apart = c => { const n = CHARACTERS.length, d = Math.abs(CHARACTERS.indexOf(c) - CHARACTERS.indexOf(cur || who)); return Math.min(d, n - d); };
function dismiss(keep = KEEP) {
  const out = Object.keys(cast).map(byId).filter(c => c !== who && c !== cur).sort((a, b) => apart(b) - apart(a)); while (Object.keys(cast).length > keep && out.length) {
    const c = out.shift(), r = cast[c.id].rig; delete cast[c.id]; const maps = new Set([r.faces.calm, r.faces.blink]); r.root.traverse(m => { if (!m.isMesh) return; m.geometry.dispose(); maps.add(m.material.map); m.material.dispose(); m.skeleton?.dispose(); }); for (const t of maps) t?.dispose(); }
}
/** Boards first, they are small; then the neighbours, for as long as the page is open. */
async function backstage() {
  const free = async () => { while (state === 'ride' || state === 'build') await new Promise(r => setTimeout(r, 1500)); }; for (const b of BOARDS) { await free(); if (!decks[b.id]) await bring(b).catch(e => console.error(e)); await new Promise(r => setTimeout(r, 250)); }
  for (;;) { await new Promise(r => setTimeout(r, 700)); if (state === 'ride' || state === 'build' || document.hidden) continue; dismiss(); const c = CHARACTERS.filter(c => !cast[c.id] && (dud[c.id] || 0) < 2 && apart(c) <= KEEP >> 1).sort((a, b) => apart(a) - apart(b))[0]; if (c) await summon(c).catch(e => { console.error(e); dud[c.id] = (dud[c.id] || 0) + 1; }); }
}
function stage(dt) {
  STAGE.t += dt; if (doll.on) doll.on = false; actor.position.copy(STAGE.p); actor.rotation.set(0, STAGE.yaw + STAGE.turn, 0); if (rig.root.visible) { const q = strike(rig, STAGE.t, dt, board, wheel).board.r; if (Math.abs(q[2]) > 1) board.position.y += deck.half - .378; }
  blob.position.copy(STAGE.p); blob.position.y += .012; blob.rotation.y = STAGE.yaw; blob.scale.set(1.3, 1, 1.0); blob.material.opacity = rig.root.visible ? .55 : 0;
}
let blob, doll; const E = new THREE.Euler();
const me = new Body(ride, {
  thud(p, hit, dirt, r) { dust(p, hit, dirt, r); snd.play('land', Math.min(hit * .9, 9)); if (hit > 4) cs.kick.v -= .8; }, scrape: skid,
});
const dust = (p, hit, dirt, r) => burst(Math.min(14, 3 + hit * 1.2 | 0) * (dirt ? 1.4 : .7), (i, a, k) => puffs.add(p.x + Math.cos(a) * .3, p.y + .05, p.z + Math.sin(a) * .3, Math.cos(a) * 1.3 + r.vx * .25, .4 + 1.1 * k, Math.sin(a) * 1.3 + r.vz * .25, .05 + .08 * k, .45 + .35 * k, dirt ? SANDC : FOAM, 1.6));
function skid(p, dirt, r, dt) { if (Math.random() < dt * (dirt ? 40 : 18)) puffs.add(p.x, p.y + .05, p.z, r.vx * .3, .6, r.vz * .3, dirt ? .10 : .05, .55, dirt ? SANDC : FOAM, 1); }
function pose(dt) {                                       // physics -> rig
  me.wear({ actor, board, blob, rig, doll, wheel }); if (state === 'pick' || state === 'modes') stage(dt); else if (state === 'boards') return stageBoard(dt); else me.pose(dt, { hurry: keys.jump || tch.jump, stay: G.fell }); me.drape(dt, state === 'pick' || state === 'modes');
}
const D2R = Math.PI / 180;

const gyAt = (x, z) => ground(x, z).h + .08;
// ---- chase camera
const cs = { yaw: 0, p: Vec(), look: Vec(), y: new Spring(0, 1.7, .9), roll: new Spring(0, 1.6, .9), fov: new Spring(58, 1.2, 1), kick: new Spring(0, 5, .4) };
function camInit() { cs.yaw = ride.yaw; cs.y.x = ride.y; cs.y.v = 0; }
const orbit = { a: -.75, e: .10, r: 3.1, t: 0, drag: null };
function camera(dt) {
  const r = ride;
  if (state === 'pick' || state === 'modes') {            // full figure, right of the name on a wide screen, above the cards on a tall one
    const q = room(state, dt), tall = tallScreen(), a = STAGE.yaw - .10, H = tall ? clamp(2.06 / (q.y1 - q.y0), 2.6, 4.9) : Math.max(2.42, 1.30 / ((q.x1 - q.x0) * cam.aspect)), d = Math.min(H / 2 / Math.tan(13.5 * D2R), 6.8), f = 2 * Math.atan(H / 2 / d) / D2R,       // no further back than this: grass grows behind the camera
      c = STAGE.p.clone(), rt = Vec(Math.cos(a), 0, -Math.sin(a));
    if (tall) c.y += 2.0 + (q.y0 - .5) * H; else { c.y += .98 + (H - 2.42) * .1; c.addScaledVector(rt, .16 - ((q.x0 + q.x1) / 2 - .5) * H * cam.aspect); }
    cam.position.set(c.x + Math.sin(a) * d, c.y + (tall ? .28 : .05), c.z + Math.cos(a) * d); cam.up.set(0, 1, 0); cam.lookAt(c); cam.fov = f; cam.updateProjectionMatrix(); return;
  }
  if (state === 'boards') {                               // the board fills the right half of a wide screen, the middle of a tall one
    const q = room(state, dt), tall = tallScreen(), a = STAGE.yaw - .10, e = tall ? .26 : .19, f = 27, half = Math.tan(f / 2 * D2R), H = tall ? Math.max(1.16 / cam.aspect, .62 / (q.y1 - q.y0)) : Math.max(.90, 0.95 / ((q.x1 - q.x0) * cam.aspect)), d = H / 2 / half, c = STAGE.p.clone(), rt = Vec(Math.cos(a), 0, -Math.sin(a));
    c.y += tall ? .15 + ((q.y0 + q.y1) / 2 - .5) * H : .17; if (!tall) c.addScaledVector(rt, -((q.x0 + q.x1) / 2 - .5) * H * cam.aspect);
    cam.position.set(c.x + Math.sin(a) * Math.cos(e) * d, c.y + Math.sin(e) * d, c.z + Math.cos(a) * Math.cos(e) * d); cam.up.set(0, 1, 0); cam.lookAt(c); cam.fov = f; cam.updateProjectionMatrix(); return;
  }
  if (state === 'title' || state === 'look') {
    if (!orbit.drag && !calm) orbit.a += dt * (state === 'title' ? .10 : .16); const q = room(state, dt), tall = tallScreen(), HT = 2 * Math.tan(21 * D2R), t = tall ? Math.max(state === 'look' ? orbit.r : 4.6, Math.min(2.0 / HT / (q.y1 - q.y0), 7.4)) : state === 'look' ? Math.max(orbit.r, 2.0 / HT / (q.y1 - .03)) : 3.5, a = (state === 'look' ? r.yaw : orbit.yaw = orbit.yaw === undefined ? r.yaw : orbit.yaw + Math.atan2(Math.sin(r.yaw - orbit.yaw), Math.cos(r.yaw - orbit.yaw)) * (1 - Math.exp(-dt * 1.2))) + orbit.a, H = HT * t; const c = Vec(r.x, r.y + (state === 'look' ? .92 : .98), r.z);
    cam.position.set(c.x + Math.sin(a) * Math.cos(orbit.e) * t, c.y + Math.sin(orbit.e) * t, c.z + Math.cos(a) * Math.cos(orbit.e) * t); cam.position.y = Math.max(cam.position.y, height(cam.position.x, cam.position.z) + .2);
    const rt = Vec(Math.cos(a), 0, -Math.sin(a)); if (tall) c.y += ((q.y0 + q.y1) / 2 - .5) * H; else if (state === 'title') c.addScaledVector(rt, -(clamp((q.x0 + 1) / 2, .66, .80) - .5) * H * cam.aspect); else { c.addScaledVector(rt, -.35); c.y += ((q.y1 + .03) / 2 - .5) * H; } if (state === 'look' && focusI) { const p = focusI === 1 ? r.y + FOCUS[1][1] : rig.b.Head.getWorldPosition(Vec()).y + .10, h = focusI === 1 ? Vec(r.x, p, r.z) : rig.b.Head.getWorldPosition(Vec()).setY(p); cam.position.set(h.x + Math.sin(a) * Math.cos(orbit.e) * t, Math.max(h.y + Math.sin(orbit.e) * t, gyAt(h.x, h.z)), h.z + Math.cos(a) * Math.cos(orbit.e) * t); c.copy(h); }
    cam.up.set(0, 1, 0); cam.lookAt(c); cam.fov = 42; cam.updateProjectionMatrix(); return;
  }
  // low chase camera: drops and closes in with speed, rolls into the turn, swings wide in a slide and shakes on rough ground
  const wiped = r.float >= 0, M = [{ d: 2.55, h: 1.02, l: .80 }, { d: 4.4, h: 1.9, l: .95 }, { d: 2.1, h: .55, l: .75 }][camMode], fast = Math.hypot(r.vx, r.vz), ahead = curve(r.s + 5 + r.v * .75), mv = (fast > 1 ? Math.atan2(r.vx, r.vz) : wiped ? cs.yaw : r.yaw) + (wiped ? 0 : clamp(ahead * 5.5, -.22, .22)), dy = Math.atan2(Math.sin(mv - cs.yaw), Math.cos(mv - cs.yaw)); cs.yaw += dy * (1 - Math.exp(-dt * (wiped ? 1.2 : 4.6)));
  const sp = clamp(r.v / 24, 0, 1), tk = r.tuck.x, sl = r.slide.x; cs.sl = lerp(cs.sl || 0, sl, 1 - Math.exp(-dt * 3)); cs.w = lerp(cs.w || 0, wiped ? 1 : 0, 1 - Math.exp(-dt * 2.4)); if (!wiped && r.float < 0 && Math.abs(cs.y.x - r.y) > 4) cs.y.x = r.y;
  const y = cs.y.step(r.y, dt, r.air ? 1.4 : 5), roll = cs.roll.step(calm || wiped ? 0 : -r.lean.x * .30 - sl * .06, dt), fov = cs.fov.step((cam.aspect < 1 ? 72 : 57) + (calm ? 0 : 19 * sp * sp + 7 * r.boost), dt), kick = cs.kick.step(0, dt), d = M.d - .15 * tk + .55 * Math.abs(cs.sl) + 1.7 * cs.w + .08 * r.boost, sx = Math.sin(cs.yaw), cz = Math.cos(cs.yaw), side = (cam.aspect < 1 ? .3 : .72) * (1 - cs.w) + r.lean.x * -1.0 - cs.sl * .35;
  const amp = calm ? 0 : (.004 + .012 * sp * sp + .010 * r.boost + (r.kind === 'dirt' && !r.air ? .035 * Math.min(1, r.v / 8) : 0)), q = L.time.value, jx = amp * (Math.sin(q * 31) + Math.sin(q * 47.3 + 1)), jy = amp * (Math.sin(q * 37.7 + 2) + Math.sin(q * 53.1)), back = roadY(r.s - d) - roadY(r.s);
  cam.position.set(r.x - sx * d - cz * side + cz * jx, y + (wiped ? .3 : back) + M.h - .20 * tk * (camMode ? 0 : 1) + .7 * cs.w + kick * .5 + jy, r.z - cz * d + sx * side - sx * jx); const gh = height(cam.position.x, cam.position.z) + .38; if (cam.position.y < gh) cam.position.y = gh; fence(cam.position, r.s, .25);
  for (const o of world.obstacles) { const dx = cam.position.x - o.x, dz = cam.position.z - o.z, l = Math.hypot(dx, dz), m = o.r + .3; if (l < m && l > .01 && cam.position.y < o.top + .2) { cam.position.x = o.x + dx / l * m; cam.position.z = o.z + dz / l * m; } }
  const f = 3.2 * (1 - cs.w), drop = (roadY(r.s + 3.2) - roadY(r.s)) * (1 - cs.w); cam.up.set(Math.sin(roll) * cz, Math.cos(roll), -Math.sin(roll) * sx); const lk = (r.lean.x * 1.0 - (cam.aspect < 1 ? .1 : .42)) * (1 - cs.w); cam.lookAt(r.x + sx * f + cz * lk, y + drop + lerp(M.l + .12 - .1 * tk, .35, cs.w) + kick + jy * .5, r.z + cz * f - sx * lk); cam.fov = fov; cam.updateProjectionMatrix();
}
{ const el = $('c'); let px, py; el.addEventListener('pointerdown', e => { if (state === 'title' || state === 'look' || state === 'pick' || state === 'boards' || state === 'modes') { orbit.drag = e.pointerId; px = e.clientX; py = e.clientY; } }); addEventListener('pointermove', e => { if (orbit.drag === e.pointerId && (state === 'pick' || state === 'boards' || state === 'modes')) { STAGE.turn += (e.clientX - px) * .010; px = e.clientX; } else if (orbit.drag === e.pointerId) { orbit.a -= (e.clientX - px) * .008; orbit.e = clamp(orbit.e + (e.clientY - py) * .006, -.12, 1.25); px = e.clientX; py = e.clientY; } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => orbit.drag = null); el.addEventListener('wheel', e => { if (state === 'look') { e.preventDefault(); orbit.r = clamp(orbit.r * Math.exp(e.deltaY * .001), 1.0, 5.5); } }, { passive: false }); }

// ---- events, particles and scoring
const add = (n, kind = 'pick') => { const v = book.gain(kind, n); score = book.total; if (mode.id === 'race') { if (kind !== 'pick') ride.energy = Math.min(1, ride.energy + n / 1400); } else if (mode.id === 'cruise' && score > best) best = score; return v; };      // in a race, style fills the nitro tank instead
let popT = 0; function toast(a, b, big) { $('trick').textContent = a; $('pts').textContent = b; const t = $('toast'); t.className = ''; void t.offsetWidth; t.className = big ? 'show big' : 'show'; popT = big ? 2.2 : 1.3; }
function burst(n, f) { for (let i = 0; i < n; i++) f(i, Math.random() * 6.283, Math.random()); }
function handle(e) {
  const r = ride;
  talk.event(talk.me, e.type, e);
  if (e.type === 'jump') { rig.launch(e.p); snd.play('jump'); burst(7, (i, a, k) => puffs.add(r.x, r.y, r.z, Math.cos(a) * 1.6, .7 + k, Math.sin(a) * 1.6, .05 + .04 * k, .45, r.kind === 'dirt' ? SANDC : FOAM, 2)); }
  if (e.type === 'land') { rig.impact(e.hit * .62); snd.play('land', e.hit); cs.kick.v -= e.hit * .20; if (e.hit > 2) burst(Math.round(6 + e.hit * 1.6), (i, a, k) => puffs.add(r.x + Math.cos(a) * .2, r.y + .03, r.z + Math.sin(a) * .2, Math.cos(a) * (1.4 + e.hit * .22) + r.vx * .3, .5 + k * 1.2, Math.sin(a) * (1.4 + e.hit * .22) + r.vz * .3, .05 + .07 * k, .5 + .2 * k, e.kind === 'dirt' ? SANDC : FOAM, 2.2)); }
  if (e.type === 'trick') { const v = add(e.pts, 'trick'); book.n.trick++; toast(e.names.join(' + '), mode.id === 'race' ? 'Nitro up' : `${v}${e.clean ? ' clean' : ''}`, true); snd.play('trick'); if (e.pts > 300) burst(46, (i, a, k) => puffs.add(r.x, r.y + 1, r.z, Math.cos(a) * (1.5 + 2.5 * k) + r.vx * .85, 3 + 2.6 * Math.random(), Math.sin(a) * (1.5 + 2.5 * k) + r.vz * .85, .055, 1.5, CONF[i % 6], 5, 1)); }
  if (e.type === 'carve') { const v = add(20 * e.n, 'carve'); book.n.chain = Math.max(book.n.chain, e.n); snd.play('carve', e.n); if (e.n > 2) toast(`Carve x${e.n}`, mode.id === 'race' ? 'Nitro up' : `${v}`); }
  if (e.type === 'bail') { snd.play('bonk'); snd.play('land', 9); cs.kick.v -= 1.6; if (mode.id === 'one' && state === 'ride') { G.fell = true; G.end = 2.3; } toast('Wiped out', e.why === 'edge' ? 'Too fast for the bend: ' + slideTip() : e.why === 'slam' ? 'Finish the trick before you land' : 'Watch the roadside', true); }
  if (e.type === 'nitro') { snd.play('nitro'); if (!calm) cs.kick.v -= .5; burst(16, (i, a, k) => puffs.add(r.x, r.y + .12, r.z, Math.cos(a) * 2.2 - r.vx * .1, .5 + k, Math.sin(a) * 2.2 - r.vz * .1, .10 + .10 * k, .5, FOAM, .4)); }
  if (e.type === 'pop') snd.play('pop', 4);
  if (['flick', 'grab', 'bonk', 'rope'].includes(e.type)) snd.play(e.type);
}
let spray = 0, slideS = 0; function trail(dt) {                 // dust off the shoulder, smoke and sparks of grit from the tyre in a slide
  const r = ride, sl = Math.abs(r.slide.x); if (r.float >= 0) return; if (sl > .5 && !r.air) { slideS += r.v * dt; if (slideS > 4) { const n = Math.floor(slideS); slideS -= n; add(n * 3, 'slide'); book.n.slide += n; slideT += n; $('slide').textContent = `Slide ${slideT} m`; $('slide').className = 'on'; } } else if (slideT) { if (slideT > 25) snd.play('carve', 4); slideT = 0; $('slide').className = ''; }
  if (r.air || r.v < 2 || state === 'look') return; const dirt = r.kind === 'dirt', cv = Math.abs(r.lean.x) * r.v; spray += dt * (dirt ? r.v * 3.2 : sl > .3 ? 14 + r.v * 1.5 : cv > 8 ? cv * .8 : 0) + (r.brake > .5 && r.v > 3 ? dt * 14 : 0);
  while (spray > 1) { spray--; const k = Math.random(), hx = Math.sin(r.yaw), hz = Math.cos(r.yaw), s = -Math.sign(r.slide.x || r.lean.x || 1), big = dirt || sl > .3; puffs.add(r.x - hx * .15 + (Math.random() - .5) * .2, r.y + .05, r.z - hz * .15 + (Math.random() - .5) * .2, r.vx * .42 + hz * s * (.6 + 1.4 * k), .35 + 1.0 * k, r.vz * .42 - hx * s * (.6 + 1.4 * k), big ? .07 + .12 * k : .03 + .03 * k, big ? .55 + .6 * k : .35, dirt ? SANDC : FOAM, big ? .2 : 1.4); }
}
let slideT = 0;

// ---- modes: choosing one, the others on the road, the race, and the end of a ride
const fresh = () => ({ on: true, count: 0, t: 0, fell: false, end: 0, place: 0, said: 0 }), ord = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th'), num = n => Math.round(n).toLocaleString('en-US');
let mode = chosenMode(), G = fresh(), book = new Book(false), mates = [], ask = null; const auto = new Driver(ride), party = {}, extras = {};
/** The best result of the current mode, and what to call it. */
function record() { if (mode.id === 'race') { const b = bestOf('race.' + place.id); return [b ? clock(b) : 'none yet', 'best race']; } return [num(mode.id === 'one' ? bestOf('one') : best), 'best score']; }
function modes() { if (!place) return maps(); disband(); ride.reset(STAGE.s); placeStage(); wire(false); const sb = chosenBoard(); if (decks[sb.id]) useBoard(sb); rig.root.visible = board.visible = true; cur = who; STAGE.t = STAGE.turn = 0; show('modes'); ask = null; view3(mode); document.activeElement?.blur(); }
function view3(m) {
  if (ask === m) return; ask = m; $('gName').textContent = m.name; $('gLine').textContent = m.line; for (const b of $('gCards').children) b.setAttribute('aria-pressed', b.dataset.id === m.id);
  $('gName').parentElement.animate?.([{ transform: 'translateX(-34px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: calm ? 0 : 260, easing: 'cubic-bezier(.2,.9,.3,1)' }); if (m.counts) cast4(m, m.id === 'race'); options();
}
const stepMode = d => view3(MODES[(MODES.indexOf(ask) + d + MODES.length) % MODES.length]);
/** A line-up for a mode. A cruise keeps its crew; a race gets a new one each time. */
function cast4(m, again) { const p = party[m.id]; if (!p || again || p.me !== who) party[m.id] = Object.assign(lineUp(who, p || []), { me: who }); return party[m.id]; }
function options() {
  const m = ask, n = countOf(m), on = !!m.counts; $('gOpt').classList.toggle('off', !on); $('gWord').textContent = on ? m.word : 'Best score'; $('gHint').textContent = on ? n ? m.hint : 'Just you and the road' : 'Tricks, carves and slides add to it';
  $('gCount').replaceChildren(...(on ? m.counts.map(k => { const b = document.createElement('button'); b.className = 'key'; b.textContent = k || 'Solo'; b.setAttribute('aria-pressed', k === n); b.onclick = () => { setCount(m, k); options(); }; return b; }) : [Object.assign(document.createElement('b'), { textContent: bestOf('one') ? num(bestOf('one')) : 'none yet' })]));
  $('gCrew').replaceChildren(...(on ? party[m.id].slice(0, n) : []).map((c, i) => { const b = document.createElement(m.id === 'cruise' ? 'button' : 'div'); b.className = 'face'; const p = document.createElement('img'); p.src = `assets/portraits/${c.id}.jpg`; p.alt = c.name; b.append(p); if (m.id === 'cruise') { b.setAttribute('aria-label', `Swap ${c.name}`); b.onclick = () => { swap(party[m.id], i, who); options(); }; } return b; }));
}
function go3() { mode = ask; chooseMode(mode); crew(mode).forEach(c => light(c).catch(() => {})); maps(); }
const crew = m => m.counts && countOf(m) ? cast4(m).slice(0, countOf(m)) : [];
/** The light model of a character, for a rival or companion; fetched once. */
function light(c) {
  const o = extras[c.id] ??= {}; return o.p ??= getModel(`assets/characters/lite/${c.id}.json`, n => o.n = n).then(async g => { Object.assign(o, dressUp(g, { ...c, blink: null })); if (!window.__test) await renderer.compileAsync?.(o.rig.root, cam, scene); return o; }).catch(e => { delete extras[c.id]; throw e; });
}
/** A second copy of a built board, sharing its shapes and paint. */
async function copyBoard(b) { const d = await bring(b), root = d.root.clone(true), way = []; for (let o = d.wheel; o !== d.root; o = o.parent) way.unshift(o.parent.children.indexOf(o)); return { root, wheel: way.reduce((o, i) => o.children[i], root), half: d.half }; }
const shadow = () => { const m = blob.clone(); m.material = blob.material.clone(); return m; };
const theirs = { thud(p, hit, dirt, r) { dust(p, hit, dirt, r); const d = Math.hypot(p.x - ride.x, p.z - ride.z); if (d < 25) snd.play('land', Math.min(hit * .9, 9) * (1 - d / 25) - 4); }, scrape: skid };
function disband() { talk.hush(); for (const m of mates) m.dispose(); mates = []; $('tags').replaceChildren(); post.others = []; }
/** Get everyone to the start, then ride. */
async function setOff() {
  disband(); const list = crew(mode), bar = k => $('mBar').style.width = k * 100 + '%'; if (touch) dismiss(1);
  for (const id in extras) if (extras[id].rig && !list.some(c => c.id === id) && Object.keys(extras).length > (touch ? 4 : 9)) { extras[id].rig.root.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); m.skeleton?.dispose(); } }); delete extras[id]; }
  if (list.length) {
    if (list.some(c => !extras[c.id]?.rig)) { bar(0); $('mWait').textContent = mode.id === 'race' ? 'Your rivals are on the way' : 'Your crew is on the way'; show('build'); }
    const beat = setInterval(() => bar(list.reduce((a, c) => a + Math.min(1, (extras[c.id]?.n || 0) / 2.05e6), 0) / list.length), 120), gears = boardsFor(gear, list.length);
    const got = (await Promise.allSettled(list.map(async (c, i) => { const [m, deck] = await Promise.all([light(c), copyBoard(gears[i])]); return { c, b: gears[i], rig: m.rig, doll: m.doll, deck, tune: tuneFor(c, gears[i]) }; }))).filter(r => r.status === 'fulfilled' || console.error(r.reason)).map(r => r.value); clearInterval(beat);
    if (!got.length) { $('mNote').textContent = 'The other riders did not load. Check the connection and try again.'; show('maps'); want = null; view(place); return; }
    const nerve = got.map((_, i) => (i + .5) / got.length).sort(() => Math.random() - .5), slots = [[6, 1.7], [-3.5, -1.6], [10, -1.3], [-7, 1.5]];
    mates = got.map((g, i) => Object.assign(new Mate(scene, theirs, shadow, g, mode.id === 'race' ? 'rival' : 'buddy'), { nerve: nerve[i], slot: slots[i][0], spot: slots[i][0], side: slots[i][1] })); mates.forEach(m => { const t = m.tag = document.createElement('div'); t.className = 'tag plate'; t.append(m.name, document.createElement('i')); $('tags').append(t); });
  }
  start();
}
/** Everyone to their place on the road. In a race the player starts at the back of the grid. */
function lineRiders() {
  G = fresh(); book = new Book(mode.id === 'one'); acc = 0; $('ride').dataset.m = mode.id; const race = mode.id === 'race'; if (race) { ride.reset(START - 3 - 2.6 * Math.ceil(mates.length / 2), 0); G.on = false; G.count = 3.6; } else ride.reset(12);
  talk.begin({ c: who, ride }, mates, !race); mates.forEach(m => m.heard = (o, e) => talk.event(o.voice, e.type, e));
  mates.forEach((m, i) => race ? m.place(START - 2.4 - 2.6 * (i >> 1), i % 2 ? -1.35 : 1.35) : m.place(12 + m.slot, m.side)); auto.lane = auto.home = 1.2;
}
function countIn(dt) { G.count -= dt; ride.pose(dt, {}); input(); const n = Math.ceil(G.count); if (n !== G.said && n < 4) { G.said = n; toast(n > 0 ? `${n}` : 'Go', n > 0 ? '' : `${LAPS} laps`, n <= 0); snd.play(n > 0 ? 'beep' : 'go'); } if (G.count <= 0) { G.on = true; } }
const lead = () => (lap - 1) * LEN + lapS;
function moveCrew(dt) {
  const all = [ride, ...mates.map(m => m.ride)], w = { player: ride, lead: lead(), obstacles: world.obstacles, cam, still: !G.on }; for (const m of mates) { m.update(dt, { ...w, others: all.filter(r => r !== m.ride) }); if (mode.id === 'race' && !m.done && m.laps >= LAPS) m.done = G.t; }
  const used = new Set([gear]); for (const m of mates) if (!used.has(m.b)) { used.add(m.b); decks[m.b.id].step?.(dt, { v: m.ride.v, boost: m.ride.boost }); } post.others = mates.filter(m => m.seen).map(m => m.ride);
}
function keepScore(dt) {
  G.t += dt; const up = G.rest > 5 ? 0 : book.ride(dt, ride.float < 0 ? ride.v * dt : 0);      // rolling along with no hands on the controls earns nothing
  if (up && !G.fell) { toast(`Points x${up}`, `${clock(book.t)} without a fall`, true); snd.play('cell'); } score = book.total; if (G.fell && (G.end -= dt) < 0) results();
}
const rank = () => 1 + mates.filter(m => m.done || m.far > lead()).length;
/** The plate at the top left: the score, or the place in a race. */
function plate() { const u = $('scoreU'), race = mode.id === 'race' && mates.length; $('score').textContent = race ? ord(rank()) : num(score); const t = race ? `of ${mates.length + 1}` : book.mult > 1 ? `points x${book.mult}` : 'points'; if (u.textContent !== t) u.textContent = t; }
const tp = Vec(); function tags() {
  plates ||= $('h2').getBoundingClientRect().bottom;       // a name never slides under the plates at the top
  const w = innerWidth, h = innerHeight, put = []; for (const m of [...mates].sort((a, b) => a.dist - b.dist)) { const r = m.ride, down = r.float >= 0; tp.set(r.x, r.y + (down ? 1.3 : 2.12), r.z).project(cam); const on = m.front > 1.5 && m.dist < 150 && Math.abs(tp.x) < 1.05; m.tag.style.opacity = on ? clamp((150 - m.dist) / 40, 0, 1) : 0; if (!on) continue;
    const x = (tp.x * .5 + .5) * w, k = clamp(1.15 - m.dist / 110, .62, 1); let y = (.5 - tp.y * .5) * h; for (const q of put.sort((a, b) => b.y - a.y)) if (Math.abs(q.x - x) < 62 * UI * (q.k + k) && Math.abs(q.y - y) < 32 * UI * q.k) y = q.y - 32 * UI * q.k; put.push({ x, y, k }); if (y < plates + 30 * UI * k) m.tag.style.opacity = 0;      // the nearest keeps its place, the others stack above it
    m.up = lerp(m.up ?? y, y, .25); if (Math.abs(m.up - y) > 60) m.up = y; m.tag.style.transform = `translate(${x.toFixed(1)}px,${m.up.toFixed(1)}px) translate(-50%,-100%) scale(${k.toFixed(2)})`; const t = m.dist > 14 ? `${Math.round(m.dist / 5) * 5} m` : ''; if (m.said !== t) m.tag.lastChild.textContent = m.said = t; }
}
function finish() { G.t += 0; G.place = rank(); G.time = G.t; snd.play('trick'); results(); talk.noMore(); const first = G.place === 1 ? talk.me : mates.find(m => m.done && m.done === Math.min(...mates.map(q => q.done || 1e9)))?.voice; talk.later(.8, first, 'win'); if (first !== talk.me) talk.later(.9, talk.me, 'passed'); }
/** The end of a ride: a fall in One Life, the line in a race. */
function results() {
  letGo(); const race = mode.id === 'race', rows = [], row = (a, b, c, o = {}) => rows.push({ a, b, c, ...o });
  if (race) {
    const goal = LAPS * LEN, all = [{ c: who, t: G.time, me: true }, ...mates.map(m => ({ c: m.c, t: m.done || G.time + Math.max(.4, (goal - m.far) / Math.max(6, m.far / G.time)) }))].sort((a, b) => a.t - b.t); const top = keepBest('race.' + place.id, G.time, true);
    $('oHead').textContent = G.place === 1 ? 'You win' : `${ord(G.place)} place`; $('oBig').textContent = clock(G.time); $('oUnit').textContent = 'race time'; $('oBest').textContent = top ? 'New best' : `Best ${clock(bestOf('race.' + place.id))}`; $('oBest').classList.toggle('new', top); all.forEach((q, i) => row(ord(i + 1), q.c.name, i ? `+${(q.t - all[0].t).toFixed(1)} s` : clock(q.t), { pic: q.c.id, me: q.me }));
  } else {
    const b = book.by, top = keepBest('one', book.total); $('oHead').textContent = 'Game over'; $('oBig').textContent = num(book.total); $('oUnit').textContent = 'points'; $('oBest').textContent = top ? 'New best' : `Best ${num(bestOf('one'))}`; $('oBest').classList.toggle('new', top);
    row('Ride', `${(book.m / 1000).toFixed(2)} km in ${clock(book.t)}`, num(b.ride)); row('Tricks', book.n.trick ? `${book.n.trick} landed` : 'none landed', num(b.trick)); row('Carving', book.n.chain > 1 ? `best chain x${book.n.chain}` : 'no chain yet', num(b.carve)); row('Slides', `${book.n.slide} m`, num(b.slide)); row('Pick-ups', `${volts.got + nitro.got} collected`, num(b.pick));
  }
  $('oRows').replaceChildren(...rows.map(r => { const l = document.createElement('li'); if (r.me) l.className = 'me'; if (r.pic) { const i = document.createElement('img'); i.src = `assets/portraits/${r.pic}.jpg`; i.alt = ''; l.append(i); } for (const k of ['a', 'b', 'c']) { const e = document.createElement(k === 'b' ? 'span' : 'b'); e.textContent = r[k]; l.append(e); } return l; }));
  save(); show('over'); if (!tch.on) $('again').focus({ preventScroll: true }); if (race) { cast4(mode, true); crew(mode).forEach(c => light(c).catch(() => {})); }
}
function again() { want = place; setOff(); }

// ---- frame
/** The title screen rides itself: hold the right lane at an easy pace. */
function cruise(r) { const p = at(r.s + 7, 1.5), e = Math.atan2(p.x - r.x, p.z - r.z) - r.yaw; if (r.v > 6.5) r.v = 6.5; return { steer: clamp(Math.atan2(Math.sin(e), Math.cos(e)) * 2.4, -1, 1) }; }
let last = 0, acc = 0, hud = 0, ft = 16, slow = 0; const STEP = 1 / 120, SEG = 14; let script = null;
function sim(dt) {
  const studio = state === 'look', idle = state === 'title';
  const over = state === 'over', live = state === 'ride' && G.on; if (state === 'ride' && !G.on) countIn(dt);
  if (live || studio || idle || over && !G.fell) {
    const inp = over ? auto.drive(dt, { others: mates.map(m => m.ride), want: 12 }) : script ? script(ride) : idle ? cruise(ride) : input(); acc += dt; let first = true; ride.guide = live && !script; if (live) G.rest = inp.steer || inp.go || inp.brake || inp.jump || inp.nitro ? 0 : (G.rest || 0) + dt;
    while (acc >= STEP) { acc -= STEP; if (!first) { inp.shuv = inp.varial = false; } first = false; ride.step(inp, STEP, studio); }
    for (const e of ride.events.splice(0)) handle(e);
    if (live) {
      lapT += dt; keepScore(dt); if (ride.v > topV) topV = ride.v; lapS += sdist(ride.s, lastS); lastS = ride.s;
      if (lapS >= LEN) {                                  // over the start line again: the road just carries on into the next lap
        lapS -= LEN; const t = lapT, record = !lapBest || t < lapBest; if (record) lapBest = t; add(500, 'ride'); toast(record && lap > 1 ? 'Best lap' : mode.id === 'race' && lap === LAPS - 1 ? 'Last lap' : `Lap ${lap}`, `${clock(t)}, top speed ${Math.round(topV * 2.237)} mph`, true); snd.play('trick'); lap++; lapT = topV = 0; volts.list.forEach(b => { if (!b.on) { b.on = true; b.t = 0; } }); nitro.restock(); save(); if (mode.id === 'race' && lap > LAPS) finish();
      }
      volts.update(dt, ride, b => { add(25); snd.play('pop', volts.got);  burst(9, (i, a, k) => puffs.add(b.x, b.y, b.z, Math.cos(a) * 1.7 + ride.vx * .5, 1.5 * Math.random(), Math.sin(a) * 1.7 + ride.vz * .5, .028, .4, i % 2 ? FOAM : CONF[i % 6], 2)); }); trail(dt);
      nitro.update(dt, ride, b => { add(25); snd.play('cell'); if (nitro.got === 1) toast('Nitro', tch.on ? 'hold the blue button to boost' : 'hold Shift to boost', true); burst(18, (i, a, k) => puffs.add(b.x, b.y, b.z, Math.cos(a) * 2.4 + ride.vx * .7, .6 + 2.2 * Math.random(), Math.sin(a) * 2.4 + ride.vz * .7, .034, .55, i % 3 ? BLUE : FOAM, 3, 1)); });
    } else volts.update(dt, { x: 1e5, z: 0, y: 0, float: 0 }, () => {});
  }
  if (mates.length && (state === 'ride' || over)) moveCrew(dt);
  if (state === 'ride' || over) talk.update(dt, cam, m => mode.id === 'race' ? m.far - lead() : m.gap || 0);
  const posing = state === 'pick' || state === 'boards' || state === 'modes'; volts.mesh.visible = volts.ink.visible = !posing;                          // nothing floats in front of a posing rider
  nitro.show(!posing); nitro.burn(state === 'ride' ? ride : null, dt, cam.aspect);
  post.before(cam, dt); puffs.update(dt); pose(dt); deck.step?.(dt, state === 'ride' ? { v: ride.v, boost: ride.boost || 0 } : { v: state === 'boards' ? 2 : posing ? 0 : ride.v, boost: 0 }); trailR.update(dt, gear.trail, board, deck.half, state === 'ride' && ride.float < 0 ? clamp((ride.v - 5) / 9, 0, 1) : 0); camera(dt); if (mates.length && state === 'ride') tags(); { const x = ride.x, z = ride.z, s = ride.s, g = (a, b) => ground(a, b, s).h; post.focus.set(x, g(x, z), z); post.up = Math.max(0, ride.y - post.focus.y); post.gx = (g(x + .6, z) - g(x - .6, z)) / 1.2; post.gz = (g(x, z + .6) - g(x, z - .6)) / 1.2; } world.light(ride.s, ride.d, LEN); world.update(dt, cam); snd.update(ride);
  world.near.target.position.set(ride.x, ride.y + .8, ride.z); world.near.position.copy(world.near.target.position).addScaledVector(SUN, 25);
  if ((popT -= dt) < 0 && popT > -1) { $('toast').className = ''; popT = -2; }
  if ((hud -= dt) < 0) { hud = .1; plate(); $('speed').textContent = Math.round(ride.v * 2.237); $('gauge').style.setProperty('--n', Math.round(clamp(ride.v / 31, 0, 1) * SEG)); $('lapN').textContent = mode.id === 'race' ? `${Math.min(lap, LAPS)}/${LAPS}` : lap; $('lap').textContent = clock(lapT); $('volt').textContent = volts.got; $('ride').style.setProperty('--e', ride.energy.toFixed(3)); $('ride').classList.toggle('dry', ride.energy <= .03 && !ride.firing); $('ride').classList.toggle('burn', ride.firing); if (state === 'ride') bendCall(); }
  if (state === 'ride') mini.update(ride, dt, nitro.list, mates.map(m => m.ride));
  if (tch.on && state === 'ride') $('tricks').classList.toggle('on', ride.float < 0 && (tch.jump || ride.air));
}
let topV = 0, lap = 1, lapS = 0, lastS = 0; const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function frame(t) {
  requestAnimationFrame(frame); if (state === 'load' || state === 'build' || window.__test) return; const raw = t - last; last = t; const dt = Math.min(.05, raw / 1000); if (state === 'pause' || dt <= 0) return;
  if (state === 'maps') return; ft = lerp(ft, Math.min(raw, 100), .05); if (ft > 21 && (slow += dt) > 1.6 && scale > .8) { scale = Math.max(.8, scale * .82); renderer.setPixelRatio(scale); resize(); slow = 0; } else if (ft < 18) slow = 0;
  sim(dt); post.render();
}

// ---- screens
function show(s) { state = s; document.body.dataset.s = s; }
function start() { rig.t = 0; snd.start(); lineRiders(); score = 0; lapT = 0; topV = 0; lap = 1; lastS = ride.s; lapS = sdist(ride.s, START); warned = null; volts.got = 0; nitro.got = 0; nitro.restock(); ride.energy = 0; camInit(); letGo(); show('ride'); document.activeElement?.blur(); if (tch.on && G.on) toast('Drag to ride', 'sideways steers, up is speed, down brakes', true); }
function pause() { letGo(); show('pause'); $('resume').focus(); { const [v, t] = record(); $('bestS').textContent = v; $('bestSL').textContent = t; } $('bestL').textContent = lapBest ? clock(lapBest) : 'none yet'; save(); snd.ctx?.suspend(); }
function resume() { snd.ctx?.resume(); show('ride'); document.activeElement?.blur(); }
function toTitle() { disband(); G = fresh(); useBoard(gear); rig.root.visible = board.visible = true; cur = who; rig.t = 0; snd.ctx?.resume(); ride.reset(place.title); save(); wire(false); show('title'); orbit.a = -.75; orbit.e = .10; }
function look() { G = fresh(); snd.start(); ride.reset(place.title); show('look'); orbit.r = 3.4; focusI = 0; $('focus').textContent = FOCUS[0][0]; }
function toggleMute() { const m = snd.on; snd.mute(m); document.body.classList.toggle('quiet', m); for (const b of document.querySelectorAll('.mute')) { b.setAttribute('aria-pressed', m); b.querySelector('span').textContent = m ? 'Sound off' : 'Sound on'; } }
let focusI = 0; const FOCUS = [['Close up: board', 0, 0], ['Close up: face', .24, 1.35], ['Whole rider', 1.50, 1.35]];
$('focus').onclick = () => { focusI = (focusI + 1) % 3; $('focus').textContent = FOCUS[focusI][0]; orbit.r = focusI ? FOCUS[focusI][2] * (cam.aspect < 1 ? 1.35 : 1) : 3.4; };
let wired = false; function wire(v) { wired = v; actor?.traverse(o => { if (o.isMesh) o.material.wireframe = v; }); $('wire').setAttribute('aria-pressed', v); }
for (const c of CHARACTERS) { const b = document.createElement('button'); b.className = 'card'; b.dataset.id = c.id; b.innerHTML = '<img alt="" width="88" height="88"><span></span>'; b.firstChild.src = `assets/portraits/${c.id}.jpg`; b.lastChild.textContent = c.name; b.onclick = () => { select(c); b.blur(); }; $('cards').append(b); }
for (const m of MAPS) { const b = document.createElement('button'), i = document.createElement('img'); b.className = 'card'; b.dataset.id = i.dataset.id = m.id; i.alt = ''; i.src = `assets/maps/${m.id}.jpg`; b.innerHTML = '<img alt="" width="180" height="112"><span></span>'; b.firstChild.src = `assets/maps/${m.id}-s.jpg`; b.lastChild.textContent = m.name; b.onclick = () => { view(m); b.blur(); }; $('mCards').append(b); $('mPics').append(i); }
for (const m of MODES) { const b = document.createElement('button'); b.className = 'card'; b.dataset.id = m.id; b.innerHTML = '<img alt="" width="220" height="140"><span></span>'; b.firstChild.src = `assets/modes/${m.id}.jpg`; b.lastChild.textContent = m.name; b.onclick = () => { view3(m); b.blur(); }; $('gCards').append(b); }
for (const b of BOARDS) { const k = document.createElement('button'); k.className = 'card'; k.dataset.id = b.id; k.dataset.tier = b.tier; k.innerHTML = '<img alt="" width="180" height="120"><span></span>'; k.firstChild.src = `assets/boards/${b.id}.jpg`; k.lastChild.textContent = b.name; k.setAttribute('aria-label', `${b.name}, ${TIERS[b.tier]}`); k.onclick = () => { view2(b); k.blur(); }; $('bCards').append(k); }
$('swapBoard').onclick = boards; $('ride3').onclick = go2; $('bBack').onclick = pick; $('bPrev').onclick = () => stepBoard(-1); $('bNext').onclick = () => stepBoard(1); $('swapMap').onclick = maps; $('ride2').onclick = ride1; $('mBack').onclick = modes; $('swapMode').onclick = $('oMode').onclick = modes; $('oRider').onclick = pick; $('oQuit').onclick = toTitle; $('again').onclick = again; $('ride4').onclick = go3; $('gBack').onclick = boards; $('gPrev').onclick = () => stepMode(-1); $('gNext').onclick = () => stepMode(1); $('mPrev').onclick = () => stepMap(-1); $('mNext').onclick = () => stepMap(1); $('go').onclick = $('swap').onclick = pick; $('ride1').onclick = go; $('pBack').onclick = toTitle; $('pPrev').onclick = () => step(-1); $('pNext').onclick = () => step(1); $('look').onclick = look; $('resume').onclick = resume; $('quit').onclick = $('back').onclick = toTitle; $('pauseB').onclick = pause; for (const b of document.querySelectorAll('.mute')) b.onclick = toggleMute; for (const b of document.querySelectorAll('.mood')) b.onclick = () => toggleMood(); $('wire').onclick = () => wire(!wired);
// viewer: hold-to-pose buttons and one-tap trick demos
for (const [id, k] of [['pL', 'left'], ['pR', 'right'], ['pB', 'brake'], ['pC', 'jump']]) { const b = $(id); b.addEventListener('pointerdown', () => keys[k] = true); for (const n of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(n, () => keys[k] = false); b.addEventListener('keydown', e => { if (e.key === 'Enter') keys[k] = true; }); b.addEventListener('keyup', () => keys[k] = false); }
function demo(f) { let t = 0; script = () => { t += 1 / 60; const o = f(t) || {}; if (t > 1.9 && !ride.air) script = null; return { steer: 0, jump: t < .42, ...o }; }; }
const DEMO = { dSpin: t => ({ steer: t < .5 ? 0 : t < .92 ? 1 : 0 }), dIndy: t => ({ grab: t > .55 && t < 1.05 && 'indy' }), dNose: t => ({ grab: t > .55 && t < 1.05 && 'nose' }), dMeth: t => ({ grab: t > .55 && t < 1.05 && 'method' }), dShuv: t => ({ shuv: t > .52 && t < .56 }), dVar: t => ({ varial: t > .52 && t < .56 }) };
for (const id in DEMO) $(id).onclick = () => { if (!script) demo(DEMO[id]); };

if (!window.__test) try { snd.start(); } catch (e) { console.warn(e); }                    // plays at once where the browser allows it; elsewhere it is loaded and waiting for the first press      // browsers allow sound only after a press; iOS counts the release, and can cut the sound off later
const comeOn = () => fetchAll().catch(e => {                // still nothing after every try: say so, and start again at a tap
  console.error(e); $('loadmsg').textContent = 'The connection dropped. Tap to try again.'; return new Promise(r => { for (const n of ['pointerup', 'keydown']) addEventListener(n, r, { once: true }); }).then(() => { $('loadmsg').textContent = 'Loading'; return comeOn(); }); });
$('c').addEventListener('webglcontextlost', e => {          // a phone or tablet short of memory takes the picture away; a fresh start brings it back
  e.preventDefault(); if ($('lost')) return; const b = document.createElement('button'); b.id = 'lost'; b.textContent = 'The picture was lost. Tap to restart.'; b.style.cssText = 'position:fixed;inset:0;z-index:99;width:100%;border:0;background:#11151D;color:#D6FF36;font:italic 900 28px "Barlow Condensed",sans-serif;padding:24px'; b.onclick = () => location.reload(); document.body.append(b); });
comeOn().then(async g => { window.ffOpen?.settle(); build(g); try { await document.fonts?.load('italic 900 40px "Barlow Condensed"'); await bring(gear); } catch (e) { console.error(e); gear = BOARDS[0]; } useBoard(gear); $('bar').style.width = '0'; $('loadmsg').textContent = `Building ${place.name}`; await raise(place, k => $('bar').style.width = k * 100 + '%'); ride.reset(place.title); for (let i = 0; i < 90; i++) { ride.step({ steer: 0 }, STEP); pose(1 / 60); } ride.events.length = 0; camInit(); const reveal = () => { show('title'); camera(0); world.update(0, cam, true); requestAnimationFrame(frame); }; if (window.__test) reveal(); else { state = 'title'; sim(1 / 60); post.render(); await opening(reveal); } window.__ready = true; if (!window.__test) backstage(); })
  .catch(e => { console.error(e); $('loadmsg').textContent = `The 3D files did not load. Reload the page to try again. (${String(e.message || e).slice(0, 120)})`; });
window.__bb = { MODES, modes, view3, go3, setOff, again, disband, finish, lineUp, get mates() { return mates; }, get G() { return G; }, get book() { return book; }, get mode() { return mode; }, get party() { return party; }, me, pose, backstage, BOARDS, bring, useBoard, boards, view2, go2, get deck() { return deck; }, get gear() { return gear; }, MAPS, raise, get place() { return place; }, STAGE, maps, view, ride1, pick, select, go, summon, cast, byId, L, snd, talk, toggleMood, moodNow() {}, crash: w => ride.bail(w), get doll() { return doll; }, ride, post, get rig() { return rig; }, get world() { return world; }, cam, scene, renderer, sim, keys, press, orbit, show, start, look, toTitle, wire, DEMO, demo, at, LEN, setScript: f => script = f, get script() { return script; }, cs, camInit, tch, volts: () => volts, nitro: () => nitro, set camMode(v) { camMode = v; } };
