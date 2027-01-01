# Mecánicas

Español · [English](../en/MECHANICS.md)

Todo lo que tiene ¡Sí Cabe! y por qué está ahí. Para conocer el juego, ve el [README](../../README.md); cómo está programado, en [Desarrollo](DESARROLLO.md).

- [Las reglas detrás](#las-reglas-detrás)
- [Un jalón, paso a paso](#un-jalón-paso-a-paso)
- [Propinas](#propinas)
- [Modos](#modos)
- [Camionetas](#camionetas)
- [Lo que cabe](#lo-que-cabe)
- [Clientes](#clientes)
- [San Apretón](#san-apretón)
- [La radio y los sonidos](#la-radio-y-los-sonidos)
- [Lo que se quitó](#lo-que-se-quitó)

## Las reglas detrás

- **Rápido y absurdo.** Lo divertido es manejar; lo demás acompaña.
- **La carga nunca se cae ni se rompe.** Se bambolea, se abre, suena y se queja. El chiste es verla sufrir, no perderla.
- **Chocar cuesta, pero no te saca.** Pierdes la racha de propinas y algo de tiempo.
- **Todo cabe.** Entre más grande se vea la cosa en la camionetita, mejor.
- **El pueblo es para aprendérselo.** Cada lugar tiene nombre y una forma que se reconoce de lejos.
- **Todo hecho con código.** Los modelos, la música y los sonidos; los efectos, con la Sound Machine de neobenjax.

## Un jalón, paso a paso

<table>
<tr><td width="330"><img src="../img/jalon.webp" alt="La tarjeta de un jalón" width="310"></td><td><b>La tarjeta</b><br>Dice a dónde va, qué tan lejos está y si el cliente tiene prisa. Sale una a la vez y dura 5 segundos.<br><br><i>Por qué:</i> Antes salían tres juntas y había que dejar de ver el camino. Una se decide de reojo.</td></tr>
<tr><td width="330"><img src="https://cdn.jsdelivr.net/gh/mauriciogc/made-with-claude@main/juegos/si-cabe/rocola.webp" alt="La rocola a bordo" width="310"></td><td><b>El viaje</b><br>El cliente sube a la cabina y su cosa va amarrada atrás. Arriba ves a dónde vas y cuánto te queda para el bono; lo pesado se siente al arrancar, frenar y dar vuelta.<br><br><i>Por qué:</i> Que cada objeto cambie el viaje, tantito en el manejo y mucho en lo que ves.</td></tr>
<tr><td width="330"><img src="https://cdn.jsdelivr.net/gh/mauriciogc/made-with-claude@main/juegos/si-cabe/entregado.webp" alt="Entregado" width="310"></td><td><b>La entrega</b><br>Si llegas antes, 30 % más. Tarde, la mitad. Más de 20 segundos tarde, se baja enojado y no paga.<br><br><i>Por qué:</i> El tiempo se calcula por las calles, no en línea recta, para que siempre sea justo.</td></tr>
</table>

Cada 8 a 10 tarjetas sale un **lugar especial**, como el Faro o el Hotel Brisa: paga 25 % más y da más tiempo.

## Propinas

<p align="center"><img src="../img/propina.webp" alt="Un derrape con propina" width="560"></p>

| | Qué paga | Por qué |
|---|---|---|
| **Saltos** | Más entre más tiempo en el aire | Hay 136 lomas en el asfalto, puestas una por una, para volar sin salirte del camino |
| **Derrapes** | Más si vas rápido y lo aguantas | De lado y sin chocar es lo más difícil. En pasto o arena paga la mitad, para que no se pueda dar vueltas sin fin |
| **Pasar rozando** | Un coche a 110 km/h o más: $8, $18 o $27 según qué tan cerca | El riesgo lo escoges tú |
| **Puntualidad** | De $4 a $12 por recoger a tiempo | Que el camino hacia el cliente también cuente |
| **Racha** | Encadenar jugadas sube la propina, hasta el doble | Se cobra al terminar; un choque la pierde |

## Modos

<p align="center"><img src="../img/modos.webp" alt="Elige tu modo" width="560"></p>

| | Cómo es | Por qué |
|---|---|---|
| **Arcade** | Empiezas con 90 segundos. Cada cliente te da tiempo, cada vez menos | Partidas cortas y nerviosas, de las de «una más» |
| **Turno** | De 3, 5, 10, 15 o 20 minutos, con tres estrellas por dinero. Si se acaba a media entrega, la terminas | Saber cuánto vas a jugar y mejorar tu marca |
| **Libre** | Sin reloj | Pasear, aprenderse el pueblo y entregar a tu ritmo |

El dinero se junta en tu cartera en los tres.

## Camionetas

Son nueve. Cada una se destapa con un reto y se compra en **Mi cochera** con lo que ganaste. Mientras no la compres, está tapada con una manta.

<p align="center"><img src="../img/cochera.webp" alt="Mi cochera" width="560"></p>

<table>
<tr><td width="270"><img src="../img/van-chiquita.webp" alt="La Chiquita" width="250"></td><td><b>La Chiquita</b><br>La de siempre. Equilibrada en todo.<br><br><i>Buen servicio:</i> +10 % de propina en entregas sin choques<br><br><sub>Tuya desde el principio</sub></td></tr>
<tr><td width="270"><img src="../img/van-chispa.webp" alt="La Chispa" width="250"></td><td><b>La Chispa</b><br>Corta, alta y con sonrisa.<br><br><i>Arranque relámpago:</i> tras un alto, sale disparada un momento<br><br><sub>Se gana con: 15 entregas y $2,000</sub></td></tr>
<tr><td width="270"><img src="../img/van-centella.webp" alt="La Centella" width="250"></td><td><b>La Centella</b><br>Baja y larga. La más veloz, y la que más tarda en agarrar vuelo.<br><br><i>Viento a favor:</i> rápido y en recta unos segundos, gana más velocidad<br><br><sub>Se gana con: 15 entregas largas y $4,000</sub></td></tr>
<tr><td width="270"><img src="../img/van-trompo.webp" alt="La Trompo" width="250"></td><td><b>La Trompo</b><br>Hecha para ir de lado.<br><br><i>Derrape turbo:</i> derrapa con el freno de mano, suelta y sale con impulso, en tres niveles<br><br><sub>Se gana con: 40 derrapes largos sin chocar y $6,000</sub></td></tr>
<tr><td width="270"><img src="../img/van-roca.webp" alt="La Roca" width="250"></td><td><b>La Roca</b><br>Alta, con llantotas.<br><br><i>Todo terreno:</i> la arena no la frena y sube sin aflojar<br><br><sub>Se gana con: 30 entregas sin choques y $8,500</sub></td></tr>
<tr><td width="270"><img src="../img/van-carguera.webp" alt="La Carguera" width="250"></td><td><b>La Carguera</b><br>De redilas, la más pesada.<br><br><i>Motor de trabajo:</i> el peso de la carga casi no le quita fuerza<br><br><sub>Se gana con: 30 entregas de cosas pesadas y $9,000</sub></td></tr>
<tr><td width="270"><img src="../img/van-ligera.webp" alt="La Ligera" width="250"></td><td><b>La Ligera</b><br>Chiquita y ágil.<br><br><i>Caja vacía:</i> hasta 20 % más rápida con poco peso<br><br><sub>Se gana con: 15 entregas ligeras, 5 seguidas sin chocar y $8,000</sub></td></tr>
<tr><td width="270"><img src="../img/van-larga.webp" alt="La Larga" width="250"></td><td><b>La Larga</b><br>La caja más grande de todas.<br><br><i>Caja extendida:</i> los muebles largos se balancean la mitad<br><br><sub>Se gana con: 25 muebles largos, 5 sofás seguidos sin chocar y $11,000</sub></td></tr>
<tr><td width="270"><img src="../img/van-serrana.webp" alt="La Serrana" width="250"></td><td><b>La Serrana</b><br>La de la montaña.<br><br><i>Fuerza serrana:</i> sube sin aflojar y frena sola en las bajadas<br><br><sub>Se gana con: 10 entregas en el Faro, 10 en el Mirador y $13,000</sub></td></tr>
</table>

## Lo que cabe

Son 28 cosas. Todas van amarradas y cada una tiene algo que se mueve y suena a su manera.

<table>
<tr><td width="210" align="center" valign="top"><img src="../img/cosa-bear.webp" alt="Oso gigante" width="190"><br><b>Oso gigante</b><br><sub>No pesa nada, se aplasta y agita los brazos. Fue el primero</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-lamp.webp" alt="Lámpara de pie" width="190"><br><b>Lámpara de pie</b><br><sub>Un latigazo en cada curva; la pantalla va por su lado</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-sofa.webp" alt="Sofá de tres plazas" width="190"><br><b>Sofá de tres plazas</b><br><sub>Más ancho que la camioneta, con el gato dormido encima</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-cake.webp" alt="Pastel de bodas" width="190"><br><b>Pastel de bodas</b><br><sub>Tres pisos de gelatina y unos novios que brincan</sub></td></tr>
<tr><td width="210" align="center" valign="top"><img src="../img/cosa-bowl.webp" alt="Pecera gigante" width="190"><br><b>Pecera gigante</b><br><sub>El agua se queda derecha y Goyo, el pez, se asusta</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-fridge.webp" alt="Refrigerador retro" width="190"><br><b>Refrigerador retro</b><br><sub>La puerta se abre en las curvas y se ve la gelatina</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-tv.webp" alt="Televisión antigua" width="190"><br><b>Televisión antigua</b><br><sub>Con un golpe cambia de canal</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-boxes.webp" alt="Cajas de mudanza" width="190"><br><b>Cajas de mudanza</b><br><sub>En la de arriba vive el gato: se asoma si manejas tranquilo</sub></td></tr>
<tr><td width="210" align="center" valign="top"><img src="../img/cosa-plant.webp" alt="Planta gigante" width="190"><br><b>Planta gigante</b><br><sub>Clotilde: cada hoja se mece por su cuenta</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-washer.webp" alt="Lavadora" width="190"><br><b>Lavadora</b><br><sub>Un golpe la pone a centrifugar</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-dresser.webp" alt="Cajonera" width="190"><br><b>Cajonera</b><br><sub>Los cajones salen al arrancar y se cierran al frenar</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-cart.webp" alt="Carrito de paletas" width="190"><br><b>Carrito de paletas</b><br><sub>Suena la campana y brincan las tapas</sub></td></tr>
<tr><td width="210" align="center" valign="top"><img src="../img/cosa-piano.webp" alt="Piano" width="190"><br><b>Piano</b><br><sub>El más pesado. Al caer, toca un acorde desafinado</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-melons.webp" alt="Caja de sandías" width="190"><br><b>Caja de sandías</b><br><sub>Cuatro van sueltas y ruedan de lado a lado</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-jukebox.webp" alt="Rocola" width="190"><br><b>Rocola</b><br><sub>Baila a su ritmo, y con un golpe salta la aguja</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-unicorn.webp" alt="Unicornio inflable" width="190"><br><b>Unicornio inflable</b><br><sub>Rebota por todo, con el cuello aguado</sub></td></tr>
<tr><td width="210" align="center" valign="top"><img src="../img/cosa-gumball.webp" alt="Máquina de chicles" width="190"><br><b>Máquina de chicles</b><br><sub>Cada golpe fuerte suelta un chicle</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-tub.webp" alt="Tina con patito" width="190"><br><b>Tina con patito</b><br><sub>El agua se mece y el patito navega</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-statue.webp" alt="Estatua de mármol" width="190"><br><b>Estatua de mármol</b><br><sub>Don Apretón, el fundador. En su sombrero vive una paloma</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-xmas.webp" alt="Árbol de Navidad" width="190"><br><b>Árbol de Navidad</b><br><sub>Se mece por pisos y se le caen las esferas</sub></td></tr>
<tr><td width="210" align="center" valign="top"><img src="../img/cosa-arcade.webp" alt="Máquina de arcade" width="190"><br><b>Máquina de arcade</b><br><sub>GAME OVER en los golpes, 1UP! en el aire</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-cactus.webp" alt="Cactus gigante" width="190"><br><b>Cactus gigante</b><br><sub>Cleto mueve los brazos y se le vuela el sombrero</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-moto.webp" alt="Motocicleta" width="190"><br><b>Motocicleta</b><br><sub>El manubrio gira contigo y pita al subir</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-claw.webp" alt="Máquina de peluches" width="190"><br><b>Máquina de peluches</b><br><sub>La garra se balancea entre los peluches</sub></td></tr>
<tr><td width="210" align="center" valign="top"><img src="../img/cosa-pinata.webp" alt="Piñata de estrella" width="190"><br><b>Piñata de estrella</b><br><sub>Ligera como papel: brinca con todo</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-rug.webp" alt="Rollo de alfombra" width="190"><br><b>Rollo de alfombra</b><br><sub>Largo y bajito; casi no se mece</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-popcorn.webp" alt="Máquina de palomitas" width="190"><br><b>Máquina de palomitas</b><br><sub>En el aire, las palomitas flotan</sub></td><td width="210" align="center" valign="top"><img src="../img/cosa-bed.webp" alt="Cama matrimonial" width="190"><br><b>Cama matrimonial</b><br><sub>El colchón rebota y vuelan las almohadas</sub></td></tr>
</table>

## Clientes

Cada quien mueve lo suyo y platica todo el camino: de su cosa, de cómo manejas y, a veces, con albur.

<table>
<tr><td width="170" align="center" valign="top"><img src="../img/cliente-beto.webp" alt="Beto" width="150"><br><b>Beto</b><br><sub>Alegre y distraído</sub></td><td width="170" align="center" valign="top"><img src="../img/cliente-chayito.webp" alt="Doña Chayito" width="150"><br><b>Doña Chayito</b><br><sub>Cariñosa y platicadora</sub></td><td width="170" align="center" valign="top"><img src="../img/cliente-pancho.webp" alt="Don Pancho" width="150"><br><b>Don Pancho</b><br><sub>Pescador bromista</sub></td><td width="170" align="center" valign="top"><img src="../img/cliente-lupita.webp" alt="Lupita" width="150"><br><b>Lupita</b><br><sub>Florista entusiasta</sub></td><td width="170" align="center" valign="top"><img src="../img/cliente-nico.webp" alt="Nico" width="150"><br><b>Nico</b><br><sub>Siempre lleva prisa</sub></td></tr>
<tr><td width="170" align="center" valign="top"><img src="../img/cliente-chuy.webp" alt="Don Chuy" width="150"><br><b>Don Chuy</b><br><sub>Panadero bonachón</sub></td><td width="170" align="center" valign="top"><img src="../img/cliente-valentina.webp" alt="Valentina" width="150"><br><b>Valentina</b><br><sub>Turista aventurera</sub></td><td width="170" align="center" valign="top"><img src="../img/cliente-ramon.webp" alt="Don Ramón" width="150"><br><b>Don Ramón</b><br><sub>Tranquilo y elegante</sub></td><td width="170" align="center" valign="top"><img src="../img/cliente-lola.webp" alt="Lola" width="150"><br><b>Lola</b><br><sub>Mecánica independiente</sub></td><td width="170" align="center" valign="top"><img src="../img/cliente-tono.webp" alt="Toño" width="150"><br><b>Toño</b><br><sub>Relajado, con su famoso sofá y el gato</sub></td></tr>
</table>

## San Apretón

Un pueblo hecho de islas y puentes, que Mauricio dibujó a mano. Son seis barrios, más la Sierra con su túnel, las playas y los muelles. Cada negocio tiene nombre, letrero y su propia fachada.

<table>
<tr><td width="290" align="center" valign="top"><img src="../img/lugar-pueblo.webp" alt="El Pueblo" width="270"><br><b>El Pueblo</b><br><sub>Donde empiezas, pasando el arco de San Apretón.</sub></td><td width="290" align="center" valign="top"><img src="../img/lugar-mirador.webp" alt="El Mirador" width="270"><br><b>El Mirador</b><br><sub>Arriba del cerro, con su kiosco y la vista al mar.</sub></td><td width="290" align="center" valign="top"><img src="../img/lugar-malecon.webp" alt="El Malecón" width="270"><br><b>El Malecón</b><br><sub>Casas de colores frente al agua, y las únicas palmeras de sus calles.</sub></td></tr>
<tr><td width="290" align="center" valign="top"><img src="../img/lugar-centro.webp" alt="El Centro" width="270"><br><b>El Centro</b><br><sub>Avenidas anchas y casas de todos colores.</sub></td><td width="290" align="center" valign="top"><img src="../img/lugar-residenciales.webp" alt="Los Residenciales" width="270"><br><b>Los Residenciales</b><br><sub>Glorietas con fuente y calles tranquilas.</sub></td><td width="290" align="center" valign="top"><img src="../img/lugar-barrio.webp" alt="El Barrio del Lago" width="270"><br><b>El Barrio del Lago</b><br><sub>Entre la playa y el Parque de las Jacarandas.</sub></td></tr>
<tr><td width="290" align="center" valign="top"><img src="../img/lugar-faro.webp" alt="El Faro" width="270"><br><b>El Faro</b><br><sub>Una glorieta en la punta de la isla, con puestos y banquitas.</sub></td><td width="290" align="center" valign="top"><img src="../img/lugar-estadio.webp" alt="Estadio Bahía" width="270"><br><b>Estadio Bahía</b><br><sub>Se puede entrar a la cancha, pero derrapar ahí no paga.</sub></td><td width="290" align="center" valign="top"><img src="../img/lugar-plaza.webp" alt="Plaza Marea" width="270"><br><b>Plaza Marea</b><br><sub>El centro comercial, con un pasaje que lo cruza.</sub></td></tr>
<tr><td width="290" align="center" valign="top"><img src="../img/lugar-hotel.webp" alt="Hotel Brisa" width="270"><br><b>Hotel Brisa</b><br><sub>El edificio más alto: se ve de lejos y sirve para ubicarse. Se pasa por debajo.</sub></td><td width="290" align="center" valign="top"><img src="../img/lugar-torre.webp" alt="La Torre de la Bahía" width="270"><br><b>La Torre de la Bahía</b><br><sub>Un mirador en su propio muelle.</sub></td><td width="290" align="center" valign="top"><img src="../img/lugar-parque.webp" alt="Parque de las Jacarandas" width="270"><br><b>Parque de las Jacarandas</b><br><sub>Dos lagos, patos y un camino de tierra para cortar.</sub></td></tr>
<tr><td width="290" align="center" valign="top"><img src="../img/lugar-tunel.webp" alt="Túnel Marea" width="270"><br><b>Túnel Marea</b><br><sub>Atraviesa la Sierra, con letrero y eco.</sub></td><td width="290" align="center" valign="top"><img src="../img/lugar-muelles.webp" alt="Los Muelles" width="270"><br><b>Los Muelles</b><br><sub>Puestos, barquitos y tablas de madera sobre el mar.</sub></td><td width="290" align="center" valign="top"><img src="../img/lugar-salida.webp" alt="La Salida" width="270"><br><b>La Salida</b><br><sub>El arco con el nombre del pueblo. El reloj no corre hasta que lo cruzas.</sub></td></tr>
</table>

Por las calles circulan diez tipos de coches, cada uno por su carril, y la gente camina por las banquetas.

## La radio y los sonidos

No hay un solo archivo de audio: todo se arma al momento.

- **Cada zona tiene su estación**, con canciones al estilo de 16 bits: La Cucaracha en el Pueblo, El Jarabe Tapatío en el Barrio del Lago, Son del Malecón, Mambo del Centro, Cumbia del Mirador, Electro de los Residenciales y Surf de la Sierra. Así sabes dónde andas sin ver el mapa.
- **Ola Grande** suena en los últimos 15 segundos del Arcade, para apretar.
- **Los efectos** (choques, aterrizajes, monedas, voces y lo que suena en cada objeto) están hechos con la [Sound Machine](https://neobenjax.github.io/sound-machine-generator/) de [neobenjax](https://github.com/neobenjax). ¡Gracias!
- **El pueblo también suena:** el mar, la gente, el estadio, los pájaros y el eco del túnel.

## Lo que se quitó

| | Por qué se fue |
|---|---|
| Que la carga se cayera | Era castigo, no risa |
| Rampas a los lados de la calle | Te sacaban del camino. Quedaron las lomas, dentro del asfalto |
| Clientes esperando en la banqueta | Era lo de siempre. Las tarjetas dejan escoger sin buscar |
| La flecha 3D que te guiaba | Tapaba la calle. Quedó la brújula de arriba |
| Boletos y recibos de papel en pantalla | No se sentían de este juego. Quedaron los letreros de rótulo |
| Líneas de velocidad y mucho humo | Estorbaban para ver |
