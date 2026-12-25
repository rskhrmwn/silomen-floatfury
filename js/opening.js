// Opening: the logo animates in on the loading screen, then slanted slabs wipe across and uncover the game.
const INTRO = 3000, SKEW = ' skewX(-12deg)', nap = ms => new Promise(r => setTimeout(r, ms));
const frames = n => new Promise(r => { const f = () => n-- > 0 ? requestAnimationFrame(f) : r(); f(); });
const move = (el, a, b, duration, delay, easing) => el.animate([{ transform: `translateX(${a}%)${SKEW}` }, { transform: `translateX(${b}%)${SKEW}` }], { duration, delay, easing, fill: 'both' });
const done = list => Promise.race([Promise.all(list.map(m => m.finished)), nap(2500)]);      // a hidden tab pauses animations: never let that hold the game back
// reveal() must put the title screen in place; it runs while the slabs cover everything
export async function opening(reveal) {
  const box = document.getElementById('wipe'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const art = window.ffOpen;
  if (!box || calm || !box.animate) { await art?.hold(); reveal(); art?.end(); return; }
  await (art ? art.hold() : nap(Math.max(0, INTRO - performance.now()))); const s = [...box.children]; box.classList.add('on'); art?.leave();
  await done(s.map((el, i) => move(el, -115, 0, 420, i * 90, 'cubic-bezier(.5,0,.2,1)')));
  try { reveal(); art?.end(); await Promise.race([frames(2), nap(600)]); document.querySelector('#title .lg')?.getAnimations({ subtree: true }).forEach(m => { m.currentTime = -300; }); }     // hold the title's logo until the slabs have moved off it
  finally {
    await done(s.map((el, i) => move(el, 0, 115, 460, (s.length - 1 - i) * 90, 'cubic-bezier(.6,0,.3,1)'))); box.classList.remove('on'); for (const el of s) el.getAnimations().forEach(a => a.cancel());
  }
}
