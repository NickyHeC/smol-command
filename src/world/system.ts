import type { PlanetSpec } from '../gfx/planet.ts';
import { FEED } from '../feed.ts';
import type { PlanetId } from '../types.ts';

/** Where each world stands, what it is called and how it is made. Rename them or move them here. */
export interface World { id: PlanetId; name: string; what: string; why: string; /** How much code it holds, in megabytes: a larger project is a larger planet. */ size: number; /** The projects it points at: a dotted line runs to each. */ uses: PlanetId[]; chart: { pos: [number, number, number]; r: number }; pos: [number, number, number]; spec: PlanetSpec }
/** In space they stand as they do on the map, only much farther apart: seen from one of them, or from the centre, the others are small and distant. */
const APART = 30.6, LARGE = 10;
/** What is written down for each. `chart` is its place on the map: an oval round the centre, evenly spread, each planet a little nearer or farther than the next, and linked ones side by side. */
type Line = Omit<World, 'chart' | 'pos' | 'spec'> & { chart: [number, number, number]; spec: Omit<PlanetSpec, 'radius'> };
export const WORLDS: World[] = ([
  { id: 'cloud', name: 'Cloud Infra', what: 'Servers, networks and storage', why: 'Nothing here but weather: load, storms and a sky that never stops.',
    chart: [58, 12, -150], size: 17, uses: ['api'],
    spec: { giant: true, tilt: [.10, -.36], spin: .0010, phase: 1.1, atmo: { ray: [2.9, 4.3, 7.9], mie: 5.4, mieCol: [1, .9, .76], H: 0.00222, top: 1.0153, g: .55 } } },
  { id: 'open', name: 'Open Source', what: 'The project anyone can fork', why: 'A crust that splits along branching rifts, the way a project forks.',
    chart: [136, 4, 14], size: 9, uses: [],
    spec: { tilt: [.3, .22], spin: .0016, phase: 2.2, emis: [2.6, .62, .10], emisHot: [9.5, 3.6, .9], emisAlways: true, atmo: { ray: [8, 12, 20], mie: 6.5, mieCol: [1, .80, .60], abs: [0.0, 5.4, 14.4], H: 0.00306, top: 1.0235, g: .7 } } },
  { id: 'website', name: 'Website', what: 'The front door', why: 'The inhabited world. Its lights are the part everyone sees.',
    chart: [-120, 6, 26], size: 5.5, uses: ['api', 'docs'],
    spec: { tilt: [-.1, .41], spin: .0018, phase: 3.6, seaGloss: 1, emis: [1.15, .62, .26], emisHot: [2.6, 1.75, .95], atmo: { ray: [20.7, 48.6, 118.8], mie: 12.6, mieCol: [1, .97, .93], abs: [2.7, 5.8, 0.4], H: 0.00222, top: 1.0188, g: .78 } } },
  { id: 'cli', name: 'CLI and SDK', what: 'What developers hold', why: 'A small, plain world with a ring for each language it speaks.',
    chart: [118, 6, -74], size: 2.2, uses: ['api', 'open'],
    spec: { tilt: [.38, -.30], spin: .0022, phase: .6, ring: { inner: 1.38, outer: 2.45, gaps: 4 }, atmo: { ray: [12.6, 14.4, 16.2], mie: 23.4, mieCol: [1, .78, .56], abs: [0.0, 5.4, 16.2], H: 0.00278, top: 1.0206, g: .7 } } },
  { id: 'docs', name: 'Docs', what: 'How it all works', why: 'Ice keeps a record: every season is a line you can still read.',
    chart: [-68, 0, 92], size: 0.6, uses: ['wiki'],
    spec: { tilt: [-.2, .1], spin: .0012, phase: 1.9, atmo: { ray: [7.2, 12.6, 21.6], mie: 4.5, mieCol: [.9, .96, 1], H: 0.00222, top: 1.0153, g: .7 } } },
  { id: 'api', name: 'API', what: 'What everything else talks to', why: 'A plain, hard world that carries the rest. Everything leans on it.',
    chart: [-46, 10, -132], size: 14, uses: ['cloud'],
    spec: { tilt: [.1, .2], spin: .0012, phase: .4, atmo: null } },
  { id: 'wiki', name: 'Wiki', what: 'What the team knows', why: 'One ocean and many small islands, each written by someone else.',
    chart: [60, -2, 86], size: 0.9, uses: [],
    spec: { tilt: [.1, -.2], spin: .0014, phase: .2, seaGloss: 1, atmo: { ray: [18.0, 45.0, 104.4], mie: 16.2, mieCol: [1, 1, 1], abs: [3.6, 3.6, 0.0], H: 0.00233, top: 1.0200, g: .78 } } },
  { id: 'mobile', name: 'Mobile App', what: 'The one in your pocket', why: 'Small, dense and always close by.',
    chart: [-132, 12, -90], size: 3.4, uses: ['api'],
    spec: { tilt: [.4, .1], spin: .0016, phase: 2.0, metal: 1, atmo: null } },
] as Line[]).flatMap((w): Line[] => { if (!FEED) return [w]; const y = FEED.planets[w.id]; return y ? [{ ...w, name: y.name, what: y.what ?? '', why: '', size: Math.max(.2, Math.min(30, y.size ?? 3)), uses: (y.uses ?? []).filter(u => FEED!.planets[u]) }] : []; }).map(w => { const r = 5 * w.size ** .4; return { ...w, chart: { pos: w.chart, r }, pos: w.chart.map(x => x * APART) as World['pos'], spec: { ...w.spec, radius: r * LARGE } }; });
/** The sun stands where the clock puts it: noon behind you, evening to the right, midnight behind the worlds. */
export function sunAt(hours: number, out: { set(x: number, y: number, z: number): unknown }) { const a = (hours / 24) * Math.PI * 2 - Math.PI, el = .30; out.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)); }
export const hoursNow = (d = new Date()) => d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
/** Every link once, whichever end it was read from. */
export function pairs(uses: [string, string[]][]): [string, string][] { const l = new Map<string, [string, string]>(); for (const [a, to] of uses) for (const b of to) { const p = [a, b].sort() as [string, string]; if (a !== b) l.set(p.join(), p); } return [...l.values()]; }
