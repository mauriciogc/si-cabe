# ¡Sí Cabe! para desarrolladores

Cómo correrlo, publicarlo y qué hace cada parte. Para conocer el juego, ve el [README](README.md).

## Correrlo

TypeScript con Vite. Necesitas Node 24 (los scripts de `scripts/` se corren directo con `node`, sin compilar).

```bash
npm install
npm run dev            # http://localhost:5173 (el juego) · /dev.html (herramientas)
npm run check          # revisa los tipos
npm run build:pages    # la versión que se publica, en dist/
```

La primera vez, y cada vez que cambia el mapa, Vite **cocina el nivel** en Node (`scripts/bake.ts`, ~40 s): las calles, las manzanas y las alturas del terreno se calculan una vez y se guardan en `level-bake.bin`. Mientras tanto el navegador lo calcula en vivo y carga más lento. El horneado se guarda en `node_modules/.jalon-bake/` según un hash de los archivos del mapa (`scripts/level-hash.ts`).

## Publicarlo (GitHub Pages)

`.github/workflows/pages.yml` arma el juego (`npm run build:pages`: solo `index.html`, sin las páginas de pruebas) y lo publica en cada push a `main`. En el repo: Settings › Pages › Source › **GitHub Actions**. El `.gitignore` deja fuera las ideas, notas, capturas y pruebas: sube el código, este archivo y el README.

## Sin internet

`public/manifest.webmanifest` + el `sw.js` que genera el build (vite.config.ts `offlineCache`) la vuelven instalable. El service worker guarda todo el build al instalarse (JS, el `.wasm` de Rapier, el nivel horneado, los íconos) y después responde primero desde esa copia; cada build nuevo trae su propio caché y borra los viejos. Solo se registra en producción.

## Estructura

| Carpeta / archivo | Qué hace |
|---|---|
| `src/sim/` | Simulación pura, sin Three.js (corre en Node): el manejo sobre Rapier (`car.ts`, `tuning.ts`), el mapa de las islas (`level.ts`), las calles y sus marcas, los negocios (`business.ts`), los viajes y tarifas (`ride.ts`), los turnos y el Arcade (`shift.ts`), el bamboleo de la carga (`doll.ts`), las lomas (`bumps.ts`, `bump-list.ts`), las camionetas (`vans.ts`) |
| `src/game/` | Lo que se ve y se oye: el ciclo del juego (`game.ts`), los jalones y el HUD (`job.ts`), el pueblo dibujado en mosaicos (`town.ts`, `facade-kit.ts`, `landmarks.ts`, `bridges.ts`, `mall.ts`…), la carga (`cargo.ts`, `items.ts`), los clientes y la gente (`passenger.ts`, `people-kit.ts`, `walkers.ts`), el tráfico (`traffic.ts`), el look de caricatura (`looks.ts`), los efectos (`comic.ts`), el GPS (`minimap.ts`), el sonido (`audio.ts`, `ambience.ts`), los controles (`input.ts`) |
| `src/game/ui/` | Menús, HUD, Mi cochera, íconos dibujados y estilos |
| `src/web/rapier.ts` | Rapier para el navegador (el `.wasm` como archivo aparte) |
| `index.html` | El juego |
| `dev.html` | El juego con herramientas: F vuela, M mapa, P lápiz para rayar el mapa, O zonas, B lomas, J revisión |
| `lab.html`, `looks.html`, `models.html` | Pruebas de manejo, de looks y la vitrina de modelos |
| `scripts/` | Revisiones en Node (`city-check`, `bump-check`, `traffic-check`, `perf-bench`…) y el horneado del nivel |
| `public/` | Íconos, manifest e imagen para redes |

## Sonido

Ningún sonido es un archivo: todo se arma al momento con Web Audio.

- **Efectos:** el choque, los aterrizajes, las monedas, las voces de los clientes, el gato y los sonidos de cada objeto son recetas en el formato de la [Sound Machine](https://neobenjax.github.io/sound-machine-generator/) de [neobenjax](https://github.com/neobenjax), un generador de efectos de sonido hechos solo con código. Cada receta (`src/game/sounds.ts`) es un JSON con capas de tono, ruido o FM, cada una con su envolvente, barrido de tono, filtro y reverb; `src/game/sfx.ts` las toca en el juego. Las que cambian con el golpe (más fuerte, más cuentas, otra nota) son funciones que arman la receta.
- **Oírlas y afinarlas:** con el [Remote AI Copilot](https://github.com/neobenjax/sound-machine-generator/tree/main/mcp-server) de la Sound Machine, `node scripts/sound-machine.ts <sesión> <nombre> [args] --save` carga una receta en la Sound Machine abierta en el navegador (la sesión es el `sm-…` que muestra) para oírla y ajustarla ahí; lo que se exporta de vuelta se pega tal cual en `sounds.ts`. Necesita el repo de la Sound Machine junto a este (o `SM_DIR`).
- **Lo que sigue al juego en vivo** no son recetas: el derrape y su rechinido (`audio.ts`), la ambientación de cada lugar (`ambience.ts`) y la radio, con su propio sintetizador de 16 bits (`src/game/music/`).

## Guardado

Todo vive en el `localStorage` del navegador, sin servidor. Las claves empiezan con `jalon.` (el nombre viejo del juego): `jalon.money.v1` (cartera), `jalon.garage.v1` (cochera), `jalon.bestShift.*` y `jalon.bestArcade.v1` (récords), `jalon.mode.v1` y `jalon.shiftMinutes.v1` (último modo), `jalon.settings.v1` (ajustes). En Ajustes, **Borrar partida** quita el progreso y deja los ajustes.
