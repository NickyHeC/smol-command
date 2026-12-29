import { Kit, MAT } from './kit.ts'; const { hull, dark, foil, radiator, windows, lamp, bare, paint, nozzle, glass } = MAT;
/**
 * One family, five ships. Everything starts from the same swept arrowhead; only the outline changes, never the finish.
 * Units: 1 is about 25 m, nose toward +z.
 */
export type ShipClass = 'arrow' | 'dart' | 'kite' | 'fork' | 'hauler';
export interface ClassSpec { id: ShipClass; name: string; shape: string; bells: [number, number, number, number][]; build: () => Kit } // bells: x, y, z, size
const engine = (k: Kit, x: number, y: number, z: number, r: number) => k.at([x, y, z], [0, Math.PI, 0], () => { k.lathe([[-r * .6, r * .9], [0, r * 1.02], [r * .9, r], [r * .9, r * .86]], 28, bare); k.lathe([[r * .9, r * .86], [r * .2, r * .74], [r * .1, 0]], 28, nozzle, { tone: 1 }); });
const nav = (k: Kit, W: number, z: number, y = 0) => { for (const s of [-1, 1]) k.at([s * W, y, z], [0, 0, 0], () => k.box(.022, .014, .05, lamp, .003, { tone: s > 0 ? 1 : 2 })); };
const canopy = (k: Kit, z: number, y: number, L: number, W: number, H: number, tilt = 0) => k.at([0, y, z], [tilt, 0, 0], () => k.blade({ L, C: L * .92, W, H, D: .004, b: .82, p: 1.0, g: .5, skin: glass, edge: bare, edgeW: .05, nu: 10, nv: 14, tail: glass, lines: false }));

export const CLASSES: Record<ShipClass, ClassSpec> = {
  arrow: { id: 'arrow', name: 'Arrow', shape: 'a plain arrowhead', bells: [[0, .035, -.44, .062], [-.17, .012, -.50, .040], [.17, .012, -.50, .040]], build() {
    const k = new Kit(); k.part = 11; k.blade({ L: 1.75, C: 1.30, W: .60, H: .150, D: .085, b: 1.22, c: 1.1, tail: dark });
    k.at([0, .055, -.03], [0, 0, 0], () => k.blade({ L: 1.05, C: .98, W: .155, H: .115, D: .02, b: 1.05, p: 1.0, tone: .04, tail: dark, nu: 14, lines: false })); canopy(k, .22, .118, .34, .046, .034, .10);
    for (const s of [-1, 1]) { k.at([s * .30, .040, -.44], [0, s * .30, s * -.10], () => k.blade({ L: .52, C: .40, W: .035, H: .030, D: .01, skin: bare, b: 1.0, nu: 6, nv: 10, lines: false })); k.at([s * .33, .058, -.40], [0, 0, s * .32], () => k.at([0, .06, 0], [0, 0, Math.PI / 2], () => k.blade({ L: .36, C: .25, W: .115, H: .012, D: .012, skin: hull, nu: 8, nv: 10 }))); }
    k.at([0, -.052, -.06], [0, 0, Math.PI], () => k.blade({ L: .80, C: .72, W: .13, H: .055, D: .0, skin: dark, nu: 10, nv: 14, lines: false })); k.at([0, .012, .56], [0, 0, 0], () => k.box(.012, .010, .20, windows, 0));
    for (const [x, y, z, r] of this.bells) engine(k, x, y, z + .02, r); nav(k, .588, -.80); return k; } },
  dart: { id: 'dart', name: 'Dart', shape: 'a long needle, all nose', bells: [[0, .02, -.90, .060]], build() {
    const k = new Kit(); k.part = 211; k.blade({ L: 2.5, C: 2.18, W: .245, H: .105, D: .070, b: 1.35, c: 1.2, p: 1.3, tail: dark, nu: 18, nv: 40 }); canopy(k, .16, .080, .42, .036, .030, .05);
    for (const s of [-1, 1]) k.at([s * .16, .005, -.70], [0, s * .10, s * .10], () => k.blade({ L: .90, C: .52, W: .30, H: .016, D: .014, b: 1.1, nu: 14, nv: 14 }));
    k.at([0, .10, -.72], [0, 0, 0], () => k.at([0, .10, 0], [0, 0, Math.PI / 2], () => k.blade({ L: .60, C: .42, W: .14, H: .011, D: .011, nu: 8, nv: 10 }))); k.strut([0, 0, 1.18], [0, 0, 1.85], .0045, 6, bare); for (const z of [1.42, 1.58, 1.72]) k.at([0, 0, z], [0, 0, 0], () => k.lathe([[-.006, .030], [.006, .030], [.006, .024], [-.006, .024], [-.006, .030]], 24, bare));
    k.line([0, 0, 1.2], [0, 0, 1.85]); engine(k, 0, .02, -.88, .060); nav(k, .44, -1.10, .03); return k; } },
  kite: { id: 'kite', name: 'Kite', shape: 'a broad kite around one great mirror', bells: [[-.13, .010, -.42, .040], [.13, .010, -.42, .040]], build() {
    const k = new Kit(); k.part = 411; k.blade({ L: 1.36, C: 1.06, W: .92, H: .105, D: .060, b: .92, c: 1.3, p: 1.9, tail: dark, nu: 30 }); k.at([0, .062, -.03], [0, 0, 0], () => { k.lathe([[-.02, .235], [.028, .235], [.036, .225], [.036, .205], [.012, .190]], 64, bare); }, 1);
    k.at([0, .102, -.06], [-Math.PI / 2 + .03, 0, 0], () => { k.lathe([[-.03, .250], [.012, .250], [.022, .240], [.022, .222], [-.004, .205]], 72, bare); k.lathe([[-.004, .205], [-.020, .12], [-.026, 0]], 48, foil); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 2; k.strut([Math.cos(a) * .235, Math.sin(a) * .235, .02], [0, 0, .20], .0035, 6, bare); } k.at([0, 0, .20], [0, 0, 0], () => k.cyl(.022, .02, 16, dark)); const c: [number, number, number][] = []; for (let i = 0; i < 32; i++) c.push([Math.cos(i / 32 * 6.283) * .245, Math.sin(i / 32 * 6.283) * .245, .02]); k.poly(c, true); });
    canopy(k, .38, .040, .22, .034, .024, .08); for (const [x, y, z, r] of this.bells) engine(k, x, y, z + .02, r); nav(k, .90, -.66); return k; } },
  fork: { id: 'fork', name: 'Fork', shape: 'two points on one root', bells: [[-.24, .015, -.62, .046], [.24, .015, -.62, .046]], build() {
    const k = new Kit(); k.part = 611; for (const s of [-1, 1]) k.at([s * .24, 0, .12], [0, s * -.035, s * .05], () => { k.blade({ L: 1.85, C: 1.50, W: .185, H: .115, D: .075, b: 1.3, p: 1.35, tail: dark, nu: 16 }); });
    k.at([0, .006, -.46], [0, 0, 0], () => k.blade({ L: .72, C: .44, W: .60, H: .085, D: .055, b: .95, p: 1.6, tone: .03, tail: dark, nu: 22, nv: 16 })); canopy(k, -.33, .058, .26, .046, .032, .05); k.at([0, .004, .06], [0, 0, 0], () => k.box(.30, .010, .016, bare, .002)); k.at([0, .004, .34], [0, 0, 0], () => k.box(.34, .007, .010, bare, .002)); for (const [x, y, z, r] of this.bells) engine(k, x, y, z + .02, r); nav(k, .59, -.80); return k; } },
  hauler: { id: 'hauler', name: 'Hauler', shape: 'an arrowhead with a hold', bells: [[-.13, .02, -1.02, .058], [0, .055, -1.02, .058], [.13, .02, -1.02, .058]], build() {
    const k = new Kit(); k.part = 811; k.at([0, 0, .56], [0, 0, 0], () => k.blade({ L: 1.30, C: 1.12, W: .40, H: .175, D: .110, b: 1.05, p: 1.3, tail: dark, nu: 20 })); canopy(k, .62, .118, .30, .052, .034, .10);
    k.truss(1.5, .10, .10, .16, .006, bare); for (let i = 0; i < 4; i++) { const z = -.10 - i * .235; for (const s of [-1, 1]) k.at([s * .155, -.002, z], [0, 0, s > 0 ? 0 : Math.PI], () => { k.lathe([[-.105, .0], [-.105, .150], [-.098, .158], [.098, .158], [.105, .150], [.105, 0]], 3, i % 2 ? bare : hull, { smooth: false }); const T = (z: number): [number, number, number][] => [0, 1, 2].map(j => [Math.cos(j * 2.0944) * .158, Math.sin(j * 2.0944) * .158, z] as [number, number, number]); k.poly(T(-.1), true); k.poly(T(.1), true); }); }
    k.at([0, .01, -.86], [0, 0, 0], () => k.blade({ L: .52, C: .34, W: .46, H: .105, D: .075, b: .9, p: 1.4, tail: dark, nu: 20, nv: 14 })); for (const [x, y, z, r] of this.bells) engine(k, x, y, z + .02, r); nav(k, .45, -1.10); return k; } },
};
