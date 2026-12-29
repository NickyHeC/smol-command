import * as THREE from 'three';
import { clear, outline, type P2, type Shape } from '../ui/place.ts';

/** A world as the map draws it. `belt` is how far its own rings reach, if it has any, and `turn` how they lie. */
export interface Body { id: string; pos: THREE.Vector3; r: number; belt: number; turn: THREE.Quaternion }
/** A ship that needs a place: at which world, whether it flies, and how much room it takes. */
export interface Guest { id: string; w: string; moving: boolean; a: number }
export interface Seat { w: string; moving: boolean; ang: number; rad: number; a: number }

const TAU = Math.PI * 2, W = 1440, H = 860, STEPS = 120, ROWS = 7, FLAT = 1.9, SHIP = 10, GAP = 3;
/** Ships at work fly round their world on the inner ring. Every other ship stands on a ring outside that one, and on a wider one when the first is full.
 *  Places are measured on the map as it opens, so that no ship covers a world, the centre or another ship. A ship keeps its place for as long as it does the same thing. */
export class Orbits {
  seats = new Map<string, Seat>(); private cam: THREE.PerspectiveCamera; private hull: Shape[]; private key = ''; private bodies = new Map<string, Body>(); private discs: Shape[] = []; private inner = new Map<string, number>(); private lanes: P2[] = []; private names: [number, number, number, number][] = []; private free = new Map<string, number>();
  constructor(cam: THREE.PerspectiveCamera, hull: Shape[]) { this.cam = cam; this.hull = hull; }
  private px(p: THREE.Vector3): P2 { const q = p.clone().project(this.cam); return [(q.x * .5 + .5) * W, (-q.y * .5 + .5) * H]; }
  private at(b: Body, ang: number, rad: number) { return this.px(new THREE.Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad).add(b.pos)); }
  /** Distance as if seen from straight above, which is how flat a drawn ship lies. */
  private far(p: P2, q: P2) { return Math.hypot(p[0] - q[0], (p[1] - q[1]) * FLAT); }
  private disc(b: Body) { const X = new THREE.Vector3().setFromMatrixColumn(this.cam.matrixWorld, 0), Y = new THREE.Vector3().setFromMatrixColumn(this.cam.matrixWorld, 1), pts: P2[] = []; for (let i = 0; i < 48; i++) { const c = Math.cos(i / 48 * TAU), s = Math.sin(i / 48 * TAU); pts.push(this.px(b.pos.clone().addScaledVector(X, c * b.r).addScaledVector(Y, s * b.r))); if (b.belt > b.r) pts.push(this.px(new THREE.Vector3(c, 0, s).multiplyScalar(b.belt).applyQuaternion(b.turn).add(b.pos))); } return outline(pts); }
  private ring(b: Body, rad: number, n: number) { return Array.from({ length: n }, (_, i) => this.at(b, i / n * TAU, rad)); }
  private measure(bodies: Body[]) {
    const key = bodies.map(b => b.id).join(); if (key === this.key) return; this.key = key; this.seats.clear(); this.free.clear(); this.bodies = new Map(bodies.map(b => [b.id, b])); this.discs = bodies.map(b => this.disc(b));
    bodies.forEach((b, i) => { let rad = b.r + 6; while (rad < b.r * 3 + 12 && this.ring(b, rad, 48).some(p => clear(this.discs[i], p, 60) < 8)) rad += .5; this.inner.set(b.id, rad); }); /* A gap beside each world for its name, on the side away from the centre. */ this.names = bodies.map(b => { const [x, y] = this.px(b.pos), out = this.inner.get(b.id)! * this.scale(b), side = b.pos.x < 0 ? -1 : 1, near = x + side * b.r * this.scale(b), end = x + side * (out + 118); return [Math.min(near, end) - 6, y - 38, Math.max(near, end) + 6, y + 42]; });
    this.lanes = bodies.flatMap(b => this.ring(b, this.inner.get(b.id)!, 96));
  }
  private rad(b: Body, row: number) { return this.inner.get(b.id)! + 7.5 + row * 6.5; }
  /** How large a ship may be at this place, for all that never moves and the rings ships fly on. */
  private room(b: Body, row: number, i: number) {
    const k = `${b.id} ${row} ${i}`, had = this.free.get(k); if (had !== undefined) return had; const p = this.at(b, i / STEPS * TAU, this.rad(b, row)); let d = p[0] < 24 || p[0] > W - 24 || p[1] < 74 || p[1] > H - 50 ? -1 : 60;
    for (const [l, t, r, u] of this.names) if (p[0] > l && p[0] < r && p[1] > t && p[1] < u) d = -1;
    for (const s of this.discs) d = Math.min(d, clear(s, p, 60) - 2); for (const s of this.hull) d = Math.min(d, clear(s, p, 60) - 6); for (const q of this.lanes) if (d > 0) d = Math.min(d, this.far(p, q) - SHIP - GAP); this.free.set(k, d); return d;
  }
  /** `fixed` are ships that stand elsewhere, `here` is the bearing a ship has now; it goes to the nearest free place, a new one to where there is most room. */
  sync(bodies: Body[], guests: Guest[], fixed: [THREE.Vector3, number][], here: (id: string, rad: number) => number | null) {
    this.measure(bodies); const want = new Map(guests.map(g => [g.id, g])); for (const [id, s] of this.seats) { const g = want.get(id); if (!g || g.w !== s.w || g.moving !== s.moving || g.a > s.a) this.seats.delete(id); }
    const taken: [P2, number][] = fixed.map(([p, a]) => [this.px(p), a]); for (const s of this.seats.values()) if (!s.moving) taken.push([this.at(this.bodies.get(s.w)!, s.ang, s.rad), s.a]);
    for (const g of guests) { if (this.seats.has(g.id)) continue; const b = this.bodies.get(g.w)!;
      if (g.moving) { const rad = this.inner.get(b.id)!, now = here(g.id, rad), on = [...this.seats.values()].filter(s => s.moving && s.w === g.w), need = (2 * SHIP + GAP) / this.scale(b) / rad; let ang = b.pos.x * .01, best = -99;
        for (let i = 0; i < STEPS; i++) { const a = i / STEPS * TAU, d = Math.min(3.2, ...on.map(s => turn(a, s.ang))), v = now === null ? d : d < need ? d - 9 : -turn(a, now); if (v > best + 1e-6) { best = v; ang = a; } } this.seats.set(g.id, { w: g.w, moving: true, ang, rad, a: g.a }); continue; }
      let seat: Seat | null = null; const now = here(g.id, 0); let spare: Seat | null = null, least = -999;
      for (let row = 0; row < ROWS && !seat; row++) { let best = -99; for (let i = 0; i < STEPS; i++) { const ang = i / STEPS * TAU, rad = this.rad(b, row), p = this.at(b, ang, rad); const hold = this.room(b, row, i) - g.a; let d = 99; for (const [q, a] of taken) d = Math.min(d, this.far(p, q) - a - g.a - GAP);
        const all = Math.min(hold, d); if (all > least) { least = all; spare = { w: g.w, moving: false, ang, rad, a: g.a }; } if (all < 0) continue; const v = now === null ? d : -turn(ang, now); if (v > best) { best = v; seat = { w: g.w, moving: false, ang, rad, a: g.a }; } } }
      seat ??= spare!; this.seats.set(g.id, seat); taken.push([this.at(b, seat.ang, seat.rad), g.a]); }
  }
  /** Pixels to one step on the map at a world. */
  private scale(b: Body) { return H / 2 / Math.tan(this.cam.fov * Math.PI / 360) / b.pos.distanceTo(this.cam.position); }
  /** How far out the ring of ships at work is. */
  reach(id: string) { return this.inner.get(id) ?? 0; }
}
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
