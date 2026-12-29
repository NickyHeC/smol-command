import type { BoardId, PlanetId, Status, Task } from './types.ts';
import type { ShipClass } from './gfx/fleet-classes.ts';

/** The name of the place in the middle. */
export const CENTRE = 'workstation';
/** The two boards. The big ring is the first, the small ring the second. */
export const BOARDS: { id: BoardId; name: string; ring: string; about: string }[] = [
  { id: 'coding', name: 'Coding Todo', ring: 'the big ring', about: 'What to build, fix and ship.' },
  { id: 'growth', name: 'Growth and Operation Tasks', ring: 'the small ring', about: 'What to write, plan, measure and look after.' },
];

/**
 * Template tasks, all of them invented. Replace them with your own.
 * Each line is: status, planet, title, note, kind of ship.
 * Status: 'todo' stays on the board, 'doing' flies at its planet, 'you' waits there for a person, 'done' parks round the centre.
 */
type Row = [Status, PlanetId, string, string, ShipClass?];
const coding: Row[] = [
  ['you', 'cloud', 'Choose a second region', 'Two regions are priced and tested. Someone has to pick one.', 'kite'],
  ['doing', 'cloud', 'Scale workers by queue length', 'Start more workers when jobs wait longer than a minute.'],
  ['doing', 'cloud', 'Rotate the logs nightly', 'Keep thirty days, compress the rest.', 'hauler'],
  ['todo', 'cloud', 'Practise restoring a backup', 'Restore into an empty database and time it.'],
  ['done', 'cloud', 'Health check for every service', 'One address that answers yes or no.'],
  ['done', 'cloud', 'Alert when a disk is nearly full', 'Warn at eighty percent.', 'dart'],
  ['doing', 'website', 'Make the home page load in a second', 'Smaller pictures first, then fewer scripts.'],
  ['todo', 'website', 'Dark theme', 'Follow the setting of the reader’s computer.'],
  ['todo', 'website', 'Fix the menu on small screens', 'It covers the first button.'],
  ['done', 'website', 'New pricing page', 'Three plans, one table, no surprises.', 'fork'],
  ['done', 'website', 'Alt text for every picture', 'Checked with a screen reader.', 'kite'],
  ['doing', 'docs', 'Rewrite the quick start', 'From nothing to a first result in five minutes.', 'hauler'],
  ['todo', 'docs', 'Test every code sample', 'Run them all on each release.'],
  ['done', 'docs', 'Search that forgives typing mistakes', 'Close matches come up too.'],
  ['done', 'docs', 'One page for each error message', 'What it means and what to do next.', 'hauler'],
  ['doing', 'cli', 'Python SDK: retry when the network drops', 'Three tries, waiting longer each time.'],
  ['doing', 'cli', 'Shell completion', 'For bash, zsh and fish.', 'dart'],
  ['you', 'cli', 'Agree the name of the new command', 'Short and easy to remember, or long and clear?', 'fork'],
  ['todo', 'cli', 'TypeScript SDK: stream the output', 'Show each line as it arrives.'],
  ['done', 'cli', 'Friendlier error messages', 'Say what went wrong and how to put it right.'],
  ['done', 'cli', 'One command to install it', 'The same on every system.'],
  ['doing', 'open', 'Speed up the test suite', 'Run the slow half side by side.', 'dart'],
  ['doing', 'open', 'Plugin interface, first version', 'Small, documented and easy to change later.'],
  ['todo', 'open', 'Label good first issues', 'Ten of them, each with a pointer to the right file.'],
  ['done', 'open', 'Build for ARM as well', 'Tested on two machines.'],
  ['done', 'open', 'Checks on every pull request', 'Format, build and tests.', 'kite'],
];
const growth: Row[] = [
  ['doing', 'website', 'Write the launch post', 'What it does, who it is for, one good picture.', 'hauler'],
  ['you', 'website', 'Approve the new headline', 'Two versions did equally well.', 'fork'],
  ['todo', 'website', 'Plan next month’s posts', 'One a week, each answering a real question.'],
  ['done', 'website', 'Weekly traffic report', 'Where readers come from and where they leave.', 'kite'],
  ['doing', 'cloud', 'Review the monthly bill', 'Find the three largest costs.', 'kite'],
  ['done', 'cloud', 'Publish a status page', 'So nobody has to ask whether it is down.', 'hauler'],
  ['todo', 'docs', 'Ask five new users where they got stuck', 'Watch them, do not help them.'],
  ['done', 'docs', 'Collect the ten most asked questions', 'Answer them on one page.', 'dart'],
  ['doing', 'cli', 'Record a two minute demo', 'One take, no slides.', 'hauler'],
  ['doing', 'open', 'Answer new issues within a day', 'Even when the answer is not yet.', 'kite'],
  ['todo', 'open', 'Thank this month’s contributors', 'By name, in the release notes.'],
  ['done', 'open', 'Write the contributor guide', 'How to build it, test it and send a change.', 'hauler'],
];
const list = (board: BoardId, rows: Row[]): Task[] => rows.map(([status, planet, title, note, ship = 'arrow'], i) => ({ id: `${board}-${i + 1}`, board, planet, title, note, status, ship }));
export const TASKS: Task[] = [...list('coding', coding), ...list('growth', growth)];
