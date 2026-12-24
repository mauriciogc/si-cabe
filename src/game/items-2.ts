// Items, batch 3 (phase 5, 2026-12-22): piano, caja de sandías, rocola, unicornio inflable, chiclera, tina con patito,
// estatua de mármol. Same contract as items.ts (model + secondary motion + lines + doll + sound); in play since
// the user put every built item in (2026-12-22). Origin = the doll's hip; the bed floor is at y = -standH + 0.08;
// +z faces the chase camera (the van's tail), x runs across the bed (1.9 m wide).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PIANO_DOLL, MELON_DOLL, JUKEBOX_DOLL, UNICORN_DOLL, GUMBALL_DOLL, TUB_DOLL, STATUE_DOLL } from '../sim/doll.ts';
import { Spring1 } from './passenger.ts';
import { mat, pickC, type ItemDef, type ItemRig } from './item-kit.ts';

const C = THREE.MathUtils.clamp;
const put = <T extends THREE.Object3D>(p: THREE.Object3D, o: T, x: number, y: number, z: number): T => (o.position.set(x, y, z), p.add(o), o);
const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 1, r);
/** Paint a geometry with one colour as vertex colours (so pieces of several colours can be merged into one mesh). */
const tint = (g: THREE.BufferGeometry, c: number) => {
  const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) a.set([col.r, col.g, col.b], k * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const vmat = (r = 0.7) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: r });
/** A merged mesh from pieces [geometry, colour, x, y, z]. */
const merged = (parts: [THREE.BufferGeometry, number, number, number, number][], r = 0.7) =>
  new THREE.Mesh(mergeGeometries(parts.map(([g, c, x, y, z]) => tint(g.index ? g.toNonIndexed() : g, c).translate(x, y, z))), vmat(r));
/** A hit since last frame (the impact jumped up), its size. */
const hitOf = () => {
  let last = 0;
  return (impact: number) => {
    const h = impact - last;
    last = impact;
    return h > 0.08 ? h : 0;
  };
};

// ---------------------------------------------------------------------------
// Upright piano: heavy, slow; keys jump on bumps, the top lid pops open on landings, the fallboard slams on the brakes,
// the metronome on top never stops. Sound: a few sour keys on knocks, a whole out-of-tune chord when it lands.

const PIANO_WOOD = [0x5a3424, 0x2a2224, 0xf3ead8, 0x9fdcc8, 0x7a4a30];

export const PIANO: ItemDef = {
  id: 'piano',
  label: 'piano',
  n: 'piano',
  el: 'el piano',
  doll: PIANO_DOLL,
  r: 0.85,
  weight: 1,
  props: { weight: 10, volume: 9, fragile: 8, cog: 6 },
  rope: { x: 0.74, y: 0.0 },
  sfx: (a, kind, s) => a.piano(kind === 'board' ? 0.4 : s, kind === 'land'),
  lines: {
    board: ['¡Es de cola… bueno, de cola corta!', '¡Sí cabe, ya lo medí con el codo!', '¡Era de mi abuela, y de su abuela!'],
    air: ['¡Piano volador!', '¡Así no se afina!', '¡Mis teclaaas!'],
    crash: ['¡Se oyó un do mayor… de dolor!', '¡Ya sonó a cantina!', '¡Mis teclas de marfil… de plástico!', '¡Ahora sí está desafinado!'],
    brake: ['¡Se cerró la tapa!', '¡Casi me machuca los dedos!'],
    land: ['¿Eso fue un acorde?', '¡Sonó feo, pero sonó!'],
    late: ['¡Ya empezó el recital sin piano!', '¡La maestra ya se fue!'],
    wait: ['¡Aquí, con el piano!', '¡Joven, el del metrónomo!'],
    good: ['¡Ni una nota fuera de lugar!', '¡Así, con ritmo!', '¡Usted maneja en tres cuartos!', '¡Hasta el metrónomo va contento!'],
    chatter: [
      'Nadie lo afina desde que se fue mi tío Lalo.', 'Solo me sé "Las mañanitas", pero con sentimiento.', 'El metrónomo no se apaga, ya lo intenté.',
      'Pesa como tres refris, pero suena como dos.', 'El la está medio sí, medio no.', 'Mi hija va a tocar en la kermés.',
      'Lo bueno de los pianos es que nadie se los roba.', 'Cuatro hombres lo subieron, usted solito lo lleva.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const W = 1.45, H = 1.22, D = 0.6;
    const y0 = -PIANO_DOLL.standH + 0.08, yb = y0 + 0.06;
    const woodC = pickC(PIANO_WOOD), wood = mat(woodC, 0.45);
    const trim = mat(new THREE.Color(woodC).multiplyScalar(0.7).getHex(), 0.5);
    const brass = new THREE.MeshStandardMaterial({ color: 0xe0b04a, roughness: 0.3, metalness: 0.6 });
    // the case: back body, two cheeks, the keybed sticking out to the camera, two legs under it
    const zb = -0.06;
    put(root, new THREE.Mesh(rbox(W, H, D - 0.12, 0.04), wood), 0, yb + H / 2, zb);
    const keyY = yb + 0.68, keyZ = zb + (D - 0.12) / 2 + 0.15;
    for (const s of [-1, 1]) {
      put(root, new THREE.Mesh(rbox(0.07, 0.3, 0.34, 0.02), wood), s * (W / 2 - 0.035), keyY + 0.05, keyZ - 0.02);
      put(root, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, keyY - yb - 0.05, 8), wood), s * (W / 2 - 0.06), (keyY + yb) / 2 - 0.03, keyZ + 0.1);
    }
    put(root, new THREE.Mesh(rbox(W - 0.12, 0.07, 0.32, 0.015), wood), 0, keyY - 0.045, keyZ);
    // the keys: white strip with the gaps painted, black keys merged, five loose ones that jump
    const kc = document.createElement('canvas');
    kc.width = 256;
    kc.height = 8;
    const kg = kc.getContext('2d')!;
    kg.fillStyle = '#fbf5e6';
    kg.fillRect(0, 0, 256, 8);
    kg.fillStyle = '#b8ad98';
    for (let k = 0; k <= 36; k++) kg.fillRect(Math.round((k * 256) / 36), 0, 1, 8);
    const ktex = new THREE.CanvasTexture(kc);
    ktex.colorSpace = THREE.SRGBColorSpace;
    const KW = W - 0.16, wk = KW / 36;
    put(root, new THREE.Mesh(new THREE.BoxGeometry(KW, 0.035, 0.2), [mat(0xfbf5e6, 0.4), mat(0xfbf5e6, 0.4), new THREE.MeshStandardMaterial({ map: ktex, roughness: 0.4 }), mat(0xfbf5e6, 0.4), mat(0xfbf5e6, 0.4), mat(0xfbf5e6, 0.4)]), 0, keyY + 0.0, keyZ + 0.04);
    const blackAt: number[] = [];
    for (let k = 0; k < 35; k++) if ([0, 1, 3, 4, 5].includes(k % 7)) blackAt.push(-KW / 2 + (k + 1) * wk);
    const loose = new Set([3, 8, 12, 17, 21]);
    const black = mat(0x1d1a1c, 0.35);
    const bGeo = new THREE.BoxGeometry(wk * 0.55, 0.03, 0.12);
    const fixed = mergeGeometries(blackAt.filter((_, k) => !loose.has(k)).map((x) => bGeo.clone().translate(x, 0, 0)));
    put(root, new THREE.Mesh(fixed, black), 0, keyY + 0.03, keyZ + 0.0);
    const jumpers = [...loose].map((k) => ({ m: put(root, new THREE.Mesh(bGeo, black), blackAt[k], keyY + 0.03, keyZ), sp: new Spring1() }));
    // the fallboard (hinged at its back edge: up = open), the music desk with a sheet, the top lid (hinged at the back)
    const fall = put(root, new THREE.Group(), 0, keyY + 0.035, keyZ - 0.08);
    put(fall, new THREE.Mesh(new THREE.BoxGeometry(KW, 0.02, 0.2), trim), 0, 0, 0.1);
    const fallSp = new Spring1();
    const desk = put(root, new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.24, 0.02), trim), 0, keyY + 0.2, zb + (D - 0.12) / 2 + 0.02);
    desk.rotation.x = -0.2;
    const sheet = put(root, new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), mat(0xfffaf0, 0.9)), 0.08, keyY + 0.23, zb + (D - 0.12) / 2 + 0.035);
    sheet.rotation.set(-0.2, 0, 0.05);
    const lidHinge = put(root, new THREE.Group(), 0, yb + H + 0.005, zb - (D - 0.12) / 2);
    put(lidHinge, new THREE.Mesh(rbox(W + 0.02, 0.035, D - 0.08, 0.012), wood), 0, 0.015, (D - 0.12) / 2);
    const lidSp = new Spring1();
    // brass: pedals, the handles on the cheeks' faces; four casters
    for (const x of [-0.08, 0.08]) put(root, new THREE.Mesh(rbox(0.06, 0.025, 0.12, 0.01), brass), x, yb + 0.06, zb + (D - 0.12) / 2 + 0.05);
    for (const x of [-W / 2 + 0.1, W / 2 - 0.1]) for (const z of [zb - 0.18, keyZ + 0.1]) put(root, new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), brass), x, y0 + 0.035, z);
    // on top: a doily, the metronome (a pyramid, its rod ticking), a photo of the grandmother
    put(lidHinge, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.006, 12), mat(0xfff6e8, 0.9)), -0.38, 0.04, (D - 0.12) / 2);
    const met = put(lidHinge, new THREE.Group(), -0.38, 0.04, (D - 0.12) / 2);
    const pyr = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.09, 0.26, 4), trim);
    pyr.rotation.y = Math.PI / 4;
    pyr.position.y = 0.13;
    met.add(pyr);
    const rod = put(met, new THREE.Group(), 0, 0.05, 0.065);
    put(rod, new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.22, 4), brass), 0, 0.11, 0);
    put(rod, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.01), brass), 0, 0.15, 0);
    const photo = put(lidHinge, new THREE.Group(), 0.4, 0.04, (D - 0.12) / 2 - 0.05);
    put(photo, new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.02), brass), 0, 0.11, 0);
    put(photo, new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.18), mat(0xd9c3a0, 0.9)), 0, 0.11, 0.011);
    put(photo, new THREE.Mesh(new THREE.CircleGeometry(0.04, 10), mat(0x7a5a48, 0.9)), 0, 0.14, 0.012);
    photo.rotation.x = -0.15;
    const hit = hitOf();
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const h = hit(i.impact);
        if (h) {
          for (const j of jumpers) if (Math.random() < 0.6) j.sp.v -= h * (2 + Math.random() * 3);
          lidSp.v += h * 9;
        }
        for (const j of jumpers) {
          j.sp.step(0, 220, 10, dt);
          j.m.position.y = keyY + 0.03 + Math.max(-0.02, Math.min(0.03, j.sp.x * 0.08));
        }
        // the lid flaps up and claps down on its stop; the fallboard: open at rest (tilted back), slams shut on brakes
        lidSp.step(0, 60, 4, dt);
        if (lidSp.x < 0) (lidSp.x = 0), (lidSp.v = -lidSp.v * 0.25);
        lidHinge.rotation.x = -Math.min(0.9, lidSp.x);
        fallSp.step(C(i.sway.z * 0.25 - 0.2, -0.2, 1), 40, 4, dt);
        fall.rotation.x = -1.35 + C(fallSp.x, 0, 1) * 1.35;
        // the metronome: steady tick-tock (it speeds up when the ride is wild)
        rod.rotation.z = Math.sin(i.t * (4 + i.arms * 3)) * 0.45;
        root.scale.set(1, 1 - i.squash * 0.04, 1);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Crate of watermelons: slatted crate, a bottom layer packed in, four loose on top that roll across in the curves and
// fore-aft on the brakes (they roll: the turn matches the distance), and one half already opened. Sound: hollow "tok"s.

export const MELONS: ItemDef = {
  id: 'melons',
  label: 'caja de sandías',
  n: 'caja de sandías',
  el: 'la caja de sandías',
  doll: MELON_DOLL,
  r: 0.75,
  weight: 0.85,
  props: { weight: 8, volume: 5, fragile: 6, cog: 3 },
  rope: { x: 0.62, y: -0.1 },
  sfx: (a, kind, s) => a.melons(kind === 'board' ? 0.4 : s),
  lines: {
    board: ['¡Están bien dulces, se las garantizo!', '¡Sí caben, son sandías, no calabazas!', '¡Con cuidado, que se ruedan!'],
    air: ['¡Sandías voladoras!', '¡Agárrelas!', '¡Se me van rodando!'],
    crash: ['¡Ya se hizo agua fresca!', '¡Se rajó una!', '¡Ahora son sandías en trozo!', '¡Ya se magulló la grandota!'],
    brake: ['¡Se fueron todas para adelante!', '¡Se ruedan, se ruedan!'],
    land: ['¿Siguen enteras?', '¡Sonaron huecas, buena señal!'],
    late: ['¡Ya se calentaron!', '¡Se me van a madurar en el camino!'],
    wait: ['¡Aquí, con las sandías!', '¡Joven, la de las sandías!'],
    good: ['¡Ni una rajada!', '¡Así, que no se rueden!', '¡Le regalo la mitad que ya va abierta!', '¡Usted maneja con tiento!'],
    chatter: [
      'La abierta es para el camino, sírvase.', 'Una buena sandía suena hueca cuando le tocas.', 'Son de la huerta de mi compadre.',
      '¿Sabía que la sandía es puro agua?', 'Con chile y limón quedan de lujo.', 'Las pepitas no se tragan, si no le crece una en la panza.',
      'La más grande se llama la Gorda.', 'Mañana hacemos agua fresca para toda la colonia.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const W = 1.25, D = 0.9, H = 0.42;
    const y0 = -MELON_DOLL.standH + 0.08;
    // the crate: corner posts, three slats a side, a floor; one merged mesh
    const wood = 0xd9a066, dark = 0xb98250;
    const parts: [THREE.BufferGeometry, number, number, number, number][] = [[new THREE.BoxGeometry(W, 0.03, D), dark, 0, y0 + 0.015, 0]];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push([new THREE.BoxGeometry(0.06, H, 0.06), dark, sx * (W / 2 - 0.03), y0 + H / 2, sz * (D / 2 - 0.03)]);
    for (let k = 0; k < 3; k++) {
      const y = y0 + 0.08 + k * 0.14;
      for (const s of [-1, 1]) {
        parts.push([new THREE.BoxGeometry(W - 0.02, 0.09, 0.02), wood, 0, y, s * (D / 2 - 0.01)]);
        parts.push([new THREE.BoxGeometry(0.02, 0.09, D - 0.02), wood, s * (W / 2 - 0.01), y, 0]);
      }
    }
    root.add(merged(parts, 0.85));
    // a melon: an oblong sphere, long axis along x, striped (two greens) by the angle round that axis
    const melonGeo = (r: number, seg: number) => {
      const g = new THREE.SphereGeometry(r, seg, Math.max(5, seg - 3)).toNonIndexed();
      const p = g.attributes.position, cols = new Float32Array(p.count * 3);
      const a = new THREE.Color(0x2f8a3c), b = new THREE.Color(0x9fd86a);
      for (let t = 0; t < p.count; t += 3) {
        const cx = (p.getX(t) + p.getX(t + 1) + p.getX(t + 2)) / 3, cz = (p.getZ(t) + p.getZ(t + 1) + p.getZ(t + 2)) / 3;
        const c = Math.floor(((Math.atan2(cz, cx) + Math.PI) / (Math.PI * 2)) * seg) % 2 ? a : b;
        for (let v = 0; v < 3; v++) cols.set([c.r, c.g, c.b], (t + v) * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      return g.rotateZ(Math.PI / 2).scale(1.28, 1, 1);
    };
    const R = 0.19;
    const melonMat = vmat(0.45);
    // bottom layer, packed (3 × 2), one mesh
    const low: THREE.BufferGeometry[] = [];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) low.push(melonGeo(R, 8).translate(-0.38 + a * 0.38, 0, -0.2 + b * 0.4));
    const lowM = put(root, new THREE.Mesh(mergeGeometries(low), melonMat), 0, y0 + 0.03 + R, 0);
    // top layer: four loose ones in the hollows, each rolling on its own spring
    const SLOTS = [[-0.19, -0.2], [0.19, -0.2], [-0.19, 0.2], [0.19, 0.2]];
    const topGeo = melonGeo(R, 10);
    const loose = SLOTS.map(([x, z], k) => {
      const g = put(root, new THREE.Group(), x, y0 + 0.03 + R * 2.45, z);
      const m = new THREE.Mesh(topGeo, melonMat);
      m.rotation.y = (k % 2 ? 0.25 : -0.2) + Math.random() * 0.2;
      g.add(m);
      return { g, m, x, z, sx: new Spring1(), sz: new Spring1(), roll: 0, pitch: 0, k: 0.8 + k * 0.15 };
    });
    // the opened half on the front corner: rind cup + red flesh with seeds
    const half = put(root, new THREE.Group(), 0.42, y0 + 0.03 + R * 2.2, 0.27);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0x2f8a3c, 0.5));
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.15, 14).rotateX(-Math.PI / 2), mat(0xf0435a, 0.6));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.012, 4, 14).rotateX(Math.PI / 2), mat(0xeaf5c8, 0.6));
    half.add(cup, face, rim);
    const seeds = mergeGeometries(Array.from({ length: 7 }, (_, k) => new THREE.SphereGeometry(0.012, 4, 3).scale(1, 0.4, 1.6).translate(Math.cos(k * 0.9) * (0.05 + (k % 2) * 0.04), 0.004, Math.sin(k * 0.9) * (0.05 + (k % 2) * 0.04))));
    half.add(new THREE.Mesh(seeds, mat(0x1d1a1c, 0.4)));
    half.rotation.set(0.25, 0.4, -0.15);
    const hit = hitOf();
    let jig = 0;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const h = hit(i.impact);
        if (h) {
          jig += h;
          for (const l of loose) (l.sx.v += (Math.random() - 0.5) * h * 3), (l.sz.v += (Math.random() - 0.5) * h * 2);
        }
        jig = Math.max(0, jig - dt * 2);
        // a curve pushes them to the outside (-sway: they lag the van), the slope of the floor (up) rolls them downhill
        const tx = C(-i.sway.x * 0.05 - i.up.x * 1.2, -0.22, 0.22), tz = C(-i.sway.z * 0.05 - i.up.z * 1.2, -0.12, 0.12);
        for (const l of loose) {
          const ox = l.sx.x, oz = l.sz.x;
          l.sx.step(tx * l.k, 30, 3, dt);
          l.sz.step(tz * l.k, 30, 3, dt);
          // the walls stop them (with a little bounce)
          if (Math.abs(l.sx.x) > 0.22) (l.sx.x = Math.sign(l.sx.x) * 0.22), (l.sx.v *= -0.3);
          if (Math.abs(l.sz.x) > 0.12) (l.sz.x = Math.sign(l.sz.x) * 0.12), (l.sz.v *= -0.3);
          // rolling: across x it turns about z, fore-aft about its long axis (x)
          l.roll -= (l.sx.x - ox) / R;
          l.pitch += (l.sz.x - oz) / R;
          l.g.position.set(l.x + l.sx.x, l.g.position.y, l.z + l.sz.x);
          l.g.rotation.set(l.pitch, 0, l.roll * 0.8);
        }
        lowM.position.y = y0 + 0.03 + R + Math.abs(Math.sin(i.t * 30)) * jig * 0.015;
        half.position.y = y0 + 0.03 + R * 2.2 + Math.abs(Math.sin(i.t * 26)) * jig * 0.04;
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Jukebox (rocola): arched top, the record spinning behind a glass dome, light tubes cycling colour, it bops to its
// own beat. On a knock the needle jumps (the record wobbles, the arm lifts) and the lights flicker.

const JUKE_BODY = [0xe8665c, 0x2bb3b1, 0xfff4e2, 0xf2c14e];

export const JUKEBOX: ItemDef = {
  id: 'jukebox',
  label: 'rocola',
  n: 'rocola',
  el: 'la rocola',
  doll: JUKEBOX_DOLL,
  r: 0.6,
  weight: 0.75,
  props: { weight: 8, volume: 6, fragile: 8, cog: 6 },
  rope: { x: 0.45, y: -0.05 },
  sfx: (a, kind, s) => a.jukebox(kind === 'board' ? 0.5 : s, kind === 'hit' || kind === 'land'),
  lines: {
    board: ['¡Ponle una de a peso!', '¡Toca puras de Rigo, se lo advierto!', '¡Sí cabe, pero no le quite el volumen!'],
    air: ['¡Súbale al volumen!', '¡Esto es rock and roll!', '¡Se rayó el disco!'],
    crash: ['¡Se brincó la aguja!', '¡Ya nada más toca la misma!', '¡Mis discos de colección!', '¡Ahora toca puras de despecho!'],
    brake: ['¡Se trabó el disco!', '¡Para la música!'],
    land: ['¿Sigue tocando?', '¡Esa rola no era!'],
    late: ['¡Ya se acabó la fiesta!', '¡Ya tocaron las mañanitas sin nosotros!'],
    wait: ['¡Aquí, con la rocola!', '¡Joven, la que suena!'],
    good: ['¡Ni se brincó la aguja!', '¡Así, al ritmo!', '¡Usted maneja como cumbia!', '¡Hasta la rocola va bailando!'],
    chatter: [
      'Tiene 200 canciones y 199 son de amor.', 'La saqué de la cantina de mi tío.', 'Le metes un peso y te toca lo que ella quiere.',
      'La número 34 ya no se oye, se la acabaron.', 'Va a la boda de mi prima, sin rocola no hay boda.', 'Yo le pedí una cumbia y me puso un bolero.',
      'Si se raya, un golpecito y sigue.', 'Las luces se ponen moradas cuando está triste.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const W = 0.86, H = 1.05, D = 0.56, R = W / 2;
    const y0 = -JUKEBOX_DOLL.standH + 0.08;
    const bodyC = pickC(JUKE_BODY), body = mat(bodyC, 0.4);
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.25, metalness: 0.7 });
    const bop = put(root, new THREE.Group(), 0, y0, 0);
    // the cabinet and its arched crown (a half cylinder lying along z)
    put(bop, new THREE.Mesh(rbox(W, H, D, 0.04), body), 0, H / 2, 0);
    put(bop, new THREE.Mesh(new THREE.CylinderGeometry(R, R, D, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), body), 0, H, 0);
    // the window: a dark recess, the record on its turntable, a glass dome over the front of the crown
    put(bop, new THREE.Mesh(new THREE.CircleGeometry(R - 0.1, 16, 0, Math.PI), mat(0x24324a, 0.6)), 0, H - 0.02, D / 2 + 0.005);
    const record = put(bop, new THREE.Group(), 0, H + 0.08, D / 2 + 0.02);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 20).rotateX(Math.PI / 2), mat(0x18161a, 0.3));
    const label = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), mat(pickC([0xf2c14e, 0xe8665c, 0xff86b8]), 0.6));
    label.position.z = 0.007;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.02, 6), mat(0xfff4e2, 0.6));
    dot.position.set(0.035, 0, 0.008);
    record.add(disc, label, dot);
    const arm = put(bop, new THREE.Group(), 0.24, H + 0.24, D / 2 + 0.03);
    const armM = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.2, 0.012), chrome);
    armM.position.set(-0.03, -0.09, 0);
    armM.rotation.z = -0.35;
    arm.add(armM);
    const dome = put(bop, new THREE.Mesh(new THREE.CylinderGeometry(R - 0.06, R - 0.06, 0.16, 16, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.25, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide })), 0, H, D / 2 - 0.02);
    dome.scale.z = 0.6;
    dome.renderOrder = 2;
    // the light tubes: an arch over the crown and two pillars down the front edges, one material whose colour cycles
    const glow = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff86b8, emissiveIntensity: 0.7, roughness: 0.3 });
    put(bop, new THREE.Mesh(new THREE.TorusGeometry(R + 0.005, 0.03, 5, 18, Math.PI), glow), 0, H, D / 2 - 0.02);
    for (const s of [-1, 1]) put(bop, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, H - 0.08, 6), glow), s * (R - 0.0), H / 2 + 0.04, D / 2 - 0.02);
    // the speaker grille, the selector buttons, the coin slot; chrome feet
    put(bop, new THREE.Mesh(rbox(W - 0.24, 0.38, 0.02, 0.008), mat(0x3a2e2a, 0.8)), 0, 0.32, D / 2 + 0.005);
    const bars = mergeGeometries([-0.18, -0.09, 0, 0.09, 0.18].map((x) => new THREE.BoxGeometry(0.018, 0.36, 0.02).translate(x, 0, 0)));
    put(bop, new THREE.Mesh(bars, chrome), 0, 0.32, D / 2 + 0.015);
    const keys = mergeGeometries(Array.from({ length: 8 }, (_, k) => new THREE.BoxGeometry(0.045, 0.03, 0.03).translate(-0.19 + (k % 8) * 0.054, 0, 0)));
    put(bop, new THREE.Mesh(keys, mat(0xfff4e2, 0.4)), 0, 0.72, D / 2 + 0.015);
    put(bop, new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.02), chrome), 0, 0.62, D / 2 + 0.01);
    put(bop, new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 0.01), mat(0x1d1a1c, 0.5)), 0, 0.62, D / 2 + 0.022);
    for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) for (const z of [-D / 2 + 0.08, D / 2 - 0.08]) put(root, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.08, 8), chrome), x, y0 - 0.04, z);
    const hit = hitOf();
    const wob = new Spring1(), armSp = new Spring1(), tilt = new Spring1();
    const hue = new THREE.Color();
    let flicker = 0, spin = 0;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const h = hit(i.impact);
        if (h) (wob.v += h * 12), (armSp.v += h * 10), (flicker = 0.5 + h);
        flicker = Math.max(0, flicker - dt);
        wob.step(0, 90, 3, dt);
        armSp.step(0, 70, 5, dt);
        // the record: 45 rpm (a skip makes it wobble on its spindle)
        spin -= dt * 4.7 * (armSp.x > 0.15 ? 0.3 : 1);
        record.rotation.set(wob.x * 0.25, wob.x * 0.3, spin);
        arm.rotation.z = Math.max(0, armSp.x) * 0.5;
        // lights: a slow walk round the hue wheel; flicker on a knock
        hue.setHSL((i.t * 0.08) % 1, 0.75, 0.6);
        glow.emissive.copy(hue);
        glow.emissiveIntensity = flicker > 0 && Math.sin(i.t * 60) > 0 ? 0.1 : 0.7;
        // it bops to its own beat (and leans a bit into the sway)
        const beat = Math.pow(Math.abs(Math.sin(i.t * Math.PI * 1.6)), 6);
        tilt.step(C(-i.sway.x * 0.012, -0.08, 0.08), 50, 5, dt);
        bop.scale.set(1 + beat * 0.012, 1 - beat * 0.02 - i.squash * 0.05, 1 + beat * 0.012);
        bop.rotation.z = tilt.x + Math.sin(i.t * Math.PI * 0.8) * 0.015;
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Inflatable pool unicorn: a fat ring, a floppy neck (three springy pieces), the head looking back at the player,
// a rainbow horn and mane. Weighs nothing: the doll gives it the bounce, the neck flops on its own.

const UNI_BODY = [0xfff6fb, 0xf9d3dc, 0xd4f0e4, 0xe4d8f6];
const RAINBOW = [0xe8665c, 0xf7a43a, 0xf2c14e, 0x8bd450, 0x2bb3b1, 0x8f7ae8];

export const UNICORN: ItemDef = {
  id: 'unicorn',
  label: 'unicornio inflable',
  n: 'unicornio',
  el: 'el unicornio',
  doll: UNICORN_DOLL,
  r: 0.8,
  weight: 0.15,
  props: { weight: 1, volume: 9, fragile: 4, cog: 4 },
  rope: { x: 0.7, y: -0.05 },
  sfx: (a, kind, s) => a.inflatable(kind === 'board' ? 0.3 : kind === 'air' ? 0.8 : s),
  lines: {
    board: ['¡Amárrelo bien, que se vuela!', '¡Sí cabe, se le saca tantito aire!', '¡Se llama Destello!'],
    air: ['¡Destello está volando!', '¡Que no se ponche!', '¡Unicornio al aire!'],
    crash: ['¡Se le está saliendo el aire!', '¡Ya se le dobló el cuello!', '¡Mi Destello!', '¡Ya no se ve tan mágico!'],
    brake: ['¡Se fue de hocico!', '¡Le rechinó el plástico!'],
    land: ['¡Rebotó bien bonito!', '¿No se ponchó?'],
    late: ['¡Ya cerraron la alberca!', '¡Ya se le salió la mitad del aire!'],
    wait: ['¡Aquí, con el unicornio!', '¡Joven, el que brilla!'],
    good: ['¡Va como en las nubes!', '¡Así, mágico!', '¡Destello va feliz!', '¡Usted maneja como arcoíris!'],
    chatter: [
      'Lo inflé yo solita, me tardé dos horas.', 'Es para la alberca del hotel.', 'Mi sobrino dice que los unicornios no existen. Mírelo.',
      'Si lo pica, chifla.', 'El cuerno brilla en la oscuridad, o eso decía la caja.', 'Destello flota mejor que yo.',
      'Lo compré en el malecón, regateado.', 'No pesa nada, pero estorba mucho.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -UNICORN_DOLL.standH + 0.08;
    const bodyC = pickC(UNI_BODY), vinyl = new THREE.MeshStandardMaterial({ color: bodyC, roughness: 0.25 });
    const RR = 0.48, TR = 0.22;
    const ringY = y0 + TR;
    const ring = put(root, new THREE.Mesh(new THREE.TorusGeometry(RR, TR, 10, 22).rotateX(Math.PI / 2), vinyl), 0, ringY, 0);
    // a rainbow band painted round the ring (a thin torus just over its top)
    const band = new THREE.TorusGeometry(RR, TR * 0.35, 4, 22).rotateX(Math.PI / 2).toNonIndexed();
    const bp = band.attributes.position, bc = new Float32Array(bp.count * 3);
    for (let t = 0; t < bp.count; t += 3) {
      const a = Math.atan2(bp.getZ(t), bp.getX(t));
      const c = new THREE.Color(RAINBOW[Math.floor(((a + Math.PI) / (Math.PI * 2)) * 12) % RAINBOW.length]);
      for (let v = 0; v < 3; v++) bc.set([c.r, c.g, c.b], (t + v) * 3);
    }
    band.setAttribute('color', new THREE.BufferAttribute(bc, 3));
    put(ring, new THREE.Mesh(band, vmat(0.3)), 0, TR * 0.75, 0);
    // the neck: three pieces stacked from the front of the ring (-z, toward the cab), each on its own spring
    const neckBase = put(root, new THREE.Group(), 0, ringY + TR * 0.6, -RR);
    const seg: { g: THREE.Group; x: Spring1; z: Spring1 }[] = [];
    let parent: THREE.Object3D = neckBase;
    for (let k = 0; k < 3; k++) {
      const g = put(parent, new THREE.Group(), 0, k === 0 ? 0 : 0.2, k === 0 ? 0 : 0.02);
      put(g, new THREE.Mesh(new THREE.SphereGeometry(0.16 - k * 0.02, 10, 8), vinyl), 0, 0.1, 0).scale.set(1, 1.35, 1);
      // a tuft of mane on the back of each piece
      put(g, new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), mat(RAINBOW[(k * 2) % RAINBOW.length], 0.4)), 0, 0.14, -0.13 + k * 0.01);
      seg.push({ g, x: new Spring1(), z: new Spring1() });
      parent = g;
    }
    // the head, turned to look at the camera (+z), with snout, eyes with lashes, ears and the horn
    const head = put(parent, new THREE.Group(), 0, 0.26, 0.04);
    put(head, new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 9), vinyl), 0, 0, 0).scale.set(1, 0.95, 1.05);
    put(head, new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 7), vinyl), 0, -0.05, 0.15).scale.set(1, 0.8, 1.1);
    put(head, new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 5), mat(0xf9c3d2, 0.4)), 0, -0.06, 0.25).scale.set(1.2, 0.6, 0.5);
    for (const s of [-1, 1]) {
      put(head, new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat(0x1d1a1c, 0.25)), s * 0.085, 0.04, 0.13).scale.set(1, 0.45, 0.6);
      const lash = put(head, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.008, 0.008), mat(0x1d1a1c, 0.5)), s * 0.095, 0.057, 0.135);
      lash.rotation.z = s * 0.35;
      const ear = put(head, new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 5), vinyl), s * 0.09, 0.15, -0.03);
      ear.rotation.z = -s * 0.3;
    }
    const horn = new THREE.ConeGeometry(0.04, 0.22, 6, 4).toNonIndexed();
    const hp = horn.attributes.position, hc = new Float32Array(hp.count * 3);
    for (let t = 0; t < hp.count; t += 3) {
      const yy = (hp.getY(t) + hp.getY(t + 1) + hp.getY(t + 2)) / 3;
      const c = new THREE.Color(RAINBOW[Math.min(RAINBOW.length - 1, Math.floor((yy / 0.22 + 0.5) * 4) + 1)]);
      for (let v = 0; v < 3; v++) hc.set([c.r, c.g, c.b], (t + v) * 3);
    }
    horn.setAttribute('color', new THREE.BufferAttribute(hc, 3));
    const hornM = put(head, new THREE.Mesh(horn, vmat(0.3)), 0, 0.2, 0.04);
    hornM.rotation.x = 0.35;
    // the tail at the back of the ring: three rainbow tubes curling up
    const tail = put(root, new THREE.Group(), 0, ringY + TR * 0.5, RR + TR * 0.6);
    for (let k = 0; k < 3; k++) {
      const c = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 4, 8, Math.PI * 1.2), mat(RAINBOW[k * 2], 0.35));
      c.rotation.set(0, Math.PI / 2, -0.4 + k * 0.1);
      c.position.set((k - 1) * 0.05, 0.08, 0.05);
      tail.add(c);
    }
    const hit = hitOf();
    const squish = new Spring1(), tailSp = new Spring1();
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const h = hit(i.impact);
        if (h) {
          squish.v -= h * 10;
          for (const s of seg) (s.x.v += (Math.random() - 0.5) * h * 5), (s.z.v += h * 2);
        }
        // the neck flops: each piece lags a bit more than the one under it
        seg.forEach((s, k) => {
          const g = 1 + k * 0.5;
          s.x.step(C(-i.sway.x * 0.03 * g, -0.6, 0.6), 26 - k * 4, 2.2, dt);
          s.z.step(C(i.sway.z * 0.03 * g, -0.5, 0.5), 26 - k * 4, 2.2, dt);
          s.g.rotation.set(C(s.z.x, -0.45, 0.45) + (k === 0 ? -0.15 : 0), 0, C(s.x.x, -0.45, 0.45));
        });
        head.rotation.set(-0.1 + seg[2].z.x * 0.6, 0, seg[2].x.x * 0.5);
        tailSp.step(C(-i.sway.x * 0.04, -0.5, 0.5), 30, 2.5, dt);
        tail.rotation.z = tailSp.x;
        // the vinyl body squashes on landings (a lot) and wobbles back
        squish.step(-i.squash * 0.5, 120, 6, dt);
        const q = C(squish.x, -0.35, 0.35);
        ring.scale.set(1 - q * 0.25, 1 + q, 1 - q * 0.25);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Gumball machine on its stand: a glass globe full of gumballs that slosh to the low side and jiggle on bumps;
// every hard knock drops one down the chute into the little cup (three fit). Sound: rattle; "clonc" when one drops.

const GUM_COLS = [0xe8453c, 0xf2c14e, 0x2bb3b1, 0x8bd450, 0xff86b8, 0xfff4e2, 0x3e6fd8, 0xf7a43a];

export const GUMBALL: ItemDef = {
  id: 'gumball',
  label: 'máquina de chicles',
  n: 'chiclera',
  el: 'la chiclera',
  doll: GUMBALL_DOLL,
  r: 0.45,
  weight: 0.4,
  props: { weight: 5, volume: 3, fragile: 9, cog: 8 },
  rope: { x: 0.12, y: -0.1 },
  sfx: (a, kind, s) => a.gumballs(kind === 'board' ? 0.3 : s, kind === 'hit' && s > 0.3),
  lines: {
    board: ['¡Cuidado con el vidrio!', '¡Sí cabe, es flaquita!', '¡Lleva quinientos chicles, los conté!'],
    air: ['¡Chicles voladores!', '¡Se me sale el globo!', '¡Agárrela del pie!'],
    crash: ['¡Ya soltó uno gratis!', '¡No me la rompa, es de vidrio!', '¡Se revolvieron los sabores!', '¡Mi chiclera!'],
    brake: ['¡Se fueron todos para adelante!', '¡Suenan como maracas!'],
    land: ['¿Se rajó el vidrio?', '¡Soltó otro!'],
    late: ['¡Los chicles ya se pusieron duros!', '¡Ya se fueron los niños de la tienda!'],
    wait: ['¡Aquí, con la chiclera!', '¡Joven, la de los chicles!'],
    good: ['¡Ni un chicle se salió!', '¡Así, que no suenen!', '¡Agarre uno, invita la casa!', '¡Usted maneja de chicle!'],
    chatter: [
      'El rojo es de fresa, el amarillo… nadie sabe.', 'Funciona con monedas de a peso, pero también con golpecitos.', 'Es para la tiendita de la esquina.',
      'Los niños le pegan para que suelte, por eso está chueca.', 'Mi abuelo la compró en los setentas.', 'Los blancos son de menta, los dejo al último.',
      'Una vez se tragó un tornillo, sigue funcionando.', 'Se mastica, no se traga. Eso dicen.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -GUMBALL_DOLL.standH + 0.08;
    const red = mat(pickC([0xe8453c, 0x2bb3b1, 0xf2c14e]), 0.35);
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.25, metalness: 0.7 });
    // the stand: a round foot, a pole, then the machine's body (a short drum) with the coin wheel, chute and cup
    put(root, new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 16), red), 0, y0 + 0.025, 0);
    const POLE = 0.72;
    put(root, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, POLE, 8), chrome), 0, y0 + 0.05 + POLE / 2, 0);
    const by = y0 + 0.05 + POLE;
    put(root, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.26, 14), red), 0, by + 0.13, 0);
    put(root, new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 14), chrome), 0, by + 0.275, 0);
    const knob = put(root, new THREE.Group(), 0, by + 0.15, 0.19);
    put(knob, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10).rotateX(Math.PI / 2), chrome), 0, 0, 0);
    put(knob, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.02), chrome), 0, 0, 0.02);
    put(root, new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.06), chrome), 0, by + 0.04, 0.19);
    const cupY = by + 0.02, cupZ = 0.23;
    put(root, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.03, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.25, metalness: 0.7, side: THREE.DoubleSide })), 0, cupY, cupZ);
    // the globe, the gumballs inside (one merged mesh, vertex colours), the cap on top
    const GR = 0.3, gy = by + 0.28 + GR * 0.92;
    const glass = put(root, new THREE.Mesh(new THREE.SphereGeometry(GR, 20, 14), new THREE.MeshStandardMaterial({ color: 0xe8f8ff, transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false })), 0, gy, 0);
    glass.renderOrder = 2;
    const balls: THREE.BufferGeometry[] = [];
    const ballR = 0.045, ico = new THREE.IcosahedronGeometry(ballR, 0);
    let n = 0;
    for (let y = -GR + ballR + 0.01; y < GR * 0.35; y += ballR * 1.7) {
      const rr = Math.sqrt(Math.max(0, (GR - ballR - 0.01) ** 2 - y * y));
      for (let a = 0; a < Math.PI * 2; a += (ballR * 2.05) / Math.max(rr, 0.01)) {
        // (only the outer shell: the inside of the pile never shows through the balls)
        balls.push(tint(ico.clone(), GUM_COLS[n++ % GUM_COLS.length]).translate(Math.cos(a + y * 7) * rr, y, Math.sin(a + y * 7) * rr));
      }
    }
    const pile = put(root, new THREE.Group(), 0, gy, 0);
    balls.push(tint(new THREE.CircleGeometry(GR * 0.7, 12).rotateX(-Math.PI / 2), 0xe8665c).translate(0, GR * 0.12, 0));
    pile.add(new THREE.Mesh(mergeGeometries(balls.map((b) => b.index ? b.toNonIndexed() : b)), vmat(0.3)));
    put(root, new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), red), 0, gy + GR - 0.02, 0);
    put(root, new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), chrome), 0, gy + GR + 0.08, 0);
    // the ones that drop: three balls that land in the cup one by one
    const dropped = [0, 1, 2].map((k) => {
      const m = put(root, new THREE.Mesh(ico, mat(GUM_COLS[(k * 3) % GUM_COLS.length], 0.3)), 0, cupY, cupZ);
      m.visible = false;
      return { m, t: -1, x: (k - 1) * 0.025 };
    });
    let nDropped = 0;
    const hit = hitOf();
    const sx = new Spring1(), sz = new Spring1(), sy = new Spring1(), kn = new Spring1();
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const h = hit(i.impact);
        if (h) {
          sy.v += h * 3;
          kn.v += h * 20;
          if (h > 0.3 && nDropped < dropped.length) (dropped[nDropped].m.visible = true), (dropped[nDropped++].t = 0);
        }
        // the pile slides to the low side (lagging the van in the curves) and rocks back
        sx.step(C(-i.sway.x * 0.008 - i.up.x * 0.25, -0.05, 0.05), 60, 5, dt);
        sz.step(C(-i.sway.z * 0.008 - i.up.z * 0.25, -0.05, 0.05), 60, 5, dt);
        sy.step(0, 160, 8, dt);
        pile.position.set(sx.x, gy + Math.max(-0.01, sy.x * 0.03), sz.x);
        pile.rotation.set(sz.x * 3, 0, -sx.x * 3);
        // the coin wheel turns a notch on knocks
        kn.step(0, 40, 6, dt);
        knob.rotation.z += kn.x * dt * 2;
        // a dropping ball falls down the chute and plops into the cup
        for (const d of dropped) {
          if (d.t < 0) continue;
          d.t += dt;
          const f = Math.min(1, d.t / 0.25);
          d.m.position.set(d.x, cupY + 0.12 * (1 - f) + Math.abs(Math.sin(Math.min(d.t, 0.6) * 18)) * 0.02 * (1 - Math.min(1, d.t / 0.6)), cupZ);
        }
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Clawfoot bathtub with the rubber duck: an oval tub (a lathe squashed into an oval) on four golden claws, water that
// stays level and sloshes, foam on top and the duck riding the water to the low end and bobbing. Sound: splash + squeak.

const TUB_PAINT = [0xfff6ec, 0x9fdcc8, 0xf4b6c2, 0xf7e08f];

export const TUB: ItemDef = {
  id: 'tub',
  label: 'tina con patito',
  n: 'tina',
  el: 'la tina',
  doll: TUB_DOLL,
  r: 0.8,
  weight: 0.8,
  props: { weight: 8, volume: 7, fragile: 5, cog: 3 },
  rope: { x: 0.72, y: -0.05 },
  sfx: (a, kind, s) => a.quack(kind === 'board' ? 0.3 : s, kind !== 'board'),
  lines: {
    board: ['¡Va con agua, no pregunte!', '¡Sí cabe, ya cupo mi tía!', '¡El patito se llama Cuac!'],
    air: ['¡Se nos sale el agua!', '¡Cuac está volando!', '¡Maremoto en la tina!'],
    crash: ['¡Me mojó todo!', '¡Se desbordó!', '¡Cuac se fue al fondo!', '¡Ahora la tina hace olas!'],
    brake: ['¡Se fue el agua para adelante!', '¡Ola, ola!'],
    land: ['¿Cuac sigue flotando?', '¡Splash!'],
    late: ['¡Ya se enfrió el agua!', '¡Se me arrugaron los dedos de esperar!'],
    wait: ['¡Aquí, con la tina!', '¡Joven, la del patito!'],
    good: ['¡Ni una gota afuera!', '¡Así, que Cuac no se maree!', '¡El agua ni se mueve!', '¡Usted maneja de espuma!'],
    chatter: [
      'Le dejé el agua para no tener que llenarla otra vez.', 'Cuac va a donde va la tina.', 'Las patitas son de león, de mentiritas.',
      '¿Usted se baña con patito? Yo sí.', 'La espuma es de lavanda, huele rico, ¿verdad?', 'La tina era de mi abuela, Cuac también.',
      'No pregunte por qué no la vacié.', 'Si se nos acaba el agua de la tina, hay más en el mar.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -TUB_DOLL.standH + 0.08;
    const R = 0.42, H = 0.5, SX = 1.65, B = y0 + 0.14;
    // the tub: one lathe (inner floor → inner wall → rolled rim → outer wall → foot of the belly), squashed to an oval
    const prof = [
      [0, B + 0.06], [R - 0.12, B + 0.06], [R - 0.05, B + 0.14], [R - 0.04, B + H - 0.05], [R - 0.02, B + H],
      [R + 0.03, B + H + 0.01], [R + 0.035, B + H - 0.04], [R - 0.01, B + 0.15], [R - 0.1, B + 0.01], [0, B],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const tubC = pickC(TUB_PAINT);
    const shell = new THREE.Mesh(new THREE.LatheGeometry(prof, 22).scale(SX, 1, 1), new THREE.MeshStandardMaterial({ color: tubC, roughness: 0.3, side: THREE.DoubleSide }));
    root.add(shell);
    // inside is white enamel: a second, thin lining just inside the inner wall
    const lin = new THREE.Mesh(new THREE.LatheGeometry(prof.slice(0, 5).map((p) => new THREE.Vector2(p.x * 0.985, p.y + 0.001)), 22).scale(SX, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, side: THREE.BackSide }));
    root.add(lin);
    // four golden claw feet: a ball and a little paw
    const gold = new THREE.MeshStandardMaterial({ color: 0xe0b04a, roughness: 0.3, metalness: 0.6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const f = put(root, new THREE.Group(), sx * (R * SX - 0.2), y0, sz * (R - 0.14));
      put(f, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.12, 6), gold), 0, 0.1, 0);
      put(f, new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), gold), 0, 0.035, 0);
      for (const a of [-0.6, 0, 0.6]) put(f, new THREE.Mesh(new THREE.SphereGeometry(0.02, 4, 3), gold), Math.sin(a) * sx * 0.05, 0.015, Math.cos(a) * sz * 0.05);
    }
    // the taps at the -x end: a spout and two handles
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.25, metalness: 0.7 });
    const tx = -R * SX + 0.06, ty = B + H + 0.02;
    put(root, new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 6), chrome), tx, ty + 0.07, 0);
    put(root, new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6).rotateZ(Math.PI / 2), chrome), tx + 0.06, ty + 0.14, 0);
    for (const s of [-1, 1]) put(root, new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), mat(s > 0 ? 0xe8453c : 0x3e6fd8, 0.4)), tx, ty + 0.12, s * 0.07);
    // the water: an oval disc whose up follows the world's up (and the slosh), foam on it, the duck riding it
    const LEVEL = B + H - 0.13;
    const water = put(root, new THREE.Group(), 0, LEVEL, 0);
    const surf = new THREE.Mesh(new THREE.CircleGeometry(R - 0.045, 22).scale(SX * 0.99, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8fd8ef, roughness: 0.15, transparent: true, opacity: 0.85 }));
    water.add(surf);
    const foam = mergeGeometries(Array.from({ length: 11 }, (_, k) => {
      const a = k * 2.4, r = 0.12 + (k % 3) * 0.07;
      return new THREE.SphereGeometry(0.05 + (k % 3) * 0.015, 6, 4).scale(1, 0.55, 1).translate(Math.cos(a) * r * SX + 0.25, 0.01, Math.sin(a) * r * 0.7);
    }));
    water.add(new THREE.Mesh(foam, mat(0xffffff, 0.6)));
    const duck = put(water, new THREE.Group(), 0, 0, 0);
    const yellow = mat(0xf7d23a, 0.35);
    put(duck, new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 7), yellow), 0, 0.04, 0).scale.set(1.25, 0.8, 1);
    put(duck, new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 7), yellow), 0.06, 0.12, 0);
    put(duck, new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.06, 6).rotateZ(-Math.PI / 2), mat(0xf28c28, 0.4)), 0.125, 0.115, 0).scale.set(1, 0.6, 1.3);
    for (const s of [-1, 1]) put(duck, new THREE.Mesh(new THREE.SphereGeometry(0.012, 5, 4), mat(0x1d1a1c, 0.3)), 0.095, 0.14, s * 0.03);
    put(duck, new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 4).rotateZ(Math.PI / 2 + 0.7), yellow), -0.09, 0.07, 0);
    duck.rotation.y = -Math.PI / 2 - 0.5; // looking back at the camera, a bit sideways
    const hit = hitOf();
    const wx = new Spring1(), wz = new Spring1(), dx = new Spring1(), dz = new Spring1(), bob = new Spring1();
    const up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const h = hit(i.impact);
        if (h) (bob.v += h * 4), (wx.v += (Math.random() - 0.5) * h * 3), (wz.v += h * 1.5);
        // the slosh: the surface tips against the van's sway and swings back past level a few times
        wx.step(C(i.sway.x * 0.03, -0.25, 0.25), 45, 2.2, dt);
        wz.step(C(i.sway.z * 0.03, -0.25, 0.25), 45, 2.2, dt);
        up.set(i.up.x - wx.x, i.up.y, i.up.z - wz.x).normalize();
        water.quaternion.setFromUnitVectors(Y, up);
        // the duck drifts to the low end (down the tipped surface) and bobs; the walls keep it in
        dx.step(C(-up.x * 2.5, -0.35, 0.35), 12, 2, dt);
        dz.step(C(-up.z * 2.5, -0.15, 0.15), 12, 2, dt);
        bob.step(0, 90, 4, dt);
        duck.position.set(dx.x * (SX * 0.9), bob.x * 0.05 + Math.sin(i.t * 2.3) * 0.006, dz.x);
        duck.rotation.z = -wx.x * 0.8 + Math.sin(i.t * 1.7) * 0.06;
        duck.rotation.x = wz.x * 0.8;
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Marble statue of Don Apretón, founder of San Apretón, pointing to the future in his sombrero (marble too). A pigeon
// lives on the sombrero: it flies up on bumps, flaps over the statue and lands back once the ride is calm again.

export const STATUE: ItemDef = {
  id: 'statue',
  label: 'estatua de mármol',
  n: 'estatua',
  el: 'la estatua',
  doll: STATUE_DOLL,
  r: 0.5,
  weight: 0.95,
  props: { weight: 10, volume: 5, fragile: 9, cog: 8 },
  rope: { x: 0.33, y: -0.12 },
  sfx: (a, kind, s) => a.stone(kind === 'board' ? 0.4 : s, kind === 'hit' || kind === 'land'),
  lines: {
    board: ['¡Es Don Apretón, el fundador!', '¡Sí cabe, ya lo hemos apretado antes!', '¡Es de mármol del bueno, no de yeso!'],
    air: ['¡Don Apretón vuela!', '¡La paloma no paga pasaje!', '¡Agárrelo del sombrero!'],
    crash: ['¡Le volaste la nariz!', '¡Se le cuarteó el bigote!', '¡Más respeto al fundador!', '¡Ya quedó como ruina griega!'],
    brake: ['¡Casi me da un sombrerazo!', '¡Don Apretón se fue de frente!'],
    land: ['¿Sigue entero?', '¡Ahí va otra vez la paloma!'],
    late: ['¡Ya se fue el presidente municipal!', '¡Se acabó la inauguración!'],
    wait: ['¡Aquí, con la estatua!', '¡Joven, el señor de piedra viene conmigo!'],
    good: ['¡Ni la paloma se espantó!', '¡Así, con dignidad!', '¡Don Apretón está orgulloso!', '¡Usted maneja como monumento!'],
    chatter: [
      'Don Apretón fundó el pueblo porque ya no cabía en el otro.', 'La paloma viene incluida, no se va nunca.', 'La van a poner en la plaza.',
      'El sombrero pesa más que el señor.', 'Dicen que de noche apunta a otro lado.', 'Mi bisabuelo le ponía flores cada domingo.',
      'Es de mármol, pero se ofende igual.', 'Señala al futuro. O a la tiendita, nunca supimos.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -STATUE_DOLL.standH + 0.08;
    const marble = new THREE.MeshStandardMaterial({ color: 0xf1ede6, roughness: 0.35 });
    const shade = new THREE.MeshStandardMaterial({ color: 0xd9d3ca, roughness: 0.45 });
    // the plinth: base, block with a brass plate, cap
    put(root, new THREE.Mesh(rbox(0.66, 0.1, 0.66, 0.02), shade), 0, y0 + 0.05, 0);
    put(root, new THREE.Mesh(rbox(0.54, 0.4, 0.54, 0.02), marble), 0, y0 + 0.3, 0);
    put(root, new THREE.Mesh(rbox(0.62, 0.07, 0.62, 0.02), shade), 0, y0 + 0.535, 0);
    put(root, new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.01), new THREE.MeshStandardMaterial({ color: 0xe0b04a, roughness: 0.3, metalness: 0.6 })), 0, y0 + 0.3, 0.275);
    // the figure (marble; standing on the cap at y = py): legs, coat, chest, head, mustache, sombrero, the pointing arm
    const py = y0 + 0.57;
    const fig = put(root, new THREE.Group(), 0, py, 0);
    for (const s of [-1, 1]) {
      const leg = put(fig, new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.42, 3, 8), marble), s * 0.08, 0.27, s * 0.02);
      leg.rotation.z = s * 0.05;
      put(fig, new THREE.Mesh(rbox(0.11, 0.06, 0.2, 0.02), marble), s * 0.08, 0.03, 0.03 + s * 0.02);
    }
    put(fig, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.42, 10), marble), 0, 0.68, 0);
    put(fig, new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), marble), 0, 0.9, 0).scale.set(1.05, 0.75, 0.85);
    put(fig, new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 9), marble), 0, 1.13, 0.01);
    put(fig, new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), marble), 0, 1.12, 0.115);
    const stache = put(fig, new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 4, 10, Math.PI), shade), 0, 1.08, 0.1);
    stache.rotation.z = Math.PI;
    const hatY = 1.22;
    put(fig, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.025, 18), marble), 0, hatY, 0);
    put(fig, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.16, 12), marble), 0, hatY + 0.09, 0);
    // arms: the left one on the hip, the right one pointing forward and up (toward the camera's right: +z, -x)
    const armL = put(fig, new THREE.Group(), 0.2, 0.86, 0);
    put(armL, new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.26, 3, 8), marble), 0.06, -0.14, 0).rotation.z = 0.5;
    const armR = put(fig, new THREE.Group(), -0.2, 0.88, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.42, 3, 8), marble);
    upper.position.y = 0.22;
    armR.add(upper);
    put(armR, new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), marble), 0, 0.48, 0);
    armR.rotation.set(1.0, 0, 0.55);
    // the pigeon: grey body, a green-violet neck, wings that flap when it flies
    const bird = put(fig, new THREE.Group(), 0.04, hatY + 0.17, 0.02);
    const grey = mat(0x9aa0ab, 0.6);
    put(bird, new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), grey), 0, 0.04, 0).scale.set(1, 0.85, 1.5);
    put(bird, new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), mat(0x5c8f86, 0.5)), 0, 0.085, 0.06);
    put(bird, new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.025, 4).rotateX(Math.PI / 2), mat(0xe8a060, 0.5)), 0, 0.085, 0.095);
    put(bird, new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 4).rotateX(-Math.PI / 2), grey), 0, 0.04, -0.09);
    const wings = [-1, 1].map((s) => {
      const w = put(bird, new THREE.Group(), s * 0.045, 0.06, 0);
      put(w, new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.01, 0.08), grey), s * 0.045, 0, 0);
      return { w, s };
    });
    const home = bird.position.clone();
    const hit = hitOf();
    let fly = 0, calm = 0, ang = 0;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const h = hit(i.impact);
        if (h > 0.15) (fly = Math.max(fly, 0.01)), (calm = 0);
        calm += dt;
        if (Math.abs(i.sway.x) > 6) calm = 0;
        // fly: up, circle over the statue while the ride is rough, glide down once it has been calm 1.5 s
        if (fly > 0) {
          const target = calm > 1.5 ? 0 : 1;
          fly = C(fly + (target ? dt * 2 : -dt * 0.9), 0, 1);
          ang += dt * 2.4;
          bird.position.set(home.x + Math.cos(ang) * 0.4 * fly, home.y + 0.45 * fly + Math.sin(i.t * 9) * 0.02 * fly, home.z + Math.sin(ang) * 0.4 * fly);
          bird.rotation.y = fly > 0.05 ? -ang : bird.rotation.y * 0.9;
          for (const w of wings) w.w.rotation.z = THREE.MathUtils.lerp(-w.s * 1.3, w.s * Math.sin(i.t * 28) * 0.9, Math.min(1, fly * 4));
        } else {
          bird.position.copy(home);
          bird.rotation.y = Math.sin(i.t * 0.7) * 0.5; // looks around
          for (const w of wings) w.w.rotation.z = -w.s * 1.3; // folded along its sides
        }
      },
    };
  },
};

export const ITEMS_3: ItemDef[] = [PIANO, MELONS, JUKEBOX, UNICORN, GUMBALL, TUB, STATUE];
