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
/** Spots beside a round thing, `R` wide and `H` high from its middle: all the way round it, and at a few distances. */
export const beside = (s: { x: number; y: number }, R: number, H: number, w: number, h: number): P2[] => [4, 12, 24, 40, 60].flatMap(g => Array.from({ length: 24 }, (_, i): P2 => { const a = i / 12 * Math.PI, c = Math.cos(a), n = Math.sin(a), side = (v: number, z: number) => Math.abs(v) < .2 ? -z / 2 : v > 0 ? 0 : -z; return [s.x + c * (R + g) + side(c, w) - (Math.abs(c) < .75 && Math.abs(c) >= .2 ? Math.sign(c) * w * .3 : 0), s.y + n * (H + g) + side(n, h)]; }));
/** A name to place: its size, what it names (`a`, and `r` from its middle to its edge), where it may go, and what else it could be taken for. */
export interface Name { id: string; a: { x: number; y: number }; r: number; w: number; h: number; spots: P2[]; others: { x: number; y: number }[] }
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
  /** Finds spots for several names at once, so that none is left with only what the others did not want. Never two on each other if it can be helped, then each close to its own. */
  plan(names: Name[]): P2[] {
    if (this.look || names.some(n => { const p = this.at.get(n.id); return !p || Math.abs(p.w - n.w) > 1 || Math.abs(p.h - n.h) > 1; })) {
      const gap = (x: number, y: number, n: Name, o: { x: number; y: number }) => Math.hypot(Math.max(x - o.x, 0, o.x - x - n.w), Math.max(y - o.y, 0, o.y - y - n.h));
      const all = names.map(n => { const [l, , r] = this.room, near = n.spots.map(([x, y]): P2 => [Math.max(l, Math.min(r - n.w, x)), y]), p = this.at.get(n.id), spots = p ? [[n.a.x + p.tx, n.a.y + p.ty] as P2, ...near] : near; return { n, now: !!p, spots, cost: spots.map(([x, y]) => { const d = gap(x, y, n, n.a); return 5 * this.cost(x, y, n.w, n.h) + 3 * Math.max(0, d - n.r) + n.others.reduce((c, o) => c + (gap(x, y, n, o) < d + 3 ? 450 : 0), 0); }) }; });
      const hit = (i: number, p: P2, j: number, q: P2) => { const a = names[i], b = names[j], x = Math.min(p[0] + a.w, q[0] + b.w) - Math.max(p[0], q[0]) + 8, y = Math.min(p[1] + a.h, q[1] + b.h) - Math.max(p[1], q[1]) + 5; return x <= 0 || y <= 0 ? 0 : (x > 6 && y > 3 ? 500 : 0) + 20 * Math.min(x, y); };
      const total = (pick: number[]) => pick.reduce((c, k, i) => c + all[i].cost[k] + pick.reduce((d, m, j) => j < i ? d + hit(i, all[i].spots[k], j, all[j].spots[m]) : d, 0), 0);
      // Each in turn takes its best spot among the others, until nobody moves. It starts from several orders and keeps the best end.
      let best: number[] = [], top = 1e9; const order = names.map((_, i) => i); for (let go = 0; go < 2 * names.length; go++) {
        const turn = [...order.slice(go % names.length), ...order.slice(0, go % names.length)]; if (go >= names.length) turn.reverse(); const pick = names.map(() => -1);
        for (let round = 0; round < 8; round++) { let moved = false; for (const i of turn) { let k = pick[i], low = 1e9; all[i].spots.forEach((p, m) => { let c = all[i].cost[m]; for (let j = 0; j < pick.length && c < low; j++) if (j !== i && pick[j] >= 0) c += hit(i, p, j, all[j].spots[pick[j]]); if (c < low - .01) { low = c; k = m; } }); if (k !== pick[i]) { pick[i] = k; moved = true; } } if (!moved) break; }
        const c = total(pick); if (c < top) { top = c; best = pick; } }
      const stay = all.every(o => o.now) && total(names.map(() => 0)) <= top + (this.held ? 150 : 15);
      names.forEach((n, i) => { const [x, y] = all[i].spots[stay ? 0 : best[i]], tx = x - n.a.x, ty = y - n.a.y, p = this.at.get(n.id); if (p) Object.assign(p, { tx, ty, w: n.w, h: n.h }); else this.at.set(n.id, { x: tx, y: ty, tx, ty, w: n.w, h: n.h }); });
    }
    return names.map(n => { const p = this.at.get(n.id)!; p.x += (p.tx - p.x) * this.ease; p.y += (p.ty - p.y) * this.ease; const x = n.a.x + p.tx, y = n.a.y + p.ty; this.taken.push([x, y, x + n.w, y + n.h]); return [n.a.x + p.x, n.a.y + p.y]; });
  }
  /** Whether no words that have a spot are in the way here. */
  open(x: number, y: number, w: number, h: number) { return this.taken.every(o => x > o[2] || x + w < o[0] || y > o[3] || y + h < o[1]); }
  clear() { this.at.clear(); this.due = true; }
}
