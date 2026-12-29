/** Finds a clear spot for words beside what they name: off every drawing, off each other, on the screen. */
export type P2 = [number, number];
/** The outline of something drawn, on the screen. */
export interface Shape { p: P2[]; box: [number, number, number, number] }
export function outline(pts: (P2 | null)[]): Shape {
  const p = pts.filter((x): x is P2 => !!x).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l: P2[]) => { const o: P2[] = []; for (const q of l) { while (o.length > 1) { const a = o[o.length - 2], b = o[o.length - 1]; if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break; o.pop(); } o.push(q); } o.pop(); return o; };
  const h = [...half(p), ...half([...p].reverse())], xs = h.map(q => q[0]), ys = h.map(q => q[1]); return { p: h, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}
/** How far a point is outside an outline, up to `max`; less than nothing inside. */
export function clear({ p, box }: Shape, [x, y]: P2, max: number) {
  if (p.length < 3 || x < box[0] - max || x > box[2] + max || y < box[1] - max || y > box[3] + max) return max; let d = 1e9, inside = true;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], ex = b[0] - a[0], ey = b[1] - a[1], px = x - a[0], py = y - a[1]; if (ex * py - ey * px < 0) inside = false; const u = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey || 1))); d = Math.min(d, Math.hypot(px - ex * u, py - ey * u)); } return inside ? -d : Math.min(max, d);
}
type Box = [number, number, number, number]; const PAD = 9;
/** Spots at and round one, nearest first. */
export const around = (x: number, y: number): P2[] => [[x, y], ...[14, 28, 44, 64, 90, 120].flatMap(r => Array.from({ length: 8 }, (_, i): P2 => [x + Math.cos(i * Math.PI / 4) * r * 1.4, y + Math.sin(i * Math.PI / 4) * r]))];
/** Spots beside a round thing: `R` wide and `H` high from its middle. The side that faces `from`, where the lines come in, is tried last. */
export function beside(s: { x: number; y: number }, R: number, H: number, w: number, h: number, from: { x: number; y: number }): P2[] {
  const all: P2[] = [5, 16, 34, 60].flatMap((g): P2[] => { const r = s.x + R + 12 + g, l = s.x - R - 12 - g - w, t = s.y - H - 10 - g - h, b = s.y + H + 10 + g; return [[r, s.y - h / 2], [r, s.y - h * .15], [r, s.y - h * .85], [l, s.y - h / 2], [l, s.y - h * .15], [l, s.y - h * .85], [s.x - w * .35, b], [s.x, b], [s.x - w, b], [s.x - w * .35, t], [s.x, t], [s.x - w, t]]; });
  const d = Math.hypot(from.x - s.x, from.y - s.y) || 1, toward = (p: P2) => { const x = p[0] + w / 2 - s.x, y = p[1] + h / 2 - s.y; return (x * (from.x - s.x) + y * (from.y - s.y)) / d / Math.hypot(x, y) > .6; }; return [...all.filter(p => !toward(p)), ...all.filter(toward)];
}
/** Spots for the name of a ship that points down and to the right: the corner under its tail, under its nose, then over its back. `f` is its size, and nothing goes left of `min`. */
export function besideShip(s: { x: number; y: number }, f: number, w: number, h: number, min: number): P2[] {
  const at = (x: number, y: number): P2 => [Math.max(min, x), y]; return [at(s.x - w * .72, s.y + .36 * f + 10), at(s.x - w * .85, s.y + .36 * f + 6), at(s.x - w * .5, s.y + .62 * f + 10), at(s.x - w * .3, s.y + .72 * f + 10), at(s.x, s.y + .66 * f + 8), at(s.x + .3 * f, s.y + .5 * f + 8), at(s.x - w - .1 * f, s.y + .2 * f), at(s.x + .34 * f, s.y - .3 * f - h * .6), at(s.x + .1 * f, s.y - .5 * f - h), ...around(s.x - w / 2, s.y + .45 * f + 8)];
}
export class Placer {
  private at = new Map<string, { x: number; y: number; tx: number; ty: number; w: number; h: number }>(); private due = true; private taken: Box[] = []; private look = false; private held = false; private last = -9; private ease = 1; private shapes: Shape[] = []; private dots: [number, number, number][] = []; private room: Box = [0, 0, 0, 0];
  /** Something was added or changed: look again, though words move only if their spot is no longer good. */
  again() { this.due = true; }
  /** Looks for better spots five times a second, or with `hold` not at all; otherwise words only follow what they name. `room` is what may be used of the screen. */
  begin(now: number, dt: number, still: boolean, hold: boolean, room: Box, things: () => { shapes: Shape[]; dots: [number, number, number][] }) { this.look = this.due || !hold && (now - this.last > .2 || now < this.last); this.due = false; this.held = hold; if (this.look) { this.last = now; const t = things(); this.shapes = t.shapes; this.dots = t.dots; this.room = room; } this.taken = []; this.ease = still ? 1 : 1 - Math.exp(-dt * 7); }
  private cost(x: number, y: number, w: number, h: number) {
    let c = 0; const [l, t, r, b] = this.room; for (const o of [l - x, x + w - r, t - y, y + h - b]) if (o > 0) c += 3 * o + (o > 12 ? 60 + 9 * (o - 12) : 0); // the edge has a little room to spare, and past that the words would be cut off
    for (const o of this.taken) { const ox = Math.min(x + w, o[2]) - Math.max(x, o[0]) + 8, oy = Math.min(y + h, o[3]) - Math.max(y, o[1]) + 6; if (ox > 0 && oy > 0) c += 4 * Math.min(ox, oy); }
    for (const [px, py, r] of this.dots) { const dx = Math.max(x - px, 0, px - x - w), dy = Math.max(y - py, 0, py - y - h), d = Math.hypot(dx, dy); if (d < r + PAD) c += 2 * (r + PAD - d); }
    const nx = Math.max(2, Math.ceil(w / 26)), ny = Math.max(2, Math.ceil(h / 20)); for (const s of this.shapes) { if (x > s.box[2] + PAD || x + w < s.box[0] - PAD || y > s.box[3] + PAD || y + h < s.box[1] - PAD) continue; let worst = 0; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) worst = Math.max(worst, PAD - clear(s, [x + w * i / nx, y + h * j / ny], PAD)); c += 2 * worst; } return c;
  }
  /** The spot for these words: the first of `spots` that is clear, or the least bad one. They stay where they are while that is still good. */
  put(id: string, a: { x: number; y: number }, w: number, h: number, spots: P2[], others: { x: number; y: number }[] = []): P2 {
    // A name is nearer to its own ship or world than to any other.
    const off = (x: number, y: number, o: { x: number; y: number }) => Math.hypot(Math.max(x - o.x, 0, o.x - x - w), Math.max(y - o.y, 0, o.y - y - h)), cost = (x: number, y: number) => { const d = off(x, y, a); return this.cost(x, y, w, h) + others.reduce((c, o) => c + (off(x, y, o) < d + 6 ? 12 : 0), 0); };
    let p = this.at.get(id); if (this.look || !p || Math.abs(p.w - w) > 1 || Math.abs(p.h - h) > 1) {
      let best = spots[0], top = 1e9; for (let i = 0; i < spots.length && i * .5 < top; i++) { const c = cost(spots[i][0], spots[i][1]) * 5 + i * .5; if (c < top) { top = c; best = spots[i]; } }
      const now = p && cost(a.x + p.tx, a.y + p.ty) * 5; const far = p && Math.hypot(a.x + p.tx - best[0], a.y + p.ty - best[1]) > 90; if (!p) this.at.set(id, p = { x: best[0] - a.x, y: best[1] - a.y, tx: best[0] - a.x, ty: best[1] - a.y, w, h }); else if (this.held ? now! > top + 40 : now! > top + 1 || (far && top < 20)) { p.tx = best[0] - a.x; p.ty = best[1] - a.y; }
    }
    p.w = w; p.h = h; p.x += (p.tx - p.x) * this.ease; p.y += (p.ty - p.y) * this.ease; this.taken.push([a.x + p.tx, a.y + p.ty, a.x + p.tx + w, a.y + p.ty + h]); return [a.x + p.x, a.y + p.y];
  }
  /** Whether no words that have a spot are in the way here. */
  open(x: number, y: number, w: number, h: number) { return this.taken.every(o => x > o[2] || x + w < o[0] || y > o[3] || y + h < o[1]); }
  clear() { this.at.clear(); this.due = true; }
}
