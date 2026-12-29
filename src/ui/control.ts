import { AGENTS, choose, PROJECTS, pulls, SOURCES, TABS, type Checks, type Draft } from '../control.ts';
import { FEED } from '../feed.ts';
import { CLASSES, type ShipClass } from '../gfx/fleet-classes.ts';
import { BOARDS, TASKS } from '../tasks.ts';
import type { BoardId, PlanetId, Task } from '../types.ts';
import { WORLDS } from '../world/system.ts';
import { ago, h, plural, svg } from './dom.ts';
import { card, close, groups, nameOf, ORDER, since, tag } from './panels.ts';
import { mark, outline, STATE_OF, STATUS } from './words.ts';

export interface Ctx { go: (view: string) => void; deploy: (d: Draft, quick?: boolean) => void }
export const tabName = (id: string) => BOARDS.find(b => b.id === id)?.name ?? TABS.find(t => t[0] === id)?.[1];

// ------------------------------------------------------------------ the box under each item
interface Box { el: HTMLElement; quick: HTMLElement; area: HTMLTextAreaElement; tick: HTMLInputElement; send: () => void }
/** The same box is used again whenever the window is drawn again, so nothing typed is lost. Words last until the page is reloaded or their ship is sent. */
const boxes = new Map<string, Box>();
export const sent = (key?: string) => { if (key) boxes.delete(key); };
function box(c: Ctx, key: string, title: string, d: Draft): Box {
  let b = boxes.get(key);
  if (!b) {
    const fit = () => { if (CSS.supports('field-sizing', 'content')) return; area.style.height = 'auto'; area.style.height = area.scrollHeight + 'px'; };
    const area = h('textarea', { rows: 1, placeholder: 'Add a note or instructions', 'aria-label': 'Note for: ' + title, oninput: fit, onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); boxes.get(key)!.send(); } if (e.key === 'Escape') { e.stopPropagation(); area.closest<HTMLElement>('main')?.focus({ preventScroll: true }); } } });
    const tick = h('input', { type: 'checkbox', 'aria-label': 'Quick deploy: ' + title }), quick = h('label', { cls: 'quick', title: 'The planet and the ship are chosen for you, and it leaves at once.' }, tick, 'Quick deploy');
    const el = h('div', { cls: 'note-box', onclick: (e: Event) => { if (e.target === el) area.focus(); } }, area, h('button', { cls: 'btn go', 'aria-label': 'Deploy: ' + title, onclick: () => boxes.get(key)!.send() }, 'Deploy')); boxes.set(key, b = { el, quick, area, tick, send: () => {} });
  }
  const own = b; b.send = () => c.deploy({ ...d, note: own.area.value.trim(), box: key }, own.tick.checked); return b;
}
/** One item: its name, a line about it, small facts, and the box. */
function item(c: Ctx, key: string, title: string, text: string | null, meta: (Node | string | null | false)[], d: Draft, extra?: Node | null) {
  const b = box(c, key, title, d); return h('div', { cls: 'item' }, h('div', null, h('b', null, title), text && h('p', null, text), extra), h('div', { cls: 'under' }, h('div', { cls: 'meta' }, meta), b.quick), b.el);
}
const draftOf = (t: Task): Draft => ({ title: t.title, goal: t.note, planet: t.planet, task: t.id });
const to = (c: Ctx, id: string) => h('button', { onclick: () => c.go('planet:' + id) }, nameOf(id)), itsShip = (c: Ctx, t: Task | null) => t && t.status !== 'todo' && h('button', { onclick: () => c.go('ship:' + t.id) }, 'See its ship');
const sec = (title: string, count: string | number, ...k: (Node | null)[]) => h('section', { cls: 'sec' }, h('h3', null, title, h('i', null, count)), k);

// ------------------------------------------------------------------ the tabs
const tasksOf = (id: string) => { const p = PROJECTS.find(x => x.id === id)!; return p.tasks.map(i => TASKS.find(t => t.id === i)!).filter(Boolean); };
const CHECK: Record<Checks, [string, string]> = { pass: ['passed', '<path d="M2.5 8.5 6.5 12.5 13.5 4"/>'], fail: ['failed', '<path d="M3 3 13 13M13 3 3 13"/>'], pending: ['running', '<path d="M8 2.5A5.5 5.5 0 1 1 2.5 8"/>'] };
const icon = (k: Checks) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${CHECK[k][1]}</svg>`;
const checks = (k: Checks) => h('span', { cls: 'st c-' + k }, svg(icon(k)), 'Checks ' + CHECK[k][0]);
/** How much of a project is finished, on one line. */
const progress = (done: number, all: number) => h('div', { cls: 'prog', role: 'img', 'aria-label': `${done} of ${all} finished` }, h('i', null, h('i', { style: `width:${done / all * 100}%` })), h('span', null, `${done} of ${all} finished`));
function tab(c: Ctx, id: string): (Node | null)[] {
  const note = (t: string) => h('p', { cls: 'note', style: 'color:var(--quiet)' }, t + (FEED ? '' : ' Example data.'));
  if (id === 'development') return [note('What is being made, and how far it is.'), h('section', { cls: 'sec' }, PROJECTS.map(p => { const l = tasksOf(p.id), done = l.filter(t => t.status === 'done').length, on = l.filter(t => t.status === 'doing').length, you = l.filter(t => t.status === 'you').length, bad = l.filter(t => t.status === 'failed').length;
    return item(c, 'dev/' + p.id, p.name, p.aim, [h('span', null, p.stage), to(c, p.planet), on > 0 && h('span', { cls: 'c-working' }, `${on} under way`), you > 0 && h('span', { cls: 'c-waiting' }, `${you} waiting`), bad > 0 && h('span', { cls: 'c-failed' }, `${bad} failed`)], { title: p.name, goal: p.aim, planet: p.planet }, progress(done, l.length)); }))];
  if (id === 'fleets') {
    const out = TASKS.filter(t => t.status !== 'todo'), n = (s: Task['status']) => out.filter(t => t.status === s).length, loose = out.filter(t => FEED ? !PROJECTS.some(p => p.tasks.includes(t.id)) : t.id.startsWith('sent-'));
    const row = (t: Task) => item(c, 'fleet/' + t.id, t.title, t.said ? `You wrote: ${t.said}` : null, [tag(t.status), h('span', null, since(t)), h('span', { cls: 'st' }, svg(outline(t.ship)), CLASSES[t.ship].name), to(c, t.planet), itsShip(c, t)], draftOf(t)), by = (a: Task, b: Task) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status);
    return [note('A fleet is a project with several agents. Every ship out there is one of them.'), h('div', { cls: 'ros' }, ORDER.filter(s => s !== 'todo').map(s => h('div', { cls: 'ro' + (n(s) ? '' : ' zero') }, h('b', null, n(s)), h('i', { cls: 'st c-' + STATE_OF[s as 'doing'] }, svg(mark(s)), STATUS[s])))),
      loose.length ? sec(FEED ? 'No project' : 'Sent by you', plural(loose.length, 'ship'), ...loose.sort(by).map(row)) : null, ...PROJECTS.map(p => { const l = tasksOf(p.id).filter(t => t.status !== 'todo').sort(by); return l.length ? sec(p.name, plural(l.length, 'ship'), ...l.map(row)) : null; })];
  }
  if (id === 'pulls') { const all = pulls(), n = (k: Checks) => all.filter(q => q.checks === k).length; return [note('Changes that wait to be read or are still being made.'),
    h('div', { cls: 'strip' }, h('div', null, (['pass', 'pending', 'fail'] as Checks[]).map(k => n(k) > 0 && h('i', { cls: 'c-' + k, style: `flex:${n(k)}` }))), h('p', null, (['pass', 'pending', 'fail'] as Checks[]).map(k => n(k) > 0 && h('span', { cls: 'c-' + k }, `${n(k)} ${CHECK[k][0]}`)))),
    ...WORLDS.map(w => { const l = all.filter(q => q.planet === w.id).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || b.since - a.since); return l.length ? sec(w.name, '', ...l.map(q => item(c, 'pull/' + q.id, q.title, null, [h('span', null, `Number ${q.number}`), checks(q.checks), q.status === 'doing' ? h('span', null, 'Draft') : q.status === 'you' ? h('span', { cls: 'c-waiting' }, 'Waiting') : q.status === 'review' && h('span', null, 'Waits to be read'), h('span', null, `by ${q.by}`), h('span', null, `changed ${ago(new Date(q.since).toISOString())}`), itsShip(c, q.task)], q.task ? draftOf(q.task) : { title: `Read: ${q.title}`, goal: 'Read this change and say what is wrong with it.', planet: q.planet, ship: 'kite' }))) : null; })]; }
  if (id === 'agents') return [note('Who can be sent. Each kind flies its own kind of ship.'), h('section', { cls: 'sec' }, AGENTS.map(a => { const l = TASKS.filter(t => t.ship === a.ship && t.status !== 'todo' && t.status !== 'done'), on = l.filter(t => t.status === 'doing').length; return item(c, 'agent/' + a.id, a.name, a.does, [h('span', { cls: 'st' }, svg(outline(a.ship)), `Flies ${CLASSES[a.ship].name}`), h('span', null, a.may), h('span', { cls: on ? 'c-working' : '' }, on ? `${on} under way` : 'None under way'), h('span', null, `${l.length} out in all`)], { ship: a.ship }); }))];
  return [note(FEED ? 'Where everything on this screen comes from.' : 'In a working version everything on this screen would come from places like these. Here nothing is read.'), h('section', { cls: 'sec' }, SOURCES.map(s => item(c, 'source/' + s.id, s.name, s.what, [h('span', { cls: 'st c-' + (s.ok ? 'pass' : 'fail') }, svg(icon(s.ok ? 'pass' : 'fail')), s.ok ? 'Read' : 'Not read'), h('span', null, `${s.ok ? '' : 'last read '}${s.mins < 60 ? s.mins + ' min' : Math.floor(s.mins / 60) + ' h'} ago`), s.note && h('span', { cls: 'c-fail' }, s.note)], { title: `Look into: ${s.name}`, goal: `Look into what ${s.name.toLowerCase()} says, and report.`, ship: 'dart' })))];
}
export function deck(c: Ctx, id: string): HTMLElement {
  const b = BOARDS.find(x => x.id === id), count: Record<string, number | string> = { development: PROJECTS.length, fleets: PROJECTS.length, agents: AGENTS.length, sources: SOURCES.length }, all: [string, string][] = [...BOARDS.map((x): [string, string] => [x.id, x.name]), ...TABS];
  return h('section', { cls: 'panel deck', 'aria-label': 'Mission Control' },
    h('nav', { 'aria-label': 'Mission Control' }, h('button', { cls: 'btn go', onclick: () => c.deploy({}) }, 'Deploy'), h('hr'), all.map(([k, t]) => h('button', { 'aria-current': k === id ? 'true' : undefined, onclick: () => c.go('board:' + k) }, t, h('i', null, BOARDS.some(x => x.id === k) ? TASKS.filter(x => x.board === k as BoardId).length : count[k] ?? '')))),
    h('main', { tabindex: '-1' }, h('div', { style: 'display:flex;justify-content:space-between;align-items:start;gap:16px' }, h('h2', null, tabName(id)), close(c.go, 'centre')),
      b ? [h('p', { cls: 'note', style: 'color:var(--quiet)' }, `${b.about}${FEED ? '' : ' Example tasks: change them in src/tasks.ts.'}`), groups(TASKS.filter(t => t.board === id), t => { const x = box(c, 'task/' + t.id, t.title, draftOf(t)); return card(t, c.go, 'board', x.quick, x.el); })] : tab(c, id)));
}

// ------------------------------------------------------------------ Deploy
export function deploy(d: Draft, launch: (d: Draft) => void, shut: () => void): HTMLElement {
  const free = 'Let it be chosen', goal = h('textarea', { id: 'goal', rows: 4, value: [d.title, d.goal].filter(Boolean).join('\n') + (d.note ? `\n\nMy note: ${d.note}` : ''), placeholder: 'What should it do?', oninput: () => { go.disabled = !goal.value.trim() || !!FEED && !FEED.deploy; say(); } });
  const planet = h('select', { id: 'planet', onchange: () => say() }, h('option', { value: '' }, free), WORLDS.map(w => h('option', { value: w.id, selected: w.id === d.planet }, w.name))), ship = h('select', { id: 'ship', onchange: () => say() }, h('option', { value: '' }, free), AGENTS.map(a => h('option', { value: a.ship, selected: a.ship === d.ship }, `${CLASSES[a.ship].name}: ${a.name.toLowerCase()}, ${a.does.charAt(0).toLowerCase()}${a.does.slice(1)}`)));
  const now = (): Draft => ({ ...d, title: d.task || d.title ? d.title : undefined, goal: d.title ? d.goal : goal.value.trim(), note: d.title ? changed() : undefined, planet: (planet.value || undefined) as PlanetId | undefined, ship: (ship.value || undefined) as ShipClass | undefined }), told = h('p', { role: 'status', style: 'color:var(--soft)' });
  const was = goal.value, changed = () => goal.value.trim() === was.trim() ? d.note : goal.value.trim(); const say = () => { const x = choose({ ...now(), goal: goal.value }); told.textContent = goal.value.trim() ? `It will fly to ${nameOf(x.planet)} in ${/^[AEIOU]/.test(CLASSES[x.ship].name) ? 'an' : 'a'} ${CLASSES[x.ship].name}.` : ''; };
  const go: HTMLButtonElement = h('button', { cls: 'btn go', disabled: !goal.value.trim() || !!FEED && !FEED.deploy, onclick: () => launch(now()) }, 'Launch'); say();
  return h('section', { cls: 'panel side', 'aria-label': 'Deploy' }, h('div', { cls: 'phead' }, h('div', null, h('h2', { tabindex: '-1' }, 'Deploy'), h('p', null, !FEED ? 'An example: a ship flies, but nothing is run.' : FEED.deploy ? `Launch sends this order to ${FEED.deploy}.` : 'Not connected yet, so nothing can be sent. See docs/setup.md.')), h('button', { cls: 'x', onclick: shut }, 'Close ', h('kbd', null, 'Esc'))),
    h('div', { cls: 'pbody' }, h('label', null, h('span', null, 'Mission'), goal), h('label', null, h('span', null, 'Planet'), planet), h('label', null, h('span', null, 'Kind of ship'), ship), told), h('div', { cls: 'pfoot' }, go, h('button', { cls: 'btn', onclick: shut }, 'Cancel')));
}
