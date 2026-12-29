import { CLASSES, type ShipClass } from '../gfx/fleet-classes.ts';
import { projectOf } from '../control.ts';
import { LOG } from '../day.ts';
import { FEED } from '../feed.ts';
import { ribbonOf } from '../gfx/ship.ts';
import { BOARDS, CENTRE, SPARE, TASKS } from '../tasks.ts';
import type { BoardId, Status, Task } from '../types.ts';
import { pairs, WORLDS } from '../world/system.ts';
import { ago, h, plural, svg } from './dom.ts';
import { mark, outline, STATE_OF, STATUS } from './words.ts';

type Go = (view: string) => void;
export const ORDER: Status[] = ['you', 'failed', 'doing', 'review', 'paused', 'todo', 'done'];
export const nameOf = (id: string) => WORLDS.find(w => w.id === id)?.name ?? CENTRE;
export const boardName = (id: BoardId) => BOARDS.find(b => b.id === id)!.name;
export const tag = (s: Status) => h('span', { cls: 'st ' + (s === 'todo' ? '' : 'c-' + STATE_OF[s]) }, svg(mark(s)), STATUS[s]);
export const close = (go: Go, to: string) => h('button', { cls: 'x', onclick: () => go(to) }, 'Close ', h('kbd', null, 'Esc'));
const head = (go: Go, title: string, sub: string, to = 'chart') => h('div', { cls: 'phead' }, h('div', null, h('h2', { tabindex: '-1' }, title), h('p', null, sub)), close(go, to));

export const since = (t: Task) => ago(new Date(t.since).toISOString());
const SAID: Record<Status, string> = { doing: 'started', review: 'sent for review', done: 'finished', failed: 'checks failed', you: 'waiting for an answer', paused: 'paused', todo: 'planned' };
/** What happened, newest first: the time, the task and what became of it. */
function today(go: Go, planet?: string, most = 8) {
  const l = LOG.filter(e => !planet || e.task.planet === planet).slice(0, most); if (!l.length) return null;
  return [h('h3', { style: 'margin-top:22px' }, 'Today'), h('ul', { cls: 'day' }, l.map(e => h('li', null, h('time', null, new Date(e.at).toTimeString().slice(0, 5)), h('button', { onclick: () => go(e.task.status === 'todo' ? 'planet:' + e.task.planet : 'ship:' + e.task.id) }, e.task.title), h('span', { cls: 'st ' + (e.status === 'todo' ? '' : 'c-' + STATE_OF[e.status]) }, svg(mark(e.status)), SAID[e.status], planet ? '' : ', ' + nameOf(e.task.planet)))))];
}
export function card(t: Task, go: Go, where: 'planet' | 'board', quick?: Node, box?: Node) {
  return h('div', { cls: 'item' }, h('div', null, h('b', null, t.title), h('p', null, t.note), t.said && h('p', null, `You wrote: ${t.said}`)), h('div', { cls: 'under' }, h('div', { cls: 'meta' }, tag(t.status), t.status !== 'todo' && h('span', null, since(t)),
    where === 'board' ? h('button', { onclick: () => go('planet:' + t.planet) }, nameOf(t.planet)) : h('button', { onclick: () => go('board:' + t.board) }, boardName(t.board)),
    t.status !== 'todo' && h('button', { onclick: () => go('ship:' + t.id) }, 'See its ship')), quick), box);
}
export const groups = (tasks: Task[], draw: (t: Task) => Node) => ORDER.map(s => { const l = tasks.filter(t => t.status === s); return l.length ? h('section', { cls: 'sec' + (s === 'you' ? ' need' : s === 'failed' ? ' bad' : '') }, h('h3', null, STATUS[s], h('i', null, l.length)), l.map(draw)) : null; });

export function planet(id: string, go: Go, deploy: () => void) {
  const w = WORLDS.find(x => x.id === id)!;
  return h('section', { cls: 'panel side', 'aria-label': w.name }, head(go, w.name, w.what), h('div', { cls: 'pbody' }, w.why && h('p', { cls: 'note' }, w.why), h('dl', { cls: 'facts' }, h('dt', null, 'Linked to'), h('dd', { cls: 'tied' }, pairs(WORLDS.map(x => [x.id, x.uses])).filter(l => l.includes(id)).map(l => l[0] === id ? l[1] : l[0]).map(o => h('button', { onclick: () => go('planet:' + o) }, nameOf(o)))), h('dt', null, 'Size'), h('dd', null, `${w.size} MB of code`)), today(go, id, 4), groups(TASKS.filter(t => t.planet === id), t => card(t, go, 'planet')), parked(id, go)), h('div', { cls: 'pfoot' }, h('button', { cls: 'btn go', onclick: deploy }, 'Deploy here')));
}
export function centre(go: Go, deploy: () => void) {
  return h('section', { cls: 'panel side', 'aria-label': CENTRE }, head(go, CENTRE, 'The place everything is sent from and comes home to'), h('div', { cls: 'pbody' },
    h('h3', null, 'Boards'), h('ul', { cls: 'rows' }, BOARDS.map(b => h('li', null, h('button', { onclick: () => go('board:' + b.id) }, b.name, h('small', null, `${b.ring}, ${plural(TASKS.filter(t => t.board === b.id).length, 'task')}`))))), today(go),
    h('h3', { style: 'margin-top:22px' }, 'Home, in the circle'), h('ul', { cls: 'rows' }, TASKS.filter(t => t.status === 'done').map(t => h('li', null, h('button', { onclick: () => go('ship:' + t.id) }, t.title, h('small', null, nameOf(t.planet))))))), h('div', { cls: 'pfoot' }, h('button', { cls: 'btn go', onclick: deploy }, 'Deploy'), h('button', { cls: 'btn', onclick: () => go('board:coding') }, 'Open Mission Control')));
}
/** The ships parked round a planet, for those who do not point. */
const parked = (id: string, go: Go) => { const l = SPARE.filter(s => s.planet === id); return [h('h3', { style: 'margin-top:22px' }, 'Parked here'), h('p', { cls: 'note' }, `${plural(l.length, 'ship')} with nothing to do yet.`), h('div', { cls: 'spare' }, l.map(s => h('button', { 'aria-label': `${CLASSES[s.kind].name}, parked`, onclick: () => go('ship:' + s.id) }, svg(outline(s.kind)))))]; };
/** The stripe of a project, as its ships wear it. */
const stripe = (project: string) => { const n = ribbonOf(project); return h('span', { cls: `rib r${(n - 1) % 4 + 1}${n > 4 ? ' two' : ''}`, 'aria-hidden': 'true' }); };
export function ship(id: string, go: Go, home: string) {
  const fact = (k: string, v: Node | string) => [h('dt', null, k), h('dd', null, v)], s = SPARE.find(x => x.id === id);
  if (s) { const name = `${CLASSES[s.kind].name}, parked`; return h('section', { cls: 'panel side', 'aria-label': name }, head(go, name, 'Nothing to do yet. Ready for a task.', s.planet === 'centre' ? 'centre' : 'planet:' + s.planet), h('div', { cls: 'pbody' }, h('dl', { cls: 'facts' }, fact('Status', h('span', { cls: 'st c-paused' }, svg(outline(s.kind)), 'Parked')), fact(s.planet === 'centre' ? 'Place' : 'Planet', h('button', { onclick: () => go(s.planet === 'centre' ? 'centre' : 'planet:' + s.planet) }, nameOf(s.planet))), fact('Ship', h('span', { cls: 'st' }, svg(outline(s.kind)), `${CLASSES[s.kind].name}, ${CLASSES[s.kind].shape}`))))); }
  const t = TASKS.find(x => x.id === id)!, project = projectOf(id);
  return h('section', { cls: 'panel side', 'aria-label': t.title }, head(go, t.title, t.note, home), h('div', { cls: 'pbody' }, h('dl', { cls: 'facts' },
    fact('Status', tag(t.status)), fact('Since', since(t)), t.said ? fact('You wrote', t.said) : [], project ? fact('Project', h('span', null, stripe(project.id), project.name)) : [], fact('Planet', h('button', { onclick: () => go('planet:' + t.planet) }, nameOf(t.planet))), fact('Board', h('button', { onclick: () => go('board:' + t.board) }, boardName(t.board))), fact('Ship', h('span', { cls: 'st' }, svg(outline(t.ship)), `${CLASSES[t.ship].name}, ${CLASSES[t.ship].shape}`)))));
}
export function key(shut: () => void) {
  const row = (m: string, a: string, b: string) => [h('dt', null, svg(m)), h('dd', null, h('b', null, a), ' ', b)];
  return h('section', { cls: 'panel key', 'aria-label': 'Key' }, h('div', { cls: 'phead' }, h('div', null, h('h2', null, 'Key')), h('button', { cls: 'x', onclick: shut }, 'Close ', h('kbd', null, 'Esc'))), h('div', { cls: 'pbody' },
    h('p', null, `A mission is an item on either board. A mission that has started is a ship. ${FEED ? '' : 'This is an example day: something changes every few seconds, and none of it is real. '}The big ring is ${BOARDS[0].name}, the small one ${BOARDS[1].name}.`),
    h('h3', { style: 'margin-top:18px' }, 'Status'), h('dl', { style: 'margin-top:8px' }, row(mark('doing'), STATUS.doing, 'flying at its planet, blue'), row(mark('you'), STATUS.you, 'waiting there for a person, yellow'), row(mark('review'), STATUS.review, 'someone is reading it, white'), row(mark('failed'), STATUS.failed, 'off its line, red'), row(mark('paused'), STATUS.paused, 'lamps out, grey'), row(mark('done'), STATUS.done, 'home in the circle, green'), row(mark('todo'), STATUS.todo, 'on its board only'), row(outline('arrow'), 'Parked', 'nothing to do yet: small, dotted and grey')),
    h('h3', { style: 'margin-top:18px' }, 'Ships'), h('dl', { style: 'margin-top:8px' }, (Object.keys(CLASSES) as ShipClass[]).map(c => row(outline(c), CLASSES[c].name, CLASSES[c].shape))),
    h('p', { style: 'margin-top:8px' }, 'Ships of one project wear the same stripe. A ship with no project is plain. A dotted line between two planets: one project uses the other. The more code a project holds, the larger its planet.'),
    h('h3', { style: 'margin-top:18px' }, 'Moving about'), h('p', null, 'Drag to slide the map or turn the view, scroll to come closer, Shift and drag to turn the map. Tab reaches every name.')));
}
