# Desarrollo

Español · [English](../en/DEVELOPMENT.md)

Cómo correr ¡Sí Cabe!, publicarlo, cómo está hecho y qué hace cada archivo. Para conocer el juego, ve el [README](../../README.md); sus modos, camionetas y objetos, en [Mecánicas](MECANICAS.md).

## Correrlo

Con [Node 24](https://nodejs.org):

```sh
npm install
npm run dev
```

| Comando | Qué hace |
|---|---|
| `npm run dev` | El juego en http://localhost:5173, y las herramientas en `/dev.html` |
| `npm run check` | Revisa los tipos |
| `npm run build:pages` | La versión que se publica, en `dist/`: solo el juego |
| `npm run build` | Lo mismo, con las páginas de prueba |
| `npm run lab` | Las pruebas de manejo, sin pantalla. Tardan más de media hora |

La primera vez, y cada vez que cambia el mapa, Vite **hornea el nivel** (unos 40 segundos): calcula una vez las calles, las manzanas y las alturas, y las guarda. Mientras tanto el juego abre, pero tarda más en cargar.

## Publicarlo

Cada push a `main` lo publica en GitHub Pages. En tu copia del repo, actívalo una vez en Settings › Pages › Source › **GitHub Actions**.

## Cómo está pensado

- **La simulación y el dibujo van separados.** `src/sim/` no sabe de Three.js y corre también en Node, así que el manejo, las tarifas y el mapa se prueban sin pantalla. `src/game/` lo dibuja y lo hace sonar.
- **La Chiquita es la medida.** Las otras ocho camionetas son sus números multiplicados; los de ella no se tocan.
- **La carga no es un cuerpo de la física.** Son dos pesos con resortes amarrados a la caja: se mueve mucho, pero no se puede caer ni volcarte.
- **El mapa se calcula antes.** Lo lento se hornea en Node y el navegador solo lo lee.
- **El pueblo se dibuja por pedazos** de 120 metros, con menos detalle a lo lejos.
- **Todo se modela con código.** No hay modelos ni texturas de terceros.

## Sonido

- **Los efectos** son recetas en el formato de la [Sound Machine](https://neobenjax.github.io/sound-machine-generator/) de [neobenjax](https://github.com/neobenjax): capas de tono, ruido o FM descritas en `sounds.ts`, que `sfx.ts` toca en el juego. Ese reproductor también parte del suyo.
- **Para afinarlas**, `node scripts/sound-machine.ts <sesión> <nombre> --save` manda una receta a la Sound Machine abierta en el navegador. Necesita su repo junto a este, o `SM_DIR`.
- **El derrape, el ambiente y la radio** siguen al juego en vivo y tienen su propio código.

## Sin internet

Al armarlo se genera `sw.js`, que guarda todo el juego la primera vez que se abre. Después abre con o sin red. Solo funciona ya armado, no con `npm run dev`.

## Qué se guarda

Todo vive en el `localStorage` del navegador, sin servidor ni cuentas, en claves que empiezan con `jalon.` (el primer nombre del juego): la cartera, la cochera, los récords y los ajustes. En Ajustes, **Borrar partida** quita el progreso y deja los ajustes.

## Los archivos

### La base

| Archivo | Qué hace |
|---|---|
| `index.html`, `src/main.ts` | La página del juego y su arranque |
| `src/loader.html`, `src/load-screen.ts`, `src/style.css` | La pantalla de carga, con su avance real, y el estilo de la página |
| `src/web/` | Rapier para el navegador, con el `.wasm` como archivo aparte |
| `vite.config.ts` | Cómo se arma, el nivel horneado y la copia para jugar sin internet |
| `.github/workflows/pages.yml` | La publicación en GitHub Pages |
| `public/` | Los íconos, el manifest y la imagen para redes |

### `src/sim/`: la simulación

| Archivo | Qué hace |
|---|---|
| `car.ts`, `tuning.ts` | El manejo sobre Rapier y todos sus números |
| `vans.ts`, `garage.ts` | Las nueve camionetas, sus retos y precios |
| `ride.ts` | Un jalón de principio a fin: tiempos, tarifas y propinas |
| `shift.ts` | Turno, Arcade y Libre |
| `doll.ts`, `item-props.ts` | El bamboleo de la carga, y qué tan pesada, grande o alta es cada cosa |
| `level.ts`, `park.ts` | El mapa de las islas y los parques |
| `edits.ts`, `zone-fixed.ts`, `zone-edits.ts` | Los cambios al mapa hechos a mano y los puntos de entrega |
| `bumps.ts`, `bump-list.ts` | La forma de las lomas y dónde está cada una |
| `business.ts` | El nombre y el giro de cada negocio |
| `marks.ts` | Cruces, flechas y líneas del asfalto |
| `bake.ts` | El nivel ya calculado |
| `audit.ts`, `lab.ts` | La revisión del mapa y las pruebas de manejo |

### `src/game/`: lo que se ve y se oye

| Archivo | Qué hace |
|---|---|
| `game.ts`, `view.ts`, `input.ts` | El ciclo del juego, la cámara y los controles |
| `job.ts` | Los jalones en pantalla: tarjetas, aros, pláticas y cobros |
| `van-model.ts`, `abilities.ts` | Las camionetas dibujadas y sus habilidades |
| `cargo.ts`, `item-kit.ts`, `items.ts`, `items-2.ts`, `items-3.ts` | La carga amarrada y los 28 objetos |
| `passenger.ts`, `people-kit.ts`, `portrait.ts` | Los clientes, cómo se arman y su retrato |
| `walkers.ts`, `walker-kit.ts` | La gente que camina |
| `traffic.ts`, `traffic-cars.ts` | El tráfico y sus diez modelos |
| `town.ts`, `facade-kit.ts`, `flora.ts`, `sky.ts`, `shore-foam.ts` | El pueblo por pedazos, las fachadas, las plantas, el cielo y la espuma |
| `landmarks.ts`, `bridges.ts`, `mall.ts`, `hotel.ts`, `torre.ts`, `lookouts.ts`, `playa.ts`, `park-dress.ts`, `plaza-dress.ts`, `ducks.ts` | Los lugares grandes: estadio, puentes, plaza, hotel, torre, faro, playa y parques |
| `shop-dress.ts`, `shop-icons.ts`, `knock-props.ts` | Lo que hay frente a cada negocio, sus figuras y lo que se puede tirar |
| `looks.ts`, `comic.ts`, `fx.ts`, `contact.ts` | El estilo de caricatura, los efectos, las huellas y las sombras |
| `minimap.ts`, `place-title.ts` | El GPS y el nombre de cada lugar al llegar |
| `audio.ts`, `sounds.ts`, `sfx.ts`, `ambience.ts`, `radio.ts` | El sonido: derrapes, efectos, ambiente y radio |
| `music/` | El sintetizador de 16 bits, el formato de las canciones y las canciones |
| `ui/` | Menús, marcador, Mi cochera, Cómo se juega, letrero de la radio, íconos y letras |

### Páginas de prueba y revisiones

| Archivo | Qué hace |
|---|---|
| `dev.html` (`src/dev.ts`, `dev-pen.ts`, `dev-zones.ts`, `dev-bumps.ts`, `dev-review.ts`, `dev-audit.ts`) | El juego con herramientas: F vuela, M mapa, P lápiz, O puntos de entrega, B lomas, J revisión |
| `models.html` (`src/models.ts`) | La vitrina: todas las camionetas, la gente y los objetos |
| `lab.html`, `looks.html`, `music.html` (`src/labPage.ts`, `looks.ts`, `music-dev.ts`) | Pruebas de manejo, de estilos y de canciones |
| `scripts/` | Revisiones en Node del mapa, las lomas, el tráfico y el rendimiento, y el horneado del nivel |
