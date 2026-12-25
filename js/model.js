// Reads a model kept in plain form: <name>.json holds a glTF description and its numbers, and its pictures are ordinary image files beside it.
// The numbers are packed back into the binary layout three.js expects. tools/model-to-json/convert.py makes these files from a .glb.
import { LoadingManager } from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';

const KIND = { 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
/** m: the parsed JSON. path: the folder its pictures are in, ending in a slash. Fails if a picture does not arrive, instead of giving a model without its colours. */
export async function assemble(m, path) {
  const { data } = m, gltf = structuredClone(m.gltf), parts = []; let at = 0; gltf.bufferViews = [];
  data.forEach((d, i) => {                                  // step: each number is the difference from the one before; unit: numbers are whole multiples of it
    const a = gltf.accessors[i], v = d.v, out = new KIND[a.componentType](v.length); let sum = 0; for (let k = 0; k < v.length; k++) out[k] = d.step ? sum += v[k] : d.unit ? v[k] * d.unit : v[k];
    a.bufferView = i; gltf.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: out.byteLength }); parts.push([at, out]); at += out.byteLength + 3 & ~3;
  });
  gltf.buffers = [{ byteLength: at }]; const enc = new TextEncoder().encode(JSON.stringify(gltf)), n = enc.length + 3 & ~3, all = new Uint8Array(28 + n + at), h = new DataView(all.buffer);
  [0x46546C67, 2, all.length, n, 0x4E4F534A].forEach((x, i) => h.setUint32(i * 4, x, true)); all.fill(32, 20, 20 + n); all.set(enc, 20); h.setUint32(20 + n, at, true); h.setUint32(24 + n, 0x004E4942, true);
  for (const [o, p] of parts) all.set(new Uint8Array(p.buffer), 28 + n + o); const lost = [], man = new LoadingManager(undefined, undefined, u => lost.push(u)), g = await new GLTFLoader(man).parseAsync(all.buffer, path); if (lost.length) throw Error(`${lost[0]}: no picture`); return g;
}
