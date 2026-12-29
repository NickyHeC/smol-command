import { ACTIVE, TASKS } from './tasks.ts';
import type { Status, Task } from './types.ts';

/** The example day moves on: every so often one task starts, is sent for review, fails, or is finished. Nothing here is real. */
export const EVERY = 14;
export interface Entry { at: number; task: Task; status: Status }
/** What happened today, newest first. */
export const LOG: Entry[] = TASKS.filter(t => t.status !== 'todo' && Date.now() - t.since < 10 * 3600e3).map(t => ({ at: t.since, task: t, status: t.status })).sort((a, b) => b.at - a.at);
const START = TASKS.map(t => t.status), TURNS: [Status, Status][] = [['doing', 'review'], ['todo', 'doing'], ['review', 'done'], ['doing', 'failed'], ['todo', 'doing'], ['review', 'done'], ['failed', 'doing'], ['doing', 'review'], ['you', 'doing'], ['review', 'done'], ['todo', 'doing'], ['doing', 'you'], ['doing', 'review'], ['review', 'done']];
let turn = 0;
const set = (t: Task, s: Status) => { t.status = s; t.since = Date.now(); LOG.unshift({ at: t.since, task: t, status: s }); LOG.length = Math.min(LOG.length, 60); };
/** Something you did yourself. */
export const note = (t: Task) => { LOG.unshift({ at: t.since, task: t, status: t.status }); };
/** One thing happens, but never to the task being read. When there is nothing left to start, the same day begins again. */
export function step(reading: string | null): Task | null {
  const here = (t: Task) => ACTIVE.includes(t.planet), busy = () => TASKS.filter(t => t.status === 'doing').length;
  for (let i = 0; i < TURNS.length; i++) {
    const [from, to] = TURNS[turn++ % TURNS.length]; if (from === 'doing' && busy() < 6) continue;
    const t = TASKS.filter(t => t.status === from && t.id !== reading && (here(t) || from === 'review')).sort((a, b) => a.since - b.since)[0]; if (t) { set(t, to); return t; }
  }
  if (reading) return null; TASKS.length = START.length; TASKS.forEach((t, i) => { if (t.status !== START[i]) { t.status = START[i]; t.since = Date.now(); } }); LOG.length = 0; return TASKS[0];
}
