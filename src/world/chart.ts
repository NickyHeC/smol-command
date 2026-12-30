import * as THREE from 'three';
import type { PlanetId, Ship, ShipState } from '../types.ts';
import { INK, inkU, Lines, type RGB } from '../gfx/ink.ts'; import { Cover } from '../gfx/cover.ts'; import { Planet } from '../gfx/planet.ts'; import { HullLight, hullMaterial } from '../gfx/hull.ts'; import { Ships, type ShipVisual } from '../gfx/ship.ts'; import type { ShipClass } from '../gfx/fleet-classes.ts'; import { berth, places, GATE0, GATES, GATE_STEP, PARK, type Station } from '../gfx/station.ts'; import { clear, outline, type P2, type Shape } from '../ui/place.ts'; import { fly, round, route, trip, type Trip } from './route.ts'; import { Orbits } from './orbits.ts'; import { pairs, WORLDS } from './system.ts'; const LINKS = pairs(WORLDS.map(w => [w.id, w.uses])); 
/**
 * The opening map, drawn like a sea chart. Everything is drawn in ink until it is pointed at; then the drawing becomes the thing.
 * Lines run to the worlds with ships at work. The outer dial is the clock, with the sun on it.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2; export const DIAL = 286, STATION_SCALE = 1.25, /** How fast ships at work go round their world, in map steps a second. */ PACE = .62;
interface World { id: PlanetId; planet: Planet; pos: THREE.Vector3; r: number; reveal: number; want: number; wire: Lines; ink: THREE.Mesh; ring: Lines | null }
interface Centre { id: 'station'; pos: THREE.Vector3; r: number }
/** Ships with nothing to do are drawn smaller. */ const small = (s: ShipState) => s === 'idle';
const CENTRE: Centre = { id: 'station', pos: V(), r: PARK * STATION_SCALE };
export interface Mark { id: string; data: Ship; cls: ShipClass; state: ShipState; pos: THREE.Vector3; speed: number; at: Place; ang: number; hover: number; size: number; vis: ShipVisual; bow: number; screen: THREE.Vector3; from: Trip | null }
/** A ship's place: an angle and a distance round its world. */
interface Place { w: Pick<World, 'id' | 'pos' | 'r'> | Centre; ang: number; rad: number; out?: boolean }
export type Hit = { kind: 'planet' | 'ship' | 'station'; id: string } | null;
const COL: Record<ShipState, RGB> = { working: INK.blue, waiting: INK.amber, review: INK.silver, paused: INK.dim, failed: INK.red, docked: INK.green, idle: INK.dim };
const O = (p: number[][], z?: [number, number][][]) => ({ p, z: z ?? [] });
/** Ship glyphs: the plan of each class, nose up. Closed outline, then inner strokes. */
const GLYPH: Record<ShipClass, { p: number[][]; z: [number, number][][] }> = {
  arrow: O([[0, .9], [.60, -.85], [0, -.42], [-.60, -.85]], [[[0, .9], [0, -.42]]]), dart: O([[0, 1.25], [.15, -.55], [.46, -1.1], [0, -.85], [-.46, -1.1], [-.15, -.55]], [[[0, 1.25], [0, 1.7]]]),
  kite: O([[0, .7], [.92, -.66], [0, -.36], [-.92, -.66]], [Array.from({ length: 13 }, (_, i) => [Math.cos(i / 12 * TAU) * .24, Math.sin(i / 12 * TAU) * .24 - .05] as [number, number])]),
  fork: O([[.26, 1.05], [.60, -.85], [0, -.55], [-.60, -.85], [-.26, 1.05], [-.13, -.1], [.13, -.1]]), hauler: O([[0, 1.2], [.42, -.02], [.16, .08], [.16, -.62], [.46, -1.1], [0, -.95], [-.46, -1.1], [-.16, -.62], [-.16, .08], [-.42, -.02]], [[[-.16, -.15], [.16, -.15]], [[-.16, -.38], [.16, -.38]]]),
};
/** The ring round a ship that asks for something. */ const DISC = Array.from({ length: 20 }, (_, i) => [Math.cos(i / 20 * TAU) * 1.3, Math.sin(i / 20 * TAU) * 1.3]);
/** The points of a drawn model that can ever be on its outline, near enough: the furthest one each of many ways. */
function outermost(o: THREE.Object3D) {
  const inv = o.matrixWorld.clone().invert(), all: THREE.Vector3[] = []; o.traverse(c => { const g = (c as THREE.Mesh).geometry, m = inv.clone().multiply(c.matrixWorld); for (const k of ['aA', 'aB']) { const a = g?.getAttribute(k); if (a) for (let i = 0; i < (g as THREE.InstancedBufferGeometry).instanceCount; i++) all.push(V(a.array[i * 3], a.array[i * 3 + 1], a.array[i * 3 + 2]).applyMatrix4(m)); } });
  const out = new Set<THREE.Vector3>(); for (let i = 0; i < 160; i++) { const y = 1 - (i + .5) / 80, r = Math.sqrt(1 - y * y), d = V(Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r); let best = all[0], m = -1e9; for (const p of all) { const k = p.dot(d); if (k > m) { m = k; best = p; } } if (best) out.add(best); } return [...out];
}
const ease = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10);

export class Chart {
  scene = new THREE.Scene(); private gateM: THREE.InstancedMesh; /** The ships round the centre as they stand in space, and how far those on the map have become them: they are the same ships in both, so none is seen to go or come. */ crew = new Map<string, ShipVisual>(); crewK = 0; worlds = new Map<string, World>(); light: HullLight; casters = new THREE.Scene(); ships: Ships; marks = new Map<string, Mark>(); private paper: THREE.Mesh; private grid = new Lines(); private routes = new Lines(); private lanes = new Lines(); private out = new Map<string, number>(); private shells: { o: THREE.Object3D; pts: THREE.Vector3[] }[] | null = null; /** Where the labels are, on the picture: left, top, right, bottom. */ words: number[][] = []; private glyphs = new Lines(); private cover = new Cover(); private gate = new Lines(); hover: Hit = null; ink = 1; paperK = 1; private stWire: Lines[] = []; private stMat: THREE.ShaderMaterial; private stParts: { solid: THREE.Object3D; src: THREE.Object3D }[] = []; stG = new THREE.Group(); stReveal = 0; stWant = 0; private src: Station; hours = 12; reduced = false; allReal = false; /** Whether the real things under the drawings are prepared. Until then a drawing stays a drawing. */ solid = false;
  constructor(sun: THREE.Vector3, st: Station, env: THREE.Texture) {
    this.src = st; this.light = new HullLight(sun, 2048); this.light.uniforms.tEnv.value = env; this.light.radius = 34 * STATION_SCALE / .6;
    const pm = new THREE.ShaderMaterial({ uniforms: { k: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: `varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.0,1.0); }`, fragmentShader: `varying vec2 v; uniform float k; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } void main(){ float r=length((v-vec2(0.0,.12))*vec2(.80,1.0)); float g=1.0-smoothstep(0.0,1.15,r); gl_FragColor=vec4(vec3(.030)*g*(.94+.12*h(gl_FragCoord.xy)),k); }` });
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.paper = new THREE.Mesh(pg, pm); this.paper.frustumCulled = false; this.paper.renderOrder = -10; this.scene.add(this.paper);
    for (const w of WORLDS) {
      const pos = V(...w.chart.pos), r = w.chart.r; const p = new Planet(w.id, { ...w.spec, radius: r }, pos, sun); p.uniforms.uReveal.value = 0; this.scene.add(p.group);
      const tH = { value: null as THREE.Texture | null }, wu = { uBody: p.uniforms.uBody, uR: { value: r * 1.002 }, uReveal: p.uniforms.uReveal }; const wire = new Lines({ wire: true, uniforms: wu });
      const dir = (la: number, lo: number) => V(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)); const N = r > 11 ? 24 : r > 5 ? 18 : 12, S = r > 11 ? 96 : 56;
      for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { const lo = i / N * TAU, a = (j / S - .5) * Math.PI, b = ((j + 1) / S - .5) * Math.PI; if (Math.abs(a) > 1.45) continue; wire.seg(dir(a, lo), dir(b, lo), INK.dim, i % 6 === 0 ? .95 : .55, i % 6 === 0 ? 1.2 : .8); }
      const M = N / 2; for (let i = 1; i < M; i++) { const la = (i / M - .5) * Math.PI; for (let j = 0; j < S * 2; j++) wire.seg(dir(la, j / S / 2 * TAU), dir(la, (j + 1) / S / 2 * TAU), INK.dim, i === M / 2 ? .95 : .55, i === M / 2 ? 1.2 : .8); }
      wire.done(); wire.mesh.position.copy(pos); wire.mesh.renderOrder = 2; this.scene.add(wire.mesh);
      // The body of the drawing: dark enough to hide what is behind, with the relief's own contour lines on it, evened out so that they run smoothly.
      const im = new THREE.ShaderMaterial({ uniforms: { tH, uBody: p.uniforms.uBody, uReveal: p.uniforms.uReveal, uSun: { value: sun }, ...inkU, uStep: { value: w.spec.giant ? 9 : 14 } }, vertexShader: `varying vec3 vN,vP; void main(){ vN=normalize(position); vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `precision highp samplerCube; varying vec3 vN,vP; uniform samplerCube tH; uniform mat3 uBody; uniform float uReveal,uStep,uInk; uniform vec3 uSun; float soft(vec3 d){ vec3 a=normalize(cross(d,abs(d.y)<.9?vec3(0,1,0):vec3(1,0,0))),b=cross(d,a); float h=textureCube(tH,d).x,s=1.0; for(int i=1;i<24;i++){ float k=float(i)*2.39996,q=float(i)/24.0,g=1.0-q; vec2 o=vec2(cos(k),sin(k))*.038*sqrt(q); h+=textureCube(tH,d+a*o.x+b*o.y).x*g; s+=g; } return h/s; } void main(){ if(uReveal>.985) discard; vec3 n=normalize(vN); float h=soft(transpose(uBody)*n)*uStep; float w=fwidth(h); float l=1.0-smoothstep(0.6,1.4,abs(fract(h-.5)-.5)/max(w,1e-5)); l*=1.0-smoothstep(.25,.7,w); float f=dot(n,normalize(cameraPosition-vP)); float rim=pow(1.0-max(f,0.0),4.0); vec3 c=vec3(.004); c+=vec3(.72)*l*.42*smoothstep(.0,.35,f); c+=vec3(1.8)*rim*.9; c+=vec3(.045)*max(dot(n,uSun),0.0); gl_FragColor=vec4(c*uInk,uInk); }`, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
      const ink = new THREE.Mesh(new THREE.SphereGeometry(r * .994, 96, 48), im); ink.renderOrder = -3; ink.position.copy(pos); this.scene.add(ink);
      let ring: Lines | null = null; if (w.spec.ring) { ring = new Lines(); const { inner, outer, gaps } = w.spec.ring; for (let i = 0; i <= gaps * 2 + 1; i++) ring.circle(V(), r * (inner + (outer - inner) * i / (gaps * 2 + 1)), INK.dim, i % 2 && i < gaps * 2 ? .4 : .8, 1, 0, 120); ring.done(); ring.mesh.position.copy(pos); ring.mesh.quaternion.copy(p.group.children.find(c => (c as THREE.Mesh).isMesh && c === (p as unknown as { ring: THREE.Mesh }).ring)!.quaternion); /* After the ships: what of the rings is nearer than a ship passes over it, the rest is hidden by it. */ ring.mesh.renderOrder = 9; p.ring!.renderOrder = 9; this.scene.add(ring.mesh); }
      this.worlds.set(w.id, { id: w.id, planet: p, pos, r, reveal: 0, want: 0, wire, ink, ring });
    }
    // The station: its own drawing, and its own metal under it.
    this.stMat = hullMaterial(this.light, { scale: .8, plate: 2.6 }); this.stMat.uniforms.uSolid.value = 0; const parts = { body: st.group, great: st.great, small: st.small };
    for (const [id, src] of Object.entries(parts)) { const g = new THREE.Group(); const m = src.children.find(c => (c as THREE.Mesh).isMesh && !(c as THREE.InstancedMesh).isInstancedMesh) as THREE.Mesh; g.add(new THREE.Mesh(m.geometry, this.stMat)); const l = new Lines({ front: true }).from(st.lines.find(x => x.parent === id)!.geo, INK.silver, id === 'body' ? .62 : .5, .9).done(); l.mesh.renderOrder = 4; this.stWire.push(l); g.add(l.mesh); this.stG.add(g); if (id !== 'body') { g.position.copy(src.position); g.scale.copy(src.scale); this.stParts.push({ solid: g, src }); } const cg = new THREE.Mesh(m.geometry, this.light.depthMat); cg.userData.of = g; this.casters.add(cg); }
    this.stG.scale.setScalar(STATION_SCALE); this.stG.rotation.copy(st.group.rotation); this.scene.add(this.stG); this.gate.mesh.position.copy(st.gateG.position); this.gate.mesh.quaternion.copy(st.gateG.quaternion); this.stG.add(this.gate.mesh); this.gate.mesh.renderOrder = 4;
    // The gates in metal as well, so that they come with the station and are not suddenly there on the way over to it.
    { const g = new THREE.Group(), src = st.gates, m = this.gateM = new THREE.InstancedMesh(src.geometry, this.stMat, 0); m.instanceMatrix = src.instanceMatrix; m.frustumCulled = false; g.position.copy(st.gateG.position); g.quaternion.copy(st.gateG.quaternion); g.add(m); this.stG.add(g); }
    this.ships = new Ships(this.light); this.ships.pts.visible = false; this.ships.nearDist = 1e9; this.scene.add(this.ships.group);
    this.grid.mesh.renderOrder = -5; this.lanes.mesh.renderOrder = -4; /* After the worlds: the near half of a collar lies in front of its world, the far half behind. */ this.routes.mesh.renderOrder = 9; this.cover.mesh.renderOrder = -2; this.scene.add(this.cover.mesh); this.glyphs.mesh.renderOrder = 8; this.scene.add(this.grid.mesh, this.routes.mesh, this.lanes.mesh, this.glyphs.mesh); this.drawGrid(); this.drawGate();
  }
  private drawGrid() {
    const g = this.grid.clear(), c = V(); for (const r of [DIAL, DIAL + 5]) g.circle(c, r, INK.dim, .7, 1); g.circle(c, DIAL - 2, INK.faint, .5, .7);
    // The dial is a day: long ticks on the hour, short ones every ten minutes.
    for (let i = 0; i < 144; i++) { const a = i / 144 * TAU, h = i % 6 === 0, l = i % 36 === 0 ? 9 : h ? 5 : 2; g.seg({ x: Math.sin(a) * DIAL, y: 0, z: Math.cos(a) * DIAL }, { x: Math.sin(a) * (DIAL + l), y: 0, z: Math.cos(a) * (DIAL + l) }, h ? INK.silver : INK.dim, h ? .9 : .5, h ? 1.2 : .8); }
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.seg({ x: Math.sin(a) * 46, y: 0, z: Math.cos(a) * 46 }, { x: Math.sin(a) * DIAL, y: 0, z: Math.cos(a) * DIAL }, INK.faint, i % 6 ? .20 : .42, .7); } for (const r of [80, 120, 160, 200, 240]) g.circle(c, r, INK.faint, .30, .7);
    // Drop lines: where each world stands over the plane.
    for (const w of this.worlds.values()) { const f = V(w.pos.x, 0, w.pos.z); if (Math.abs(w.pos.y) > w.r * .3) g.seg(w.pos, f, INK.dim, .35, .8, 5); g.circle(f, w.r * .16, INK.dim, .35, .8, 0, 40); }
    g.done();
  }
  /** The real things, which take long to prepare, and the drawings, which do not. */
  heavy(): THREE.Object3D[] { return [...[...this.worlds.values()].map(w => w.planet.group), ...this.stG.children.flatMap(g => g.children).filter(c => (c as THREE.Mesh).material === this.stMat), ...this.casters.children, ...this.ships.all()]; }
  inked(): THREE.Object3D[] { return [...[...this.worlds.values()].flatMap(w => [w.wire.mesh, w.ink, ...(w.ring ? [w.ring.mesh] : [])]), ...this.stWire.map(l => l.mesh), this.paper, this.grid.mesh, this.lanes.mesh, this.routes.mesh, this.glyphs.mesh, this.gate.mesh, this.cover.mesh]; }
  setHeight(id: string, t: THREE.Texture) { const w = this.worlds.get(id); if (w)(w.ink.material as THREE.ShaderMaterial).uniforms.tH.value = t; }
  setMaps(id: string, m: Parameters<Planet['setMaps']>[0]) { const w = this.worlds.get(id); if (!w) return; w.planet.setMaps(m); this.setHeight(id, m.height.texture); }
  /** Ships in: where each one is, and which worlds have some at work. */
  sync(ships: Ship[], now: number) {
    this.out = new Map(); for (const x of ships) if (x.state === 'working') this.out.set(x.planet, (this.out.get(x.planet) ?? 0) + 1);
    // Finished ships lie in the circle round the centre, noses out, each in the same place as in space. Every other ship is drawn at its own world, those with nothing to do in a wider circle, noses out.
    const groups = new Map<string, Ship[]>(); for (const x of ships) { const k = x.state === 'docked' || x.planet === 'centre' ? 'park' : x.state === 'idle' ? 'idle:' + x.planet : x.planet, a = groups.get(k) ?? []; a.push(x); groups.set(k, a); }
    this.settle(ships, now); const old = new Map(this.marks), first = !old.size; this.marks.clear(); for (const [k, list] of groups) list.forEach(x => { const at = this.slot(x, k), ang = this.angle(at, x.state, now), vis: ShipVisual = { cls: x.kind, pos: V(), quat: new THREE.Quaternion(), scale: 1, lights: 1, engine: 0, solid: 0, seed: this.marks.size, beacon: [0, 0, 0], visible: true }, was = old.get(x.id), pos = this.spot(at.w, ang, at.rad), sent = !was && !first && !this.reduced, mark: Mark = { from: was?.from ?? null, speed: was?.speed ?? 0, id: x.id, data: x, cls: x.kind, state: x.state, pos: was?.pos ?? (sent ? this.leave(pos) : pos), at, ang, hover: was?.hover ?? 0, size: 1, vis, bow: was?.bow ?? this.face(sent ? { ...at, w: CENTRE } : at, sent ? Math.atan2(pos.z, pos.x) : ang), screen: was?.screen ?? V() }; this.marks.set(x.id, mark); if (was) this.shift(mark, was.at, this.goes(was.state), now); else if (sent) this.send(mark, 'far', now); });
    this.edge.clear(); for (const m of this.marks.values()) if (!m.at.out && m.at.w !== CENTRE) this.edge.set(m.at.w.id, m.at.rad);
    const l = this.routes.clear(); for (const w of this.worlds.values()) {
      const P = this.band(l, w, .5, 0), { R } = this.collar(w), open = this.pulls(w.id).slice(0, 40), cross = (a: number, s: number, c: RGB) => l.seg(P(a, .4, -s), P(a, 2.6, s), c, 1, 1.4);
      open.forEach((q, i) => { const a = Math.PI * .5 + (i - (open.length - 1) / 2) * Math.min(.22, 4 / R); if (q.status === 'you') l.path([P(a), P(a, 1.6, 1), P(a, 3.2), P(a, 1.6, -1), P(a)], INK.amber, 1, 1.4); else if (q.checks === 'fail') { cross(a, 1, INK.red); cross(a, -1, INK.red); } else l.seg(P(a), P(a, q.status === 'doing' ? 1.3 : 2.6), INK.silver, q.checks === 'pending' ? .55 : .95, 1.2); });
    } l.done();
  }
 /** The pull requests that are open at a world: one mark each on its ring. */ pulls: (id: string) => { status: string; checks: string }[] = () => [];
  /** The ring of marks round a world lies in the plane of its equator, inside the world's own rings if it has them. `at` is a point on it: a bearing, how far out from the ring, and how far along it. */
  private collar(w: World) {
    const inner = w.r * (w.planet.spec.ring?.inner ?? 9), R = Math.min(w.r + 2.8, w.r + (inner - w.r) * .35), k = Math.min(1, (inner - R) / 3.4), q = w.planet.axis; return { R, at: (a: number, out = 0, along = 0) => V(Math.cos(a + along * k / R) * (R + out * k), 0, Math.sin(a + along * k / R) * (R + out * k)).applyQuaternion(q).add(w.pos) };
  }
  private reach(w: World): [number, number] { const c = this.collar(w); return [c.R, c.at(0, 2.8).distanceTo(w.pos)]; }
  private band(l: Lines, w: World, alpha: number, dash: number) { const c = this.collar(w); l.path(Array.from({ length: 181 }, (_, i) => c.at(i / 180 * TAU)), INK.dim, alpha, .9, dash); return c.at; }
  /** The way from the middle of the centre to the middle of a world: arched up over the map when ships are at work there, straight otherwise. */
  private way(w: World, cam: THREE.Camera, arch: boolean) {
    const b = w.pos, L = b.length(), c = b.clone().normalize(), f = cam.getWorldDirection(V()).setY(0).normalize(), side = V(-c.z, 0, c.x), lean = Math.max(-1, Math.min(1, side.dot(f) * 5)), up = side.multiplyScalar(arch ? lean * .06 * L : 0).add(V(0, arch ? .08 * L : 0, 0)); return (u: number) => b.clone().multiplyScalar(u).addScaledVector(up, 4 * u * (1 - u));
  }
  /** What words have to keep clear of on the map: the centre, the worlds with their ships, and every ship that is parked or waiting. */
  things(cam: THREE.PerspectiveCamera, W: number, H: number): { shapes: Shape[]; dots: [number, number, number][] } {
    const px = (p: THREE.Vector3): P2 => { const q = p.clone().project(cam); return [(q.x * .5 + .5) * W, (-q.y * .5 + .5) * H]; }, X = V().setFromMatrixColumn(cam.matrixWorld, 0), Y = V().setFromMatrixColumn(cam.matrixWorld, 1), shapes = this.hull(cam, W, H);
    for (const w of this.worlds.values()) { if (!w.planet.group.visible && !w.ink.visible) continue; const pts: P2[] = [], R = w.r * (w.planet.spec.ring?.outer ?? 1), E = Math.max(w.r + 3, (this.edge.get(w.id) ?? 0) + 2.5); for (let i = 0; i < 24; i++) { const x = Math.cos(i / 24 * TAU), y = Math.sin(i / 24 * TAU); pts.push(px(w.pos.clone().addScaledVector(X, x * R).addScaledVector(Y, y * R)), px(V(x, 0, y).multiplyScalar(E).add(w.pos))); } shapes.push(outline(pts)); }
    return { shapes, dots: [...this.marks.values()].filter(m => m.at.w.id === 'station' || m.at.out).map(m => [m.screen.x, m.screen.y, m.state === 'waiting' || m.state === 'failed' ? 16 : small(m.state) ? 6 : 11]) };
  }
  /** The camera of the map as it opens. */ opening: THREE.PerspectiveCamera | null = null; private kept: Shape[] | null = null;
  /** How far a point is from the picture of the centre there, so that no ship flies or stands over it. */
  private room = (p: THREE.Vector3) => { const c = this.opening; if (!c) return 99; this.kept ??= this.hull(c, 1440, 860); const q = p.clone().project(c), at: P2 = [(q.x * .5 + .5) * 1440, (-q.y * .5 + .5) * 860]; let d = 60; for (const s of this.kept) d = Math.min(d, clear(s, at, 60)); return d; };
  /** Where a ship sent to `to` leaves from: the place in the circle that already points there. */
  private leave(to: THREE.Vector3) { let best = V(), b = -9; for (let i = 0; i < places(); i++) { const { pos, dir } = berth(i), v = dir.dot(to) / to.length(); if (v > b) { b = v; best = pos; } } return best.clone().multiplyScalar(STATION_SCALE); }
  /** The outlines of the centre: its body and its two rings, on the map or, with `k` its scale there, in space. */
  hull(cam: THREE.PerspectiveCamera, W: number, H: number, k = 1): Shape[] {
    this.stG.updateMatrixWorld(); this.shells ??= this.stG.children.map(o => ({ o, pts: outermost(o) })); const eye = cam.getWorldDirection(V()); return this.shells.filter(s => s.pts.length).map(s => outline(s.pts.map((p): P2 | null => { const w = p.clone().applyMatrix4(s.o.matrixWorld).divideScalar(k); if (V().subVectors(w, cam.position).dot(eye) < 1) return null; const q = w.project(cam); return [(q.x * .5 + .5) * W, (-q.y * .5 + .5) * H]; })));
  }
  /** Lines run centre to centre, and are erased wherever they would cross a drawn model or a label. Worked out on the picture, so it holds from any angle. */
  private drawn = 0; private seen: number[] = [];
  private drawLanes(cam: THREE.PerspectiveCamera, W: number, H: number) {
    // Ships move slowly: while the camera is still, ten times a second is as good as every frame.
    const at = [...cam.matrixWorld.elements, cam.projectionMatrix.elements[8], W, H, this.ink], t = performance.now(); if (t - this.drawn < 100 && at.every((x, i) => x === this.seen[i])) return; this.drawn = t; this.seen = at;
    const l = this.lanes.clear(); this.lanes.mesh.visible = false; if (this.ink < .01) return; const eye = cam.getWorldDirection(V()), px = (p: THREE.Vector3): P2 | null => { if (V().subVectors(p, cam.position).dot(eye) < 1) return null; const q = p.clone().project(cam); return [(q.x * .5 + .5) * W, (-q.y * .5 + .5) * H]; };
    this.stG.updateMatrixWorld(); this.shells ??= this.stG.children.map(o => ({ o, pts: outermost(o) })); const shapes = this.shells.map(s => outline(s.pts.map(p => px(p.clone().applyMatrix4(s.o.matrixWorld)))));
    const X = V().setFromMatrixColumn(cam.matrixWorld, 0), Y = V().setFromMatrixColumn(cam.matrixWorld, 1); for (const w of this.worlds.values()) { const pts: (P2 | null)[] = [], R = w.r * (w.planet.spec.ring?.outer ?? 1); for (let i = 0; i < 24; i++) { const x = Math.cos(i / 24 * TAU), y = Math.sin(i / 24 * TAU); pts.push(px(w.pos.clone().addScaledVector(X, x * R).addScaledVector(Y, y * R)), px(V(x, 0, y).multiplyScalar(w.r + 4).add(w.pos))); } shapes.push(outline(pts)); }
    for (const [x0, y0, x1, y1] of this.words) shapes.push(outline([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])); const GAP = 8, ships = [...this.marks.values()].map(m => px(m.pos)).filter(p => !!p);
    const room = (p: P2 | null) => { if (!p) return -1; let d = 99; for (const s of shapes) d = Math.min(d, clear(s, p, GAP + 1) - GAP); for (const s of ships) { const a = Math.abs(s[0] - p[0]), b = Math.abs(s[1] - p[1]); if (a < 24 && b < 24) d = Math.min(d, Math.hypot(a, b) - 15); } return d; };
    /** A line along `at`, drawn wherever it has room: solid and blue, or dotted. */
    const draw = (at: (u: number) => THREE.Vector3, blue: boolean, N: number) => { const pt = Array.from({ length: N + 1 }, (_, i) => at(i / N)), sc = pt.map(px), d = sc.map(room); let run: [number, number][] = [], long = 0;
      const flush = () => { if (long >= 22) for (const [a, b] of run) { if (blue) l.seg(at(a / N), at(b / N), INK.blue, .75, 1.3); else if (Math.floor(a) % 2) l.seg(at(a / N), at(b / N), INK.dim, .30, .8); } run = []; long = 0; };
      for (let i = 0; i < N; i++) { const p = d[i], q = d[i + 1]; if (p <= 0 && q <= 0) { flush(); continue; } const cut = p / (p - q), a = p <= 0 ? i + cut : i, b = q <= 0 ? i + cut : i + 1; if (p <= 0) flush(); run.push([a, b]); const A = sc[i], B = sc[i + 1]; if (A && B) long += Math.hypot(A[0] - B[0], A[1] - B[1]) * (b - a); if (q <= 0) flush(); } flush(); };
    for (const w of this.worlds.values()) { const blue = !!this.out.get(w.id); draw(this.way(w, cam, blue), blue, blue ? 72 : 2 * Math.round(w.pos.length() / 5)); }
    // Between two worlds when one points at the other: the same dots, always straight.
    for (const [a, b] of LINKS) { const A = this.worlds.get(a), B = this.worlds.get(b); if (A && B) draw(u => A.pos.clone().lerp(B.pos, u), false, 2 * Math.round(A.pos.distanceTo(B.pos) / 5)); }
    l.done();
  }
  private orbits: Orbits | null = null;
  /** Gives every ship at a world its place: at work on the inner ring, all the others on the rings outside it. */
  private settle(ships: Ship[], now: number) {
    if (!this.opening) return; this.orbits ??= new Orbits(this.opening, this.hull(this.opening, 1440, 860)); const list = [...this.worlds.values()], ids = new Set(list.map(w => w.id as string)), big = (x: Ship) => x.state === 'waiting' || x.state === 'failed';
    const guests = ships.map(x => ({ id: x.id, w: x.state === 'docked' || x.planet === 'centre' ? '' : x.planet, moving: x.state === 'working', a: big(x) ? 16 : small(x.state) ? 8.5 : 10.5, first: big(x) ? 0 : small(x.state) ? 2 : 1 })).filter(g => ids.has(g.w)).sort((a, b) => a.first - b.first || (a.id < b.id ? -1 : 1));
    this.orbits.sync(list.map(w => ({ id: w.id, pos: w.pos, r: w.r, belt: w.r * (w.planet.spec.ring?.outer ?? 0), collar: this.reach(w), turn: w.planet.axis })), guests, Array.from({ length: places() * 2 }, (_, i): [THREE.Vector3, number] => [berth(i).pos.multiplyScalar(STATION_SCALE), 10]),
      (id, rad) => { const m = this.marks.get(id); return !m || (m.from && !m.from.hop) ? null : rad ? m.ang - (this.reduced ? 0 : now * PACE / rad) : m.ang; });
  }
  /** Sends a ship to its place, or to another one. Ships at work go on moving there, so it is met where it will be by then. */
  private send(m: Mark, way: 'far' | 'hop', now: number, dur?: number) {
    const home = (t: number) => { const a = this.angle(m.at, m.state, t); return { pos: this.spot(m.at.w, a, m.at.rad), face: m.at.w === CENTRE ? null : this.face(m.at, a) }; }, plan = (T: number) => { const b = home(now + T); return { b, q: way === 'hop' ? round(m.at.w.pos, m.pos, b.pos) : route(m.pos.clone(), b.pos, this.room) }; };
    const T = dur ?? (way === 'hop' ? Math.max(2.5, m.pos.distanceTo(home(now).pos) / 5) : Math.max(5, plan(0).q.getLength() / 40)), { b, q } = plan(T + .8); /* On a short way, or where it would have to swing round to come in the right way, it turns once it is there. */ const c = b.pos.clone().sub(m.pos), still = !this.goes(m.state), back = b.face !== null && ((way === 'hop' && still) || ((way === 'hop' || still) && c.x * Math.sin(b.face) + c.z * Math.cos(b.face) < c.length() * .3)); m.from = trip(m, q, back ? null : b.face, now, T, way === 'hop');
  }
  /** Its place may have changed. A change too small to see is none. */
  private shift(m: Mark, was: Place, moving: boolean, now: number) {
    if (this.reduced) { m.from = null; return; } if (was.w !== m.at.w) return this.send(m, 'far', now); const goes = this.goes(m.state), at = (p: Place, on: boolean) => this.spot(p.w, p.ang + (on ? now * PACE / p.rad : 0), p.rad);
    if (goes === moving && at(was, moving).distanceTo(at(m.at, goes)) < .5) { m.at = { ...m.at, ang: was.ang, rad: was.rad }; return; } this.send(m, m.from && !m.from.hop ? 'far' : 'hop', now);
  }
  /** Which place in the circle a finished ship has. */ placeOf: (id: string) => number = () => 0;
  /** Round a world ships fly along the ring; in the circle they face away from the centre. */
  private face(p: Place, ang: number) { return p.w === CENTRE ? Math.PI / 2 - ang : -ang; }
  private slot(x: Ship, k: string): Place {
    if (k === 'park') { const p = berth(this.placeOf(x.id)).pos; return { w: CENTRE, ang: Math.atan2(p.z, p.x), rad: p.length() * STATION_SCALE }; }
    const w = this.worlds.get(x.planet as PlanetId)!, s = this.orbits?.seats.get(x.id); return s ? { w, ang: s.ang, rad: s.rad, out: !s.moving } : { w, ang: 0, rad: w.r + 8, out: false };
  }
  private goes(s: ShipState) { return s === 'working'; }
  /** Ships at work go round their world, all at the same slow pace; the rest keep still. */
  private angle(p: Place, s: ShipState, t: number) { return p.ang + (this.goes(s) && !this.reduced ? t * PACE / p.rad : 0); }
  private spot(w: Place['w'], ang: number, rad: number) { return V(Math.cos(ang) * rad, 0, Math.sin(ang) * rad).add(w.pos); }
  /** Which mark is under the pointer. Generous, because marks are small. */
  pick(x: number, y: number, cam: THREE.PerspectiveCamera, w: number, h: number): Hit {
    const s = (p: THREE.Vector3) => { const q = p.clone().project(cam); return V((q.x * .5 + .5) * w, (-q.y * .5 + .5) * h, q.z); }; let best: Hit = null, bd = 17; for (const m of this.marks.values()) { const d = Math.hypot(m.screen.x - x, m.screen.y - y); if (d < bd) { bd = d; best = { kind: 'ship', id: m.id }; } } if (best) return best;
    const k = h / 2 / Math.tan(cam.fov * Math.PI / 360); for (const p of this.worlds.values()) { const q = s(p.pos), R = p.r / p.pos.distanceTo(cam.position) * k; if (Math.hypot(q.x - x, q.y - y) < Math.max(R * 1.08, 20)) return { kind: 'planet', id: p.id }; }
    const q = s(V()), R = 36 / cam.position.length() * k; return Math.hypot(q.x - x, q.y - y) < R ? { kind: 'station', id: 'station' } : null;
  }
  update(t: number, dt: number, cam: THREE.PerspectiveCamera, w: number, h: number) {
    const H = this.hover; inkU.uInk.value = this.ink; (this.paper.material as THREE.ShaderMaterial).uniforms.k.value = this.paperK;
    const step = (v: number, want: number, up = 1.05, dn = .7) => { const d = dt / (want > v ? up : dn); return this.reduced ? want : want > v ? Math.min(want, v + d) : Math.max(want, v - d); };
    for (const p of this.worlds.values()) { const on = this.allReal || (H?.kind === 'planet' && H.id === p.id); p.want = on && this.solid && p.planet.maps ? 1 : 0; p.reveal = step(p.reveal, p.want); const e = ease(p.reveal); p.planet.uniforms.uReveal.value = e; p.planet.group.visible = e > .001; p.ink.visible = e < .985; p.wire.mesh.visible = p.ink.visible; if (p.ring) { p.ring.mesh.visible = p.ink.visible; p.ring.mat.uniforms.uK.value = 1 - e; } p.planet.update(t); }
    this.stWant = this.solid && (this.allReal || H?.kind === 'station') ? 1 : 0; this.stReveal = step(this.stReveal, this.stWant, 1.3, .8); const se = ease(this.stReveal); this.gateM.count = this.src.gates.count; this.stMat.uniforms.uSolid.value = se; for (const g of this.stG.children) for (const c of g.children) if ((c as any).material === this.stMat) c.visible = se > .001; this.stWire.forEach(l => { l.mat.uniforms.uK.value = 1 - se * .97; l.mesh.visible = se < .99; }); for (const q of this.stParts) q.solid.rotation.copy(q.src.rotation);
    // Ships. Drawn larger than life so they can be read; the legend says so.
    const f = h / 2 / Math.tan(cam.fov * Math.PI / 360);  /* In a small window ships shrink with the map, so they still do not touch. */ const fit = Math.max(.6, Math.min(1, h / 860 / Math.max(1, 1.55 / cam.aspect))); const g = this.glyphs.clear(); this.cover.clear(); const vis: ShipVisual[] = []; const Q = new THREE.Quaternion();
    for (const m of this.marks.values()) {
      const on = H?.kind === 'ship' && H.id === m.id; m.hover += ((on ? 1 : 0) - m.hover) * (1 - Math.exp(-dt * (this.reduced ? 60 : 9))); const work = m.state === 'working', want = this.angle(m.at, m.state, t);
      m.ang = want; fly(m, this.spot(m.at.w, m.ang, m.at.rad), this.face(m.at, m.ang), t, dt);
      const idle = m.state === 'idle', px = idle ? 7.5 : 9.5; const dist = m.pos.distanceTo(cam.position); m.size = px * fit / f * dist * (1 + m.hover * 3.4); const q = m.pos.clone().project(cam); m.screen.set((q.x * .5 + .5) * w, (-q.y * .5 + .5) * h, q.z);
      const own = this.crewK > 0 ? this.crew.get(m.id) : undefined, real = Math.max(own ? ease(this.crewK * 1.6) : 0, this.solid ? ease(this.allReal ? 1 : (m.hover - .15) / .8) : 0); const c = Math.cos(m.bow), s = Math.sin(m.bow); const P = (a: number[]) => ({ x: m.pos.x + (a[0] * c + a[1] * s) * m.size, y: m.pos.y, z: m.pos.z + (-a[0] * s + a[1] * c) * m.size }); const G = GLYPH[m.cls], col = COL[m.state], al = (m.state === 'docked' ? .85 : idle ? .75 : 1) * (1 - real);
      if (al > .01) { if (real < .5) this.cover.add(m.state === 'waiting' || m.state === 'failed' ? DISC : G.p, P); const n = G.p.length; for (let i = 0; i < n; i++) g.seg(P(G.p[i]), P(G.p[(i + 1) % n]), col, al, 1.25, idle ? 3 : 0); for (const z of G.z) for (let i = 0; i < z.length - 1; i++) g.seg(P(z[i]), P(z[i + 1]), col, al * .7, 1); if (m.state === 'waiting') g.circle(m.pos, m.size * (1.55 + (this.reduced ? 0 : .12 * Math.sin(t * 2))), INK.amber, .9, 1.2, 0, 28); if (m.state === 'failed') g.circle(m.pos, m.size * 1.6, INK.red, .9, 1.2, 3, 28); }
      if (real > .001) { m.vis.pos.copy(m.pos); m.vis.quat.copy(Q.setFromEuler(new THREE.Euler(0, m.bow, 0))); m.vis.scale = m.size; m.vis.solid = real; m.vis.engine = work ? .7 : 0; if (own) { const k = ease(this.crewK), v = m.vis; v.pos.lerp(V().copy(own.pos).multiplyScalar(STATION_SCALE), k); v.quat.slerp(own.quat, k); v.scale += (own.scale * STATION_SCALE - v.scale) * k; v.lights = own.lights; v.engine = own.engine; v.seed = own.seed; v.livery = own.livery; } vis.push(m.vis); }
    }
    g.done(); this.cover.done(); this.ships.update(vis, cam.position, t, inkU.uPx.value);
    // The sun, on the clock's dial.
    const a = this.hours / 24 * TAU - Math.PI; this.sunMark.set(Math.sin(a) * (DIAL + 2.5), 0, Math.cos(a) * (DIAL + 2.5));
    this.drawLanes(cam, w, h);
  }
  sunMark = V(); /** How far out the outermost ship of each world stands. */ edge = new Map<string, number>();
private drawGate() { const l = this.gate.clear(), geo = this.src.lines.find(x => x.parent === 'gate')!.geo.attributes.position.array; for (let i = 0; i < GATES; i++) { const z = GATE0 + i * GATE_STEP; for (let j = 0; j < geo.length; j += 6) l.seg({ x: geo[j], y: geo[j + 1], z: geo[j + 2] + z }, { x: geo[j + 3], y: geo[j + 4], z: geo[j + 5] + z }, INK.silver, .45, 1); } l.done(); }
  /** Only the station casts on the chart, and only while it is real. */
  shadow(r: THREE.WebGLRenderer) { if (this.stReveal < .001) return; this.stG.updateMatrixWorld(); for (const c of this.casters.children) { c.matrixAutoUpdate = false; c.matrix.copy((c.userData.of as THREE.Object3D).matrixWorld); } this.casters.updateMatrixWorld(); this.light.render(r, this.casters); }
}
