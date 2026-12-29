import * as THREE from 'three';
/**
 * Kit-bashing. Parts are appended to one buffer, so a whole station is a handful of draws.
 * Every face carries its own surface coordinates in world units, so plates, rivets and windows are the
 * same real size everywhere. Every hard edge is a real chamfer: that is what catches the sun and sells scale.
 */
export const MAT = { hull: 0, dark: 1, foil: 2, radiator: 3, windows: 4, lamp: 5, bare: 6, paint: 7, nozzle: 8, glass: 9, garden: 10 } as const;
export type Mat = (typeof MAT)[keyof typeof MAT];
type V3 = [number, number, number];

export function rng(seed: number) { let s = seed * 7919 + 13; return () => ((s = (s * 48271) % 2147483647) / 2147483647); }

export class Kit {
  static detail = 1; // below 1, curved parts are built from fewer pieces, for things seen from far away
  p: number[] = []; ln: number[] = []; linesOn = false; n: number[] = []; uv: number[] = []; a: number[] = []; idx: number[] = []; private m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = []; part = 0; private v = new THREE.Vector3(); private nm = new THREE.Matrix3();
  /** Chart lines: the drawing of the part, kept apart from its solid. */
  line(a: V3, b: V3) { const w = this.v.set(...a).applyMatrix4(this.m); this.ln.push(w.x, w.y, w.z); w.set(...b).applyMatrix4(this.m); this.ln.push(w.x, w.y, w.z); return this; }
  poly(pts: V3[], close = false) { for (let i = 0; i < pts.length - 1; i++) this.line(pts[i], pts[i + 1]); if (close) this.line(pts[pts.length - 1], pts[0]); return this; }
  lineGeo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.ln, 3)); return g; }
  /**
   * The family shape: a swept arrowhead with a sharp chine. s runs from the centre line to the tip, v from the leading edge back.
   * L length to the tip's trailing edge, C length on the centre line (C < L leaves the notch of an arrowhead), W half width, H and D height above and depth below.
   */
  blade(o: { L: number; C: number; W: number; H: number; D: number; b?: number; c?: number; p?: number; g?: number; skin?: Mat; edge?: Mat; belly?: Mat; tail?: Mat | null; tone?: number; nu?: number; nv?: number; edgeW?: number; lines?: boolean; tailTone?: number; half?: boolean }) {
    this.part++; const { L, C, W, H, D } = o, b = o.b ?? 1.18, c = o.c ?? 1.15, pw = o.p ?? 1.5, gg = o.g ?? .62, nu = Math.max(5, Math.round((o.nu ?? 26) * Kit.detail)), nv = Math.max(5, Math.round((o.nv ?? 30) * Kit.detail)), skin = o.skin ?? 0, edge = o.edge ?? 6, belly = o.belly ?? skin, eW = o.edgeW ?? .10;
    const zl = (s: number) => L / 2 - L * Math.pow(s, 1 / b), zt = (s: number) => L / 2 - C - (L - C) * Math.pow(s, c);
    const P = (s: number, v: number, top: boolean, side: number): V3 => { const a = zl(s), z = a + (zt(s) - a) * v; const f = Math.pow(Math.sin(Math.PI / 2 * Math.pow(Math.max(v, 0), gg)), .9); const h = Math.pow(Math.max(1 - s, 0), pw) * f; const lip = .014 * W * Math.min(1, v * 14); return [side * s * W, top ? h * H + lip : -h * D - lip, z]; };
    const N = (s: number, v: number, top: boolean, side: number): V3 => { const e = 1e-3; const s0 = Math.max(0, s - e), s1 = Math.min(1 - 1e-4, s + e), v0 = Math.max(.002, v - e), v1 = Math.min(1, v + e); const A = P(s1, v, top, side), B = P(s0, v, top, side), E = P(s, v1, top, side), F = P(s, v0, top, side); const x = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], y = [E[0] - F[0], E[1] - F[1], E[2] - F[2]]; let n: V3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; if ((n[1] > 0) !== top) n = [-n[0], -n[1], -n[2]]; if (s < .01) n[0] = 0; return n; };
    const su = (i: number) => { const x = i / nu; return x * (1.18 - .18 * x); }, sv = (j: number) => Math.pow(j / nv, 1.5); const jit = 0, t = o.tone ?? 0, sides = o.half ? [1] : [-1, 1];
    for (const side of sides) for (const top of [true, false]) for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const s0 = su(i) * .9995, s1 = su(i + 1) * .9995, v0 = sv(j), v1 = sv(j + 1); const nearEdge = v1 * (zl(s0) - zt(s0)) < eW * L * .5 || s1 > .985; const m = nearEdge ? edge : top ? skin : belly; const q: [number, number][] = [[s0, v0], [s1, v0], [s1, v1], [s0, v1]]; const id = q.map(([s, v]) => { const a = P(s, v, top, side), n = N(s, Math.max(v, .004), top, side); return this.vert(a[0], a[1], a[2], n[0], n[1], n[2], s * W * 1.0 + jit + (top ? 0 : 7.7), a[2] + jit, m, 0, t); }); this.idx.push(id[0], id[1], id[2], id[0], id[2], id[3]);
    }
    if (o.tail !== null) for (const side of sides) for (let i = 0; i < nu; i++) { const s0 = su(i) * .9995, s1 = su(i + 1) * .9995; const a = P(s0, 1, true, side), e = P(s1, 1, true, side), f = P(s1, 1, false, side), h = P(s0, 1, false, side); this.quad(side > 0 ? a : e, side > 0 ? e : a, side > 0 ? f : h, side > 0 ? h : f, o.tail ?? 1, 0, o.tailTone ?? 0); }
    if (o.lines !== false) { const S = [0, .25, .5, .75, 1]; for (const top of [true, false]) { for (const side of sides) { const le: V3[] = [], te: V3[] = []; for (let i = 0; i <= 24; i++) { const s = i / 24 * .9995; le.push(P(s, 0, top, side)); te.push(P(s, 1, top, side)); } if (top) this.poly(le); this.poly(te); for (const s of S.slice(top ? 1 : 2, 4)) { const l: V3[] = []; for (let j = 0; j <= 14; j++) l.push(P(s, Math.pow(j / 14, 1.5), top, side)); this.poly(l); } } const r: V3[] = []; for (let j = 0; j <= 18; j++) r.push(P(0, Math.pow(j / 18, 1.5), top, 1)); this.poly(r); for (const v of [.35, .68]) { const l: V3[] = []; for (let i = o.half ? 0 : -16; i <= 16; i++) l.push(P(Math.abs(i) / 16 * .9995, v, top, i < 0 ? -1 : 1)); this.poly(l); } } }
    return this;
  }
  /** The leading edge of a blade as a path from nose to tip, pulled in by `inset`. */
  static edge(o: { L: number; W: number; b?: number }, side: number, n = 40, inset = 0, s1 = .995): V3[] { const r: V3[] = []; for (let i = 0; i <= n; i++) { const s = Math.pow(i / n, 1.4) * s1; r.push([side * Math.max(0, s * o.W - inset), 0, o.L / 2 - o.L * Math.pow(s, 1 / (o.b ?? 1.18)) - inset * .6]); } return r; }
  /** An upright strip along a path, surface measured along it: decks of windows, glass brows, trenches. `lean` tips the top inward. */
  wall(path: V3[], h: number, mat: Mat, o: { tone?: number; lean?: number; vo?: number } = {}) { this.part++; let run = 0; const lean = o.lean ?? 0; for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1], L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L < 1e-5) continue; const l = (p: V3): V3 => [p[0] - Math.sign(p[0]) * Math.min(lean, Math.abs(p[0])), p[1] + h, p[2] - lean * .5]; this.quad(a, b, l(b), l(a), mat, 0, o.tone ?? 0, run, o.vo ?? 0); run += L; } return this; }
  push(t: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s = 1) { this.stack.push(this.m.clone()); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...t), q, new THREE.Vector3(s, s, s))); this.nm.getNormalMatrix(this.m); return this; }
  pop() { this.m.copy(this.stack.pop()!); this.nm.getNormalMatrix(this.m); return this; }
  at(t: V3, r: V3, f: () => void, s = 1) { this.push(t, r, s); f(); this.pop(); }
  /** aux: material, part id, wear, tone */
  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, mat: Mat, wear: number, tone: number) {
    const w = this.v.set(x, y, z).applyMatrix4(this.m); this.p.push(w.x, w.y, w.z); w.set(nx, ny, nz).applyMatrix3(this.nm).normalize(); this.n.push(w.x, w.y, w.z); this.uv.push(u, v); this.a.push(mat, this.part, wear, tone); return this.p.length / 3 - 1;
  }
  quad(a: V3, b: V3, c: V3, d: V3, mat: Mat, wear = 0, tone = 0, uo = 0, vo = 0) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const L1 = Math.hypot(...e1 as V3), L2 = Math.hypot(...e2 as V3);
    const i = this.vert(...a, nx, ny, nz, uo, vo, mat, wear, tone); this.vert(...b, nx, ny, nz, uo + L1, vo, mat, wear, tone); this.vert(...c, nx, ny, nz, uo + L1, vo + L2, mat, wear, tone); this.vert(...d, nx, ny, nz, uo, vo + L2, mat, wear, tone); this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Box centred on the current origin. `b` is the chamfer; 0 leaves it out. `faces` picks a material per face: +x -x +y -y +z -z. */
  box(sx: number, sy: number, sz: number, mat: Mat = 0, b = Math.min(sx, sy, sz) * .07, o: { tone?: number; faces?: (Mat | null)[]; taper?: [number, number] } = {}) {
    this.part++; const h = [sx / 2, sy / 2, sz / 2], t = o.tone ?? 0, F = o.faces ?? [], tp = o.taper ?? [1, 1]; const jit = 0;
    const P = (s: V3, inset: number): V3 => { const k = s[2] > 0 ? tp : [1, 1]; const q: V3 = [0, 0, 0]; for (let i = 0; i < 3; i++) q[i] = s[i] * (h[i] * (i < 2 ? k[i] : 1) - (i === inset ? 0 : b)); return q; };
    const faces: [number, V3, V3, V3, V3][] = [[0, [1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [0, [-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [1, [-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [1, [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], [2, [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [2, [1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]];
    faces.forEach(([ax, A, B, C, D], i) => { const fm = F[i] === undefined ? mat : F[i]; if (fm === null) return; this.quad(P(A, ax), P(B, ax), P(C, ax), P(D, ax), fm as Mat, 0, t, jit, jit * .7); });
    if (b > 0) {
      for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, w = (ax + 2) % 3; for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) { const mk = (e: number, ins: number) => { const s: V3 = [0, 0, 0]; s[ax] = e; s[u] = s1; s[w] = s2; return P(s, ins); }; const q = [mk(-1, u), mk(1, u), mk(1, w), mk(-1, w)] as V3[]; if (s1 * s2 > 0) this.quad(q[0], q[1], q[2], q[3], mat, 1, t); else this.quad(q[3], q[2], q[1], q[0], mat, 1, t); } }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const s: V3 = [x, y, z]; const A = P(s, 0), B = P(s, 1), C = P(s, 2); const flip = x * y * z < 0; this.quad(A, flip ? C : B, flip ? B : C, A, mat, 1, t); }
    }
    return this;
  }
  /** Surface of revolution along +z. profile: [z, r, material?][]; hard edges between points. */
  lathe(profile: [number, number, Mat?][], seg = 32, mat: Mat = 0, o: { tone?: number; a0?: number; a1?: number; smooth?: boolean; caps?: boolean } = {}) {
    this.part++; if (o.smooth !== false) seg = Math.max(5, Math.round(seg * Kit.detail)); const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, t = o.tone ?? 0, sm = o.smooth ?? true; let run = 0; const jit = 0;
    for (let k = 0; k < profile.length - 1; k++) {
      const [z0, r0] = profile[k], [z1, r1, mm] = profile[k + 1]; const dz = z1 - z0, dr = r1 - r0, L = Math.hypot(dz, dr); if (L < 1e-6) continue; const nr = dz / L, nz = -dr / L; const wear = L < Math.max(r0, r1) * .09 ? 1 : 0; const R = Math.max(r0, r1, .001); const base = this.p.length / 3; const mt = mm ?? mat;
      for (let i = 0; i <= seg; i++) {
        const f = a0 + (a1 - a0) * i / seg; if (sm) { const c = Math.cos(f), s = Math.sin(f); this.vert(c * r0, s * r0, z0, c * nr, s * nr, nz, f * R + jit, run + jit, mt, wear, t); this.vert(c * r1, s * r1, z1, c * nr, s * nr, nz, f * R + jit, run + L + jit, mt, wear, t); if (i < seg) { const j = base + i * 2; this.idx.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); } }
        else if (i < seg) { const g = a0 + (a1 - a0) * (i + 1) / seg; const q = (an: number, r: number, z: number): V3 => [Math.cos(an) * r, Math.sin(an) * r, z]; this.quad(q(f, r0, z0), q(g, r0, z0), q(g, r1, z1), q(f, r1, z1), mt, wear, t, i * R * (a1 - a0) / seg + jit, run + jit); }
      } run += L;
    } return this;
  }
  cyl(r: number, len: number, seg = 24, mat: Mat = 0, bevel = r * .08, tone = 0) { const h = len / 2; return this.lathe([[-h, 0], [-h, r - bevel], [-h + bevel, r], [h - bevel, r], [h, r - bevel], [h, 0]], seg, mat, { tone }); }
  tank(r: number, len: number, seg = 24, mat: Mat = 0, tone = 0) { const p: [number, number][] = []; const h = len / 2 - r * .6; for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 * i / 6; p.push([-h - Math.cos(a) * r * .6, Math.sin(a) * r]); } for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 * i / 6; p.push([h + Math.sin(a) * r * .6, Math.cos(a) * r]); } return this.lathe(p, seg, mat, { tone }); }
  strut(a: V3, b: V3, r: number, seg = 6, mat: Mat = 1, tone = 0) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()); this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1))); this.nm.getNormalMatrix(this.m); this.lathe([[0, r], [L, r]], seg, mat, { tone }); return this.pop(); }
  /** Square truss along z, centred, with cross bracing. */
  truss(len: number, w: number, h: number, bay: number, r: number, mat: Mat = 1, tone = 0) {
    const n = Math.max(1, Math.round(len / bay)), d = len / n, x = w / 2, y = h / 2, c: [number, number][] = [[-x, -y], [x, -y], [x, y], [-x, y]];
    for (const [a, b] of c) this.strut([a, b, -len / 2], [a, b, len / 2], r, 6, mat, tone);
    for (let i = 0; i <= n; i++) { const z = -len / 2 + i * d; for (let k = 0; k < 4; k++) { const A = c[k], B = c[(k + 1) % 4]; this.strut([...A, z], [...B, z], r * .7, 5, mat, tone); if (i < n) { const f = (i + k) % 2; this.strut([...(f ? A : B), z] as V3, [...(f ? B : A), z + d] as V3, r * .55, 5, mat, tone); } } }
    return this;
  }
  /** Machinery scattered over a rectangle in the xy plane facing +z: organised in rows, not sprinkled. */
  greeble(w: number, h: number, seed: number, dens = 1, hi = .12, mats: Mat[] = [1, 1, 0, 6]) {
    const R = rng(seed); const cut = (x: number, y: number, W: number, H: number, d: number) => {
      if (d > 0 && (W > .5 || H > .5 || R() < .75) && W > .12 && H > .12) { if (W > H) { const k = W * (.3 + R() * .4); cut(x, y, k, H, d - 1); cut(x + k, y, W - k, H, d - 1); } else { const k = H * (.3 + R() * .4); cut(x, y, W, k, d - 1); cut(x, y + k, W, H - k, d - 1); } return; }
      if (R() > dens) return; const g = Math.min(W, H) * .1, z = hi * (.12 + R() * R() * 1.0), ww = W - g, hh = H - g; if (ww < .015 || hh < .015) return; const m = mats[Math.floor(R() * mats.length)]; const k = R();
      this.at([x + W / 2, y + H / 2, z / 2], [0, 0, 0], () => { if (k < .16 && Math.min(ww, hh) > .05) { const rr = Math.min(ww, hh) * .42; this.lathe([[-z / 2, rr], [z * .5, rr], [z * .5, rr * .8], [z * .3, rr * .75], [z * .3, 0]], 12, m); } else if (k < .30 && Math.max(ww, hh) > .16) { const lx = ww > hh; const n = 3; for (let i = 0; i < n; i++) { const o = ((i + .5) / n - .5) * (lx ? hh : ww); this.at(lx ? [0, o, 0] : [o, 0, 0], lx ? [0, Math.PI / 2, 0] : [Math.PI / 2, 0, 0], () => this.lathe([[-(lx ? ww : hh) / 2, z * .22], [(lx ? ww : hh) / 2, z * .22]], 6, 6)); } } else this.box(ww, hh, z, m, Math.min(ww, hh, z) * .12, { tone: (R() - .5) * .16 }); });
    }; cut(-w / 2, -h / 2, w, h, Math.ceil(Math.log2(Math.max(2, w * h * 26)))); return this;
  }
  dish(r: number, depth: number, mat: Mat = 0) { const p: [number, number][] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; p.push([depth * (1 - t * t) * -1 + depth, r * t]); } this.lathe(p.map(([z, a]) => [z, a] as [number, number]).reverse(), 32, mat); this.lathe(p.map(([z, a]) => [z - .02 * r, a * 1.01] as [number, number]), 32, 1); this.strut([0, 0, 0], [0, 0, depth * 2.2], r * .02); return this.at([0, 0, depth * 2.2], [0, 0, 0], () => this.cyl(r * .07, r * .14, 8, 1)); }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aux', new THREE.Float32BufferAttribute(this.a, 4)); g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1)); g.computeBoundingSphere(); return g;
  }
}
