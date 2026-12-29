# Assets

Planets, ships, the command centre, icons, sound and music are made by the code in this repo. The sky, two typefaces and the GitHub mark come from outside.

## The sky

The stars and the Milky Way are the real ones, seen from the solar system, from NASA's star maps.

| | |
|---|---|
| Files here | `public/sky/milky-way.jpg` (0.4 MB), `public/sky/stars.bin` (11,000 stars: direction, brightness, colour) |
| Made from | `milkyway_2020_4k_gal.exr` and `hiptyc_2020_8k_gal.exr`, by `scripts/make-sky.mjs`. The originals (80 MB) are not in git |
| Source page | [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851), read 2026-12-29 |
| Credit | NASA/Goddard Space Flight Center Scientific Visualization Studio. Visualization by Ernie Wright (USRA). Star data: Gaia DR2 (ESA/Gaia/DPAC), Hipparcos-2 and Tycho-2 (ESA), UCAC3 (USNO), Yale Bright Star Catalog |
| Terms | [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/): generally not under copyright in the United States, free to use with NASA named as the source, and never in a way that suggests NASA endorses this. The page marks no part of these maps as someone else's |
| Changed | Turned so the band crosses the picture well, cooled slightly, faint background taken out. The source clips its brightest stars, so each star's brightness here follows its rank and the real count of stars at that rank |

NASA has nothing to do with this project and does not endorse it. No NASA logo or insignia is used.

## Typefaces

Each from its designer's own release.

| Asset | Files | Source | Licence |
|---|---|---|---|
| Chakra Petch, by Cadson Demak | `public/fonts/ChakraPetch-Regular.woff2`, `ChakraPetch-SemiBold.woff2` | https://github.com/cadsondemak/Chakra-Petch at `3fc2b8f9443f871cc431ec4feb7c1a538c30e634` | SIL Open Font License 1.1, copy in `public/fonts/ChakraPetch-OFL.txt` |
| B612 Mono, by the B612 Project Authors | `public/fonts/B612Mono-Regular.ttf` | https://github.com/polarsys/b612 | SIL Open Font License 1.1, copy in `public/fonts/B612-OFL.txt` |

Code libraries are the npm packages in `package.json`, under their own licences.

Pictures used as references are not in this repo. They guided the look and nothing was copied from them.

## The planets

The pictures in `public/planets/` are ours, painted by the code in `src/gfx/planet-bake.ts` and saved by `paint.html`. They are kept as files because painting them takes a computer much longer than reading them.

## The GitHub mark

The icon at the right end of the top bar is `mark-github` from GitHub's [Octicons](https://github.com/primer/octicons), MIT licence, in `src/ui/dom.ts`. It is GitHub's trademark and is used only to link to this project's page there.

## The tab icon and the link picture

`public/icon.svg` and `public/icon-180.png` are drawn for this project. `public/preview.jpg` is a picture of the example day, taken from the app.
