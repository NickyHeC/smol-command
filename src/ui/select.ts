import * as THREE from 'three';
import { CLASSES, type ShipClass } from '../gfx/fleet-classes.ts';
import type { ShipVisual } from '../gfx/ship.ts';
import { h } from './dom.ts';

/** The outermost points of each kind of ship, looked at from all sides. */
const ends = new Map<ShipClass, THREE.Vector3[]>();
function endsOf(cls: ShipClass) {
  let l = ends.get(cls); if (l) return l; const p = CLASSES[cls].build().build().getAttribute('position'), v = new THREE.Vector3(), n = 60, far = Array(n).fill(-1e9), to = Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)); }); l = to.map(() => new THREE.Vector3());
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p as THREE.BufferAttribute, i); to.forEach((d, k) => { const x = v.dot(d); if (x > far[k]) { far[k] = x; l![k].copy(v); } }); } ends.set(cls, l); return l;
}
/** Four corners round the ship that is selected. They say which one the window is about; the view stays where it is. */
export class Selection {
  el = h('div', { cls: 'sel', hidden: true, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')); private id = '';
  /** Round this ship, or round none. */
  put(id: string, v: ShipVisual | null, at: (p: THREE.Vector3) => { x: number; y: number; z: number }) {
    const p = v?.visible && v.solid > .5 ? endsOf(v.cls).map(e => at(e.clone().multiplyScalar(v.scale).applyQuaternion(v.quat).add(v.pos))) : []; if (!p.length || p.some(q => q.z > 1)) { this.el.hidden = true; this.id = ''; return; }
    const xs = p.map(q => q.x), ys = p.map(q => q.y), l = Math.min(...xs) - 7, t = Math.min(...ys) - 7, w = Math.max(28, Math.max(...xs) + 7 - l), k = Math.max(28, Math.max(...ys) + 7 - t);
    if (this.id !== id) { this.id = id; this.el.classList.remove('in'); void this.el.offsetWidth; this.el.classList.add('in'); } this.el.hidden = false; Object.assign(this.el.style, { transform: `translate(${l.toFixed(1)}px,${t.toFixed(1)}px)`, width: w.toFixed(1) + 'px', height: k.toFixed(1) + 'px' });
  }
}
