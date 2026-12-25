// What the riders say. Every rider has a voice file, assets/voices/<id>.mp3, holding all of their lines one after another; js/lines.js says where each one sits.
// Others are heard by how far they are from the player: full voice alongside, faint down the road, nothing beyond FAR. They also come from the side they are on.
// The rider being played also tells long stories, assets/voices/<id>-1.mp3 and so on. The others listen, react at the end, and chat until the next one.
import { LINES } from './lines.js';
import { TALKS } from './talks.js';

const NEAR = 4, FAR = 75, VOL = 1.05, OWN = .8;               // metres, metres, loudness of the others at NEAR, loudness of the player's own rider
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rand = (a, b) => a + Math.random() * (b - a);
/** How loud a voice is at a distance, 0 to 1. */
export const loud = d => d >= FAR ? 0 : (1 / (1 + (Math.max(0, d - NEAR) / 13) ** 1.5)) * clamp((FAR - d) / 20, 0, 1);
// rank: a higher one cuts a lower one short. gap: seconds before anyone says this kind of thing again
const KINDS = {
  idle: { rank: 1, gap: 0 }, start: { rank: 2, gap: 0 }, pass: { rank: 1, gap: 9 }, passed: { rank: 1, gap: 9 }, trick: { rank: 1, gap: 10 }, cheer: { rank: 1, gap: 14 }, nitro: { rank: 1, gap: 14 },
  up: { rank: 1, gap: 4 }, tease: { rank: 2, gap: 5 }, help: { rank: 2, gap: 5 }, reply: { rank: 2, gap: 0 }, talk: { rank: 2.5, gap: 0 }, fall: { rank: 3, gap: 0 }, win: { rank: 3, gap: 0 },
};
const lines = (id, kind) => kind === 'reply' ? TALKS[id]?.reply : LINES[id]?.[kind];
const told = 'ff.told.', left = id => { try { const a = JSON.parse(localStorage.getItem(told + id)); if (Array.isArray(a) && a.length && a.every(k => TALKS[id].talk[k])) return a; } catch {} return TALKS[id].talk.map((_, i) => i).sort(() => Math.random() - .5); }, keep = (id, a) => { try { localStorage.setItem(told + id, JSON.stringify(a)); } catch {} };      // stories not heard yet, kept between visits
export class Chatter {
  constructor(snd) { this.snd = snd; this.files = {}; this.bags = {}; this.on = null; this.plan = []; this.last = {}; this.t = 0; this.riders = []; this.log = null; this.story = null; }
  /** Fetch the voices of these riders and let go of all others. Safe to call again and again. */
  load(ids) {
    const c = this.snd.ctx; for (const id in this.files) if (!ids.includes(id)) delete this.files[id]; if (!c) return;
    for (const id of ids) { if (this.files[id] || !LINES[id]) continue; const f = this.files[id] = {}; fetch(`assets/voices/${id}.mp3`).then(r => { if (!r.ok) throw Error(`voice of ${id}: ${r.status}`); return r.arrayBuffer(); }).then(b => c.decodeAudioData(b)).then(b => { f.buf = b; }).catch(e => { console.warn(e); f.tried = this.t; }); }
  }
  /** A new ride. me: { c, ride }, mates: the other riders, kind: true when they help rather than tease. */
  begin(me, mates, kind) {
    this.hush(); this.me = { id: me.c.id, ride: me.ride, own: true }; this.riders = [this.me, ...mates.map(m => m.voice = { id: m.c.id, ride: m.ride, mate: m })]; this.kind = kind; this.last = {}; this.t = 0; this.quiet = 0; this.load(this.riders.map(r => r.id));
    this.plan = []; this.solo = this.riders.length < 2; this.rest = this.solo ? rand(8, 12) : rand(9, 14); this.next = this.solo ? rand(13, 19) : rand(22, 32); this.fetchStory(); this.later(rand(.5, 1), this.riders[Math.random() * this.riders.length | 0], 'start');
  }
  /** Stop talking and forget what was about to be said. */
  hush() { this.plan = []; this.cut(); this.riders = []; this.story = null; this.next = Infinity; }
  /** The ride is over: short lines only from here. */
  noMore() { this.next = Infinity; }
  /** Get the next story ready: one the player has not heard, before any is told again. */
  fetchStory() {
    const c = this.snd.ctx, id = this.me.id; this.story = null; if (!c || !TALKS[id]) return; const q = left(id), k = q[0], S = this.story = { k, id, from: 0, buf: null, len: TALKS[id].talk[k][0], cues: TALKS[id].talk[k][1] };
    fetch(`assets/voices/${id}-${k + 1}.mp3`).then(r => { if (!r.ok) throw Error(`story ${id}-${k + 1}: ${r.status}`); return r.arrayBuffer(); }).then(b => c.decodeAudioData(b)).then(b => { S.buf = b; }).catch(e => { console.warn(e); if (this.story === S) this.story = null; });
  }
  tell() {
    const c = this.snd.ctx, S = this.story; if (!S?.buf || c.state !== 'running' || this.on) return; const n = this.voice(this.me, 'talk', S.buf, S.from, S.len - S.from + .1); n.from = S.from; n.at = c.currentTime;
    this.log?.push({ t: +this.t.toFixed(1), who: this.me.id, own: true, kind: S.from ? 'talk again' : 'talk', at: S.from, d: 0, g: OWN });
  }
  /** Told to the end, or far enough. The others react, then the short lines have the floor for a while. */
  toldIt(heard = true) {
    const S = this.story; if (!S) return; const q = left(S.id); if (q[0] !== S.k) q.sort((a, b) => (b === S.k) - (a === S.k)); q.shift(); keep(S.id, q); this.next = this.t + (this.solo ? rand(32, 48) : rand(45, 65)); this.fetchStory();
    if (!heard || this.solo) return; const near = this.riders.filter(r => !r.own && lines(r.id, 'reply') && r.ride.float < 0 && this.far(r) < 40).sort(() => Math.random() - .5); if (near[0]) this.later(rand(.5, 1), near[0], 'reply'); if (near[1] || near[0]) this.later(rand(6, 8), near[1] || near[0], 'idle');
  }
  /** A fall in the middle: go back to the start of the sentence once they ride again, unless the story was as good as over. */
  breakOff(n) { const S = this.story, at = n.from + this.snd.ctx.currentTime - n.at; if (!S) return; if (S.len - at < 5) { this.toldIt(false); return; } S.from = Math.max(0, S.cues.filter(q => q <= at - .4).at(-1) ?? 0); this.next = Infinity; this.broken = true; }
  cut() { const n = this.on; if (!n) return; this.on = null; const t = this.snd.ctx.currentTime; n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0, t, .025); try { n.s.stop(t + .15); } catch {} this.snd.duck(1); }
  far(v) { const a = v.ride, b = this.me.ride; return v.own ? 0 : Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }
  later(s, v, kind) { this.plan.push({ at: this.t + s, v, kind }); }
  /** One line of this kind that the rider has not used lately. */
  pick(id, kind) { const all = lines(id, kind), k = id + kind; let b = this.bags[k]; if (!b?.length) { b = this.bags[k] = all.map((_, i) => i).sort(() => Math.random() - .5); if (b.length > 1 && b.at(-1) === this.bags[k + '.']) b.unshift(b.pop()); } return all[this.bags[k + '.'] = b.pop()]; }
  /** Say something now, unless someone more urgent is talking or nobody would hear it. Returns true when it is said. */
  say(v, kind) {
    const c = this.snd.ctx, K = KINDS[kind], f = v && this.files[v.id]; if (!c || c.state !== 'running' || !f?.buf || !lines(v.id, kind)?.length) return false;
    const d = this.far(v), g = v.own ? OWN : VOL * loud(d); if (g < .03) return false; if (this.on && (K.rank <= KINDS[this.on.kind].rank || this.on.kind === 'talk' && !v.own && kind !== 'win')) return false; if (this.t - (this.last[kind] ?? -99) < K.gap) return false;
    if (this.on?.kind === 'talk') this.breakOff(this.on); this.cut(); const [at, len] = this.pick(v.id, kind); this.voice(v, kind, f.buf, Math.max(0, at - .03), len + .1);
    this.last[kind] = this.t; this.quiet = 0; this.log?.push({ t: +this.t.toFixed(1), who: v.id, own: !!v.own, kind, at, d: Math.round(d), g: +g.toFixed(2) }); return true;
  }
  voice(v, kind, buf, at, len) {
    const c = this.snd.ctx, s = c.createBufferSource(), a = c.createBiquadFilter(), gain = c.createGain(), pan = c.createStereoPanner?.(); s.buffer = buf; a.type = 'lowpass'; const n = this.on = { v, kind, s, a, g: gain, pan, len }; this.place(n, true);
    s.connect(a).connect(gain); if (pan) gain.connect(pan).connect(this.snd.voices); else gain.connect(this.snd.voices); s.onended = () => { (pan || gain).disconnect(); this.ended(n); }; s.start(0, at, len); return n;
  }
  ended(n) { if (this.on !== n) return; this.on = null; this.quiet = 0; this.snd.duck(1); if (n.kind === 'talk') this.toldIt(); }
  /** Loudness, brightness and side follow the rider while they talk. */
  place(n, now) {
    const t = this.snd.ctx.currentTime, d = this.far(n.v), l = loud(d), set = (p, x) => now ? p.setValueAtTime(x, t) : p.setTargetAtTime(x, t, .08); set(n.g.gain, n.v.own ? OWN : VOL * l); set(n.a.frequency, n.v.own ? 9000 : 1600 + 8000 * l);
    if (n.pan) { let p = 0; if (!n.v.own && this.cam) { const e = this.cam.matrixWorld.elements, b = this.me.ride, x = n.v.ride.x - b.x, z = n.v.ride.z - b.z; p = clamp((x * e[0] + z * e[2]) / Math.max(5, d), -1, 1) * .7; } set(n.pan.pan, p); }
    this.snd.duck(1 - .5 * (n.v.own ? .9 : l));
  }
  /** Something happened to a rider. v: whose event it is. */
  event(v, type, e = {}) {
    if (!v || !this.riders.includes(v)) return; const near = () => this.riders.filter(r => r !== v && !r.own && r.ride.float < 0 && this.far(r) < 45).sort((a, b) => this.far(a) - this.far(b))[0];
    if (type === 'bail') { v.fell = this.say(v, 'fall') || !!v.own; if (v.own) { const n = near(); if (n) this.later(rand(2, 2.6), n, this.kind || Math.random() < .35 ? 'help' : 'tease'); } else if (this.far(v) < 30 && Math.random() < .6) this.later(rand(1.8, 2.4), this.me, this.kind ? 'help' : 'tease'); }
    if (type === 'pop' && v.fell) { v.fell = false; this.later(.6, v, 'up'); if (v.own && this.broken) { this.broken = false; this.next = this.t + 3.5; } }
    if (type === 'trick') { if (v.own && Math.random() < .4 && near()) this.later(.7, near(), 'cheer'); else if (Math.random() < .7) this.later(.25, v, 'trick'); }
    if (type === 'nitro' && Math.random() < .6) this.say(v, 'nitro');
  }
  /** Every frame of a ride. ahead(v): metres by which another rider leads the player. */
  update(dt, cam, ahead) {
    this.cam = cam; if (!this.riders.length || !this.snd.ctx) return; this.t += dt; if (this.on) this.place(this.on); else this.quiet += dt;
    for (const v of this.riders) if (this.files[v.id]?.tried !== undefined && this.t - this.files[v.id].tried > 20) { delete this.files[v.id]; this.load(this.riders.map(r => r.id)); }
    for (const v of this.riders) if (!v.own) { const a = ahead(v.mate), was = v.lead; if (Math.abs(a) > 1.5) { v.lead = Math.sign(a); if (was && v.lead !== was && Math.abs(a) < 12 && v.ride.float < 0 && this.me.ride.float < 0 && Math.random() < (this.kind ? .35 : .8)) { const up = v.lead > 0; Math.random() < .6 ? this.later(.2, v, up ? 'pass' : 'passed') : this.later(.2, this.me, up ? 'passed' : 'pass'); } } }
    for (const p of this.plan.filter(p => p.at <= this.t)) { this.plan.splice(this.plan.indexOf(p), 1); if (p.v.ride.float < 0) this.say(p.v, p.kind) || (KINDS[p.kind].rank > 1 && !p.again && this.on && this.plan.push({ ...p, at: this.t + 1, again: true })); }
    if (this.t > this.next && !this.on && this.quiet > 1.2 && this.me.ride.float < 0) { if (this.story) this.tell(); else if (TALKS[this.me.id]) { this.next = this.t + 15; this.fetchStory(); } else this.next = Infinity; }
    if (this.quiet > this.rest && !this.on) { const v = this.riders.filter(r => r.ride.float < 0 && r !== this.spoke && (r.own || this.far(r) < 45)), who = v[Math.random() * v.length | 0] || this.me; if (who.ride.float < 0 && this.say(who, 'idle')) { this.spoke = who; this.rest = this.riders.length > 1 ? rand(7, 13) : rand(9, 15); } else this.quiet = this.rest - 1; }
  }
}
