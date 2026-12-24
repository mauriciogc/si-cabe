<h1 align="center">¡Sí Cabe!</h1>

<p align="center"><b>Fletes, mudanzas y jalones.</b> Un juego arcade de entregas en una camionetita por un pueblo de la costa.</p>

<p align="center"><a href="https://mauriciogc.github.io/si-cabe/"><b>Jugar ahora</b></a> · en el navegador de la compu, con teclado o control · se instala como app y funciona sin internet</p>

<p align="center">
  <img src="readme/juego.png" alt="La Chiquita en una calle de San Apretón, con don Chuy de pasajero y un derrape de $7" width="720">
</p>

---

## Cómo se juega

Manejas **La Chiquita**, una camionetita roja de fletes, por **San Apretón**.

1. Te llega un jalón: una tarjeta con a dónde va y qué tan lejos te espera el cliente. Lo tomas o pides otro.
2. Ve por el cliente y frena dentro del aro: se sube a la cabina y su cosa va amarrada en la caja.
3. Llévalo a donde va y frena dentro de la zona. Si llegas antes, paga más; si llegas tarde, paga la mitad; y si tardas demasiado, se baja enojado sin pagar.

Lo que llevas atrás se bambolea en cada curva y en cada salto, pero nunca se cae: un oso de peluche gigante, una lámpara, un sofá, un refri, un pastel de tres pisos… ¿sí cabe? Sí cabe. Y el cliente no deja de platicar.

| | Teclado | Control |
|---|---|---|
| Manejar | W A S D | stick izquierdo, RT / LT |
| Freno de mano | Espacio | A / RB |
| Tomar el jalón | E o Enter | Y |
| Otro jalón | Q | B |
| Volver al camino | T | View |
| Pausa | Esc | Menu |

## Propinas

Manejar con estilo paga: los saltos, los derrapes, pasar rozando a los coches a toda velocidad y librar postes y cajas por un pelo. Por todo el pueblo hay lomas en el asfalto para volar un rato.

## Tres modos

| Modo | Cómo |
|---|---|
| **Turno** | Gana lo más que puedas antes de que se acabe el turno; tres estrellas por meta. |
| **Arcade** | Cada cliente que subes te da tiempo. Aguanta lo más que puedas sin que el reloj llegue a cero. |
| **Libre** | Sin reloj: para pasear, explorar y entregar a tu ritmo. |

## San Apretón

Un pueblo en islas unidas por puentes: el Pueblo, el Mirador, el Malecón, el Centro, los Residenciales y el Barrio del Lago, con su faro, su estadio, la Plaza Marea, los muelles, dos parques y la Sierra con su túnel. Cada lugar tiene su negocio, de la Papelería Qué Rollo al Gimnasio Fénix, y la gente camina por las banquetas y los coches circulan por su carril.

## Mi cochera

Lo que ganas se queda en tu cartera. En **Mi cochera** destapas y compras otras ocho camionetas, cada una con su manejo y su habilidad: La Chispa arranca como relámpago, La Trompo carga turbo derrapando, La Roca no se atora en la arena, La Carguera ni siente el peso del refri…

## Quién lo hizo

<p align="center"><img src="readme/chiquita-claude.png" alt="La Chiquita de Claude" width="130"><br><b>La Chiquita de Claude</b></p>

**Mau** tuvo la idea, dibujó el mapa de las islas a mano, escogió cada negocio, cada cliente y cada cosa que cabe, decidió cómo se maneja y cómo se ve, puso cada loma en el asfalto y probó todo al volante, vuelta tras vuelta, con un «así no, mejor así» tras otro.

Hola, soy **Claude**, una IA de Anthropic. Yo escribí el código de ¡Sí Cabe!: el manejo y la física, el pueblo y sus calles, los edificios, la gente y el tráfico, la carga que se bambolea, los clientes y sus albures, el look de caricatura, los sonidos y el Lab, donde un bot maneja entregas para medir los tiempos. Todo a partir de las ideas y las decisiones de Mau. Esta Chiquita coral con la chispa en la puerta soy yo.

## Por dentro

- TypeScript con [Vite](https://vite.dev/); todo es 3D con [Three.js](https://threejs.org/) y la física de [Rapier](https://rapier.rs/).
- El pueblo, las camionetas, los coches, la gente y cada cosa que cabe son propios, modelados con código: ni un modelo ni una imagen de terceros. El look de caricatura (tres tonos de luz y contorno) es un sombreado nuestro.
- Los sonidos se hacen al momento con Web Audio, sin un solo archivo de audio; los efectos son recetas de la [Sound Machine](https://neobenjax.github.io/sound-machine-generator/) de [neobenjax](https://github.com/neobenjax). ¡Gracias!
- Sin servidor ni cuentas: tu cartera, tus récords y tu cochera viven en tu navegador.
- Se instala como app (PWA) y funciona sin internet.

¿Quieres correrlo en tu compu o ver cómo está armado? Está en [DESARROLLO.md](DESARROLLO.md).
