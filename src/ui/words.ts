import type { ShipClass } from '../gfx/fleet-classes.ts';
import type { ShipState, Status } from '../types.ts';

/** The words and small marks the screen uses, in one place. */
export const STATUS: Record<Status, string> = { you: 'Needs you', failed: 'Checks failed', doing: 'Under way', review: 'In review', paused: 'Paused', todo: 'Not started', done: 'Finished' };
export const STATE_OF: Record<Exclude<Status, 'todo'>, ShipState> = { you: 'waiting', doing: 'working', review: 'review', paused: 'paused', failed: 'failed', done: 'docked' };
/** A shape for each status, so none is told by colour alone. */
const MARK: Record<Status, string> = { doing: '<path d="M8 1 14 14 8 11 2 14Z" fill="currentColor" stroke="none"/>', you: '<path d="M8 1 15 8 8 15 1 8Z"/><path d="M8 5v4M8 11v.5"/>', done: '<path d="M2 14h12M8 2 12 11H4Z"/>', failed: '<path d="M3 3 13 13M13 3 3 13"/>', review: '<path d="M1 8C4 3 12 3 15 8 12 13 4 13 1 8Z"/><circle cx="8" cy="8" r="1.8"/>', paused: '<path d="M5 3v10M11 3v10"/>', todo: '<circle cx="8" cy="8" r="5.5"/>' };
export const mark = (s: Status) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${MARK[s]}</svg>`;
const OUTLINE: Record<ShipClass, string> = { arrow: 'M12 2 20 21 12 16.5 4 21Z', dart: 'M12 1 13.6 14 17 22 12 19.5 7 22 10.4 14Z', kite: 'M12 4 22 19 12 16 2 19ZM12 9a2.6 2.6 0 1 0 .01 0Z', fork: 'M8.5 2 10.6 13 13.4 13 15.5 2 19 21 12 18 5 21Z', hauler: 'M12 1 16 10H14V17L17 22 12 20.5 7 22 10 17V10H8Z' };
export const outline = (c: ShipClass) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="${OUTLINE[c]}"/></svg>`;
