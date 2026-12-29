import * as THREE from 'three';
import { clear, outline, type P2, type Shape } from '../ui/place.ts';

/** A world as the map draws it. `belt` is how far its own rings reach, if it has any, `collar` from where to where the marks round it do, and `turn` how both lie. */
export interface Body { id: string; pos: THREE.Vector3; r: number; belt: number; collar: [number, number]; turn: THREE.Quaternion }
/** A ship that needs a place: at which world, whether it flies, and how much room it takes. */
export interface Guest { id: string; w: string; moving: boolean; a: number; /** Who gets the inner rings: the lowest. */ first: number }
export interface Seat { w: string; moving: boolean; row: number; ang: number; rad: number; a: number; first: number }

const TAU = Math.PI * 2, W = 1440, H = 860, FINE = 360, ROWS = 9, FLAT = 1.9, SHIP = 10, GAP = 6;
type Grid = { n: number; turn: number; open: number[] };
/** Ships stand round their world on close, even rings. Ships at work fly on the innermost one; the others keep still on the rings outside it, or start at the innermost when nobody is at work.
 *  Places are measured on the map as it opens: no ship that stands covers a world, the centre or another ship, or lies under its world's rings or on the marks round it. Those that fly pass in front of their world and behind it. */
export class Orbits {
  seats = new Map<string, Seat>(); private cam: THREE.PerspectiveCamera; private hull: Shape[]; private key = ''; private bodies = new Map<string, Body>(); private discs: Shape[] = []; private balls: Shape[] = []; private masks = new Map<string, boolean[]>(); private grids = new Map<string, Grid>(); private was = new Map<string, string>();
  constructor(cam: THREE.PerspectiveCamera, hull: Shape[]) { this.cam = cam; this.hull = hull; }
  private px(p: THREE.Vector3): P2 { const q = p.clone().project(this.cam); return [(q.x * .5 + .5) * W, (-q.y * .5 + .5) * H]; }
  private at(b: Body, ang: number, rad: number) { return this.px(new THREE.Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad).add(b.pos)); }
  /** Distance as if seen from straight above, which is how flat a drawn ship lies. */
  private far(p: P2, q: P2) { return Math.hypot(p[0] - q[0], (p[1] - q[1]) * FLAT); }
  private disc(b: Body, belt: boolean) { const X = new THREE.Vector3().setFromMatrixColumn(this.cam.matrixWorld, 0), Y = new THREE.Vector3().setFromMatrixColumn(this.cam.matrixWorld, 1), pts: P2[] = []; for (let i = 0; i < 48; i++) { const c = Math.cos(i / 48 * TAU), s = Math.sin(i / 48 * TAU); pts.push(this.px(b.pos.clone().addScaledVector(X, c * b.r).addScaledVector(Y, s * b.r))); if (belt && b.belt > b.r) pts.push(this.px(new THREE.Vector3(c, 0, s).multiplyScalar(b.belt).applyQuaternion(b.turn).add(b.pos))); } return outline(pts); }
  /** Pixels to one step on the map at a world. */
  private scale(b: Body) { return H / 2 / Math.tan(this.cam.fov * Math.PI / 360) / b.pos.distanceTo(this.cam.position); }
  /** The rings: the first just outside the collar of ticks, each next one a ship's width farther out. */
  private rad(b: Body, ring: number) { return Math.max(b.r * 1.3, b.r + 6) + (SHIP * .8 + ring * (SHIP * 2 + 1)) / this.scale(b); }
  /** Whether a ship here lies wholly in front of its world's own rings, or clear of them. */
  private above(b: Body, ang: number, rad: number) {
    const reach = Math.max(b.belt, b.collar[1]), n = new THREE.Vector3(0, 1, 0).applyQuaternion(b.turn), p = new THREE.Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad), eye = this.cam.position.clone().sub(b.pos), side = Math.sign(eye.dot(n)), up = p.dot(n) * side, ship = SHIP * 1.4 / this.scale(b);
    const d = p.clone().sub(eye), hit = eye.clone().addScaledVector(d, -eye.dot(n) / d.dot(n)).length(); return hit > reach + ship || up > ship * Math.sqrt(1 - n.y * n.y);
  }
  /** The marks round a world as they are seen: what its globe does not hide of them. */
  private marks(b: Body) {
    const eye = this.cam.position.clone().sub(b.pos), out: P2[] = []; for (const r of [b.collar[0], (b.collar[0] + b.collar[1]) / 2, b.collar[1]]) for (let i = 0; i < 120; i++) { const p = new THREE.Vector3(Math.cos(i / 120 * TAU) * r, 0, Math.sin(i / 120 * TAU) * r).applyQuaternion(b.turn), d = p.clone().sub(eye).normalize(), t = -eye.dot(d); if (eye.clone().addScaledVector(d, t).length() > b.r || p.distanceTo(eye) < t) out.push(this.px(p.add(b.pos))); }
    return out;
  }
  /** Where along a ring a ship can be seen, for all that never moves. */
  private mask(b: Body, ring: number) {
    const k = `${b.id} ${ring}`, had = this.masks.get(k); if (had) return had; const rad = this.rad(b, ring), own = [...this.bodies.keys()].indexOf(b.id), marks = this.marks(b);
    const m = Array.from({ length: FINE }, (_, i) => { const a = i / FINE * TAU, p = this.at(b, a, rad); if (p[0] < 24 || p[0] > W - 24 || p[1] < 74 || p[1] > H - 50) return false;
      return this.above(b, a, rad) && marks.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) > SHIP) && this.discs.every((s, j) => clear(j === own ? this.balls[j] : s, p, 40) > (j === own ? SHIP * .8 : SHIP + 2)) && this.hull.every(s => clear(s, p, 40) > SHIP + 6); }); this.masks.set(k, m); return m;
  }
  /** `n` even places on a ring of which at least `m` are open, as few open ones to spare as can be; with none like that, the most there are. */
  private grid(b: Body, ring: number, m: number, a: number, taken: [P2, number][]): Grid {
    const rad = this.rad(b, ring), mask = this.mask(b, ring), most = Math.max(1, Math.floor(TAU * rad * this.scale(b) / (2 * a + GAP))), free = mask.map((ok, i) => { if (!ok) return false; const p = this.at(b, i / FINE * TAU, rad); return taken.every(([q, z]) => this.far(p, q) > z + a); }); let best: Grid = { n: 1, turn: 0, open: [] }, spare = 1e9;
    for (let n = Math.min(m, most); n <= most; n++) for (let t = 0; t < 12; t++) { const turn = t / 12 / n * TAU, open: number[] = []; for (let i = 0; i < n; i++) if (free[Math.round((i / n + turn / TAU) * FINE) % FINE]) open.push(i); const left = open.length - m; if (left >= 0 ? left < spare : spare === 1e9 && open.length > best.open.length) { best = { n, turn, open }; if (left >= 0) spare = left; } if (!spare) return best; }
    return best;
  }
  /** `fixed` are ships that stand elsewhere, `here` is the bearing a ship has now. A world is laid out again only when its own ships change, and then each goes to the nearest place. */
  sync(bodies: Body[], guests: Guest[], fixed: [THREE.Vector3, number][], here: (id: string, rad: number) => number | null) {
    const key = bodies.map(b => b.id).join(); if (key !== this.key) { this.key = key; for (const m of [this.seats, this.masks, this.grids, this.was]) m.clear(); this.bodies = new Map(bodies.map(b => [b.id, b])); this.discs = bodies.map(b => this.disc(b, true)); this.balls = bodies.map(b => this.disc(b, false)); }
    for (const b of bodies) {
      const own = guests.filter(g => g.w === b.id), sig = own.map(g => `${g.id}${g.moving}${g.a}`).sort().join(); if (sig === this.was.get(b.id)) continue; this.was.set(b.id, sig);
      const old = new Map([...this.seats].filter(([id, s]) => s.w === b.id || own.some(g => g.id === id))); for (const id of old.keys()) this.seats.delete(id);
      const taken: [P2, number][] = fixed.map(([p, a]) => [this.px(p), a]); for (const s of this.seats.values()) if (!s.moving) taken.push([this.at(this.bodies.get(s.w)!, s.ang, s.rad), s.a]);
      const fly = own.filter(g => g.moving), base = fly.length ? 1.45 : 0; // a little more room beside ships that move
      this.place(b, fly, 0, 0, { n: fly.length, turn: b.pos.x * .01, open: fly.map((_, i) => i) }, here, true);
      // Those that stand: each stays on its ring while there is room; the ones that find none go one ring out.
      let rows: Guest[][] = Array.from({ length: ROWS + 1 }, () => []); for (const g of own) if (!g.moving) { const o = old.get(g.id); rows[o && !o.moving && o.w === b.id && o.first === g.first ? o.row : 0].push(g); }
      if (rows.findIndex(r => !r.length) >= 0 && rows.some((r, i) => i && r.length && r.length + rows[i - 1].length <= this.grid(b, base + i - 1, 999, SHIP, taken).open.length)) rows = [rows.flat(), ...rows.map(() => [])];
      for (let i = 0; i < ROWS; i++) { let r = rows[i]; if (!r.length) continue; r.sort((x, y) => x.first - y.first || Number(old.has(y.id)) - Number(old.has(x.id)) || (x.id < y.id ? -1 : 1)); let a = Math.max(...r.map(g => g.a)); const cap = this.grid(b, base + i, 999, a, taken).open.length; if (r.length > cap && i < ROWS - 1) { rows[i + 1].push(...r.splice(cap)); a = Math.max(SHIP, ...r.map(g => g.a)); } if (!r.length) continue;
        const k = `${b.id} ${base + i} ${a}`, had = this.grids.get(k), grid = had && had.open.length >= r.length && had.open.length <= r.length + 2 ? had : this.grid(b, base + i, r.length, a, taken); this.grids.set(k, grid); this.place(b, r, i, base + i, grid, here, false); for (const g of r) { const s = this.seats.get(g.id)!; taken.push([this.at(b, s.ang, s.rad), s.a]); } }
    }
  }
  private place(b: Body, l: Guest[], row: number, ring: number, g: Grid, here: (id: string, rad: number) => number | null, moving: boolean) {
    const rad = this.rad(b, ring), left = g.open.map(i => g.turn + i / g.n * TAU), at = new Map<string, number>(), now = new Map(l.map(x => [x.id, here(x.id, moving ? rad : 0)]));
    if (moving) { const lead = l.find(x => now.get(x.id) !== null); if (lead) left.forEach((_, i) => { left[i] = now.get(lead.id)! + i / g.n * TAU; }); }
    const pairs = l.flatMap(x => now.get(x.id) === null ? [] : left.map((a, i) => [turn(a, now.get(x.id)!), x.id, i] as const)).sort((p, q) => p[0] - q[0]), used = new Set<number>(); for (const [, id, i] of pairs) if (!at.has(id) && !used.has(i)) { at.set(id, left[i]); used.add(i); }
    const rest = left.filter((_, i) => !used.has(i)); for (const x of l) { const ang = at.get(x.id) ?? rest.shift() ?? 0; this.seats.set(x.id, { w: b.id, moving, row, ang, rad, a: x.a, first: x.first }); }
  }
}
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
