import { FEED, when, type Feed } from './feed.ts';
import { TASKS } from './tasks.ts';
import { WORLDS } from './world/system.ts';
import type { PlanetId, Status, Task } from './types.ts';
import type { ShipClass } from './gfx/fleet-classes.ts';

/** What Mission Control shows besides the two boards. All of it is invented, like the tasks; change it to suit. */
export const TABS: [string, string][] = [['development', 'In development'], ['fleets', 'Fleets'], ['pulls', 'Pull requests'], ['agents', 'Agents'], ['sources', 'Sources']];

/** A project with several agents on it is a fleet. `tasks` are lines of `src/tasks.ts`: the board, and which line of it. */
export interface Project { id: string; name: string; planet: PlanetId; stage: string; aim: string; tasks: string[] }
const ids = (board: string, ...n: number[]) => n.map(i => `${board}-${i}`);
/** The projects of your own file: those it lists, and any that a task names. */
export const projectsOf = (f: Feed): Project[] => [...new Set([...f.projects!.map(p => p.id), ...f.tasks.flatMap(t => t.project ? [t.project] : [])])].flatMap(id => { const p = f.projects!.find(x => x.id === id), l = f.tasks.filter(t => t.project === id); return l.length ? [{ id, name: p?.name ?? id, planet: p?.planet && f.planets[p.planet] ? p.planet : l[0].planet, stage: p?.stage ?? '', aim: p?.aim ?? '', tasks: l.map(t => t.id) }] : []; });
export const PROJECTS: Project[] = FEED ? projectsOf(FEED) : [
  { id: 'api2', name: 'API, second version', planet: 'api', stage: 'Building', aim: 'Limits, paging and passkeys before the old routes go.', tasks: [...ids('coding', 1, 2, 3, 5, 6, 7), ...ids('growth', 5)] },
  { id: 'site', name: 'Faster, clearer website', planet: 'website', stage: 'Building', aim: 'Loads in a second and works on every screen.', tasks: ids('coding', 8, 9, 10, 11, 12, 13) },
  { id: 'app3', name: 'Mobile App 3.0', planet: 'mobile', stage: 'Testing', aim: 'Keeps working without a connection.', tasks: [...ids('coding', 14, 15, 16, 17, 18, 19), ...ids('growth', 4)] },
  { id: 'region', name: 'Second region', planet: 'cloud', stage: 'Planning', aim: 'One region can fail and nobody notices.', tasks: [...ids('coding', 4, 20, 21, 22, 23), ...ids('growth', 6)] },
  { id: 'launch', name: 'Public launch', planet: 'website', stage: 'Writing', aim: 'One post, one headline and a two minute demo.', tasks: ids('growth', 1, 2, 3, 9) },
  { id: 'sdks', name: 'SDKs that are easy to start with', planet: 'cli', stage: 'In review', aim: 'One command to install, output as it arrives.', tasks: ids('coding', 27, 28, 29, 30) },
  { id: 'plugins', name: 'Plugins', planet: 'open', stage: 'In review', aim: 'Others can add to it without asking first.', tasks: [...ids('coding', 31, 32, 33), ...ids('growth', 10)] },
  { id: 'guides', name: 'Docs and wiki, tidied', planet: 'docs', stage: 'Writing', aim: 'A new person finds their way in a week.', tasks: [...ids('coding', 24, 25, 26, 34, 35, 36), ...ids('growth', 7, 8, 11, 12)] },
];

/** The project a line of a board belongs to, if any. */
export const projectOf = (task: string) => PROJECTS.find(p => p.tasks.includes(task));

/** The kinds of agent. Each flies one kind of ship. */
export const AGENTS: { id: string; name: string; ship: ShipClass; does: string; may: string }[] = FEED?.agents ? FEED.agents.map(a => ({ ...a, may: a.may ?? '' })) : [
  { id: 'builder', name: 'Builder', ship: 'arrow', does: 'Builds or fixes one thing, with its tests.', may: 'May change files' },
  { id: 'scout', name: 'Scout', ship: 'dart', does: 'Looks into a question and reports what it found.', may: 'Reads only' },
  { id: 'reviewer', name: 'Reviewer', ship: 'kite', does: 'Reads a change the way a stranger would.', may: 'Reads only' },
  { id: 'splitter', name: 'Splitter', ship: 'fork', does: 'Tries two ways at once and keeps the better one.', may: 'May change files' },
  { id: 'mover', name: 'Mover', ship: 'hauler', does: 'Carries big, slow jobs: upgrades, moves, long texts.', may: 'May change files' },
];

export interface Source { id: string; name: string; what: string; ok: boolean; note: string; mins: number }
export const sourcesOf = (f: Feed): Source[] => (f.sources ?? [{ id: 'file', name: 'Your file', what: 'Everything on this screen', ok: true, at: f.updated }]).map(s => ({ id: s.id, name: s.name, what: s.what ?? '', ok: s.ok, note: s.note ?? '', mins: Math.max(0, Math.round((Date.now() - when(s.at)) / 60000)) }));
export const SOURCES: Source[] = FEED ? sourcesOf(FEED) : [
  { id: 'code', name: 'Code host', what: 'Repositories and pull requests', ok: true, note: '', mins: 1 },
  { id: 'issues', name: 'Issue tracker', what: 'The two boards', ok: true, note: '', mins: 2 },
  { id: 'checks', name: 'Build checks', what: 'Whether the tests pass', ok: true, note: '', mins: 1 },
  { id: 'errors', name: 'Error reports', what: 'Crashes, and how often', ok: true, note: '', mins: 4 },
  { id: 'visits', name: 'Website visits', what: 'Where readers come from', ok: true, note: '', mins: 38 },
  { id: 'inbox', name: 'Support inbox', what: 'What customers ask', ok: false, note: 'Its sign-in has run out', mins: 190 },
  { id: 'calendar', name: 'Release calendar', what: 'What goes out when', ok: true, note: '', mins: 15 },
];

/** Every coding task that is being built, read or has failed has a pull request. Some come from people outside, or from a machine that keeps things up to date. */
export type Checks = 'pass' | 'fail' | 'pending';
export interface Pull { id: string; number: number; title: string; planet: PlanetId; by: string; checks: Checks; status: Status; since: number; task: Task | null }
const born = Date.now(), OUTSIDE: [number, PlanetId, string, string, Checks, number][] = [
  [388, 'open', 'Add a Portuguese translation', 'a contributor', 'pass', 300], [391, 'cli', 'Fix a typing mistake in the help text', 'a contributor', 'pass', 210], [395, 'docs', 'Show how to use a proxy', 'a contributor', 'fail', 140],
  [389, 'open', 'Explain how to run the tests', 'a contributor', 'pass', 1500], [390, 'open', 'Support older browsers', 'a contributor', 'fail', 820], [396, 'open', 'Say what the errors mean', 'a contributor', 'pending', 34],
  [387, 'website', 'Update the build tools', 'the update helper', 'pass', 1300], [392, 'website', 'Smaller pictures on phones', 'a teammate', 'pass', 260],
  [386, 'api', 'Update the web server', 'the update helper', 'pass', 1300], [393, 'api', 'Log slow requests', 'a teammate', 'pass', 400],
  [384, 'cloud', 'Update the base image', 'the update helper', 'fail', 1290], [394, 'cloud', 'Label every machine', 'a teammate', 'pass', 180], [385, 'cloud', 'Rotate the logs weekly', 'a teammate', 'pass', 700],
  [383, 'mobile', 'Update the camera library', 'the update helper', 'pass', 1280], [397, 'mobile', 'Larger buttons on tablets', 'a teammate', 'pending', 22],
  [382, 'cli', 'Update the test runner', 'the update helper', 'pass', 1270], [398, 'docs', 'Fix two dead links', 'a contributor', 'pass', 95], [381, 'docs', 'Add a page about limits', 'a teammate', 'pass', 610],
  [380, 'wiki', 'Correct the holiday list', 'a teammate', 'pass', 350], [379, 'wiki', 'Archive the old plans', 'a teammate', 'pass', 900],
];
let own = FEED?.pulls ?? [];
/** Takes over what your file says now. */
export function renew(f: Feed) { PROJECTS.splice(0, PROJECTS.length, ...projectsOf(f)); SOURCES.splice(0, SOURCES.length, ...sourcesOf(f)); own = f.pulls!; }
export const pulls = (): Pull[] => FEED ? own.map(q => ({ ...q, id: `${q.planet}-${q.number}`, status: q.status ?? 'review', since: when(q.since), task: TASKS.find(t => t.id === q.task) ?? null })) : [
  ...TASKS.filter(t => t.board === 'coding' && ['doing', 'review', 'failed', 'you'].includes(t.status)).map(t => ({ id: t.id, number: 400 + TASKS.indexOf(t) * 3, title: t.title, planet: t.planet, by: AGENTS.find(a => a.ship === t.ship)!.name, checks: (t.status === 'failed' ? 'fail' : t.status === 'doing' ? 'pending' : 'pass') as Checks, status: t.status, since: t.since, task: t })),
  ...OUTSIDE.map(([number, planet, title, by, checks, mins]) => ({ id: 'pull-' + number, number, title, planet, by, checks, status: 'review' as Status, since: born - mins * 60000, task: null })),
];

/** What Deploy starts from. Anything left out is chosen for you. */
export interface Draft { title?: string; goal?: string; note?: string; planet?: PlanetId; ship?: ShipClass; task?: string; box?: string }
/** The planet and the ship that suit the words best. */
export function choose(d: Draft): { planet: PlanetId; ship: ShipClass } {
  const w = `${d.title ?? ''} ${d.goal ?? ''} ${d.note ?? ''}`.toLowerCase(), has = (...x: string[]) => x.some(y => new RegExp(`\\b${y}`).test(w));
  const planet: PlanetId = d.planet ?? (FEED ? (WORLDS.find(x => w.includes(x.name.toLowerCase())) ?? WORLDS[0]).id : has('app', 'phone', 'mobile', 'screen') ? 'mobile' : has('api', 'route', 'key', 'database', 'endpoint') ? 'api' : has('server', 'region', 'disk', 'backup', 'cloud', 'bill') ? 'cloud' : has('sdk', 'cli', 'command', 'shell', 'terminal') ? 'cli' : has('guide', 'docs', 'example', 'sample') ? 'docs' : has('wiki', 'meeting', 'on-call', 'notes') ? 'wiki' : has('plugin', 'contribut', 'license', 'issue') ? 'open' : 'website');
  return { planet, ship: d.ship ?? (has('look into', 'find out', 'why', 'which', 'compare', 'measure') ? 'dart' : has('review', 'read ', 'check') ? 'kite' : has('try both', 'two ways', 'either') ? 'fork' : has('move', 'upgrade', 'rewrite', 'migrate', 'translate') ? 'hauler' : 'arrow') };
}
/** Sends a ship, in the example. A task that has not started, waits or has stopped is taken up again; anything else gets a ship of its own. */
export function send(d: Draft): Task {
  const c = choose(d), old = TASKS.find(t => t.id === d.task), fresh = !old || old.status === 'doing' || old.status === 'done'; const note = d.note?.trim(), now = Date.now();
  if (old && !fresh) { old.status = 'doing'; old.since = now; if (d.ship) old.ship = d.ship; if (note) old.said = note; return old; }
  const first = (d.title || d.goal || note || 'New mission').trim().split('\n')[0], t: Task = { id: `sent-${sent++}`, board: old?.board ?? 'coding', planet: c.planet, title: (old ? `${old.title}, next step` : first).slice(0, 60), note: d.goal && d.goal !== first ? d.goal : 'Sent from Mission Control.', status: 'doing', ship: c.ship, since: now, said: note || undefined }; TASKS.push(t); return t;
}
let sent = 1;
