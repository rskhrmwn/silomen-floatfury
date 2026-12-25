// The roster. To add a character, convert its .glb with tools/model-to-json into assets/characters/, a portrait in assets/portraits/, and add an entry here.
//
// The model stands in a T-pose, faces +z, feet at y = 0, about 1.8 m tall, and its skeleton uses these bone names:
//   Hips > Spine > Chest > Neck > Head
//   Left/Right: Shoulder > UpperArm > LowerArm > Hand > Index1 > Index2 (also Middle, Ring, Little)
//   Left/Right: UpperLeg > LowerLeg > Foot
// Loose cloth and long hair bring their own bones, named Cl_..., made by tools/rig-cast. Optional extras that move on their own: Hood, Charm, Charm2 (hang from the hips), Pack, Coat, Hair > Hair2 > Hair3 > Hair4.
//
// size:      bytes of the model file, for the loading bar
// line:      one line under the name on the character screen
// stats:     what they are good and bad at, 1 to 10; 5 is average and the five add up to 25. See js/stats.js
// move:      how they ride: bounce = tempo of the knees, loose = how much the arms wander, arms = hands higher or lower, low = deeper stance
// trunk:     how thick the body is, in metres: half width, how far its middle sits forward, half depth. Arms stay outside this
// pose:      which pose from js/poses.js the character strikes there
// tuckHands: where the hands rest behind the back in a tuck, from the chest: [out, up, forward]
// relax:     how far the fingers curl at rest, in radians
// tone:      darkens a bright texture so low sun does not wash it out
// loose:     how far out the hands start on the character screen, for wide clothes
// legs:      thickness of thigh and shin in metres, clothes included; loose cloth stays outside it
// cloth:     settings for each sheet of loose cloth or hair, see js/cloth.js
// blink:     optional picture of the face with closed eyes, for a model whose face is a material named 'Face'
export const CHARACTERS = [
  { id: 'kiko', name: 'Yentho', line: 'All bounce, no brakes.', stats: { speed: 5, carve: 4, turn: 5, grip: 3, air: 8 }, pose: 'kiko', file: 'assets/characters/kiko.json', size: 5909266, tuckHands: [.265, -.21, -.03], relax: .42, trunk: [.235, .035, .205], move: { bounce: 1.35, loose: 1.4, arms: .04 }, tone: .84 },
  { id: 'aero', name: 'Barelda', line: 'Already two bends ahead.', stats: { speed: 8, carve: 5, turn: 4, grip: 6, air: 2 }, pose: 'aero', file: 'assets/characters/aero.json', size: 7006729, tuckHands: [.25, -.22, -.05], relax: .30, trunk: [.25, 0, .175], move: { bounce: .8, loose: .8, arms: -.02, low: -.04 }, tone: .80 },
  { id: 'rome', name: 'Wolloh', line: 'Never rushed. Never late.', stats: { speed: 5, carve: 5, turn: 5, grip: 5, air: 5 }, pose: 'rome', file: 'assets/characters/rome.json', size: 4954912, tuckHands: [.29, -.22, -.03], relax: .40, trunk: [.25, .045, .185], move: { bounce: .7, loose: .7, arms: -.04, low: -.03 }, tone: .95, blink: 'assets/characters/rome-blink.jpg' },
  { id: 'zen', name: 'Lexi', line: 'Quiet mind, loud wheel.', stats: { speed: 3, carve: 6, turn: 4, grip: 9, air: 3 }, pose: 'zen', file: 'assets/characters/zen.json', size: 7881333, tuckHands: [.27, -.22, -.03], relax: .36, trunk: [.24, .035, .175], move: { bounce: .85, loose: .55, arms: -.03, low: .05 }, tone: .92, blink: 'assets/characters/zen-blink.jpg' },
  { id: 'cato', name: 'ickal', line: 'Always makes an exit.', stats: { speed: 5, carve: 3, turn: 7, grip: 3, air: 7 }, pose: 'cato', file: 'assets/characters/cato.json', size: 6857447, tuckHands: [.23, -.21, -.04], relax: .34, trunk: [.165, .035, .115], legs: [.085, .105], move: { bounce: .7, loose: .6, arms: -.02, low: -.03 }, cloth: { cape: { side: 'back', hang: .75, k: 46, damp: .34, wind: .85, pad: .035, narrow: .66, set: .02 } }, tone: 0.9, blink: 'assets/characters/cato-blink.jpg' },
  { id: 'dario', name: 'Acbra', line: 'Style first. Brakes later.', stats: { speed: 6, carve: 8, turn: 5, grip: 2, air: 4 }, pose: 'dario', file: 'assets/characters/dario.json', size: 5871988, tuckHands: [.29, -.21, -.04], relax: .40, trunk: [.25, -.01, .185], move: { bounce: 1.1, loose: 1.1, arms: .02 }, tone: 0.9, blink: 'assets/characters/dario-blink.jpg' },
  { id: 'jett', name: 'Lalla', line: 'Born in top gear.', stats: { speed: 9, carve: 4, turn: 3, grip: 5, air: 4 }, pose: 'jett', file: 'assets/characters/jett.json', size: 6789822, tuckHands: [.23, -.21, -.04], relax: .45, trunk: [.175, .025, .145], legs: [.105, .09], move: { bounce: 1.1, loose: .9, arms: .02, low: .04 }, cloth: { wrap: { hang: .30, k: 95, wind: .35, pad: .03 }, hair: { side: 'back', hang: .45, k: 85, wind: .55, pad: .03 } }, tone: 0.92, blink: 'assets/characters/jett-blink.jpg' },
  { id: 'kenji', name: 'Gaht', line: 'Seventy years young. Zero falls admitted.', stats: { speed: 3, carve: 7, turn: 5, grip: 8, air: 2 }, pose: 'kenji', file: 'assets/characters/kenji.json', size: 7153020, tuckHands: [.33, -.20, -.02], relax: .38, trunk: [.30, 0, .225], loose: .49, legs: [.20, .15], move: { bounce: .6, loose: .5, arms: -.02 }, cloth: { coat: { hang: .30, k: 75, wind: .45, pad: .035 } }, tone: 0.92 },
  { id: 'lola', name: 'Rahma', line: 'Every road is a dance floor.', stats: { speed: 3, carve: 9, turn: 6, grip: 4, air: 3 }, pose: 'lola', file: 'assets/characters/lola.json', size: 7492350, tuckHands: [.25, -.20, -.02], relax: .34, trunk: [.19, .05, .145], legs: [.10, .10], move: { bounce: 1.25, loose: 1.3, arms: .03 }, cloth: { hair: { side: 'back', hang: .55, k: 70, damp: .36, wind: .60, pad: .055, narrow: .86 } }, tone: 0.92, blink: 'assets/characters/lola-blink.jpg' },
  { id: 'mika', name: 'Changtip', line: 'Sweet smile. No mercy.', stats: { speed: 4, carve: 5, turn: 9, grip: 3, air: 4 }, pose: 'mika', file: 'assets/characters/mika.json', size: 5829864, tuckHands: [.28, -.21, -.02], relax: .42, trunk: [.24, .02, .165], legs: [.08, .10], move: { bounce: 1.2, loose: 1.1, arms: .02 }, cloth: { skirt: { hang: .12, k: 120, wind: .30, pad: .03 }, braidL: { side: 'front', hang: .80, k: 48, damp: .30, wind: .55, pad: .045 }, braidR: { side: 'front', hang: .80, k: 48, damp: .30, wind: .55, pad: .045 } }, tone: 0.86, blink: 'assets/characters/mika-blink.jpg' },
  { id: 'nova', name: 'Castila', line: 'The road is her runway.', stats: { speed: 6, carve: 5, turn: 4, grip: 5, air: 5 }, pose: 'nova', file: 'assets/characters/nova.json', size: 5217745, tuckHands: [.27, -.20, -.02], relax: .28, trunk: [.215, .02, .165], loose: .36, legs: [.12, .085], move: { bounce: .75, loose: .6, arms: -.02, low: -.04 }, cloth: { skirt: { hang: .32, k: 58, damp: .36, wind: .55, pad: .06 } }, tone: 0.95, blink: 'assets/characters/nova-blink.jpg' },
  { id: 'remy', name: 'Kamdeee', line: 'Life gives lemons. He gives high fives.', stats: { speed: 4, carve: 5, turn: 6, grip: 4, air: 6 }, pose: 'remy', file: 'assets/characters/remy.json', size: 6342064, tuckHands: [.265, -.21, -.04], relax: .38, trunk: [.215, 0, .155], move: { bounce: 1.3, loose: 1.4, arms: .05 }, tone: 0.92, blink: 'assets/characters/remy-blink.jpg' },
  { id: 'ruby', name: 'Vanny Chouw', line: 'Late on purpose. Still first.', stats: { speed: 7, carve: 4, turn: 3, grip: 7, air: 4 }, pose: 'ruby', file: 'assets/characters/ruby.json', size: 8738135, tuckHands: [.31, -.20, -.04], relax: .28, trunk: [.265, -.01, .19], loose: .37, legs: [.07, .06], move: { bounce: .8, loose: .7, arms: .0, low: -.03 }, cloth: { skirt: { hang: .32, k: 58, damp: .36, wind: .50, pad: .05 }, hair: { side: 'back', hang: .30, k: 95, wind: .45, pad: .04 } }, tone: 0.86, blink: 'assets/characters/ruby-blink.jpg' },
];
export const byId = id => CHARACTERS.find(c => c.id === id) || CHARACTERS[0];
const KEY = 'ff.rider';
export const chosen = () => { try { return byId(localStorage.getItem(KEY)); } catch { return CHARACTERS[0]; } };
export const choose = id => { try { localStorage.setItem(KEY, id); } catch {} return byId(id); };
