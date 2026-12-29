import type { PlanetSpec } from '../gfx/planet.ts';
import type { PlanetId } from '../types.ts';

/** Where each world stands, what it is called and how it is made. Rename them or move them here. */
export interface World { id: PlanetId; name: string; what: string; why: string; chart: { pos: [number, number, number]; r: number }; pos: [number, number, number]; spec: PlanetSpec }
/** How far apart the worlds stand in space: seen from one of them, or from the centre, the others are small and distant. */
const APART = 3.4;
export const WORLDS: World[] = ([
  { id: 'cloud', name: 'Cloud Infra', what: 'Servers, networks and storage', why: 'Nothing here but weather: load, storms and a sky that never stops.',
    pos: [690, 40, -2050], chart: { pos: [136, 10, -98], r: 16.5 },
    spec: { radius: 470, giant: true, tilt: [.10, -.36], spin: .0010, phase: 1.1, atmo: { ray: [2.9, 4.3, 7.9], mie: 5.4, mieCol: [1, .9, .76], H: 0.00222, top: 1.0153, g: .55 } } },
  { id: 'open', name: 'Open Source', what: 'The project anyone can fork', why: 'A crust that splits along branching rifts, the way a project forks.',
    pos: [-262, 58, -760], chart: { pos: [-122, 12, -50], r: 12.5 },
    spec: { radius: 82, tilt: [.3, .22], spin: .0016, phase: 2.2, emis: [2.6, .62, .10], emisHot: [9.5, 3.6, .9], emisAlways: true, atmo: { ray: [8, 12, 20], mie: 6.5, mieCol: [1, .80, .60], abs: [0.0, 5.4, 14.4], H: 0.00306, top: 1.0235, g: .7 } } },
  { id: 'website', name: 'Website', what: 'The front door', why: 'The inhabited world. Its lights are the part everyone sees.',
    pos: [-1240, 170, -1130], chart: { pos: [-68, 16, -150], r: 9 },
    spec: { radius: 74, tilt: [-.1, .41], spin: .0018, phase: 3.6, seaGloss: 1, emis: [1.15, .62, .26], emisHot: [2.6, 1.75, .95], atmo: { ray: [20.7, 48.6, 118.8], mie: 12.6, mieCol: [1, .97, .93], abs: [2.7, 5.8, 0.4], H: 0.00222, top: 1.0188, g: .78 } } },
  { id: 'cli', name: 'CLI and SDK', what: 'What developers hold', why: 'A small, plain world with a ring for each language it speaks.',
    pos: [910, -90, 364], chart: { pos: [120, -4, 48], r: 6 },
    spec: { radius: 38, tilt: [.38, -.30], spin: .0022, phase: .6, ring: { inner: 1.38, outer: 2.45, gaps: 4 }, atmo: { ray: [12.6, 14.4, 16.2], mie: 23.4, mieCol: [1, .78, .56], abs: [0.0, 5.4, 16.2], H: 0.00278, top: 1.0206, g: .7 } } },
  { id: 'docs', name: 'Docs', what: 'How it all works', why: 'Ice keeps a record: every season is a line you can still read.',
    pos: [168, 214, -1750], chart: { pos: [98, 22, -158], r: 5.4 },
    spec: { radius: 44, tilt: [-.2, .1], spin: .0012, phase: 1.9, atmo: { ray: [7.2, 12.6, 21.6], mie: 4.5, mieCol: [.9, .96, 1], H: 0.00222, top: 1.0153, g: .7 } } },
] as World[]).map(w => ({ ...w, pos: w.pos.map(x => x * APART) as World['pos'] }));
/** The sun stands where the clock puts it: noon behind you, evening to the right, midnight behind the worlds. */
export function sunAt(hours: number, out: { set(x: number, y: number, z: number): unknown }) { const a = (hours / 24) * Math.PI * 2 - Math.PI, el = .30; out.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)); }
export const hoursNow = (d = new Date()) => d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
