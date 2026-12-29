import type { ShipClass } from './gfx/fleet-classes.ts';

export type PlanetId = 'cloud' | 'website' | 'api' | 'mobile' | 'docs' | 'wiki' | 'cli' | 'open';
export type BoardId = 'coding' | 'growth';
/** Not started, under way, waiting for a person, being read by someone, set aside, checks failed, finished. */
export type Status = 'todo' | 'doing' | 'you' | 'review' | 'paused' | 'failed' | 'done';
/** One item on a board. Anything that has started is also a ship. `since` is when it got its status. */
export interface Task { id: string; board: BoardId; planet: PlanetId; title: string; note: string; status: Status; ship: ShipClass; since: number; /** What was typed with it when it was sent. */ said?: string; /** Its project, when it comes from your own file. */ project?: string }
export type ShipState = 'working' | 'waiting' | 'review' | 'paused' | 'failed' | 'docked' | 'idle';
export interface Ship { id: string; name: string; planet: PlanetId | 'centre'; state: ShipState; kind: ShipClass }
