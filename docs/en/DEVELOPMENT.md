# Development

[Español](../es/DESARROLLO.md) · English

How to run ¡Sí Cabe!, publish it, how it is built and what each file does. To get to know the game, see the [README](README.md); its modes, pickups and items are in [Mechanics](MECHANICS.md).

## Running it

With [Node 24](https://nodejs.org):

```sh
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | The game at http://localhost:5173, and the tools at `/dev.html` |
| `npm run check` | Checks the types |
| `npm run build:pages` | The version that gets published, in `dist/`: just the game |
| `npm run build` | The same, with the test pages |
| `npm run lab` | The handling tests, without a screen. They take over half an hour |

The first time, and every time the map changes, Vite **bakes the level** (about 40 seconds): it works out the streets, blocks and heights once and saves them. Meanwhile the game opens, but takes longer to load.

## Publishing it

Every push to `main` publishes it to GitHub Pages. In your copy of the repo, turn it on once in Settings › Pages › Source › **GitHub Actions**.

## How it is designed

- **The simulation and the drawing are separate.** `src/sim/` knows nothing about Three.js and also runs in Node, so the handling, the fares and the map can be tested without a screen. `src/game/` draws it and gives it sound.
- **La Chiquita is the yardstick.** The other eight pickups are its numbers multiplied; its own are never touched.
- **The load is not a physics body.** It is two weights on springs tied to the bed: it moves a lot, but it can't fall off or tip you over.
- **The map is worked out beforehand.** The slow part is baked in Node and the browser only reads it.
- **The town is drawn in pieces** of 120 meters, with less detail in the distance.
- **Everything is modeled with code.** There are no third-party models or textures.

## Sound

- **The effects** are recipes in the format of the [Sound Machine](https://neobenjax.github.io/sound-machine-generator/) by [neobenjax](https://github.com/neobenjax): layers of tone, noise or FM described in `sounds.ts`, which `sfx.ts` plays in the game. That player is also based on theirs.
- **To fine-tune them**, `node scripts/sound-machine.ts <session> <name> --save` sends a recipe to the Sound Machine open in the browser. It needs its repo next to this one, or `SM_DIR`.
- **Skids, ambience and the radio** follow the game live and have their own code.

## Offline

Building it generates `sw.js`, which saves the whole game the first time it is opened. After that it opens with or without a connection. It only works once built, not with `npm run dev`.

## What is saved

Everything lives in the browser's `localStorage`, with no server or accounts, under keys that start with `jalon.` (the game's first name): the wallet, the garage, the records and the settings. In Ajustes (Settings), **Borrar partida** (Delete game) removes the progress and keeps the settings.

## The files

### The base

| File | What it does |
|---|---|
| `index.html`, `src/main.ts` | The game's page and its start |
| `src/loader.html`, `src/load-screen.ts`, `src/style.css` | The loading screen, with its real progress, and the page's style |
| `src/web/` | Rapier for the browser, with the `.wasm` as a separate file |
| `vite.config.ts` | How it is built, the baked level and the copy for playing offline |
| `.github/workflows/pages.yml` | Publishing to GitHub Pages |
| `public/` | The icons, the manifest and the image for social networks |

### `src/sim/`: the simulation

| File | What it does |
|---|---|
| `car.ts`, `tuning.ts` | The handling on top of Rapier and all its numbers |
| `vans.ts`, `garage.ts` | The nine pickups, their challenges and prices |
| `ride.ts` | A job from start to finish: times, fares and tips |
| `shift.ts` | Shift, Arcade and Free |
| `doll.ts`, `item-props.ts` | The wobble of the load, and how heavy, big or tall each thing is |
| `level.ts`, `park.ts` | The map of the islands, and the parks |
| `edits.ts`, `zone-fixed.ts`, `zone-edits.ts` | The changes made to the map by hand, and the delivery points |
| `bumps.ts`, `bump-list.ts` | The shape of the bumps and where each one is |
| `business.ts` | The name and trade of each business |
| `marks.ts` | Crossings, arrows and lines on the asphalt |
| `bake.ts` | The level, already worked out |
| `audit.ts`, `lab.ts` | The map check and the handling tests |

### `src/game/`: what you see and hear

| File | What it does |
|---|---|
| `game.ts`, `view.ts`, `input.ts` | The game loop, the camera and the controls |
| `job.ts` | Jobs on screen: cards, rings, chatter and payments |
| `van-model.ts`, `abilities.ts` | The pickups as drawn, and their abilities |
| `cargo.ts`, `item-kit.ts`, `items.ts`, `items-2.ts`, `items-3.ts` | The tied-down load and the 28 items |
| `passenger.ts`, `people-kit.ts`, `portrait.ts` | The customers, how they are put together and their portrait |
| `walkers.ts`, `walker-kit.ts` | The people walking around |
| `traffic.ts`, `traffic-cars.ts` | The traffic and its ten models |
| `town.ts`, `facade-kit.ts`, `flora.ts`, `sky.ts`, `shore-foam.ts` | The town in pieces, the fronts, the plants, the sky and the foam |
| `landmarks.ts`, `bridges.ts`, `mall.ts`, `hotel.ts`, `torre.ts`, `lookouts.ts`, `playa.ts`, `park-dress.ts`, `plaza-dress.ts`, `ducks.ts` | The big places: stadium, bridges, mall, hotel, tower, lighthouse, beach and parks |
| `shop-dress.ts`, `shop-icons.ts`, `knock-props.ts` | What stands in front of each business, their figures and what can be knocked over |
| `looks.ts`, `comic.ts`, `fx.ts`, `contact.ts` | The cartoon style, the effects, the skid marks and the shadows |
| `minimap.ts`, `place-title.ts` | The GPS and each place's name as you arrive |
| `audio.ts`, `sounds.ts`, `sfx.ts`, `ambience.ts`, `radio.ts` | The sound: skids, effects, ambience and radio |
| `music/` | The 16-bit synthesizer, the song format and the songs |
| `ui/` | Menus, on-screen display, garage, how to play, radio sign, icons and typefaces |

### Test pages and checks

| File | What it does |
|---|---|
| `dev.html` (`src/dev.ts`, `dev-pen.ts`, `dev-zones.ts`, `dev-bumps.ts`, `dev-review.ts`, `dev-audit.ts`) | The game with tools: F fly, M map, P pen, O delivery points, B bumps, J review |
| `models.html` (`src/models.ts`) | The showcase: all the pickups, people and items |
| `lab.html`, `looks.html`, `music.html` (`src/labPage.ts`, `looks.ts`, `music-dev.ts`) | Tests for handling, styles and songs |
| `scripts/` | Checks in Node of the map, bumps, traffic and performance, and the baking of the level |
