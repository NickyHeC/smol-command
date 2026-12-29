import * as THREE from 'three'; import { h } from './dom.ts';
type Kids = Parameters<typeof h>[2][];
interface L { w?: number; h?: number; x?: number; y?: number; el: HTMLElement; seen: boolean }
/** Words that belong to a place in the picture. Built once, then only moved, so the browser never lays the page out again. */
export class Labels {
  el = h('div', { id: 'labels' }); private m = new Map<string, L>(); private v = new THREE.Vector3();
  /** Shows them all, from 0 to 1. At 0 they cannot be pressed or reached. */
  fade(a: number) { const o = a.toFixed(2); if (this.el.style.opacity !== o) { this.el.style.opacity = o; this.el.inert = a <= 0; } }
  /** A part of the window something else is using. */ hole: DOMRect | null = null; private l = 0; private r = 1e9;
  /** How much of the bottom the shortcuts take. */ low = 60;
  /** Words never slide under a panel: only the strip between these two is used. */
  begin(l = 0, r = innerWidth) { this.l = l; this.r = r; for (const l of this.m.values()) l.seen = false; }
  where(cam: THREE.PerspectiveCamera) { return (p: THREE.Vector3) => { this.v.copy(p).project(cam); const back = p.clone().sub(cam.position).dot(cam.getWorldDirection(new THREE.Vector3())) < 0; return { x: (this.v.x * .5 + .5) * innerWidth, y: (-this.v.y * .5 + .5) * innerHeight, z: back ? 2 : 0 }; }; }
  /** Where the words are now: left, top, right, bottom. */
  boxes() { const o: number[][] = []; for (const [id, l] of this.m) if (/^(w:|st$)/.test(id) && l.el.style.visibility !== 'hidden' && l.x !== undefined) { l.h ||= l.el.offsetHeight; o.push([l.x, l.y!, l.x + (l.w ?? 0), l.y! + l.h]); } return o; }
  /** How large the words are, once they have been drawn. */
  private sizes = new Map<string, [number, number]>();
  size(id: string): [number, number] { const l = this.m.get(id); if (!l) return this.sizes.get(id) ?? [150, 60]; l.w ||= l.el.offsetWidth; l.h ||= l.el.offsetHeight; const s: [number, number] = [l.w || 150, l.h || 60]; this.sizes.set(id, s); return s; }
  /** The window changed size, and with it the words. */ measure() { for (const l of this.m.values()) l.w = l.h = undefined; this.sizes.clear(); }
  width(id: string) { return this.m.get(id)?.w ?? 0; }
  put(id: string, x: number, y: number, a: number, kids: () => Kids, go?: () => void, hover?: (on: boolean) => void, cls = '') {
    if (y < 8 || y + (this.m.get(id)?.h || 18) > innerHeight - this.low) a = 0; // off the picture is out of the keyboard's way too
    const o0 = this.hole; if (o0 && x + 150 > o0.left && x < o0.right && y + 64 > o0.top && y < o0.bottom) a = 0;
    if (cls === 'ship') { const w = this.m.get(id)?.w ?? 190; x = Math.min(x, this.r - w - 12); }
    if (cls !== 'ship' && x < this.l - 4 || cls === 'ship' && x < this.l || x > this.r - (this.r < innerWidth ? 150 : 40)) a = 0; let l = this.m.get(id); if (!l) { const el = h(go ? 'button' : 'div', { cls: 'lab ' + cls, 'data-id': id, onclick: go, ...(hover ? { onpointerenter: () => hover(true), onpointerleave: () => hover(false), onfocus: () => hover(true), onblur: () => hover(false) } : {}) }, ...kids()); l = { el, seen: true }; this.m.set(id, l); this.el.append(el); }
    l.seen = true; l.w ||= l.el.offsetWidth; l.x = x; l.y = y; l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; const o = a < .02 ? '0' : a.toFixed(2); if (l.el.style.opacity !== o) { l.el.style.opacity = o; l.el.style.visibility = a < .02 ? 'hidden' : 'visible'; }
  }
  /** Marks these words as the ones the window is about. */ mark(id: string, on: boolean) { this.m.get(id)?.el.classList.toggle('on', on); }
  end() { for (const [id, l] of this.m) if (!l.seen) { l.el.remove(); this.m.delete(id); } }
  /** The facts changed: build the words again, and keep the keyboard where it was. */
  clear() { const f = (document.activeElement as HTMLElement)?.closest?.('#labels') ? (document.activeElement as HTMLElement).dataset.id : null; for (const l of this.m.values()) l.el.remove(); this.m.clear(); if (f) requestAnimationFrame(() => this.m.get(f)?.el.focus()); }
}
