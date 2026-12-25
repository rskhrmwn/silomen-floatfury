// The maps. To add one: give it a road and a height profile in track.js, an entry here, and a builder in build/<id>.js.
//
// line:   one line under the name on the map screen
// stage:  where on the road the riders pose while this map is loaded; title: where the title screen starts
// look:   light and air. sun: direction, colour, strength; sky / ground / glow: soft light from above, below and the sun's side;
//         fog: colour of far things, thick: how fast they fade; haze: colour of the air towards the sun, [spread, amount];
//         flare: sun glare on the lens; rider: soft light on the rider from +x, -x, up, down, +z, -z
export const MAPS = [
  { id: 'coast', name: 'Coast', line: 'Golden hills above a blue bay.', stage: 220, title: 757,
    look: { sun: [.40, .25, .88], sunc: '#ffc684', sunp: 6.6, sky: [.30, .40, .66], ground: [.40, .27, .15], glow: [.34, .24, .13], fog: '#9db6d6', thick: .00042, haze: [1.22, .90, .56], hazeK: [6, .75], flare: 1,
      rider: [[.62, .50, .38], [.38, .40, .50], [.46, .56, .82], [.42, .29, .17], [.74, .56, .38], [.34, .38, .52]] } },
  { id: 'downtown', name: 'Downtown', line: 'Steep streets, striped awnings, somebody frying noodles.', stage: 20, title: 730,
    look: { sun: [.42, .74, .76], sunc: '#ffd09a', sunp: 6.8, sky: [.52, .54, .72], ground: [.62, .46, .33], glow: [.46, .34, .21], fog: '#d8bdb2', thick: .0013, haze: [1.28, .95, .62], hazeK: [4, .8], flare: .8,
      rider: [[.66, .52, .40], [.44, .42, .50], [.50, .56, .78], [.46, .33, .22], [.76, .58, .40], [.40, .40, .52]] } },
  { id: 'beach', name: 'Beach', line: 'Palms, surf shacks and sand on the tyres.', stage: 20, title: 700,
    look: { sun: [.62, .34, .70], sunc: '#ffd6a0', sunp: 6.8, sky: [.38, .50, .72], ground: [.52, .40, .26], glow: [.36, .26, .15], fog: '#a9cbe4', thick: .00034, haze: [1.25, 1.0, .70], hazeK: [10, .6], flare: .6,
      rider: [[.70, .58, .42], [.42, .46, .56], [.50, .62, .86], [.54, .42, .28], [.72, .58, .42], [.42, .46, .58]] } },
  { id: 'city', name: 'Cyberpunk', line: 'Midnight, wet asphalt, every sign still on.', stage: 24, title: 730,
    look: { sun: [.13, .40, .90], sunc: '#a9a0ff', sunp: 1.5, sky: [.075, .075, .24], ground: [.12, .04, .14], glow: [.05, .04, .12], fog: '#33246b', thick: .0040, haze: [.50, .34, .80], hazeK: [6, .75], flare: .15,
      rider: [[.50, .22, .52], [.16, .38, .60], [.26, .24, .56], [.30, .12, .34], [.34, .26, .60], [.42, .30, .62]] } },
];
export const mapById = id => MAPS.find(m => m.id === id) || MAPS[0];
const KEY = 'ff.map';
export const chosenMap = () => { try { return mapById(localStorage.getItem(KEY)); } catch { return MAPS[0]; } };
export const chooseMap = id => { try { localStorage.setItem(KEY, id); } catch {} };
