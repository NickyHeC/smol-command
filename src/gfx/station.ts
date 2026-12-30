import * as THREE from 'three';
import { Kit, MAT, rng, type Mat } from './kit.ts'; import { HullLight, hullMaterial } from './hull.ts';
const { hull, dark, radiator, windows, lamp, bare, glass, garden, foil } = MAT; const TAU = Math.PI * 2; type V3 = [number, number, number];
/**
 * The command centre is a town under way. People live in it and work out of it, and it travels, slowly, head first.
 * Two rings: a great one, and a smaller one toward the head.
 * Finished ships lie in a wide circle round it, noses out. Six gates lead in.
 * The drive is six quiet lamps at the tail, always on, never the point. The rings turn, trams run round the rims and along the spokes,
 * and the dust it passes streams back along the hull. One unit is about 25 m, so it is two and a half kilometres long. Local +z is the way it is going.
 */
export const RING = { z: -5, R: 17.5 }, HEAD_RING = { z: 16.5, R: 8.6 }, HARBOUR = 5.6, CROWN = 25.5;
export const GATE0 = 25, GATE_STEP = 7.5, GATES = 6, LAMPS = 18, GATE_R = 2.0;
/** Finished ships lie in a circle round the whole centre, level with the map, noses out, one beside the next. */
export const PARK = 41.6, ROUND = 36;
const near = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
let free: number[] | null = null; const bearings = () => { if (!free) { const head = Math.atan2(HEADING.z, HEADING.x), g = new THREE.Vector3(PARK, 0, HARBOUR).applyEuler(STAND), gate = Math.atan2(g.z, g.x), step = TAU / ROUND; const all = Array.from({ length: ROUND }, (_, k) => head + (k + .5) * step).filter(a => near(a, gate) > step * .9); const turn = (a: number) => ((a - .82) % TAU + TAU) % TAU; free = all.sort((a, b) => turn(a) - turn(b)); } return free; };
/** How many places the first circle has. */
export const places = () => quay().filter(p => !p.row).length;
/** Bearings that would put a ship over the picture of the centre on the map as it opens, circle by circle. Measured there; nobody parks on them. */
const OVER = [[14, 15, 16, 20, 21, 22, 24, 30, 31, 32], [13, 14, 15, 20, 23, 30], [12, 13, 22, 28, 29]];
let spots: { a: number; row: number }[] | null = null; const quay = () => spots ??= [0, 1, 2, 3, 4].flatMap(row => bearings().map((a, k) => ({ a, row, k })).filter(p => !OVER[Math.min(row, 2)].includes(p.k)));
/** Place number i, in world space. They fill from the front right, round the front and the far side of the spear, to the back. The spear passes between two places and the way in through the gates is kept clear. A second circle opens when the first is full. */
export function berth(i: number): { pos: THREE.Vector3; dir: THREE.Vector3 } {
  const q = quay(), { a, row } = q[i % q.length], dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); return { pos: dir.clone().multiplyScalar(PARK + row * 5.6), dir };
}
const at = (k: Kit, a: number, f: () => void) => k.at([0, 0, 0], [0, 0, a], f);
const loop = (k: Kit, q: number, z: number, n = 96) => { const p: V3[] = []; for (let i = 0; i < n; i++) p.push([Math.cos(i / n * TAU) * q, Math.sin(i / n * TAU) * q, z]); k.poly(p, true); };

function body() {
  const k = new Kit(), r = rng(5); k.part = 9000;
  // The axis: a column of stacked lengths, no two the same, with decks of windows between collars.
  let z = -27; const kinds: Mat[] = [hull, windows, hull, dark, windows, hull]; let n = 0; while (z < 24) { const h = .7 + r() * 2.1, q = 1.42 + (r() < .3 ? .22 : 0) - (r() < .2 ? .18 : 0), m = kinds[n++ % 6]; k.at([0, 0, z + h / 2], [0, 0, 0], () => { k.lathe([[-h / 2, q - .1], [-h / 2 + .06, q], [h / 2 - .06, q], [h / 2, q - .1]], 48, m, { tone: r() * .3 - .15 }); k.at([0, 0, h / 2 + .05], [0, 0, 0], () => k.lathe([[-.05, 1.2], [-.05, q + .14], [.05, q + .14], [.05, 1.2]], 48, n % 3 ? bare : dark)); }); z += h + .1; }
  for (let i = 0; i < 9; i++) { const a = r() * TAU, z0 = -26 + r() * 30, L = 6 + r() * 16; k.strut([Math.cos(a) * 1.68, Math.sin(a) * 1.68, z0], [Math.cos(a) * 1.68, Math.sin(a) * 1.68, Math.min(22, z0 + L)], .05 + r() * .04, 8, r() < .4 ? foil : bare); }
  for (let i = 0; i < 26; i++) { const a = r() * TAU, zz = -25 + r() * 46; if (Math.abs(zz - RING.z) < 2.5 || Math.abs(zz - HEAD_RING.z) < 1.6 || Math.abs(zz - HARBOUR) < 3) continue; at(k, a, () => k.at([1.5, 0, zz], [0, Math.PI / 2, 0], () => k.greeble(.9 + r() * 1.6, .7 + r() * .7, 60 + i, .85, .34, [dark, bare, hull, windows]))); }
  // The spear: two crossed blades at the head, and a longer pair below, so the whole thing reads as one drawn point.
  const spear = (L: number, W: number, W2: number, zc: number, down: boolean) => k.at([0, 0, zc], down ? [Math.PI, 0, 0] : [0, 0, 0], () => { for (const [w, t, a] of [[W, .78, 0], [W2, .62, Math.PI / 2]] as const) at(k, a, () => { for (const s of [-1, 1]) k.wall(Kit.edge({ L, W: w, b: 1.5 }, s, 60, .10).map(p => [p[0], -.13, p[2]] as V3), .26, windows); for (const y of [.12, -.12]) k.at([0, y, 0], [0, 0, 0], () => k.blade({ L, C: L * .955, W: w, H: y > 0 ? t : .015, D: y > 0 ? .015 : t, b: 1.5, c: 1.3, p: 1.5, g: .8, edgeW: .012, nu: 22, nv: 60, tail: windows, lines: y > 0 })); }); });
  spear(31, 2.75, 1.7, 40.5, false); spear(36, 3.1, 1.9, -43, true);
  // Sails: tall thin slabs held off the lower column. They shed the heat of everyone who lives here.
  for (const [a, off, z0, L, W] of [[.5, 2.5, -24, 24, 2.7], [.5 + Math.PI, 2.5, -30, 27, 2.3], [2.2, 2.3, 30.5, 13, 1.35]] as const) at(k, a, () => k.at([off, 0, z0], [0, 0, 0], () => { const up = z0 > 0 ? 1 : -1; k.at([0, 0, 0], up > 0 ? [0, 0, 0] : [Math.PI, 0, 0], () => { k.blade({ L, C: L * .82, W, H: .10, D: .10, b: 2.2, c: 1, p: .5, half: true, edgeW: .01, nu: 14, nv: 40, tail: bare }); for (const y of [-1, 1]) k.at([.12, y * .11, -.4], [0, 0, 0], () => k.blade({ L: L * .9, C: L * .72, W: W * .82, H: .02, D: .02, b: 2.2, c: 1, p: .4, half: true, skin: radiator, belly: radiator, edge: bare, edgeW: .006, nu: 10, nv: 20, lines: false })); }); for (let i = -2; i <= 2; i++) k.strut([-off + 1.2, 0, i * L * .15], [.15, 0, i * L * .15 + .3], .05, 6, bare); }));
  // The drive: six slim lamps round the column where the lower spear begins.
  for (let i = 0; i < 6; i++) at(k, i / 6 * TAU + .2, () => k.at([2.0, 0, -27.4], [0, Math.PI, 0], () => { k.lathe([[-2.2, .16], [-1.6, .34], [.5, .36], [1.0, .44], [1.35, .46], [1.35, .41]], 24, hull); k.lathe([[1.35, .41], [.9, .36], [.8, 0]], 24, MAT.nozzle, { tone: 1 }); }));
  // The crown: the command room, glass all the way round, with a lit gallery under it.
  k.at([0, 0, CROWN], [0, 0, 0], () => { k.lathe([[-2.2, 1.4], [-1.5, 2.5], [-1.3, 2.62, bare], [-.72, 2.62, windows], [-.66, 2.95, bare], [-.58, 3.0, bare], [-.5, 2.86, bare], [.16, 2.70, glass], [.22, 2.98, bare], [.34, 3.02, bare], [.62, 2.6], [1.5, 1.5]], 72, hull); for (let i = 0; i < 36; i++) at(k, i / 36 * TAU, () => k.strut([2.88, 0, -.5], [2.72, 0, .18], .022, 5, bare)); for (let i = 0; i < 5; i++) at(k, i * 1.7, () => k.strut([2.0, 0, .9], [2.05, 0, 2.6 + r() * 2.2], .02, 6, bare)); });
  // The harbour: a lit concourse between two collars. Nothing sticks out of it: ships lie in a circle well clear of the hull.
  k.at([0, 0, HARBOUR], [0, 0, 0], () => k.lathe([[-1.75, 1.6], [-1.6, 2.2], [-1.45, 2.42, bare], [-1.35, 2.35], [1.35, 2.35, windows], [1.45, 2.42, bare], [1.6, 2.2], [1.75, 1.6]], 56, hull));
  // Bearings the rings turn on.
  for (const [q, h] of [[RING, 1], [HEAD_RING, .62]] as const) k.at([0, 0, q.z], [0, 0, 0], () => { for (const s of [-1, 1]) k.lathe([[s * .55 * h, 1.5], [s * .55 * h, 2.30], [s * .72 * h, 2.42, bare], [s * 1.2 * h, 2.36], [s * 1.9 * h, 1.7], [s * 2.0 * h, 1.4]], 64, hull); k.lathe([[-.6 * h, 2.1], [.6 * h, 2.1]], 64, dark); });
  for (const q of [1.45]) for (const zz of [-26, -14, 1, 12, 23]) loop(k, q, zz, 24); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; k.line([Math.cos(a) * 1.45, Math.sin(a) * 1.45, -27], [Math.cos(a) * 1.45, Math.sin(a) * 1.45, 24]); } loop(k, 3, CROWN, 48); loop(k, 2.42, HARBOUR, 48); return k;
}
/**
 * A ring people live in. Down is outward, so roofs face the axis: gardens under open sky-ribs, stepped homes, workshops with their
 * frames showing, plain halls. Kept simple: from outside it is read at a glance. No two neighbours are the same, which is what tells you it was built over years.
 */
function ring(R: number, W: number, H: number, seed: number, segs: number, spokes: number, hub: number) {
  const k = new Kit(), r = rng(seed); k.part = seed * 500; const w = W / 2, out = R + H * .55, roof = R - H * .45, da = TAU / segs;
  // The keel that ties it together: outer hull, a silver rail for the trams, window decks down both faces.
  k.lathe([[-w * .52, out + .16], [-w * .30, out + .26, bare], [-w * .22, out + .12, dark], [w * .22, out + .12, dark], [w * .30, out + .26, bare], [w * .52, out + .16, hull], [w * .9, out - .10, hull], [w, out - H * .22, bare], [w * .985, R + H * .02, windows], [w * 1.03, R, bare], [w * .96, R - H * .10, hull]], 176, hull);
  k.lathe([[-w * .52, out + .16], [-w * .9, out - .10, hull], [-w, out - H * .22, bare], [-w * .985, R + H * .02, windows], [-w * 1.03, R, bare], [-w * .96, R - H * .10, hull]], 176, hull);
  let last = -1; for (let i = 0; i < segs; i++) {
    const a = i * da, L = R * da; let t = Math.floor(r() * 5); if (t === last) t = (t + 1) % 5; last = t; const span = (f: () => void) => at(k, a + da / 2, f); const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, m: Mat, o = {}) => k.at([x, y, z], [0, 0, 0], () => k.box(sx, sy, sz, m, Math.min(sx, sy, sz) * .06, o)); const F = (tone = 0) => ({ tone, faces: [hull, hull, hull, hull, windows, windows] as Mat[] });
    // Bulkhead between neighbours.
    at(k, a, () => box(R - H * .12, 0, 0, H * .62, .09, W * .98, bare));
    if (t === 0) { k.lathe([[-w * .86, R + H * .06], [w * .86, R + H * .06]], 24, garden, { a0: a, a1: a + da }); for (let j = 1; j < 3; j++) at(k, a + da * j / 3, () => { const p: V3[] = []; for (let q = 0; q <= 6; q++) { const u = q / 6 * Math.PI; p.push([R + H * .02 - Math.sin(u) * H * .42, 0, -Math.cos(u) * w * .9]); } for (let q = 0; q < 6; q++) k.strut(p[q], p[q + 1], .024, 4, bare); }); for (const z of [0]) span(() => k.strut([R - H * .37 + Math.abs(z) * H * .14, -L * .48, z * W], [R - H * .37 + Math.abs(z) * H * .14, L * .48, z * W], .018, 4, bare)); }
    else if (t === 1) { const m = 3; for (let j = 0; j < m; j++) { const hh = H * (.62 - j * .15); at(k, a + da / 2, () => box(R - hh / 2 + H * .05, 0, 0, hh, L * .96, W * (.40 + j * .24), hull, F(r() * .2 - .1))); } span(() => box(roof - .1, (r() - .5) * L * .6, 0, .22, .5, .4, dark)); }
    else if (t === 2) { span(() => { box(R - H * .05, 0, 0, H * .16, L * .97, W * .8, dark); for (let j = 0; j < 3; j++) { const hh = H * (.22 + r() * .26); box(R - H * .12 - hh / 2, (j - 1) * L * .31, (r() - .5) * W * .16, hh, L * .24, W * (.42 + r() * .22), ([hull, dark, hull] as Mat[])[j], j === 1 ? {} : F(r() * .2 - .1)); } for (let j = 0; j < 4; j++) box(R - H * .40, (j - 1.5) * L * .22, (r() - .5) * W * .6, .05, .06, .06, lamp, { tone: 0 }); }); }
    else if (t === 3) { k.lathe([[-w * .93, R - H * .08], [-w * .72, roof], [w * .72, roof], [w * .93, R - H * .08]], 20, hull, { a0: a, a1: a + da, tone: r() * .3 - .1 }); k.lathe([[-w * .22, roof - .03], [w * .22, roof - .03]], 20, windows, { a0: a + da * .08, a1: a + da * .92 }); }
    else { // An open bay, lit from inside.
      span(() => { box(R + H * .02, 0, 0, .10, L * .96, W * .9, hull); for (const s of [-1, 1]) box(R - H * .2, 0, s * W * .43, H * .5, L * .96, W * .08, hull, F()); for (const s of [-1, 1]) box(R - H * .06, s * L * .30, 0, .04, .05, W * .7, lamp, { tone: 0 }); }); }
    if (i % 6 === 0) for (const s of [-1, 1]) at(k, a, () => k.at([out - .05, 0, s * w * .95], [0, 0, 0], () => k.box(.08, .08, .08, lamp, .01, { tone: s > 0 ? 3 : 0 })));
  }
  for (const z of [-w, w]) { loop(k, out - H * .2, z, 128); loop(k, roof, z * .72, 128); } for (let i = 0; i < segs; i++) { const a = i * da, c = Math.cos(a), s = Math.sin(a); const q: V3[] = [[c * roof, s * roof, -w * .72], [c * (out - H * .2), s * (out - H * .2), -w], [c * (out + .2), s * (out + .2), 0], [c * (out - H * .2), s * (out - H * .2), w], [c * roof, s * roof, w * .72]]; k.poly(q, true); }
  // Spokes: a tube with a tram line on it, braced both ways.
  for (let i = 0; i < spokes; i++) at(k, i / spokes * TAU + .3, () => { const L = roof - hub + .2, m = hub + L / 2, S = H / 2.6; k.at([m, 0, 0], [0, Math.PI / 2, 0], () => { k.blade({ L, C: L * .97, W: .52 * S, H: .34 * S, D: .34 * S, b: .45, c: 1, p: .8, g: .3, edgeW: .02, nu: 12, nv: 30, tail: dark }); }); for (const s of [-1, 1]) { k.strut([hub, 0, s * .8 * S], [roof, 0, s * .32 * W], .05 * S, 6, bare); for (let j = 1; j < 6; j += 2) { const x = hub + L * j / 6; k.strut([x, 0, s * .2 * S], [x + L / 12, 0, s * (.8 * S + (.32 * W - .8 * S) * (j + .5) / 6)], .022 * S, 5, bare); } } k.at([hub + .2, 0, 0], [0, 0, 0], () => k.box(.8 * S, 1.2 * S, 1.3 * S, hull, .05, { faces: [hull, hull, windows, windows, hull, hull] })); k.at([roof - .1, 0, 0], [0, 0, 0], () => k.box(.7 * S, 1.5 * S, W * .6, hull, .05, { faces: [hull, hull, windows, windows, windows, windows] })); });
  return k;
}
/** One gate: an open triangle, point up, three slim blades meeting at the corners. Drawn facing along its own z. */
export const corner = (i: number, R: number): [number, number] => { const a = Math.PI / 2 + i * TAU / 3; return [Math.cos(a) * R, Math.sin(a) * R]; };
function gate() {
  const k = new Kit(); k.part = 4000; const R = GATE_R * 2; const L = R * Math.sqrt(3);
  for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + (i + .5) * TAU / 3; k.at([Math.cos(a) * GATE_R, Math.sin(a) * GATE_R, 0], [0, 0, a - Math.PI / 2], () => { for (const s of [-1, 1]) k.at([s * L * .25, .10, 0], [0, s * Math.PI / 2, 0], () => k.blade({ L: L * .54, C: L * .53, W: .92, H: .34, D: .2, b: 1.6, p: 1, g: .3, nu: 10, nv: 20, edgeW: .02, tail: dark, lines: false })); k.at([0, .02, 0], [0, 0, 0], () => k.box(L * .72, .05, .16, dark, .01)); }); }
  const T = (q: number, z: number) => [0, 1, 2].map(i => [...corner(i, q), z] as V3); for (const z of [-.3, .3]) k.poly(T(R, z), true); k.poly(T(R * .9, 0), true); return k;
}
export type Part = 'body' | 'great' | 'small' | 'gate';
const PODS = 64;
export class Station {
  group = new THREE.Group(); casters = new THREE.Group(); great = new THREE.Group(); small = new THREE.Group(); gateG = new THREE.Group(); private gateC = new THREE.Group(); gates: THREE.InstancedMesh; gateLamps: THREE.InstancedMesh; mat: THREE.ShaderMaterial; tris = 0; private twins: [THREE.Object3D, THREE.Object3D][] = []; lines: { geo: THREE.BufferGeometry; parent: Part }[] = []; private pods: THREE.InstancedMesh; /** The small lights come on once the view has come over from the map, which does not show them, and go out before it goes back. */ lamps = { value: 0 }; dust!: THREE.Points;
  constructor(light: HullLight) {
    const mat = this.mat = hullMaterial(light, { scale: .8, plate: 2.6, whole: true }); const add = (k: Kit, parent: THREE.Object3D, twin: THREE.Object3D, id: Part) => { const g = k.build(), m = new THREE.Mesh(g, mat); parent.add(m); twin.add(new THREE.Mesh(g, light.depthMat)); this.tris += g.index!.count / 3; m.userData.station = true; this.lines.push({ geo: k.lineGeo(), parent: id }); };
    add(body(), this.group, this.casters, 'body');
    for (const [g, id, q, W, H, segs, sp] of [[this.great, 'great', RING, 4.0, 2.6, 34, 3], [this.small, 'small', HEAD_RING, 1.9, 1.3, 24, 6]] as const) { const t = new THREE.Group(); g.position.z = t.position.z = q.z; this.group.add(g); this.casters.add(t); add(ring(q.R, W, H, id.length, segs, sp, 2.3), g, t, id); this.twins.push([g, t]); }
    // Gates: their own frame, so that "along" is out from the harbour and "up" is up.
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)); for (const g of [this.gateG, this.gateC]) { g.quaternion.setFromRotationMatrix(basis); g.position.z = HARBOUR; } this.group.add(this.gateG); this.casters.add(this.gateC);
    const gk = gate(), gg = gk.build(); this.lines.push({ geo: gk.lineGeo(), parent: 'gate' }); this.gates = new THREE.InstancedMesh(gg, mat, GATES); gg.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(GATES * 4).fill(1), 4));
    const gs = new THREE.InstancedMesh(gg, light.depthInst, GATES); for (let i = 0; i < GATES; i++) { const m = new THREE.Matrix4().makeTranslation(0, 0, GATE0 + i * GATE_STEP); this.gates.setMatrixAt(i, m); gs.setMatrixAt(i, m); } this.gateG.add(this.gates); this.gateC.add(gs); this.gates.frustumCulled = gs.frustumCulled = false; this.gates.userData.station = true;
    // Gate lamps: a broken line of light inside each frame, in one of a few colours and patterns.
    const lm = new THREE.ShaderMaterial({ uniforms: { k: this.lamps }, vertexShader: `varying vec3 c; void main(){ c=instanceColor; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0); }`, fragmentShader: `varying vec3 c; uniform float k; void main(){ gl_FragColor=vec4(c*k,1.0); }` });
    this.gateLamps = new THREE.InstancedMesh(new THREE.BoxGeometry(.62, .035, .07), lm, GATES * LAMPS); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), ax = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1); for (let g = 0; g < GATES; g++) for (let i = 0; i < LAMPS; i++) { const a = Math.PI / 2 + (Math.floor(i / 6) + .5) * TAU / 3, off = (i % 6 - 2.5) * .76, y = GATE_R - .03; q.setFromAxisAngle(ax, a - Math.PI / 2); m.compose(new THREE.Vector3(Math.cos(a) * y - Math.sin(a) * off, Math.sin(a) * y + Math.cos(a) * off, GATE0 + g * GATE_STEP), q, one); this.gateLamps.setMatrixAt(g * LAMPS + i, m); this.gateLamps.setColorAt(g * LAMPS + i, new THREE.Color(.40, .42, .46)); } this.gateLamps.frustumCulled = false; this.gateG.add(this.gateLamps);
    // Trams. Life, not data: they carry no meaning, and docs/design/art-direction.md says so.
    this.pods = new THREE.InstancedMesh(new THREE.BoxGeometry(.10, .42, .13), lm, PODS); for (let i = 0; i < PODS; i++) this.pods.setColorAt(i, new THREE.Color(...(i % 5 ? [9, 6.4, 3.8] : [5, 7.5, 11]) as V3)); this.pods.frustumCulled = false; this.group.add(this.pods);
    // Dust it passes. This is what says it is moving.
    const N = 700, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const f = (n: number) => { const x = Math.sin(i * n + 1.3) * 43758.5; return x - Math.floor(x); }; const a = f(12.98) * TAU, q = 6 + f(78.2) * 62; dp.set([Math.cos(a) * q, Math.sin(a) * q, f(37.7) * 200 - 100], i * 3); } const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    this.dust = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, px: { value: 2 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `uniform float t,px; varying float a; void main(){ vec3 p=position; p.z=mod(p.z+100.0-t*1.5,200.0)-100.0; vec4 v=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*v; float d=-v.z; float s=px*34.0/max(d,1.0); gl_PointSize=clamp(s,1.0,px*3.0); a=min(s,1.0)*smoothstep(100.0,70.0,abs(p.z))*smoothstep(1.0,4.0,d)*(.35+.65*fract(position.x*7.3)); }`, fragmentShader: `varying float a; void main(){ vec2 q=gl_PointCoord*2.0-1.0; float r=dot(q,q); if(r>1.0)discard; gl_FragColor=vec4(vec3(1.5,1.6,1.8)*exp(-r*3.0)*a,1.0); }` })); this.dust.frustumCulled = false; this.dust.renderOrder = 5; this.group.add(this.dust);
  }
  /** pass = the whole line lit, fail = every other lamp and red, none = a few dim ones. */
  setGate(i: number, r: 'pass' | 'fail' | 'none' | 'idle') { for (let k = 0; k < LAMPS; k++) { const c = r === 'pass' ? [5, 7, 6.6] : r === 'fail' ? (k % 2 ? [9, .8, .25] : [.05, .02, .02]) : r === 'none' ? (k % 3 === 0 ? [1.3, 1.1, .8] : [.03, .03, .03]) : [.40, .42, .46]; this.gateLamps.setColorAt(i * LAMPS + k, new THREE.Color(...c as V3)); } this.gateLamps.instanceColor!.needsUpdate = true; }
  place(pos: THREE.Vector3, rot: THREE.Euler) { for (const g of [this.group, this.casters]) { g.position.copy(pos); g.rotation.copy(rot); g.updateMatrixWorld(); } }
  /** A point in front of the gates, in world space: distance out, then sideways, then up. */
  gatePoint(along: number, side = 0, up = 0) { return new THREE.Vector3(along, up, HARBOUR - side).applyMatrix4(this.group.matrixWorld); }
  local(v: THREE.Vector3) { return v.applyMatrix4(this.group.matrixWorld); }
  update(t: number) {
    this.great.rotation.z = t * .030; this.small.rotation.z = -t * .046; for (const [a, b] of this.twins) b.rotation.copy(a.rotation);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), ax = new THREE.Vector3(0, 0, 1), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), h = new THREE.Matrix4(); const put = (i: number, a: number, r: number, z: number, along: boolean) => { q.setFromAxisAngle(ax, a + (along ? Math.PI / 2 : 0)); m.compose(p.set(Math.cos(a) * r, Math.sin(a) * r, z), q, one); this.pods.setMatrixAt(i, m); }; void h;
    for (let i = 0; i < PODS; i++) { const f = Math.sin(i * 91.7) * .5 + .5; if (i < 34) put(i, i / 34 * TAU + f + t * (i % 2 ? .05 : -.035) + this.great.rotation.z, RING.R + 1.62, RING.z + (i % 2 ? .22 : -.22), false); else if (i < 46) { const s = (i - 34) % 3, u = ((t * .028 + f) % 1), x = Math.abs(u * 2 - 1); put(i, s / 3 * TAU + .3 + this.great.rotation.z, 3 + x * 12.6, RING.z + (i % 2 ? .48 : -.48), true); } else if (i < 56) put(i, i / 10 * TAU + f + t * -.07 + this.small.rotation.z, HEAD_RING.R + .84, HEAD_RING.z, false); else { const u = (t * .016 + f) % 1, x = Math.abs(u * 2 - 1); put(i, i * 1.1, 1.78, -24 + x * 46, false); } }
    (this.dust.material as THREE.ShaderMaterial).uniforms.t.value = t; this.pods.instanceMatrix.needsUpdate = true;
  }
}
/** Under way: head to the right and a little toward us, the gates opening on the side the worlds are. */
export const HEADING = new THREE.Vector3(.86, .07, .50).normalize();
export const STAND = (() => { const z = HEADING, y = new THREE.Vector3(-.10, 1, .12).addScaledVector(z, -new THREE.Vector3(-.10, 1, .12).dot(z)).normalize(), x = new THREE.Vector3().crossVectors(y, z); return new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); })();
