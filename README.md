# smol command

A space command centre for your projects, drawn in the browser. Each project is a planet, each task that has started is a ship, and two boards ride on the rings of the station in the middle.

**[Try it at command.nickyhe.com](https://command.nickyhe.com)**, with an example day. Nothing to install.

![The map: a white line drawing of the station and eight planets on black](docs/pictures/map.jpg)

Point at anything on the map and it turns from a drawing into the real thing. Press it and you fly there.

![The workstation in space, with finished ships parked in a circle round it](docs/pictures/centre.jpg)

## Run it

You need [Node](https://nodejs.org) 22 or newer and a browser with WebGL 2. On a slow computer the picture gets coarser so that it keeps moving. If the page says that 3D is switched off, turn on graphics acceleration in the browser's settings.

```bash
npm install
npm run dev
```

Then open the address it prints. It needs no account, no server and no internet connection once installed. `npm run build` writes a version to `dist/` that any web host can serve from the root of a site.

As it comes, everything in it is example data: an ordinary working day across eight projects. Every 14 seconds something happens. A task starts and its ship leaves, one goes to review, one fails its checks, one is finished and comes home. Nothing is read from your computer and nothing is sent anywhere.

## Use it for your own software factory

The page reads one file, `factory.json`, with your projects, tasks and agents, and draws what it says. A script fills it from GitHub, or you write it from any other tool.

1. Name your repositories in `factory.config.json` (start from [`docs/factory.config.example.json`](docs/factory.config.example.json)).
2. Run `node scripts/from-github.mjs --watch`. It needs the GitHub command line tool, signed in, and only reads.
3. Put `VITE_FACTORY=/factory.json` in `.env.local` and run `npm run dev`.

**[The full guide](docs/setup.md)** covers what becomes what, other tools than GitHub, connecting Deploy to your own agents, and putting it online safely.

## What you see

| In space | What it is |
|---|---|
| Planet | A project: API, Website, Mobile App, Cloud Infra, Docs, Wiki, CLI and SDK, Open Source |
| Ship | An agent on a task that has started. Its mark and word say how it stands |
| Stripe on a ship | Its project. Ships of one project wear the same stripe; a ship with no project is plain |
| Grey dotted ship | Parked, with nothing to do yet |
| Innermost ring round a planet, moving | Ships at work |
| Marks on the ring round a planet | Open pull requests: a line, a red cross when checks failed, a yellow diamond when it waits for a person |
| Rings outside it, still | Ships that wait, are in review, have failed or are parked |
| Size of a planet | How much code the project holds |
| Dotted line between planets | One project uses the other. Linked planets stand near each other |
| Blue line | Work is under way at that planet |
| `workstation` | The station in the middle. Finished ships and spare ones park in a circle round it |
| Big ring | The Coding Todo board |
| Small ring | The Growth and Operation Tasks board |

| How a task stands | |
|---|---|
| Under way | Blue, engines on |
| Waiting | Yellow, waits for an answer from a person |
| In review | White, someone is reading it |
| Checks failed | Red, off its line |
| Paused | Grey, lamps out |
| Finished | Green, parked at the workstation |
| Not started | On its board only, no ship yet |

Beside a planet, its ships fly in front of it as one fleet, with those under way in the lead. Press one and the window tells you about it while the view stays where it is; press empty space to go back to the planet.

![Ships in a wedge in front of the API planet, one of them with failed checks](docs/pictures/api.jpg)

## Mission Control

Press **B**, or **Open Mission Control** on the map. Besides the two boards it has:

- **In development:** each project, its stage and how much of it is finished.
- **Fleets:** a project with several agents is a fleet. Every ship, grouped by project.
- **Pull requests:** changes that wait to be read, and how their checks stand.
- **Agents:** the kinds you can send, what each does, and the ship it flies.
- **Sources:** where a working version would read all this from.

![Mission Control, with every project in development and a text box under each](docs/pictures/development.jpg)

Every item has a box for a note and a **Deploy** button. Deploy opens a small form for the planet and the kind of ship; tick **Quick deploy** and both are chosen for you. In this example a ship really flies to its planet and the boards move along, but nothing is run anywhere.

![The Coding Todo board](docs/pictures/coding.jpg)

| | |
|---|---|
| ![Mobile App, a small iron planet](docs/pictures/mobile-app.jpg) | ![Wiki, an ocean with islands](docs/pictures/wiki.jpg) |
| ![Cloud Infra, a banded giant](docs/pictures/cloud-infra.jpg) | ![Open Source, a molten planet](docs/pictures/open-source.jpg) |
| ![Website, a living planet](docs/pictures/website.jpg) | ![Docs, an ice planet](docs/pictures/docs.jpg) |

![CLI and SDK, a planet with rings](docs/pictures/cli-and-sdk.jpg)

## Change the example or the look

- **Tasks and boards:** [`src/tasks.ts`](src/tasks.ts). One line per task: status, planet, title, note, minutes since it got that status, and kind of ship.
- **Mission Control:** [`src/control.ts`](src/control.ts). The projects, agents, sources and pull requests. `send` is what Deploy calls: connect your own there.
- **Parked ships:** `PARKED` and `GREY` in [`src/tasks.ts`](src/tasks.ts).
- **The example day:** [`src/day.ts`](src/day.ts). How often something happens, and what. Take out the call to `dayGoesOn` in `src/main.ts` to have it stand still.
- **Planets:** [`src/world/system.ts`](src/world/system.ts). Their names, places, sizes and air, and `uses`: which projects each one is linked to.
  Change how a planet is painted in [`src/gfx/planet-bake.ts`](src/gfx/planet-bake.ts), then open `/paint.html` on the development server and move the saved files into `public/planets/`.
- **Look:** [`docs/design/art-direction.md`](docs/design/art-direction.md) says what the design is after and what it leaves out.

## Moving about

Drag to slide the map or turn the view, scroll to come closer, and hold Shift while dragging to turn the map. Everything also works from the keyboard:

| Key | |
|---|---|
| **M** | Map |
| **H** | The workstation |
| **D** | Deploy, as an example |
| **B** | Mission Control |
| **T** | Light: now, morning, noon, dusk or night |
| **S**, **N** | Sound and music, both off until you ask |
| **?** | Key |
| **Esc** | Back |

If your computer is set to reduce motion, the camera cuts instead of flying.

## Credits and licence

The code, ships, planets, station, sounds and music are under the [MIT licence](LICENSE). The ships, sound and music are made by the code when it runs, and the pictures of the planets were painted by it.

Two things come from elsewhere and keep their own terms: the stars and the Milky Way are from NASA's Deep Star Maps 2020 (NASA/Goddard Space Flight Center Scientific Visualization Studio), and the typefaces Chakra Petch and B612 Mono are under the SIL Open Font License. Details are in [`docs/ASSETS.md`](docs/ASSETS.md). NASA has nothing to do with this project and does not endorse it.
