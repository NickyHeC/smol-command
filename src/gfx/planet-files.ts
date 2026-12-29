import * as THREE from 'three';
import { cube, type PlanetMaps } from './planet-bake.ts';

/**
 * The planets, painted ahead and kept as pictures in `public/planets/`. Painting one takes the graphics chip a lot of work, and on
 * some computers preparing to paint takes minutes, so a visitor's computer only puts the pictures together again.
 * Made by `paint.html`. A planet that has no pictures is painted on the spot instead.
 *
 * Each picture holds the six faces of one layer, three by two. Only `ground` is in colour; the rest are single values.
 */
export type Layer = 'ground' | 'gloss' | 'east' | 'north' | 'glow' | 'cloud' | 'cloudEast' | 'cloudNorth' | 'haze';
/** What there is: for each planet its layers, and the lowest and highest point of its relief. */
export type List = Record<string, { layers: Layer[]; low: number; high: number }>;
/** Half as fine as it is painted: the contour lines need no more. */
export const HEIGHT = 96;
const AT = `${import.meta.env?.BASE_URL ?? '/'}planets/`;
export const readList = (): Promise<List> => fetch(AT + 'list.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));

const FRAG = /* glsl */ `precision highp float; precision highp int; uniform sampler2D a,b,c,d; uniform int uFace,uKind,uSize; uniform vec4 uHas; uniform vec2 uRange;
vec3 at(sampler2D t){ return texelFetch(t,ivec2(gl_FragCoord.xy)+ivec2(uFace%3,uFace/3)*uSize,0).rgb; }
void main(){
  if(uKind==0){ gl_FragColor=vec4(at(a),uHas.y>.5?at(b).g:0.0); return; }
  if(uKind==2){ gl_FragColor=vec4(at(a).g,at(b).g,at(c).g,at(d).g); return; }
  if(uKind==3){ vec3 v=floor(at(a)*255.0+.5); gl_FragColor=vec4(mix(uRange.x,uRange.y,(v.r*16.0+v.g)/4095.0),0.0,0.0,1.0); return; }
  vec2 u=gl_FragCoord.xy/float(uSize)*2.0-1.0; vec3 p; if(uFace==0)p=vec3(1,-u.y,-u.x); else if(uFace==1)p=vec3(-1,-u.y,u.x); else if(uFace==2)p=vec3(u.x,1,u.y); else if(uFace==3)p=vec3(u.x,-1,-u.y); else if(uFace==4)p=vec3(u.x,-u.y,1); else p=vec3(-u.x,-u.y,-1); p=normalize(p);
  vec3 e=normalize(cross(abs(p.y)<.999?vec3(0,1,0):vec3(1,0,0),p)),t=cross(p,e); vec2 g=vec2(at(a).g,at(b).g)*2.0-1.0; vec3 n=e*g.x+t*g.y+p*sqrt(max(1.0-dot(g,g),0.0)); gl_FragColor=vec4(n*.5+.5,uHas.z>.5?at(c).g:0.0);
}`;
let kit: { mat: THREE.ShaderMaterial; scene: THREE.Scene; cam: THREE.OrthographicCamera } | null = null;
function tools() {
  if (kit) return kit; const v = { value: null as THREE.Texture | null }, mat = new THREE.ShaderMaterial({ uniforms: { a: { ...v }, b: { ...v }, c: { ...v }, d: { ...v }, uFace: { value: 0 }, uKind: { value: 0 }, uSize: { value: 0 }, uHas: { value: new THREE.Vector4() }, uRange: { value: new THREE.Vector2() } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const m = new THREE.Mesh(tri, mat); m.frustumCulled = false; const scene = new THREE.Scene(); scene.add(m); return kit = { mat, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
}
async function picture(name: string) {
  const r = await fetch(AT + name); if (!r.ok) throw new Error(name); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(b as unknown as HTMLImageElement); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; t.addEventListener('dispose', () => b.close()); return t;
}
const nextFrame = () => new Promise(f => { if (document.hidden) setTimeout(f, 16); else requestAnimationFrame(f); });
async function put(r: THREE.WebGLRenderer, to: THREE.WebGLCubeRenderTarget, kind: number, names: (string | null)[], range = [0, 1]) {
  const pics = await Promise.all(names.map(n => n ? picture(n) : null)); for (const p of pics) if (p) { await nextFrame(); r.initTexture(p); } await nextFrame();
  const { mat, scene, cam } = tools(), u = mat.uniforms, was = r.getRenderTarget(), mips = to.texture.generateMipmaps; ['a', 'b', 'c', 'd'].forEach((k, i) => { u[k].value = pics[i] ?? null; }); u.uHas.value.fromArray([0, 1, 2, 3].map(i => +!!pics[i])); u.uKind.value = kind; u.uSize.value = to.width; u.uRange.value.fromArray(range);
  for (let f = 0; f < 6; f++) { u.uFace.value = f; to.texture.generateMipmaps = mips && f === 5; r.setRenderTarget(to, f); r.render(scene, cam); } to.texture.generateMipmaps = mips; r.setRenderTarget(was); for (const p of pics) p?.dispose();
}
export async function readHeight(r: THREE.WebGLRenderer, id: string, list: List) { const t = cube(HEIGHT, true, false); await put(r, t, 3, [`${id}-height.webp`], [list[id].low, list[id].high]); return t; }
export async function readPlanet(r: THREE.WebGLRenderer, id: string, size: number, list: List, height: THREE.WebGLCubeRenderTarget): Promise<PlanetMaps> {
  const has = list[id].layers, of = (l: Layer) => has.includes(l) ? `${id}-${size}-${l}.webp` : null, ground = cube(size, false, true), shape = cube(size, false, true), sky = has.includes('cloud') ? cube(size, false, true) : null;
  try { await put(r, ground, 0, [of('ground'), of('gloss')]); await put(r, shape, 1, [of('east'), of('north'), of('glow')]); if (sky) await put(r, sky, 2, [of('cloud'), of('cloudEast'), of('cloudNorth'), of('haze')]); } catch (x) { ground.dispose(); shape.dispose(); sky?.dispose(); throw x; }
  return { ground, shape, sky, height, size, dispose() { ground.dispose(); shape.dispose(); sky?.dispose(); } };
}
