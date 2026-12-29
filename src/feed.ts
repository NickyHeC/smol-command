import type { ShipClass } from './gfx/fleet-classes.ts';
import type { BoardId, PlanetId, Status } from './types.ts';

/**
 * Your own factory instead of the example day. Set `VITE_FACTORY=/factory.json` in `.env.local` and the page reads that file when it opens and again every `every` seconds.
 * What goes in it is described in docs/setup.md. Without the setting nothing is asked for and the example runs.
 */
export interface Feed {
  /** When it was written. */ updated: string; /** Seconds between two readings. */ every?: number;
  /** Which of the eight planets you use, and for what. */ planets: Partial<Record<PlanetId, { name: string; what?: string; size?: number; uses?: PlanetId[] }>>;
  boards?: Partial<Record<BoardId, string>>;
  tasks: { id: string; board?: BoardId; planet: PlanetId; title: string; note?: string; status: Status; since?: string; ship?: ShipClass; project?: string }[];
  projects?: { id: string; name?: string; planet?: PlanetId; stage?: string; aim?: string }[];
  pulls?: { number: number; title: string; planet: PlanetId; by: string; checks: 'pass' | 'fail' | 'pending'; status?: Status; since?: string; task?: string }[];
  agents?: { id: string; name: string; ship: ShipClass; does: string; may?: string }[];
  sources?: { id: string; name: string; what?: string; ok: boolean; note?: string; at?: string }[];
  /** Grey ships with nothing to do, by planet. */ parked?: Partial<Record<PlanetId, number>>;
  /** Where Deploy sends its order. Left out, Deploy says that it is not connected. */ deploy?: string;
}
const PLANETS = ['cloud', 'website', 'api', 'mobile', 'docs', 'wiki', 'cli', 'open'], STATUSES = ['todo', 'doing', 'you', 'review', 'paused', 'failed', 'done'], SHIPS = ['arrow', 'dart', 'kite', 'fork', 'hauler'], FINISHED = 14;
/** Keeps what can be drawn and says in the console what was left out, and why. */
export function tidy(raw: Feed): Feed {
  if (!raw || typeof raw !== 'object' || !raw.planets || !Array.isArray(raw.tasks)) throw new Error('it needs "planets" and "tasks"');
  const planets = Object.fromEntries(Object.entries(raw.planets).filter(([id]) => PLANETS.includes(id) || console.warn(`Planet "${id}" left out: use one of ${PLANETS.join(', ')}.`))) as Feed['planets']; if (!Object.keys(planets).length) throw new Error('it names no planet that exists');
  const seen = new Set<string>(), ok = (t: Feed['tasks'][number]) => { const why = !t.id || seen.has(t.id) ? 'it has no id of its own' : !planets[t.planet] ? `there is no planet "${t.planet}"` : !STATUSES.includes(t.status) ? `"${t.status}" is not a status` : ''; if (why) console.warn(`Task "${t.title}" left out: ${why}.`); else seen.add(t.id); return !why; };
  const tasks = raw.tasks.filter(ok).map(t => ({ ...t, ship: t.ship && SHIPS.includes(t.ship) ? t.ship : 'arrow' as const, board: t.board === 'growth' ? 'growth' as const : 'coding' as const })), done = tasks.filter(t => t.status === 'done').sort((a, b) => when(b.since) - when(a.since)).slice(0, FINISHED);
  return { ...raw, planets, tasks: tasks.filter(t => t.status !== 'done' || done.includes(t)), projects: (raw.projects ?? []).filter(p => p.id), pulls: (raw.pulls ?? []).filter(p => planets[p.planet]), agents: raw.agents?.filter(a => SHIPS.includes(a.ship)) };
}
/** A time as a number; now if there is none. */
export const when = (iso?: string) => { const t = iso ? Date.parse(iso) : NaN; return Number.isNaN(t) ? Date.now() : t; };

const from = import.meta.env.VITE_FACTORY as string | undefined;
export async function read(): Promise<Feed> { const r = await fetch(from!, { cache: 'no-store' }); if (!r.ok) throw new Error(`the answer was ${r.status}`); if (!/json/.test(r.headers.get('content-type') ?? '')) throw new Error('there is no such file, or it is not JSON'); return tidy(await r.json()); }
/** What the file said when the page was opened, or null for the example. */
export const FEED: Feed | null = from ? await read().catch(e => { document.querySelector('#ui')!.textContent = `${from} could not be read: ${(e as Error).message}. See docs/setup.md.`; throw e; }) : null;
