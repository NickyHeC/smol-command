import * as THREE from 'three';
import { Engine } from './core/engine.ts';
import { Music } from './core/music.ts';
import { Rig, type Pose, type Shot } from './core/rig.ts';
import { Sound } from './core/sound.ts';
import { HullLight } from './gfx/hull.ts';
import { inkU } from './gfx/ink.ts';
import { Planet } from './gfx/planet.ts';
import { bakePlanet, type PlanetMaps } from './gfx/planet-bake.ts';
import { readHeight, readList, readPlanet, type List } from './gfx/planet-files.ts';
import { ribbonOf, Ships, type ShipVisual } from './gfx/ship.ts';
import { Selection } from './ui/select.ts';
import { Sky } from './gfx/sky.ts';
import { berth, CROWN, HEAD_RING, RING, STAND, Station } from './gfx/station.ts';
import { CLASSES } from './gfx/fleet-classes.ts';
import { EVERY, note, step } from './day.ts';
import { FEED, read, when, type Feed } from './feed.ts';
import { BOARDS, CENTRE, GREY, SPARE, TASKS, tasksOf } from './tasks.ts';
import type { Ship } from './types.ts';
import { github, h } from './ui/dom.ts';
import { Labels } from './ui/labels.ts';
import * as control from './ui/control.ts';
import { choose, PROJECTS, projectOf, renew, send, type Draft } from './control.ts';
import * as panels from './ui/panels.ts';
import { around, beside, besideShip, Placer } from './ui/place.ts';
import { STATE_OF } from './ui/words.ts';
import { Chart, DIAL, STATION_SCALE } from './world/chart.ts';
import { Stage } from './world/stage.ts';
import { hoursNow, sunAt, WORLDS } from './world/system.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const canvas = document.querySelector<HTMLCanvasElement>('#view')!, ui = document.querySelector<HTMLElement>('#ui')!, q = new URLSearchParams(location.search);
const boot = h('div', { cls: 'boot', role: 'status' }, 'Opening the map'); ui.replaceChildren(boot);
/** The page cannot go on: says so, and what to do. */
const stuck = (...say: string[]) => { document.body.replaceChildren(h('div', { cls: 'stuck', role: 'alert' }, ...say.map(s => h('p', null, s)), h('button', { cls: 'btn go', onclick: () => location.reload() }, 'Try again'))); };
canvas.addEventListener('webglcontextlost', () => stuck('The graphics chip of this computer stopped drawing the page.', 'Closing other tabs and heavy programs often helps.'));
const draw = () => { try { return new Engine(canvas); } catch (x) { stuck('This page is drawn in 3D, and 3D is switched off in this browser.', 'In Chrome or Edge, open Settings, search for “graphics acceleration”, switch it on and restart the browser.'); throw x; } };

// ------------------------------------------------------------------ the two places: the map, and space itself
const HOURS: [string, number | null][] = [['Now', null], ['Morning', 8], ['Noon', 12], ['Dusk', 18.6], ['Night', 23.5]];
let wereShown = false;
let pinned: number | null = q.has('hour') ? +q.get('hour')! : null, now = 0;
const e = draw(), sun = V(); sunAt(pinned ?? hoursNow(), sun);
const sky = new Sky(e.renderer, sun), space = new THREE.Scene(), casters = new THREE.Scene(), light = new HullLight(sun, 4096); light.uniforms.tEnv.value = sky.target.texture; light.radius = 62;
const station = new Station(light); station.place(V(), STAND); space.add(station.group); casters.add(station.casters);
const ships = new Ships(light); space.add(ships.group); casters.add(ships.casters);
const worlds = new Map<string, Planet>(WORLDS.map(w => { const p = new Planet(w.id, w.spec, V(...w.pos), sun); space.add(p.group); return [w.id, p]; }));
const chart = new Chart(sun, station, sky.target.texture);

// ------------------------------------------------------------------ ships: every task that has started
const fleet: Ship[] = [], home: string[] = [], crafts = new Map<string, ShipVisual>(), post = new Map<string, number>();
/** Ships with nothing to do, parked round their planet. */
const spare: Ship[] = SPARE.map(s => ({ ...s, name: `${CLASSES[s.kind].name}, parked`, state: 'idle' })), isSpare = new Set(spare.map(s => s.id)), shipOf = (id: string) => (isSpare.has(id) ? spare : fleet).find(s => s.id === id)!;
for (const p of PROJECTS) ribbonOf(p.id); // each its own stripe, in this order
spare.forEach((s, i) => crafts.set(s.id, { cls: s.kind, pos: V(), quat: new THREE.Quaternion(), scale: 1, lights: -1, engine: 0, solid: 0, seed: 100 + i, beacon: [0, 0, 0], visible: false }));
const greys = spare.filter(s => s.planet === 'centre').map(s => s.id), atWorlds = spare.filter(s => s.planet !== 'centre'), inCircle = (id: string) => home.includes(id) || greys.includes(id);
const facing = (dir: THREE.Vector3, up = V(0, 1, 0)) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(dir, V(), up));
/** Reads the tasks: which ships there are, how each one stands, and who has which place in the circle. A ship keeps its place for as long as it stays. */
function muster() {
  fleet.splice(0, fleet.length, ...TASKS.flatMap(t => t.status === 'todo' ? [] : [{ id: t.id, name: t.title, planet: t.planet, state: STATE_OF[t.status], kind: t.ship }]));
  const is = (id: string, docked: boolean) => fleet.some(s => s.id === id && (s.state === 'docked') === docked);
  home.forEach((id, i) => { if (!is(id, true)) home[i] = ''; }); for (const s of fleet) if (s.state === 'docked' && !home.includes(s.id)) { let i = 0; while (GREY.includes(i) || home[i]) i++; while (home.length < i) home.push(''); home[i] = s.id; }
  for (const id of [...crafts.keys()]) if (!isSpare.has(id) && !shipOf(id)) crafts.delete(id); for (const id of [...post.keys()]) if (!is(id, false)) post.delete(id);
  for (const s of fleet) {
    let c = crafts.get(s.id); if (!c) crafts.set(s.id, c = { cls: s.kind, pos: V(), quat: new THREE.Quaternion(), scale: 1, lights: 1, engine: 0, solid: 1, seed: TASKS.findIndex(t => t.id === s.id), beacon: [0, 0, 0], visible: true });
    c.engine = s.state === 'working' ? .7 : 0; c.lights = s.state === 'paused' ? -1 : 1; c.livery = ribbonOf(projectOf(s.id)?.id);
    if (s.state === 'docked') { const b = berth(home.indexOf(s.id)); if (c.pos.distanceTo(b.pos) > .01) { if (now) c.solid = 0; c.pos.copy(b.pos); c.quat.copy(facing(b.dir)); } }
    else if (!post.has(s.id)) { const used = fleet.filter(o => o.planet === s.planet && post.has(o.id)).map(o => post.get(o.id)); let n = 0; while (used.includes(n)) n++; post.set(s.id, n); }
  }
}
greys.forEach((id, i) => { const b = berth(GREY[i]), c = crafts.get(id)!; c.pos.copy(b.pos); c.quat.copy(facing(b.dir)); c.visible = true; c.solid = 1; });
/** Ships at a world hold a place over its day side, a little apart from each other. */
function placeAtWorlds() {
  for (const s of fleet) if (s.state !== 'docked') {
    const p = worlds.get(s.planet)!, r = p.spec.radius, out = sun.clone().add(p.group.position.clone().normalize().multiplyScalar(-.7)).normalize(), across = V().crossVectors(V(0, 1, 0), out).normalize();
    const dir = out.addScaledVector(across, (post.get(s.id)! - 1.5) * .16).normalize(), c = crafts.get(s.id)!; c.pos.copy(p.group.position).addScaledVector(dir, r + Math.max(3, r * .07)); c.quat.copy(facing(V().crossVectors(V(0, 1, 0), dir).normalize(), dir));
  }
}
/** The example day moves on by one thing. */
let next = FEED ? Math.max(5, FEED.every ?? 30) : EVERY;
function dayGoesOn() {
  if (FEED) return void reread();
  next = now + EVERY; if (dive || rise || rig.moving || !step(split(view)[0] === 'ship' ? split(view)[1] : null)) return;
  muster(); placeAtWorlds(); chart.sync([...fleet, ...spare], now); labels.clear(); placer.again(); refresh();
}
/** Your own file, read again. Ships stay where they are unless their task has changed. */
let told: Feed | null = FEED, deaf = false;
async function reread() {
  next = Infinity; let f: Feed | null = null; try { f = await read(); deaf = false; } catch { deaf = true; } next = now + Math.max(5, FEED!.every ?? 30); badge(); if (!f) return;
  if (dive || rise || rig.moving) { next = now + 1; return; } told = f; const was = new Map(TASKS.map(t => [t.id, t])), [k, id] = split(view), fresh = tasksOf(f); if (k === 'ship' && !fresh.some(t => t.id === id && t.status !== 'todo')) go('planet:' + was.get(id)!.planet);
  const change = JSON.stringify(fresh.map(t => [t.id, t.status, t.title, t.planet, t.ship])) !== JSON.stringify(TASKS.map(t => [t.id, t.status, t.title, t.planet, t.ship])); TASKS.splice(0, TASKS.length, ...fresh); for (const t of TASKS) if (was.get(t.id) && was.get(t.id)!.status !== t.status) note(t); renew(f); badge();
  if (change) { muster(); placeAtWorlds(); chart.sync([...fleet, ...spare], now); placer.again(); } refresh();
}
const badge = () => { if (!FEED) return; const mins = Math.floor((Date.now() - when(told!.updated)) / 60000), old = deaf || mins * 60 > 5 * (FEED.every ?? 30) + 60; mode.className = 'mode' + (old ? ' demo' : ''); mode.textContent = deaf ? `Not answering, last read ${mins} min ago` : old ? `Written ${mins} min ago` : 'Live'; };
chart.placeOf = id => greys.includes(id) ? GREY[greys.indexOf(id)] : home.indexOf(id);

// ------------------------------------------------------------------ where the camera stands
const reduced = matchMedia('(prefers-reduced-motion: reduce)'), LIFT = 17;
const pose = (pos: THREE.Vector3, look: THREE.Vector3, fov: number, up?: THREE.Vector3): Pose => ({ pos, look, fov, exposure: .125, stars: 1, up });
/** A narrow window steps back so nothing is cut off. */
const wide = () => Math.max(1, 1.55 / (innerWidth / innerHeight));
/** Where the map is seen from. A tall, narrow window looks down on it more steeply, so the planets spread over its height. */
const CHART_EYE = V(4, 182, 268 + LIFT), CHART_HIGH = V(4, 292, 150 + LIFT), chartEye = () => CHART_EYE.clone().lerp(CHART_HIGH, Math.max(0, Math.min(1, (wide() - 1.8) / 1.2)));
const chartShot: Shot = () => pose(chartEye().multiplyScalar(wide()), V(4, 0, -28 + LIFT), 37);
const centreShot: Shot = t => pose(V(27 + Math.sin(t * .02) * 1.5, 38, 96).multiplyScalar(wide()), V(8, 0, 3), 38);
const boardShot: Shot = () => pose(station.local(V(-7, 8, CROWN + 11)), station.local(V(0, -1, -6)), 46);
/** About sixty degrees off the sun, so day turns to night across the world, and where no other world stands behind it. */
const stage = new Stage(), sides = new Map<string, THREE.Vector3>(), FAR = 4.7;
function planetShot(id: string): Shot {
  const w = worlds.get(id)!, p = w.group.position, r = w.spec.radius, S = sun.clone().normalize(), a = V().crossVectors(S, V(0, 1, 0)).normalize(), b = V().crossVectors(a, S), wish = p.clone().negate().normalize().add(V(.1, .22, 0)).normalize(); let best = wish, top = -99;
  for (let i = 0; i < 48; i++) {
    const k = i / 24 * Math.PI, d = S.clone().multiplyScalar(.5).addScaledVector(a, .866 * Math.cos(k)).addScaledVector(b, .866 * Math.sin(k)), at = p.clone().addScaledVector(d, r * 4.7); let v = d.dot(wish) - 1.6 * Math.max(0, Math.abs(d.y - .2) - .28);
    if (w.spec.ring) v -= 6 * Math.abs(Math.abs(V(0, 1, 0).applyEuler(new THREE.Euler(w.spec.tilt[0], 0, w.spec.tilt[1])).dot(d)) - .36);
    for (const [o, x] of worlds) { if (o === id) continue; const to = x.group.position.clone().sub(at), len = to.length(), gap = Math.acos(Math.max(-1, Math.min(1, -to.dot(d) / len))) - Math.asin(Math.min(1, x.spec.radius * (x.spec.ring?.outer ?? 1) / len)); if (gap < .5) v -= gap < .24 ? 1.1 : .25; }
    if (v > top) { top = v; best = d; }
  }
  sides.set(id, best); return () => pose(p.clone().addScaledVector(best, r * FAR * wide()), p.clone(), 34);
}
/** Beside a planet, its ships fly in front of it as one fleet, large enough to point at. Those under way lead. */
const RANK: Ship['state'][] = ['working', 'review', 'waiting', 'docked', 'paused', 'failed'];
function setStage() {
  const [k, id] = split(scene()), w = worlds.get(id), side = sides.get(id); if (where !== 'space' || k !== 'planet' || !w || !side) return stage.clear();
  const l = fleet.filter(s => s.planet === id).sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state));
  stage.set({ p: w.group.position, r: w.spec.radius, ring: w.spec.ring?.outer }, side, FAR * wide(), FAR * wide() * Math.tan(17 * Math.PI / 180) * (innerWidth - (panel && innerWidth > 820 ? panel.offsetWidth + 24 : 0)) / innerHeight, l.map(s => ({ id: s.id, craft: crafts.get(s.id)!, running: s.state === 'working', adrift: s.state === 'failed' })));
}
/** The parked ones lie in a circle round the planet, noses out, seen from a little above. */
function parkRound(id: string) {
  if (!sides.has(id)) planetShot(id); const w = worlds.get(id)!, eye = sides.get(id)!, right = V().crossVectors(V(0, 1, 0), eye).normalize(), up = V().crossVectors(eye, right), l = spare.filter(s => s.planet === id), lean = 1.4;
  const back = up.clone().multiplyScalar(Math.sin(lean)).addScaledVector(eye, -Math.cos(lean)), top = V().crossVectors(back, right).negate(); if (top.dot(eye) < 0) top.negate();
  l.forEach((s, i) => { const a = (i + .5) / l.length * Math.PI * 2, dir = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(back, Math.sin(a)), c = crafts.get(s.id)!; c.pos.copy(w.group.position).addScaledVector(dir, w.spec.radius * 1.18); c.quat.copy(facing(dir, top)); });
}
/** They are there once the view has come to rest, like the fleet, and large enough to see. */
function updateSpare(dt: number, rest: boolean) {
  const [k, id] = split(scene()); if (k === 'planet') parkRound(id);
  for (const s of atWorlds) { const c = crafts.get(s.id)!, on = scene() === 'planet:' + s.planet && rest, want = worlds.get(s.planet)!.spec.radius * .062; c.solid = reduced.matches ? +on : Math.max(0, Math.min(1, c.solid + (on ? dt / .5 : -dt / .25))); if (on) c.scale = c.visible ? c.scale + (want - c.scale) * (1 - Math.exp(-dt * 7)) : want; c.visible = c.solid > 0; }
}

// ------------------------------------------------------------------ going from one view to another
type Kind = 'chart' | 'centre' | 'board' | 'planet' | 'ship';
const split = (v: string) => { const i = v.indexOf(':'); return (i < 0 ? [v, ''] : [v.slice(0, i), v.slice(i + 1)]) as [Kind, string]; };
const known = (v: string) => { const [k, id] = split(v); return k === 'chart' || k === 'centre' || (k === 'planet' && worlds.has(id)) || (k === 'ship' && crafts.has(id)) || (k === 'board' && !!control.tabName(id)); };
const rig = new Rig(chartShot), sound = new Sound(), music = new Music(); let view = 'chart', where: 'chart' | 'space' = 'chart', focus = 'centre', dive: { to: string; until: number } | null = null, rise = 0, /** The flight up goes straight on to the map. */ through = false, paper = 1, appear = 1;
/** A finished ship pressed beside its planet: the view stays there with it, though its place is in the circle. */
let kept = '';
const focusOf = (v: string) => { const [k, id] = split(v); return k === 'planet' ? id : k === 'ship' && (!inCircle(id) || id === kept) ? shipOf(id).planet : 'centre'; };
/** What the picture shows. A ship is selected in the view it is in, its planet or the centre, and nothing moves for it. */
const scene = (v = view) => split(v)[0] !== 'ship' ? v : focusOf(v) === 'centre' ? 'centre' : 'planet:' + focusOf(v);
const shotOf = (v: string): Shot => { const [k, id] = split(scene(v)); return k === 'chart' ? chartShot : k === 'planet' ? planetShot(id) : k === 'board' ? boardShot : centreShot; };
const outside = (f: string) => f === 'centre' ? centreShot : planetShot(f);
const anchor = (id: string) => id === 'centre' ? { s: V(), c: V(), k: STATION_SCALE } : { s: worlds.get(id)!.group.position, c: chart.worlds.get(id)!.pos, k: chart.worlds.get(id)!.r / worlds.get(id)!.spec.radius };
/** The same picture seen from the other place: one world's position and size swapped for the other's, so the cut between them cannot be seen. */
const spotIn = (id: string, v: THREE.Vector3, toChart: boolean) => { const a = anchor(id); return toChart ? v.clone().sub(a.s).multiplyScalar(a.k).add(a.c) : v.clone().sub(a.c).divideScalar(a.k).add(a.s); }, across = (id: string, p: Pose, toChart: boolean): Pose => ({ ...p, pos: spotIn(id, p.pos, toChart), look: spotIn(id, p.look, toChart) });
const place = (w: typeof where) => { where = w; document.body.classList.toggle('onmap', w === 'chart'); e.scene = w === 'chart' ? chart.scene : space; e.scene.add(sky.group); };
let stood = 'chart';
/** Whether space is prepared; what was asked for before it was; and the words that say so. */
let near = false, held = ''; const hold = h('div', { cls: 'toast', role: 'status' }, 'Getting the close view ready');
function go(v: string) {
  if (!known(v)) return; if (v !== 'chart' && !near) { held = v; if (!hold.isConnected) ui.append(hold); return; } held = ''; hold.remove(); shutForm(); const was = view, before = scene(), [k, id] = split(v); kept = k === 'ship' && where === 'space' && !rise && before === 'planet:' + shipOf(id).planet ? id : ''; const f = focusOf(v); view = v; const still = where === 'space' && !rise && (before === scene(v) || (before.startsWith('board:') && v.startsWith('board:'))); if (!still) labels.clear(); tipFor(null); chart.hover = null; rise = 0; shutKey();
  if (v === 'chart') { dive = null; if (where === 'space') { focus = focusOf(was); const top = outside(focus), T = rig.reduced || top(now).pos.distanceTo(rig.cur.pos) < 2 ? .01 : 1.8; through = split(was)[0] === 'board' && !rig.reduced; if (through) { rig.go(t => across(focus, chartShot(t), false), now, 3.4); rise = now + 1.3; } else { rig.go(top, now, T); rise = now + T * .86; } } else rig.go(chartShot, now, 2.2); }
  else if (where === 'chart') { chart.hover = f === 'centre' ? { kind: 'station', id: f } : { kind: 'planet', id: f }; /* To Mission Control it is one flight, which goes on through the change of scene. */ const deck = k === 'board', end = deck ? boardShot : outside(f); dive = { to: v, until: now + (rig.reduced ? 0 : deck ? 1.75 : 2.3) }; rig.go(t => across(f, end(t), true), now, deck ? 3.4 : 2.4); }
  else if (before !== scene(v) && focus !== f) { rig.go(shotOf(v), now); }
  else { dive = null; if (!still) rig.go(shotOf(v), now); } stood = scene();
  if (was !== v) sound.whoosh(); if (!rise) focus = f; if (f !== 'centre' && v !== 'chart') want(f); show(); hud(); location.hash = v === 'chart' ? '' : v; canvas.setAttribute('aria-label', v === 'chart' ? 'Map of the system' : 'View of ' + nameOf(v));
}
const nameOf = (v: string) => { const [k, id] = split(v); return k === 'ship' ? shipOf(id).name : k === 'board' ? control.tabName(id)! : k === 'planet' ? panels.nameOf(id) : CENTRE; };
const back = () => { const [k] = split(view); go(k === 'ship' ? scene() : k === 'board' ? 'centre' : 'chart'); };

// ------------------------------------------------------------------ baking worlds, a little each frame
let list: List = {}; const heights = new Map<string, ReturnType<typeof readHeight>>();
const queue: { id: string; size: number; g?: Generator<number, PlanetMaps>; reading?: boolean; paint?: boolean }[] = WORLDS.map(w => ({ id: w.id, size: 512 }));
const want = (id: string) => { if ((worlds.get(id)!.maps?.size ?? 0) < 1024 && !queue.some(j => j.id === id && j.size === 1024)) queue.push({ id, size: 1024 }); };
const got = (j: typeof queue[number], m: PlanetMaps) => { queue.splice(queue.indexOf(j), 1); const p = worlds.get(j.id)!, old = p.maps; p.setMaps(m); chart.setMaps(j.id, m); old?.dispose(); };
/** Most worlds come as pictures. One without any, or whose pictures do not arrive, is painted here. */
function readOne(j: typeof queue[number]) { if (j.reading) return; j.reading = true; heights.get(j.id)!.then(t => readPlanet(e.renderer, j.id, j.size, list, t)).then(m => got(j, m), () => { j.paint = true; }); }
function bakeSome(ms: number) {
  if (!chart.solid) return;
  const t = performance.now(); while (performance.now() - t < ms) {
    const still = !rig.moving && !dive && !rise, at = queue.findIndex(j => j.size === 512 || (still && scene() === 'planet:' + j.id)); if (at < 0) return;
    const j = queue[at]; if (list[j.id] && !j.paint) return readOne(j); j.g ??= bakePlanet(e.renderer, j.id as never, j.size); const s = j.g.next(); if (!s.done) { if (j.size > 512 || s.value < 0) return; continue; }
    got(j, s.value);
  }
}

// ------------------------------------------------------------------ words on the screen
const labels = new Labels(); const chosen = new Selection(); document.body.insertBefore(chosen.el, ui); document.body.insertBefore(labels.el, ui); let panel: HTMLElement | null = null, keyEl: HTMLElement | null = null;
const mode = h('span', { cls: 'mode demo' }, 'Example day'), top = h('div', { cls: 'top' }, h('button', { 'aria-label': 'smol command, back to the map', onclick: () => go('chart') }, h('b', null, 'smol command')), mode), clock = h('div', { cls: 'clock' }), foot = h('div', { cls: 'foot' }), tip = h('div', { cls: 'tip', hidden: true });
const duo = h('div', { cls: 'duo' }, h('button', { cls: 'btn go', onclick: () => deploy({}) }, 'Deploy'), h('button', { cls: 'btn', onclick: () => go('board:coding') }, 'Open Mission Control'));
/** The bar along the bottom, and how much of the window it takes: it wraps to as many rows as it needs, and windows and names stay above it. */
const bar = h('div', { cls: 'low' }, foot, duo); let low = 60; new ResizeObserver(() => { low = labels.low = Math.round(bar.offsetHeight) + 28; document.documentElement.style.setProperty('--low', low + 'px'); }).observe(bar);
ui.replaceChildren(top, clock, bar, tip, boot);
const turn = () => { pinned = HOURS[(HOURS.findIndex(x => x[1] === pinned) + 1) % HOURS.length][1]; hud(); }, shutKey = () => { keyEl?.remove(); keyEl = null; }, showKey = () => { if (keyEl) return shutKey(); keyEl = panels.key(shutKey); ui.append(keyEl); };
/** New facts in the panel that is open, without losing your place in it. */
function refresh() {
  if (!panel || panel.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement!.tagName)) return; const body = (e: HTMLElement) => e.querySelector<HTMLElement>('.pbody, main')!, at = body(panel).scrollTop, on = [...panel.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
  show(false); panel.style.animation = 'none'; body(panel).scrollTop = at; if (on >= 0) panel.querySelectorAll('button')[on]?.focus({ preventScroll: true });
}
/** Deploy, in the example: a window to say what and where, then a ship really flies, but nothing is run. With `quick` the window is passed over. */
let form: HTMLElement | null = null; const shutForm = () => { const had = form?.contains(document.activeElement); form?.remove(); form = null; if (panel) panel.style.visibility = ''; if (had) (panel?.querySelector<HTMLElement>('main, h2[tabindex]') ?? canvas).focus({ preventScroll: true }); };
function deploy(d: Draft, quick = false) {
  if (quick) return launch(d); shutForm(); shutKey(); form = control.deploy(d, launch, shutForm); if (panel?.classList.contains('side')) panel.style.visibility = 'hidden'; ui.append(form); form.querySelector<HTMLElement>(d.title ? '.btn.go' : 'textarea')?.focus({ preventScroll: true });
}
function launch(d: Draft) {
  if (FEED) return void order(d);
  const t = send(d); note(t); control.sent(d.box); shutForm(); (document.activeElement as HTMLElement | null)?.blur(); muster(); placeAtWorlds(); chart.sync([...fleet, ...spare], now); placer.again(); refresh(); sound.whoosh(); next = now + EVERY;
  toast(`Sent to ${panels.nameOf(t.planet)}: ${t.title}`, 'See its ship', () => go('ship:' + t.id));
}
/** Sends the order to your own service. Its ship shows once your file says that the work has begun. */
async function order(d: Draft) {
  if (!FEED!.deploy) return toast('Deploy is not connected, so nothing was sent.', 'Open the form', () => deploy(d)); const c = choose(d);
  try { const r = await fetch(FEED!.deploy, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: d.title, goal: d.goal, note: d.note, task: d.task, planet: c.planet, ship: c.ship }) }); if (!r.ok) throw new Error(`it answered ${r.status}`); }
  catch (e) { return toast(`Not sent: ${(e as Error).message}.`, 'Try again', () => deploy(d)); }
  control.sent(d.box); shutForm(); refresh(); sound.whoosh(); toast(`Sent to ${panels.nameOf(c.planet)}. Its ship shows once the work begins.`, 'See the planet', () => go('planet:' + c.planet)); next = now + 5;
}
let bread: HTMLElement | null = null; function toast(words: string, more: string, f: () => void) { bread?.remove(); const b = bread = h('div', { cls: 'toast', role: 'status' }, words, ' ', h('button', { onclick: () => { b.remove(); f(); } }, more)); ui.append(b); setTimeout(() => b.remove(), 7000); }
function show(focus = true) { const old = panel; old?.remove(); const [k, id] = split(view); panel = k === 'chart' ? null : k === 'planet' ? panels.planet(id, go, () => deploy({ planet: id as never })) : k === 'ship' ? panels.ship(id, go, scene()) : k === 'board' ? control.deck({ go, deploy }, id) : panels.centre(go, () => deploy({})); if (panel) { /* One window takes the place of another at once; only the first one fades in. */ if (old) panel.style.animation = 'none'; ui.append(panel); if (focus) panel.querySelector<HTMLElement>('h2[tabindex], main')?.focus({ preventScroll: true }); } }
const KEYS: Record<string, [string, () => void]> = { m: ['Map', () => go('chart')], h: [CENTRE, () => go('centre')], d: ['Deploy', () => deploy({})], b: ['Mission Control', () => go('board:coding')], t: ['Light', turn], s: ['Sound', () => { sound.toggle(); hud(); }], n: ['Music', () => { music.toggle(); hud(); }], '?': ['Key', showKey] };
function hud() {
  const at = (document.activeElement as HTMLElement | null)?.dataset.k; foot.replaceChildren(...Object.entries(KEYS).filter(([k]) => !(k === 'm' && view === 'chart' && !rig.panned) && !(k === 'h' && view === 'centre')).map(([k, [t, f]]) => h('button', { 'data-k': k, onclick: f, ...(k === 's' || k === 'n' ? { 'aria-pressed': String(k === 's' ? sound.on : music.on) } : {}) }, h('kbd', null, k.toUpperCase()), ' ', t)));
  const hr = pinned ?? hoursNow(), name = HOURS.find(x => x[1] === pinned)?.[0]; clock.replaceChildren(h('button', { onclick: turn }, `Light: ${pinned === null ? '' : (name ?? '') + ' '}${String(Math.floor(hr)).padStart(2, '0')}:${String(Math.floor(hr % 1 * 60)).padStart(2, '0')}`), github()); if (at) foot.querySelector<HTMLElement>(`[data-k="${at}"]`)?.focus();
}
const placer = new Placer(); let lastWords = 0, wordsIn = '', restless = 0, stirred = -9;
function drawLabels() {
  const cam = e.camera, W = innerWidth, H = innerHeight, deck = panel?.classList.contains('deck'), side = panel && !deck ? W - panel.offsetWidth - 30 : W, left = deck ? panel!.offsetWidth + 24 : 0; labels.begin(left, side); if (dive || rise) { restless = now; labels.fade(0); return labels.end(); } const at = labels.where(cam), k = H / 2 / Math.tan(cam.fov * Math.PI / 360), px = k;
  // Names wait until everything has come to rest, find their spots unseen, and then stay there.
  if (rig.moving || stage.waiting || Math.abs(shift - shiftTo) > .5 || (where === 'chart' && paper < 1)) restless = now; if (rig.stirred) stirred = now;
  const shown = reduced.matches ? 1 : Math.max(0, Math.min(1, (now - restless - .25) / .3)); labels.fade(shown); if (shown > 0 && !wereShown) placer.clear(); /* a fresh look just before the names appear */ wereShown = shown > 0;
  // Words keep clear of every drawing and of each other.
  const now1 = where + scene() + W + H + cam.aspect.toFixed(3); if (now1 !== wordsIn) { wordsIn = now1; labels.measure(); placer.clear(); restless = now; }
  placer.begin(now, now - lastWords, reduced.matches || !shown, shown > 0 && now - stirred > .6, [left + 14, 62, side - 14, H - low], () => where === 'chart' ? chart.things(cam, W, H) : stage.active ? { shapes: [], dots: [...stage.dots(at, cam, k), ...atWorlds.flatMap((s): [number, number, number][] => { const c = crafts.get(s.id)!; if (scene() !== 'planet:' + s.planet) return []; const q = at(c.pos); return [[q.x, q.y, .3 * worlds.get(s.planet)!.spec.radius * .062 / c.pos.distanceTo(cam.position) * k]]; })] } : { shapes: chart.hull(cam, W, H, STATION_SCALE), dots: [...home.filter(Boolean), ...greys].map(id => { const c = crafts.get(id)!, s = at(c.pos); return s.z < 1 ? [s.x, s.y, .9 * c.scale / c.pos.distanceTo(cam.position) * k] : [-999, -999, 0]; }) }); lastWords = now;
  const tag = (id: string, a: { x: number; y: number }, x: number, y: number, ...r: [() => HTMLElement[], () => void]) => { const [w, h] = labels.size(id), p = placer.put(id, a, w, h, around(x, y)); labels.put(id, p[0], p[1], 1, ...r); };
  if (where === 'chart') {
    const a = Math.max(0, (paper - .5) * 2), all = [...chart.worlds.values()], mids = all.map(w => at(w.pos)), [sw, sh] = labels.size('st'), c = at(V()), y0 = c.y + 120 * H / 900 / wide();
    const spots = placer.plan([...all.map((w, i) => { const s = mids[i], r = w.r / w.pos.distanceTo(cam.position) * k, R = r * Math.max(w.planet.spec.ring?.outer ?? 1, ((chart.edge.get(w.id) ?? w.r) + 2.5) / w.r), [lw, lh] = labels.size('w:' + w.id); return { id: 'w:' + w.id, a: s, r: R, w: lw, h: lh, spots: beside(s, R, r, lw, lh), others: [...mids.filter(o => o !== s), c] }; }), { id: 'st', a: c, r: y0 - c.y, w: sw, h: sh, spots: Array.from({ length: 26 }, (_, i) => [0, -35, 35, -70, 70].map((x): [number, number] => [c.x - sw / 2 + x, y0 + i * 7])).flat(), others: [] }]);
    for (const [i, w] of all.entries()) { const l = TASKS.filter(t => t.planet === w.id), out = l.filter(t => t.status === 'doing').length, you = l.filter(t => t.status === 'you').length, bad = l.filter(t => t.status === 'failed').length, p = spots[i];
      labels.put('w:' + w.id, p[0], p[1], a, () => [h('b', null, panels.nameOf(w.id)), h('span', null, `${l.filter(t => t.status !== 'done').length} open`), out > 0 && h('span', { cls: 'out' }, `${out} under way`), you > 0 && h('span', { cls: 'need' }, `${you} waiting`), bad > 0 && h('span', { cls: 'bad' }, `${bad} failed`)] as never, () => go('planet:' + w.id), on => { if (!dive) chart.hover = on ? { kind: 'planet', id: w.id } : null; }); }
    const p = spots[all.length];
    labels.put('st', p[0], p[1], a, () => [h('b', null, CENTRE), h('span', null, 'command centre')], () => go('centre'), on => { if (!dive) chart.hover = on ? { kind: 'station', id: 'station' } : null; });
    for (let i = 0; i < 24; i += 3) { const an = i / 12 * Math.PI - Math.PI, p = at(V(Math.sin(an) * (DIAL + 14), 0, Math.cos(an) * (DIAL + 14))); if (p.z < 1 && placer.open(p.x - 12, p.y - 9, 28, 20)) labels.put('h' + i, p.x - 9, p.y - 9, a * .9, () => [String(i).padStart(2, '0')], undefined, undefined, 'hr'); } const m = at(chart.sunMark); labels.put('sun', m.x + 12, m.y - 9, a, () => ['sun'], undefined, undefined, 'sun');
  } else if (scene() === 'centre') {
    const A = at(station.local(V(0, 0, RING.z))), r = RING.R / cam.position.length() * k, B = at(station.local(V(0, 0, HEAD_RING.z)));
    tag('b0', A, A.x - r * .9 - 90, A.y - r * 1.02 - 16, () => [h('b', null, BOARDS[0].name), h('span', null, BOARDS[0].ring)], () => go('board:' + BOARDS[0].id));
    { const [k, id] = split(view); if (k === 'ship') { const c = crafts.get(id)!, s = at(c.pos), [lw, lh] = labels.size('s:' + id), p = placer.put('s:' + id, s, lw, lh, besideShip(s, c.scale / c.pos.distanceTo(cam.position) * px, lw, lh, left + 16)); labels.put('s:' + id, p[0], p[1], .95, () => [h('b', null, shipOf(id).name)], () => {}, undefined, 'ship'); labels.mark('s:' + id, true); } }
    tag('b1', B, B.x - 30, B.y + r * .62 + 8, () => [h('b', null, BOARDS[1].name), h('span', null, BOARDS[1].ring)], () => go('board:' + BOARDS[1].id));
  } else for (const [id, x] of stage.across(cam)) if (x.on) { const f = fleet.find(s => s.id === id)!, s = at(x.pos), [lw, lh] = labels.size('s:' + id), p = placer.put('s:' + id, s, lw, lh, besideShip(s, x.v.scale / x.pos.distanceTo(cam.position) * k, lw, lh, left + 16), [...stage.shown].filter(([o]) => o !== id).map(([, o]) => at(o.pos)));
    labels.put('s:' + id, p[0], p[1], .95, () => [h('b', null, f.name), panels.tag(TASKS.find(t => t.id === id)!.status)], () => go('ship:' + id), undefined, 'ship'); labels.mark('s:' + id, view === 'ship:' + id); }
  { const [k, id] = split(view), c = k === 'ship' && where === 'space' ? crafts.get(id) : null; chosen.put(id, c && shown > 0 ? stage.at(id, c) : null, at); }
  labels.end();
}

// ------------------------------------------------------------------ pointer and keys
const ray = new THREE.Raycaster(), aim = (x: number, y: number) => ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), e.camera);
const tipFor = (t: { x: number; y: number; text: string } | null) => { tip.hidden = !t; if (t) { tip.replaceChildren(h('b', null, t.text)); tip.style.transform = `translate(${Math.min(innerWidth - tip.offsetWidth - 12, t.x + 18)}px,${Math.min(innerHeight - tip.offsetHeight - 12, t.y + 18)}px)`; } };
function pick(x: number, y: number): string | null {
  if (where === 'chart') { const c = chart.pick(x, y, e.camera, innerWidth, innerHeight); return c ? c.kind === 'station' ? 'centre' : `${c.kind}:${c.id}` : null; }
  let best = 1, hit: string | null = null; for (const [id, own] of crafts) { const c = stage.at(id, own), p = c.pos.clone().project(e.camera); if (c.solid < .5 || !c.visible) continue; if (p.z > 1 || p.z < 0) continue; const r = Math.max(14, 1.3 * c.scale / c.pos.distanceTo(e.camera.position) * innerHeight / 2 / Math.tan(e.camera.fov * Math.PI / 360)), d = Math.hypot((p.x * .5 + .5) * innerWidth - x, (-p.y * .5 + .5) * innerHeight - y) / r; if (d < best) { best = d; hit = 'ship:' + id; } } if (hit) return hit;
  aim(x, y); const local = ray.ray.clone().applyMatrix4(station.group.matrixWorld.clone().invert());
  for (const [ring, width, id] of [[HEAD_RING, 1.9, BOARDS[1].id], [RING, 3.4, BOARDS[0].id]] as const) { const t = (ring.z - local.origin.z) / local.direction.z; if (t > 0) { const p = local.at(t, V()); if (Math.abs(Math.hypot(p.x, p.y) - ring.R) < width) return 'board:' + id; } }
  if (local.distanceSqToSegment(V(0, 0, -45), V(0, 0, 45)) < 7) return 'centre'; for (const [id, p] of worlds) if (ray.ray.intersectsSphere(new THREE.Sphere(p.group.position, Math.max(p.spec.radius, p.group.position.distanceTo(e.camera.position) * .012)))) return 'planet:' + id; return null;
}
let down: { x: number; y: number; moved: boolean; turn: boolean } | null = null; const floor = new THREE.Plane(V(0, 1, 0), 0);
const onFloor = (x: number, y: number) => { aim(x, y); const d = ray.ray.direction; if (d.y > -.12) { d.y = -.12; d.normalize(); } return ray.ray.intersectPlane(floor, V()) ?? V(); };
const slide = (d: THREE.Vector3, hold: boolean) => { const was = rig.panned; rig.slide(d, 230, hold); if (rig.panned !== was) hud(); };
canvas.addEventListener('contextmenu', ev => ev.preventDefault());
canvas.addEventListener('pointerdown', ev => { down = { x: ev.clientX, y: ev.clientY, moved: false, turn: ev.button === 2 || ev.shiftKey }; canvas.setPointerCapture(ev.pointerId); });
canvas.addEventListener('pointermove', ev => {
  if (down) { const dx = ev.clientX - down.x, dy = ev.clientY - down.y; if (down.moved || Math.hypot(dx, dy) > 5) { down.moved = true; if (where === 'chart' && !dive && !down.turn) slide(onFloor(down.x, down.y).sub(onFloor(ev.clientX, ev.clientY)), true); else rig.drag(dx, dy); down.x = ev.clientX; down.y = ev.clientY; tipFor(null); } return; }
  if (dive || rise) return; const p = pick(ev.clientX, ev.clientY); canvas.style.cursor = p ? 'pointer' : 'grab'; if (where === 'chart') { const [k, id] = p ? split(p) : ['chart', '']; chart.hover = !p ? null : k === 'centre' ? { kind: 'station', id: 'station' } : { kind: k as 'planet', id }; } tipFor(p && p !== view && (where === 'space' || p.startsWith('ship:')) ? { x: ev.clientX, y: ev.clientY, text: nameOf(p) } : null);
});
canvas.addEventListener('pointerup', ev => { const d = down; down = null; if (d && !d.moved && !d.turn) { const p = pick(ev.clientX, ev.clientY); if (p && p !== view) { sound.tick(); go(p); } else if (!p && view.startsWith('ship:')) { sound.tick(); go(scene()); } } });
canvas.addEventListener('pointerleave', () => { if (!down) { tipFor(null); if (!dive) chart.hover = null; } });
canvas.addEventListener('wheel', ev => { ev.preventDefault(); rig.zoom(ev.deltaY * .0016); }, { passive: false });
addEventListener('keydown', ev => {
  if (ev.key === 'Escape') return keyEl ? shutKey() : form ? shutForm() : back(); if ((ev.target as HTMLElement).closest?.('input, textarea, select')) return; if (ev.metaKey || ev.ctrlKey || ev.altKey) return; const k = KEYS[ev.key.toLowerCase()]; if (k) { ev.preventDefault(); return k[1](); } if ((ev.target as HTMLElement).closest?.('.panel')) return;
  const by: Record<string, [number, number]> = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }, m = by[ev.key]; if (m) { ev.preventDefault(); if (where === 'chart' && !dive && !ev.shiftKey) slide(V(-m[0] * .6, 0, -m[1] * .6), false); else rig.drag(...m); } if (ev.key === '+' || ev.key === '=') rig.zoom(-.12); if (ev.key === '-') rig.zoom(.12);
});
addEventListener('hashchange', () => { const v = decodeURIComponent(location.hash.slice(1)) || 'chart'; if (v !== view) go(v); });

// ------------------------------------------------------------------ the loop: the frame rate comes first
let scale = +(q.get('scale') ?? (devicePixelRatio >= 1.75 ? .85 : 1)), slow = 0, many = 0, shift = 0, shiftTo = 0, last = performance.now(); const t0 = last;
const size = () => { e.size(innerWidth, innerHeight, e.samples ? Math.min(2, devicePixelRatio) : 1, scale); inkU.uRes.value.set(Math.round(innerWidth * e.px), Math.round(innerHeight * e.px)); inkU.uPx.value = e.px; }; let wait = 0; addEventListener('resize', () => { clearTimeout(wait); wait = window.setTimeout(size, 60); });
function pace(dt: number) {
  if (q.has('scale') || queue.some(j => j.g) || document.hidden || (!near && now < 8)) return; if (dt > .0205) { slow += dt; many++; } else { slow = Math.max(0, slow - dt * .25); if (!slow) many = 0; } if (slow < 1 || many < 4) return;
  const each = slow / many; slow = many = 0; if (scale > .5) { scale = Math.max(.5, scale - (each > .06 ? .5 : each > .035 ? .25 : .1)); size(); } else if (each > .03 && e.samples) { e.samples = 0; scale = each > .06 ? .4 : .5; size(); }
}
/** A slow spell makes the picture coarser. Coming back to the window is a fresh start. */
const sharp = scale; document.addEventListener('visibilitychange', () => { if (document.hidden) return; slow = 0; if (scale !== sharp) { scale = sharp; size(); } });
function frame(ms: number) {
  requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(0, ms - last) / 1000); if (ms > last) pace((ms - last) / 1000); last = ms; now = (ms - t0) / 1000; rig.reduced = chart.reduced = reduced.matches;
  chart.hours = (chart.hours + ((((pinned ?? hoursNow()) - chart.hours + 36) % 24) - 12) * (reduced.matches ? 1 : 1 - Math.exp(-dt * 1.6)) + 24) % 24; sunAt(chart.hours, sun); light.uniforms.uSun.value.copy(sun); chart.light.uniforms.uSun.value.copy(sun); sky.sun.position.copy(sun).multiplyScalar(40); sky.sun.lookAt(0, 0, 0);
  if (now > next && !document.hidden) dayGoesOn();
  bakeSome(where === 'chart' && !rig.moving ? 9 : 4);
  if (dive && now >= dive.until && where === 'chart') { const to = dive.to; dive = null; place('space'); appear = reduced.matches ? 1 : 0; placeAtWorlds(); if (split(to)[0] === 'board') rig.over(boardShot, q => spotIn(focus, q, false), 1 / anchor(focus).k); else { const p = across(focus, rig.cur, false); rig.cut(() => p, now, 1 / anchor(focus).k); rig.go(shotOf(to), now, .01); } chart.hover = null; labels.clear(); }
  if (rise && now >= rise && where === 'space') { rise = 0; place('chart'); paper = 0; if (through) rig.over(chartShot, q => spotIn(focus, q, true), anchor(focus).k); else { const p = across(focus, rig.cur, true); rig.cut(() => p, now, anchor(focus).k); rig.go(chartShot, now, 2.7); } focus = 'centre'; labels.clear(); }
  // The panel takes part of the window, so the subject moves over to the middle of what is left.
  const to = panel && innerWidth > 820 ? (panel.classList.contains('deck') ? -1 : 1) * (panel.offsetWidth + 24) / 2 : 0; shiftTo = to; shift = reduced.matches ? to : shift + (to - shift) * (1 - Math.exp(-dt * 4)); if (Math.abs(shift) > .5) e.camera.setViewOffset(innerWidth, innerHeight, shift, 0, innerWidth, innerHeight); else if (e.camera.view) e.camera.clearViewOffset();
  // A ship that is selected may finish and fly home, or set out again: the view goes along.
  if (where === 'space' && !dive && !rise && scene() !== stood) { stood = scene(); focus = focusOf(view); rig.go(shotOf(view), now); }
  station.update(reduced.matches ? 0 : now); rig.update(now, dt, e.camera); inkU.uTime.value = now;
  if (where === 'chart') { const w = dive ? 0 : 1; paper = reduced.matches ? w : Math.max(0, Math.min(1, paper + (w ? dt / 1.5 : -dt / 1.6))); const k = paper * paper * (3 - 2 * paper); chart.ink = chart.paperK = k; sky.set((1 - k) * rig.cur.stars, e.px); sky.sun.visible = k < .4; chart.words = labels.boxes(); chart.update(now, dt, e.camera, innerWidth, innerHeight); chart.shadow(e.renderer); }
  else {
    sky.set(rig.cur.stars, e.px); sky.sun.visible = true; appear = Math.min(1, appear + dt / 1.4); const eye = e.camera.position;
    for (const [id, p] of worlds) { p.uniforms.uReveal.value = id === focus ? 1 : appear * appear * (3 - 2 * appear); p.update(now); p.small(p.spec.radius / p.group.position.distanceTo(eye) * innerHeight / 2 / Math.tan(e.camera.fov * Math.PI / 360) * e.px < 260); }
    [...worlds.values()].sort((a, b) => b.group.position.distanceToSquared(eye) - a.group.position.distanceToSquared(eye)).forEach((p, i) => p.setDepthRank(i));
    // Ships in the circle are drawn larger from afar, so they can be read from the overview.
    for (const [id, c] of crafts) if (!isSpare.has(id) || greys.includes(id)) { c.solid = Math.min(1, reduced.matches ? 1 : c.solid + dt / .8); const x = inCircle(id) ? Math.max(0, Math.min(1, (c.pos.distanceTo(eye) - 22) / 50)) : 0; c.scale += (1 + 1.3 * x * x * (3 - 2 * x) - c.scale) * (1 - Math.exp(-dt * 3)); }
    setStage(); const rest = !rig.moving && !dive && !rise && Math.abs(shift - shiftTo) <= .5; stage.update(now, dt, reduced.matches, rest); updateSpare(dt, rest); ships.nearDist = stage.active ? 1e9 : 75; ships.update([...crafts].map(([id, c]) => stage.at(id, c)), eye, now, e.px); if (stage.active) { light.center.copy(stage.center); light.radius = stage.radius; } else { light.center.set(0, 0, 0); light.radius = 62; }
    (station.dust.material as THREE.ShaderMaterial).uniforms.px.value = e.px; casters.updateMatrixWorld(); light.render(e.renderer, casters);
  }
  e.look.exposure = rig.cur.exposure; e.render(); drawLabels();
}
{ const p = chartShot(0), c = chart.opening = new THREE.PerspectiveCamera(p.fov, 1440 / 860, .1, 5000); c.position.copy(CHART_EYE); c.lookAt(p.look); c.updateMatrixWorld(); c.updateProjectionMatrix(); }
size(); place('chart'); chart.hours = pinned ?? hoursNow(); muster(); placeAtWorlds(); chart.sync([...fleet, ...spare], now); hud(); badge(); list = await readList(); for (const id of worlds.keys()) if (list[id]) { const t = readHeight(e.renderer, id, list); heights.set(id, t); t.then(x => chart.setHeight(id, x.texture), () => { delete list[id]; }); }
await Promise.all([e.ready(chart.inked(), chart.scene), e.finish()]); boot.remove(); last = performance.now(); requestAnimationFrame(frame);
const first = decodeURIComponent(location.hash.slice(1)); if (first && known(first)) go(first);
// The map is up. What is seen from close by is prepared behind it.
const behind = e.ready([space, sky.group, casters, ...ships.all()], space), stars = sky.load().catch(() => console.warn('The sky maps could not be read, so the sky is black.'));
await e.ready(chart.heavy(), chart.scene); chart.solid = true; await behind; await stars; near = true; if (held) go(held);
