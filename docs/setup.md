# Set it up for your own software factory

A software factory here means: a few repositories, tasks on a list, and people or coding agents that work on them. The page draws that. It keeps no data of its own; it reads one file, `factory.json`, and draws what the file says. So setting it up means having something write that file.

| You have | It becomes |
|---|---|
| A repository, or any project | A planet, up to eight |
| A task, issue or ticket | A mission on one of the two boards |
| An agent or person at work on it | A ship at that planet |
| Several tasks that belong together | A project. Its ships are a fleet and wear the same stripe |

## 1. See it with a small file first

```bash
npm install
cp docs/factory.example.json public/factory.json
echo 'VITE_FACTORY=/factory.json' > .env.local
npm run dev
```

You now see three planets and five tasks in place of the example day. Change a `status` in `public/factory.json` and its ship moves within 30 seconds. To go back to the example day, delete `.env.local` and start again.

## 2. Fill the file from GitHub

If your work is on GitHub, a script writes the file for you. It needs the [GitHub command line tool](https://cli.github.com), signed in with `gh auth login`, and it only reads.

```bash
cp docs/factory.config.example.json factory.config.json
```

Put your repositories in `factory.config.json`, then keep this running beside `npm run dev`:

```bash
node scripts/from-github.mjs --watch
```

| On GitHub | On the map |
|---|---|
| Open issue | Not started: on its board only |
| Draft pull request, or changes asked for | Under way |
| Pull request with a failed check | Checks failed |
| Any other open pull request | In review |
| Merged in the last day | Finished |
| Label `waiting` | Waiting, for an answer from a person |
| Label `paused`, on a pull request | Paused |
| Label `growth` | On the second board instead of the first |
| Label `project:launch` | Part of the project `launch` |
| Label `ship:kite` | Flies a Kite. Also `arrow`, `dart`, `fork`, `hauler` |

An agent that opens a draft pull request when it starts shows up without any further work. Other label names can be set under `labels` in the config, for example `"labels": { "waiting": "needs-decision" }`. It reads at most 40 open issues and 40 open pull requests from each repository.

## 3. Or fill it from anything else

Jira, Linear, a spreadsheet, your own agent runner: have a script write the same file, as often as you like. [`factory.example.json`](factory.example.json) shows every part. Write to a second file and rename it, so that the page never reads half of one.

| Field | |
|---|---|
| `updated` | When the file was written. If it grows old, the page says so |
| `every` | Seconds between two readings by the page, at least 5. 30 if left out |
| `planets` | By planet: `name`, and if you like `what`, `size` (megabytes of code: larger is a larger planet) and `uses` (the planets it depends on: a dotted line to each) |
| `tasks` | `id`, `planet`, `title`, `status`, and if you like `note`, `since`, `board` (`coding` or `growth`), `ship`, `project` |
| `projects` | `id`, `name`, `planet`, `stage`, `aim` |
| `pulls` | `number`, `title`, `planet`, `by`, `checks` (`pass`, `fail` or `pending`), and if you like `status`, `since`, `task` |
| `agents`, `sources`, `parked`, `boards`, `deploy` | Optional: your kinds of agent, where the facts come from, grey ships by planet, names for the two boards, and step 4 |

The planets are `api`, `website`, `mobile`, `cloud`, `docs`, `wiki`, `cli` and `open`. Each has its own look; give it any name you like, and leave out the ones you do not need.

The statuses are `todo`, `doing`, `you` (waits for a person), `review`, `paused`, `failed` and `done`. The 14 latest finished tasks are shown. An entry that cannot be drawn is left out, and the browser's console says why.

If your agents run on your own machine, the simplest rule is: write `doing` when one starts, `you` when it asks something, `review` or `failed` when it stops, and `done` when its work is merged.

## 4. Connect Deploy

Until you do this, Deploy says that it is not connected and sends nothing. To connect it, set `deploy` in the file (or in `factory.config.json`) to an address of your own. Launch then sends it a `POST` with this:

```json
{ "title": "Faster search", "goal": "Under a second", "note": "Start with the index", "task": "SHOP-7", "planet": "website", "ship": "arrow" }
```

`title`, `goal`, `note` and `task` may be missing. Any answer from 200 to 299 counts as sent. The ship appears once your file says `doing`.

What that service does is up to you: open an issue, start a workflow or start an agent. It can start work, so:

- Let it listen on `127.0.0.1` only, or put it behind your own sign-in.
- Accept requests only from the address the page is served from. If the two differ, your service has to allow that one address (CORS), and no other.
- Treat every field as text from a stranger. Never build a shell command from it: pass it as an argument or in a file.
- Keep your agents' normal permission checks on.
- Keep keys in the service. Anything in `factory.json` or in a `VITE_` setting can be read by whoever opens the page.

## 5. Put it somewhere

`npm run build` writes the page to `dist/`, for any host that serves files from the root of a site. `VITE_FACTORY` is fixed at that moment. The build also copies `public/factory.json`, with your task titles in it, so put a build with your own data only behind a sign-in. Have your script write `factory.json` next to the built `index.html` to keep it current. The picture and words a shared link shows are in the head of `index.html`: put your own address, words and picture there.

For a public page, build without `.env.local` and without `public/factory.json`: that is the example day, and holds nothing of yours.

## When something is off

| You see | Because |
|---|---|
| `could not be read` on a black page | The file is missing or is not proper JSON. The message says which |
| The example day | `.env.local` is missing, or `npm run dev` was not started again after you made it |
| `Not answering` at the top left | The file could be read before and cannot now. The map shows the last reading |
| `Written 12 min ago` at the top left | The page works, but nothing writes the file any more |
| A task is missing | Look in the browser's console. Most often its `planet` or `status` is misspelt |
