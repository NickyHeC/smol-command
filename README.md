# smol command

A space command centre for your projects, drawn in the browser. Each project is a planet, each task that has started is a ship, and two boards ride on the rings of the station in the middle.

![The map: a white line drawing of the station and five planets on black](docs/pictures/map.jpg)

Point at anything on the map and it turns from a drawing into the real thing. Press it and you fly there.

![The workstation in space, with finished ships parked in a circle round it](docs/pictures/centre.jpg)

## Run it

You need [Node](https://nodejs.org) 22 or newer and a browser with WebGL 2.

```bash
npm install
npm run dev
```

Then open the address it prints. It needs no account, no server and no internet connection once installed. `npm run build` writes a version to `dist/` that any web host can serve from the root of a site.

Everything in it is example data. Nothing is read from your computer and nothing is sent anywhere.

## What you see

| In space | What it is |
|---|---|
| Planet | A project: Cloud Infra, Website, Docs, CLI and SDK, Open Source |
| Ship | A task that has started. Blue is under way, yellow needs you, green is finished |
| `workstation` | The station in the middle. Finished ships park in a circle round it |
| Big ring | The Coding Todo board |
| Small ring | The Growth and Operation Tasks board |

Beside a planet, its ships fly in front of it as one fleet, with those under way in the lead. Press one to read about it.

![Ships in a wedge in front of the Cloud Infra planet](docs/pictures/cloud-infra.jpg)

![The Coding Todo board, open beside the big ring](docs/pictures/coding.jpg)

| | |
|---|---|
| ![Open Source, a molten planet](docs/pictures/open-source.jpg) | ![Website, a living planet](docs/pictures/website.jpg) |
| ![Docs, an ice planet](docs/pictures/docs.jpg) | ![CLI and SDK, a planet with rings](docs/pictures/cli-and-sdk.jpg) |

## Make it yours

- **Tasks and boards:** [`src/tasks.ts`](src/tasks.ts). One line per task: status, planet, title, note and kind of ship.
- **Planets:** [`src/world/system.ts`](src/world/system.ts). Their names, places, sizes and air.
- **Look:** [`docs/design/art-direction.md`](docs/design/art-direction.md) says what the design is after and what it leaves out.

## Moving about

Drag to slide the map or turn the view, scroll to come closer, and hold Shift while dragging to turn the map. Everything also works from the keyboard:

| Key | |
|---|---|
| **M** | Map |
| **H** | The workstation |
| **B** | Boards |
| **T** | Light: now, morning, noon, dusk or night |
| **S**, **N** | Sound and music, both off until you ask |
| **?** | Key |
| **Esc** | Back |

If your computer is set to reduce motion, the camera cuts instead of flying.

## Credits and licence

The code, ships, planets, station, sounds and music are under the [MIT licence](LICENSE). The planets, ships, sound and music are made by the code when it runs.

Two things come from elsewhere and keep their own terms: the stars and the Milky Way are from NASA's Deep Star Maps 2020 (NASA/Goddard Space Flight Center Scientific Visualization Studio), and the typefaces Chakra Petch and B612 Mono are under the SIL Open Font License. Details are in [`docs/ASSETS.md`](docs/ASSETS.md). NASA has nothing to do with this project and does not endorse it.
