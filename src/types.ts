import type { ShipClass } from './gfx/fleet-classes.ts';

export type PlanetId = 'cloud' | 'website' | 'docs' | 'cli' | 'open';
export type BoardId = 'coding' | 'growth';
/** Not started, under way, waiting for a person, finished. */
export type Status = 'todo' | 'doing' | 'you' | 'done';
/** One item on a board. Anything under way, waiting or finished is also a ship. */
export interface Task { id: string; board: BoardId; planet: PlanetId; title: string; note: string; status: Status; ship: ShipClass }
export type ShipState = 'working' | 'waiting' | 'docked';
export interface Ship { id: string; name: string; planet: PlanetId; state: ShipState; kind: ShipClass }
