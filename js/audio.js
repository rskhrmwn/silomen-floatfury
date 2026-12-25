// Balance, loudest first: voices, music, then the ride itself (tire on road, motor, wind). While someone talks, music and ride both step back.
// Motor, wind, sea and trick sounds are synthesised, the tire is a recording. The music is a 90 second cut that loops by overlapping itself.
const SONG = 'assets/audio/theme.mp3', SONG_LEN = 90, FADE = 1, SONG_VOL = .40;      // cut from 0:05 to 1:35 of the track; each pass fades in over the last second of the one before
const RISE = Float32Array.from({ length: 33 }, (_, i) => Math.sin(i / 32 * Math.PI / 2)), FALL = RISE.slice().reverse();      // equal power, so the overlap does not dip
export class Music {
  constructor(ctx, to) { this.ctx = ctx; this.bus = ctx.createGain(); this.bus.gain.value = SONG_VOL; this.bus.connect(to); fetch(SONG).then(r => { if (!r.ok) throw Error(`${SONG}: ${r.status}`); return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b)).then(b => { this.buf = b; this.at = ctx.currentTime + .05; this.pass(); this.pass(); }).catch(e => console.error('music', e)); }
  pass() {                                   // always one pass ahead: when one ends, the one after next is queued on the audio clock
    const { ctx, buf } = this, t = Math.max(this.at, ctx.currentTime), len = Math.min(SONG_LEN, buf.duration), s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.connect(g).connect(this.bus);
    g.gain.setValueCurveAtTime(RISE, t, FADE); g.gain.setValueCurveAtTime(FALL, t + len - FADE, FADE); s.start(t, 0, len); s.onended = () => { g.disconnect(); this.pass(); }; this.at = t + len - FADE;
  }
}
/** Where all voices go: lifted above music and wind, with the peaks held down. */
export function voiceBus(c, to) { const g = c.createGain(), k = c.createDynamicsCompressor(); g.gain.value = 1.35; k.threshold.value = -14; k.knee.value = 6; k.ratio.value = 8; k.attack.value = .003; k.release.value = .12; g.connect(k).connect(to); return g; }
// Tires on a dirt road: a real recording, "gravel road" by seth-m, freesound.org/s/341069, CC0 (public domain). The file is a 6 second round with half a second of itself on either side, so it loops without a seam.
const ROLL = 'assets/sfx/roll.mp3', ROUND = 6;
// how each map's road sounds: much = loudness, tone = brightness in Hz
const SURFACE = { coast: { much: 1, tone: 3600 }, beach: { much: .95, tone: 4200 }, downtown: { much: .8, tone: 3000 }, city: { much: .75, tone: 3200 } };
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A(); this.master = c.createGain(); this.master.gain.value = this.on ? 1 : 0; this.master.connect(c.destination); this.out = c.createGain(); this.out.gain.value = .8; const cp = c.createDynamicsCompressor(); this.out.connect(cp).connect(this.master);
    this.dip = c.createBiquadFilter(); this.dip.type = 'peaking'; this.dip.frequency.value = 1900; this.dip.Q.value = .5; this.dip.gain.value = 0; this.bed = c.createGain(); this.bed.connect(this.dip).connect(this.out);      // everything that sounds all the time while riding; the dip clears the range where speech sits
    const nb = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = (l + .04 * w) / 1.04; d[i] = w * .35 + l * 2.2; }
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.bed); s.start(); return { b, g, s }; };
    this.roll = loop('bandpass', 240, .9); this.sand = loop('highpass', 1600, .5); this.wind = loop('bandpass', 700, .5); this.wave = loop('lowpass', 520, .3); this.jet = loop('bandpass', 900, .6);
    // two copies at different speeds never line up the same way twice, so nobody hears it repeat
    this.tire = c.createGain(); this.tire.gain.value = 0; this.tireF = c.createBiquadFilter(); this.tireF.type = 'lowpass'; this.tireF.Q.value = .3; this.tireF.connect(this.tire).connect(this.bed); this.rolls = [];
    fetch(ROLL).then(r => { if (!r.ok) throw Error(`${ROLL}: ${r.status}`); return r.arrayBuffer(); }).then(b => c.decodeAudioData(b)).then(b => { this.rollBuf = b; for (const [k, at] of [[1, .3], [.81, 3.1]]) { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = .3; s.loopEnd = .3 + ROUND; s.connect(this.tireF); s.start(0, at); this.rolls.push({ s, k }); } }).catch(e => console.warn(e));
    this.m1 = c.createOscillator(); this.m1.type = 'triangle'; this.m2 = c.createOscillator(); this.m2.type = 'sine'; this.mg = c.createGain(); this.mg.gain.value = 0; this.mf = c.createBiquadFilter(); this.mf.type = 'lowpass'; this.mf.frequency.value = 900; this.m1.connect(this.mg); this.m2.connect(this.mg); this.mg.connect(this.mf).connect(this.bed); this.m1.start(); this.m2.start();
    this.voices = voiceBus(c, this.master); this.music = new Music(c, this.master);
  }
  /** Someone talks: music steps back, the ride further, and most of all where speech sits. 1 is normal, .5 is somebody close by. */
  duck(k) { if (this.low === k) return; this.low = k; const t = this.ctx.currentTime, q = k < 1 ? .08 : .35, d = Math.min(1, (1 - k) * 2); this.music?.bus.gain.setTargetAtTime(SONG_VOL * k, t, q); this.bed.gain.setTargetAtTime(1 - .4 * d, t, q); this.dip.gain.setTargetAtTime(-6 * d, t, q); this.out.gain.setTargetAtTime(.8 - .24 * d, t, q); }
  /** Dirt thrown up by a landing: a moment of the same recording. */
  crunch(len, vol) { if (!this.rollBuf) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.rollBuf; s.playbackRate.value = 1.1 + .3 * Math.random(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(g).connect(this.out); s.start(t, Math.random() * 5); s.stop(t + len); }
  mute(v) { this.on = !v; if (this.master) this.master.gain.setTargetAtTime(v ? 0 : 1, this.ctx.currentTime, .05); }
  tone(f, t, len, vol, type = 'sine', to = this.out, slide = 1) { const c = this.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f * slide, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0006, t + len); o.connect(g).connect(to); o.start(t); o.stop(t + len + .02); }
  hit(f, len, vol, q = 1) { const c = this.ctx; if (!c) return; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + len); }
  play(n, x = 1) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    if (n === 'pop') { const f = [523, 587, 659, 784, 880, 1047][x % 6]; this.tone(f * .5, t, .07, .16, 'square', this.out, 3.2); this.tone(f * 2, t + .03, .30, .11, 'triangle'); this.hit(5200, .07, .16, 1.5); }
    if (n === 'cell') { [392, 587, 880].forEach((f, i) => this.tone(f, t + i * .055, .34, .12, 'triangle')); this.tone(180, t, .26, .12, 'sawtooth', this.out, 3.4); this.hit(3600, .22, .20, 1); }
    if (n === 'nitro') { this.hit(500, .5, .75, .5); this.tone(70, t, .5, .30, 'sawtooth', this.out, 3.2); }
    if (n === 'beep') this.tone(440, t, .20, .20, 'square');
    if (n === 'go') { this.tone(880, t, .55, .20, 'square'); this.tone(1320, t, .55, .10, 'triangle'); }
    if (n === 'jump') { this.hit(420, .12, .5, 1.2); this.tone(150, t, .16, .20, 'triangle', this.out, 1.9); }
    if (n === 'land') { this.hit(170, .20, .22 + .04 * x, .8); this.tone(95, t, .18, .10 + .018 * x, 'sine', this.out, .5); this.crunch(.25 + .02 * x, .30 + .06 * x); }
    if (n === 'flick') this.hit(1500, .16, .22, .7);
    if (n === 'grab') this.hit(900, .06, .3, 2);
    if (n === 'trick') [659, 784, 988, 1319].forEach((f, i) => this.tone(f, t + i * .07, .4, .12, 'triangle'));
    if (n === 'carve') this.tone(440 * 1.122 ** Math.min(x, 9), t, .22, .07, 'triangle');
    if (n === 'bonk' || n === 'rope') { this.tone(190, t, .2, .22, 'triangle', this.out, .55); this.hit(300, .12, .3); }
    if (n === 'splash') { this.hit(700, .7, .55, .4); this.tone(300, t, .3, .1, 'sine', this.out, .4); }
    if (n === 'bubble') this.tone(220, t, .5, .16, 'sine', this.out, 2.6);
  }
  update(r) {
    const c = this.ctx; if (!c || !this.on) return; const t = c.currentTime, v = r.v / 12, u = Math.min(1.5, v ** .7), gnd = r.air || r.float >= 0 ? 0 : 1, s = (p, x) => p.setTargetAtTime(x, t, .06), S = SURFACE[this.place] || SURFACE.coast, dirt = r.kind === 'dirt';
    s(this.m1.frequency, 62 + 170 * v + 25 * r.accel); s(this.m2.frequency, 124 + 338 * v); s(this.mg.gain, r.v > .2 ? .005 + .009 * r.accel + .007 * u : 0); s(this.mf.frequency, 500 + 400 * u);
    // the tire rolls faster, brighter and a little louder with speed; leaning, sliding and real dirt press harder
    const lean = Math.min(1, Math.abs(r.lean?.x || 0) / .6), slide = Math.min(1, Math.abs(r.slide?.x || 0) + Math.min(.5, Math.abs(r.slip) * .08)), wander = 1 + .12 * Math.sin(r.dist * .045) + .08 * Math.sin(r.dist * .13 + 1);
    s(this.tire.gain, .23 * S.much * u * gnd * wander * (1 + .25 * lean + .5 * slide) * (dirt ? 1.35 : 1)); s(this.tireF.frequency, S.tone * (.5 + .5 * u) * (dirt ? 1.2 : 1)); for (const q of this.rolls) s(q.s.playbackRate, q.k * (.72 + .33 * u));
    s(this.roll.g.gain, .010 * u * gnd); s(this.roll.b.frequency, 170 + 200 * u); s(this.sand.g.gain, .01 * slide * u * gnd); s(this.wind.g.gain, .008 * Math.min(4, v * v)); s(this.jet.g.gain, .15 * (r.boost || 0)); s(this.jet.b.frequency, 500 + 420 * v); s(this.wave.g.gain, (this.sea ?? 1) * (.05 + .05 * Math.sin(t * .7) ** 2));
  }
}
