import * as THREE from 'three';

/** A way from `a` to `b` over the map that keeps off the picture of the centre, as short as can be. `room` says how far a point is from that picture, in pixels, on the map as it opens. */
export function route(a: THREE.Vector3, b: THREE.Vector3, room: (p: THREE.Vector3) => number, keep = 17): THREE.QuadraticBezierCurve3 {
  const mid = a.clone().lerp(b, .5), tight = (c: THREE.QuadraticBezierCurve3) => { let d = 99; for (let i = 1; i < 24; i++) d = Math.min(d, room(c.getPoint(i / 24))); return d; }; let best = new THREE.QuadraticBezierCurve3(a, mid, b), way = tight(best); if (way >= keep) return best;
  const all: THREE.QuadraticBezierCurve3[] = []; for (const r of [60, 90, 120, 150, 180, 220, 270]) for (let i = 0; i < 24; i++) all.push(new THREE.QuadraticBezierCurve3(a, new THREE.Vector3(Math.cos(i * Math.PI / 12) * r, 0, Math.sin(i * Math.PI / 12) * r), b));
  for (const { c } of all.map(c => ({ c, l: c.getLength() })).sort((x, y) => x.l - y.l)) { const d = tight(c); if (d >= keep) return c; if (d > way) { way = d; best = c; } } return best;
}

const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), yaw = (d: THREE.Vector3) => Math.atan2(d.x, d.z), ease = (x: number) => x * x * (3 - 2 * x);
/** A ship on its way over the map. One that lies still turns to its course first, for `turn` seconds; one that is moving bends into it at the pace it has. Then it flies nose first. `hop` marks a short way within one world's rings. */
export interface Trip { way: THREE.CubicBezierCurve3; t0: number; dur: number; turn: number; bow: number; pace: number; hop: boolean }
export interface Mover { pos: THREE.Vector3; bow: number; /** Map steps a second. */ speed: number; from: Trip | null }
const ahead = (a: number, L: number) => new THREE.Vector3(Math.sin(a) * L, 0, Math.cos(a) * L);
/** `end` is the way it will face there, so that it comes in along it. */
export function trip(m: Mover, q: THREE.QuadraticBezierCurve3, end: number | null, t0: number, dur: number, hop = false): Trip {
  const { v0: a, v1: c, v2: b } = q, L = Math.max(.5, Math.min(14, a.distanceTo(b) * .35)), going = m.speed > 1.5 && b.clone().sub(a).dot(ahead(m.bow, 1)) > 0, last = end === null ? b.clone().lerp(c, 2 / 3) : b.clone().sub(ahead(end, L)), first = going ? a.clone().add(ahead(m.bow, L)) : a.clone().lerp(c, 2 / 3);
  const way = new THREE.CubicBezierCurve3(a.clone(), first, last, b.clone()), d = Math.abs(near(yaw(first.clone().sub(a)) - m.bow)); return { way, t0, dur, turn: going || d < .05 ? 0 : .3 + .3 * d, bow: m.bow, pace: going ? Math.min(3, m.speed * dur / 3 / L) : 0, hop };
}
/** Moves a ship to `home`, or along its way there. Whenever it moves, it faces where it is going. */
export function fly(m: Mover, home: THREE.Vector3, face: number, t: number, dt: number) {
  const f = m.from, was = m.pos.clone(), moved = () => { const d = m.pos.clone().sub(was); m.speed = d.length() / Math.max(dt, .004); return d; }; if (f) {
    const s = t - f.t0, x = (s - f.turn) / f.dur; if (x <= 0) { m.pos.copy(f.way.v0); m.speed = 0; m.bow = f.bow + near(yaw(f.way.v1.clone().sub(f.way.v0)) - f.bow) * ease(f.turn ? Math.max(0, s / f.turn) : 1); return; }
    if (x < 1) { const u = ease(x) + f.pace * x * (1 - x) * (1 - x); m.pos.copy(f.way.getPoint(u)).addScaledVector(home.clone().sub(f.way.v3), u * u); const d = moved(); if (d.lengthSq() > 1e-8) { const by = near(yaw(d) - m.bow), most = 3.5 * dt; m.bow += Math.max(-most, Math.min(most, by)); } return; }
    m.from = null;
  }
  m.pos.copy(home); moved(); const d = near(face - m.bow); const most = 3.5 * dt; m.bow += Math.abs(d) < .02 ? d : m.speed > .1 ? Math.max(-most, Math.min(most, d)) : d * (1 - Math.exp(-dt * 1.6));
}
/** From one place to another on the rings of a world at `o`: round it, not through it. */
export function round(o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): THREE.QuadraticBezierCurve3 {
  const p = a.clone().sub(o), q = b.clone().sub(o), A = Math.atan2(p.z, p.x), d = near(Math.atan2(q.z, q.x) - A), r = (p.length() + q.length()) / 2 * Math.min(2, 1 / Math.max(.01, Math.cos(d / 2))); return new THREE.QuadraticBezierCurve3(a.clone(), new THREE.Vector3(Math.cos(A + d / 2) * r, 0, Math.sin(A + d / 2) * r).add(o), b.clone());
}
