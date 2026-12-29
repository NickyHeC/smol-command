import type { BoardId, PlanetId, Status, Task } from './types.ts';
import type { ShipClass } from './gfx/fleet-classes.ts';
import { FEED, when, type Feed } from './feed.ts';

/** The name of the place in the middle. */
export const CENTRE = 'workstation';
/** The two boards. The big ring is the first, the small ring the second. */
export const BOARDS: { id: BoardId; name: string; ring: string; about: string }[] = [
  { id: 'coding', name: FEED?.boards?.coding ?? 'Coding Todo', ring: 'the big ring', about: 'What to build, fix and ship.' },
  { id: 'growth', name: FEED?.boards?.growth ?? 'Growth and Operation Tasks', ring: 'the small ring', about: 'What to write, plan, measure and look after.' },
];

/**
 * An ordinary working day, all of it invented. Replace it with your own.
 * Each line is: status, planet, title, note, minutes since it got that status, kind of ship.
 *   'todo'    not started, on its board only      'review'  waiting for someone to read it
 *   'doing'   under way, engines on               'paused'  set aside for now
 *   'you'     waits for an answer from a person   'failed'  its checks failed
 *   'done'    finished, parked round the centre
 */
type Row = [Status, PlanetId, string, string, number?, ShipClass?];
const coding: Row[] = [
  ['doing', 'api', 'Rate limits per key', 'Count calls each minute and answer politely when it is too many.', 42],
  ['doing', 'api', 'Page through long lists', 'A hundred at a time, with a pointer to the next hundred.', 18, 'dart'],
  ['review', 'api', 'Sign in with a passkey', 'Works in every current browser. Needs a second pair of eyes.', 65, 'kite'],
  ['failed', 'api', 'Upgrade the database', '2 of 214 tests fail on the new version.', 26, 'hauler'],
  ['todo', 'api', 'Tell other services when a job ends', 'One call out, tried again if nobody answers.'],
  ['todo', 'api', 'Remove the old v1 routes', 'Nobody has used them for a month.'],
  ['done', 'api', 'Clearer error codes', 'Every error says what to do next.', 190],
  ['doing', 'website', 'Make the home page load in a second', 'Smaller pictures first, then fewer scripts.', 33],
  ['doing', 'website', 'Shorter sign-up form', 'Three questions in place of nine.', 9, 'fork'],
  ['review', 'website', 'Fix the menu on small screens', 'It covered the first button.', 48, 'dart'],
  ['todo', 'website', 'Dark theme', 'Follow the setting of the reader’s computer.'],
  ['todo', 'website', 'Cookie notice in plain words', 'Two buttons of the same size.'],
  ['done', 'website', 'Alt text for every picture', 'Checked with a screen reader.', 150, 'kite'],
  ['doing', 'mobile', 'Work without a connection', 'Keep changes on the phone and send them later.', 71, 'hauler'],
  ['doing', 'mobile', 'Fix the crash when the screen turns', 'Reported four times since this morning.', 6, 'dart'],
  ['you', 'mobile', 'Choose the new app icon', 'Three are drawn. Someone has to pick one.', 95, 'fork'],
  ['todo', 'mobile', 'Widget for the home screen', 'Today’s numbers at a glance.'],
  ['todo', 'mobile', 'Larger text setting', 'Every screen has to survive it.'],
  ['done', 'mobile', 'Shrink the download by a third', 'Old pictures and an unused library are gone.', 220],
  ['you', 'cloud', 'Choose a second region', 'Two regions are priced and tested.', 110, 'kite'],
  ['paused', 'cloud', 'Move old logs to cheaper storage', 'Waits for the new contract.', 380, 'hauler'],
  ['todo', 'cloud', 'Practise restoring a backup', 'Restore into an empty database and time it.'],
  ['done', 'cloud', 'Alert when a disk is nearly full', 'Warns at eighty percent.', 240, 'dart'],
  ['review', 'docs', 'Rewrite the quick start', 'From nothing to a first result in five minutes.', 84, 'hauler'],
  ['todo', 'docs', 'Test every code sample', 'Run them all on each release.'],
  ['done', 'docs', 'Search that forgives typing mistakes', 'Close matches come up too.', 300],
  ['review', 'cli', 'TypeScript SDK: stream the output', 'Shows each line as it arrives.', 37],
  ['paused', 'cli', 'Shell completion', 'Works for zsh. Bash and fish come later.', 1450, 'dart'],
  ['todo', 'cli', 'Python SDK: retry when the network drops', 'Three tries, waiting longer each time.'],
  ['done', 'cli', 'One command to install it', 'The same on every system.', 175],
  ['failed', 'open', 'Build for Windows on ARM', 'The build machine ran out of space.', 130],
  ['review', 'open', 'Plugin interface, first version', 'Small, documented and easy to change later.', 55, 'fork'],
  ['todo', 'open', 'Label good first issues', 'Ten of them, each with a pointer to the right file.'],
  ['todo', 'wiki', 'Draw the whole system on one page', 'Boxes, arrows and who to ask about each.'],
  ['paused', 'wiki', 'Merge the two on-call guides', 'They disagree about who to wake first.', 1300, 'fork'],
  ['done', 'wiki', 'Write down how a release works', 'Nine steps, with the person for each.', 205, 'hauler'],
];
const growth: Row[] = [
  ['doing', 'website', 'Write the launch post', 'What it does, who it is for, one good picture.', 52, 'hauler'],
  ['you', 'website', 'Approve the new headline', 'Two versions did equally well.', 38, 'kite'],
  ['done', 'website', 'Weekly traffic report', 'Where readers come from and where they leave.', 270, 'kite'],
  ['review', 'mobile', 'Answer this week’s store reviews', 'Eleven replies are drafted.', 29],
  ['done', 'api', 'Tell customers the v1 routes are going', 'Sent to the nine who still used them.', 280, 'hauler'],
  ['review', 'cloud', 'Check the monthly bill', 'One server nobody knows about.', 60, 'dart'],
  ['todo', 'docs', 'Ask five new users where they got stuck', 'Watch them, do not help them.'],
  ['done', 'docs', 'Collect the ten most asked questions', 'Answered on one page.', 330, 'dart'],
  ['todo', 'cli', 'Record a two minute demo', 'One take, no slides.'],
  ['done', 'open', 'Thank this month’s contributors', 'By name, in the release notes.', 160],
  ['review', 'wiki', 'Notes from Monday’s planning', 'Decisions first, then who does what.', 22, 'dart'],
  ['done', 'wiki', 'Welcome page for new people', 'What to read, install and ask in the first week.', 125],
];
const list = (board: BoardId, rows: Row[]): Task[] => rows.map(([status, planet, title, note, mins = 0, ship = 'arrow'], i) => ({ id: `${board}-${i + 1}`, board, planet, title, note, status, ship, since: Date.now() - mins * 60000 }));
/** The tasks of your own file. */
export const tasksOf = (f: Feed): Task[] => f.tasks.map(t => ({ id: t.id, board: t.board!, planet: t.planet, title: t.title, note: t.note ?? '', status: t.status, ship: t.ship!, since: when(t.since), project: t.project }));
export const TASKS: Task[] = FEED ? tasksOf(FEED) : [...list('coding', coding), ...list('growth', growth)];
/** The planets with work going on now. The example day moves mostly there. */
export const ACTIVE: PlanetId[] = ['api', 'website', 'mobile'];
/** How many ships lie parked round each planet with nothing to do yet. They are grey, and belong to no task. */
export const PARKED: Partial<Record<PlanetId, number>> = FEED ? Object.fromEntries(Object.entries(FEED.parked ?? {}).filter(([p]) => FEED!.planets[p as PlanetId])) : { api: 9, website: 8, mobile: 6, cloud: 10, docs: 7, wiki: 6, cli: 8, open: 9 };
const KINDS: ShipClass[] = ['arrow', 'dart', 'arrow', 'kite', 'hauler', 'arrow', 'fork', 'dart'];
const parked = (planet: PlanetId | 'centre', n: number, p: number) => Array.from({ length: n }, (_, i) => ({ id: `parked-${planet}-${i + 1}`, planet, kind: KINDS[(i + p * 3) % KINDS.length] }));
/** The places in the circle round the centre that grey ships have; the green ones, finished, fill the rest. */
export const GREY = FEED ? [] : [2, 5, 9, 10, 12, 13, 15, 17, 18, 21];
export const SPARE = [...(Object.keys(PARKED) as PlanetId[]).flatMap((planet, p) => parked(planet, PARKED[planet]!, p)), ...parked('centre', GREY.length, 1)];
