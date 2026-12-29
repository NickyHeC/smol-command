import * as THREE from 'three';
import type { ShipVisual } from '../gfx/ship.ts';

/** A ship that belongs in front of a world. */
export interface Guest { id: string; craft: ShipVisual; adrift?: boolean; running?: boolean }
interface Entry { v: ShipVisual; k: number; pos: THREE.Vector3; quat: THREE.Quaternion; size: number; guest: Guest; on: boolean }
export const MOST = 15;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wave = (n: number, k: number) => Math.sin(n * 12.9898 + k * 78.233);
/**
 * While a world is looked at, its ships are shown large in front of it, where they can be read and pointed at.
 * This is an illustration: neither their size nor their places are true, and the ships themselves stay where they are.
 */
export class Stage {
  /** What is drawn in place of each ship. */ shown = new Map<string, Entry>(); center = V(); radius = 1; private key = '';
  /**
   * One tight wedge flying down and to the right, in the order given: the first leads. It keeps to the left two thirds of the free part of the picture, so the world shows beside it.
   * `eye` points from the world to the camera, which is `far` world sizes away; `room` is half the free width, in world sizes.
   */
  set(world: { p: THREE.Vector3; r: number; ring?: number }, eye: THREE.Vector3, far: number, room: number, guests: Guest[]) {
    const list = guests.slice(0, MOST), key = [world.p.x, eye.x, eye.y, room.toFixed(2), ...list.map(g => g.id + +!!g.adrift)].join(); if (key === this.key) return; this.key = key;
    // In front of the rings too, if it has any; closer to the eye means smaller, so they look the same size at every world.
    const z = Math.max(1.3, (world.ring ?? 0) * 1.02), r = world.r, n = list.length; let ranks = 1; while (ranks * (ranks + 1) / 2 < n) ranks++;
    const k = (far - z) / (far - 1.3) * r, fit = Math.min(1, room * .80) * (ranks > 4 ? .82 : 1), back = .43 * fit, out = .225 * fit, size = (ranks < 3 ? .200 : .165) * fit * k, A = .60, c = Math.cos(A), d = Math.sin(A);
    const right = V().crossVectors(V(0, 1, 0), eye).normalize(), up = V().crossVectors(eye, right), nose = right.clone().multiplyScalar(c).addScaledVector(up, -d).addScaledVector(eye, .30).normalize(), top = eye.clone().multiplyScalar(.74).addScaledVector(up, .67); top.addScaledVector(nose, -top.dot(nose)).normalize();
    const level = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(top, nose), top, nose));
    // Rank after rank, each one wider than the one ahead. The last rank fills from its two ends, so the wedge keeps its shape.
    const spots = list.map((g, i) => { let rank = 0, at = i; while (at > rank) at -= ++rank; const side = (at % 2 ? -1 : 1) * (rank - 2 * Math.floor(at / 2)) * out, along = -rank * back + wave(i, 1) * .012; return { x: along * c + side * d, y: -along * d + side * c - (g.adrift ? .03 : 0), along }; });
    const xs = spots.map(s => s.x), ys = spots.map(s => s.y), wide = Math.max(...xs) - Math.min(...xs), mid = Math.min(-room * .2, room / 3 - .12 - wide / 2), mx = (Math.min(...xs) + Math.max(...xs)) / 2 - mid, my = (Math.min(...ys) + Math.max(...ys)) / 2 - .07;
    for (const e of this.shown.values()) e.on = false; this.center.copy(world.p).addScaledVector(eye, z * r).addScaledVector(right, mid * k); this.radius = 1.3 * k;
    list.forEach((g, i) => {
      const s = spots[i], pos = world.p.clone().addScaledVector(eye, z * r + s.along * .22 * k).addScaledVector(right, (s.x - mx) * k).addScaledVector(up, (s.y - my) * k), quat = level.clone(); if (g.adrift) quat.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.05, -.22, .16)));
      const had = this.shown.get(g.id); this.shown.set(g.id, { v: had?.v ?? { ...g.craft, pos: g.craft.pos.clone(), quat: g.craft.quat.clone() }, k: 0, pos, quat, size, guest: g, on: true });
    });
  }
  /** Nobody is looked at now. */
  clear() { this.key = ''; for (const e of this.shown.values()) e.on = false; }
  /** Its places are set, and nothing is to be seen there yet. */
  get waiting() { return [...this.shown.values()].some(e => e.on && e.k <= 0); }
  /** Where a ship stands, without its slow bobbing. */
  spot(id: string) { return this.shown.get(id)?.pos; }
  get active() { return this.shown.size > 0; }
  /** They appear where they belong once the view is at `rest`, and are gone before it gets going again: none flies in or grows. */
  update(t: number, dt: number, still: boolean, rest: boolean) {
    for (const [id, e] of this.shown) {
      e.k = still ? +e.on : Math.max(0, Math.min(1, e.k + (!e.on ? -dt / .25 : rest ? dt / .5 : 0))); if (!e.on && e.k <= 0) { this.shown.delete(id); continue; }
      const c = e.guest.craft, v = e.v, s = c.seed, run = e.guest.running; Object.assign(v, { cls: c.cls, livery: c.livery, lights: c.lights, engine: run ? still ? .8 : .8 + .06 * Math.sin(t * 7 + s) : c.engine, solid: e.k * e.k * (3 - 2 * e.k), beacon: e.k < 1 ? [0, 0, 0] : c.beacon, visible: c.visible, scale: e.size });
      v.quat.copy(e.quat); v.pos.copy(e.pos); if (!still) v.pos.y += Math.sin(t * .35 + s) * .035 * e.size;
    }
  }
  /** What words have to keep clear of: nose, middle and tail of every ship, on the screen. */
  dots(where: (p: THREE.Vector3) => { x: number; y: number; z: number }, cam: THREE.Camera, px: number) { const F = V(); return [...this.shown.values()].flatMap(({ v, pos }) => { F.set(0, 0, 1).applyQuaternion(v.quat); const f = v.scale / pos.distanceTo(cam.position) * px; return ([[.6, .10], [.1, .26], [-.45, .42]] as const).map(([z, r]): [number, number, number] => { const s = where(pos.clone().addScaledVector(F, z * v.scale)); return [s.x, s.y, r * f]; }); }); }
  /** From left to right on the screen, which is the order names are placed in: those at the edge have the fewest spots. */
  across(cam: THREE.Camera) { const X = V().setFromMatrixColumn(cam.matrixWorld, 0); return [...this.shown].sort((a, b) => a[1].pos.dot(X) - b[1].pos.dot(X)); }
  /** The ship as it is drawn now. */ at<T extends ShipVisual>(id: string, c: T): ShipVisual { return this.shown.get(id)?.v ?? c; }
}
