/** Behind `paint.html`, on the development server only: paints every planet and saves it as the pictures the page reads. */
import * as THREE from 'three';
import { bakePlanet, RECIPES, type PlanetMaps } from './gfx/planet-bake.ts';
import { HEIGHT, type Layer, type List } from './gfx/planet-files.ts';

const r = new THREE.WebGLRenderer(), say = document.querySelector('#say')!, list: List = {};
async function save(name: string, blob: Blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); await new Promise(f => setTimeout(f, 120)); URL.revokeObjectURL(a.href); }
/** At a quality of 1 nothing is lost. */
const sheet = async (S: number, quality: number, dot: (face: number, i: number, out: Uint8ClampedArray, o: number) => void) => {
  const c = document.createElement('canvas'); c.width = S * 3; c.height = S * 2; const x = c.getContext('2d')!, d = x.createImageData(c.width, c.height); for (let f = 0; f < 6; f++) for (let y = 0; y < S; y++) for (let q = 0; q < S; q++) { const o = ((y + Math.floor(f / 3) * S) * c.width + q + f % 3 * S) * 4; dot(f, (y * S + q) * 4, d.data, o); d.data[o + 3] = 255; }
  x.putImageData(d, 0, 0); return new Promise<Blob>(f => c.toBlob(b => f(b!), 'image/webp', quality));
};
const read = (t: THREE.WebGLCubeRenderTarget, half = false) => Array.from({ length: 6 }, (_, f) => { const a = half ? new Uint16Array(t.width ** 2 * 4) : new Uint8Array(t.width ** 2 * 4); r.readRenderTargetPixels(t, 0, 0, t.width, t.width, a, f); return a; });
function dir(f: number, x: number, y: number) { return (f === 0 ? new THREE.Vector3(1, -y, -x) : f === 1 ? new THREE.Vector3(-1, -y, x) : f === 2 ? new THREE.Vector3(x, 1, y) : f === 3 ? new THREE.Vector3(x, -1, -y) : f === 4 ? new THREE.Vector3(x, -y, 1) : new THREE.Vector3(-x, -y, -1)).normalize(); }
async function paint(id: keyof typeof RECIPES, S: number) {
  const g = bakePlanet(r, id, S); let m: PlanetMaps; for (;;) { const s = g.next(); if (s.done) { m = s.value; break; } await new Promise(f => setTimeout(f, 0)); }
  const layers: Layer[] = [], keep = async (l: Layer, src: ArrayLike<number>[], ch: number) => { let lo = 255, hi = 0; for (const a of src) for (let i = ch; i < a.length; i += 4) { if (a[i] < lo) lo = a[i]; if (a[i] > hi) hi = a[i]; } if ((l === 'gloss' || l === 'glow') && hi < 2) return; layers.push(l); await save(`${id}-${S}-${l}.webp`, await sheet(S, .8, (f, i, o, k) => { o[k] = o[k + 1] = o[k + 2] = src[f][i + ch]; })); };
  const ground = read(m.ground), shape = read(m.shape); layers.push('ground'); await save(`${id}-${S}-ground.webp`, await sheet(S, .8, (f, i, o, k) => { for (let c = 0; c < 3; c++) o[k + c] = ground[f][i + c]; })); await keep('gloss', ground, 3);
  const e = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  const lean = shape.map((a, f) => { const out = new Uint8ClampedArray(a.length); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, p = dir(f, (x + .5) / S * 2 - 1, (y + .5) / S * 2 - 1); e.crossVectors(Math.abs(p.y) < .999 ? Y : X, p).normalize(); t.crossVectors(p, e); n.set(a[i] / 127.5 - 1, a[i + 1] / 127.5 - 1, a[i + 2] / 127.5 - 1).normalize(); out[i] = (n.dot(e) * .5 + .5) * 255; out[i + 1] = (n.dot(t) * .5 + .5) * 255; } return out; });
  await keep('east', lean, 0); await keep('north', lean, 1); await keep('glow', shape, 3); if (m.sky) { const k = read(m.sky); await keep('cloud', k, 0); await keep('cloudEast', k, 1); await keep('cloudNorth', k, 2); await keep('haze', k, 3); }
  const h = read(m.height, true).map(a => Float32Array.from(a, v => THREE.DataUtils.fromHalfFloat(v))); let low = 1e9, high = -1e9; for (const a of h) for (let i = 0; i < a.length; i += 4) { low = Math.min(low, a[i]); high = Math.max(high, a[i]); }
  if (S === 512) { list[id] = { layers, low, high }; await save(`${id}-height.webp`, await sheet(HEIGHT, 1, (f, i, o, k) => { const w = HEIGHT * 2, y = Math.floor(i / 4 / HEIGHT) * 2, x = i / 4 % HEIGHT * 2, at = (a: number, b: number) => h[f][((y + b) * w + x + a) * 4], mean = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4, v = Math.round((mean - low) / (high - low || 1) * 4095); o[k] = v >> 4; o[k + 1] = v & 15; })); } m.dispose();
}
document.querySelector<HTMLButtonElement>('#go')!.onclick = async ev => { (ev.target as HTMLButtonElement).disabled = true; for (const id of Object.keys(RECIPES) as (keyof typeof RECIPES)[]) for (const S of [512, 1024]) { say.textContent = `Painting ${id} at ${S}`; await paint(id, S); } await save('list.json', new Blob([JSON.stringify(list, null, 1) + '\n'])); say.textContent = 'Done.'; };
