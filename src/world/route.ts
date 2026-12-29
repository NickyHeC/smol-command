import * as THREE from 'three';

/** A way from `a` to `b` over the map that keeps off the picture of the centre, as short as can be. `room` says how far a point is from that picture, in pixels, on the map as it opens. */
export function route(a: THREE.Vector3, b: THREE.Vector3, room: (p: THREE.Vector3) => number, keep = 17): THREE.QuadraticBezierCurve3 {
  const mid = a.clone().lerp(b, .5), tight = (c: THREE.QuadraticBezierCurve3) => { let d = 99; for (let i = 1; i < 24; i++) d = Math.min(d, room(c.getPoint(i / 24))); return d; }; let best = new THREE.QuadraticBezierCurve3(a, mid, b), way = tight(best); if (way >= keep) return best;
  const all: THREE.QuadraticBezierCurve3[] = []; for (const r of [60, 90, 120, 150, 180, 220, 270]) for (let i = 0; i < 24; i++) all.push(new THREE.QuadraticBezierCurve3(a, new THREE.Vector3(Math.cos(i * Math.PI / 12) * r, 0, Math.sin(i * Math.PI / 12) * r), b));
  for (const { c } of all.map(c => ({ c, l: c.getLength() })).sort((x, y) => x.l - y.l)) { const d = tight(c); if (d >= keep) return c; if (d > way) { way = d; best = c; } } return best;
}
