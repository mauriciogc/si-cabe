// Items, batch 4 (2026-12-24, from docs/mudanzas.md "Futuros", user: "solo cuidando los fps… polígonos"): árbol de
// Navidad, máquina de arcade, cactus gigante; then motocicleta, máquina de peluches, piñata; then rollo de alfombra, máquina de palomitas, cama matrimonial. Same contract as items.ts / items-2.ts (model + secondary motion + lines
// + doll + sound); ~1–2k tris each, static pieces merged into one vertex-coloured mesh. Origin = the doll's hip; the
// bed floor is at y = -standH + 0.08; +z faces the chase camera (the van's tail), x runs across the bed (1.9 m wide).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { XMAS_DOLL, ARCADE_DOLL, CACTUS_DOLL, MOTO_DOLL, CLAW_DOLL, PINATA_DOLL, RUG_DOLL, POPCORN_DOLL, BED_DOLL } from '../sim/doll.ts';
import { Spring1 } from './passenger.ts';
import { mat, pickC, type ItemDef, type ItemRig } from './item-kit.ts';

const C = THREE.MathUtils.clamp;
const put = <T extends THREE.Object3D>(p: THREE.Object3D, o: T, x: number, y: number, z: number): T => (o.position.set(x, y, z), p.add(o), o);
/** Paint a geometry with one colour as vertex colours (so pieces of several colours can be merged into one mesh). */
const tint = (g: THREE.BufferGeometry, c: number) => {
  const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) a.set([col.r, col.g, col.b], k * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
/** A box with rounded edges (no hard toy-block corners). */
const rbox = (w: number, h: number, d: number, r: number, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, r);
const vmat = (r = 0.7) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: r });
type Part = [THREE.BufferGeometry, number, number, number, number];
/** A merged mesh from pieces [geometry, colour, x, y, z] (uvs dropped: vertex colours only). */
const merged = (parts: Part[], r = 0.7) =>
  new THREE.Mesh(
    mergeGeometries(parts.map(([g, c, x, y, z]) => {
      const n = g.index ? g.toNonIndexed() : g;
      n.deleteAttribute('uv');
      return tint(n, c).translate(x, y, z);
    })),
    vmat(r),
  );
/** A hit since last frame (the impact jumped up), its size. */
const hitOf = () => {
  let last = 0;
  return (impact: number) => {
    const h = impact - last;
    last = impact;
    return h > 0.08 ? h : 0;
  };
};
/** A tube between two points (a cylinder turned onto the segment), already in place. */
const tube = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, seg = 8) => {
  const a = new THREE.Vector3(ax, ay, az), d = new THREE.Vector3(bx, by, bz).sub(a), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate(ax + (bx - ax) / 2, ay + (by - ay) / 2, az + (bz - az) / 2);
};
/** cargo.ts sets `arms` to 2.6 while the van flies. */
const flying = (arms: number) => arms > 2.55;

// ---------------------------------------------------------------------------
// Christmas tree in a red bucket: four tiers that sway one after the other like a stack of jelly, the star on top
// wobbling, two sets of lights blinking in turn (faster after a knock), and on hard knocks a bauble drops off and
// rolls about the bed floor (three can). Sound: sleigh bells; a glassy "tin-tin" when a bauble bounces.

const BAUBLES = [0xf56b60, 0xf9c23c, 0x2bb3b1, 0xfff8e8, 0xff86b8, 0x8a5cd8];
const TREE_TIERS = [
  { r: 0.62, h: 0.62, y: 0.0 },
  { r: 0.5, h: 0.56, y: 0.38 },
  { r: 0.38, h: 0.5, y: 0.72 },
  { r: 0.26, h: 0.44, y: 1.02 },
];

export const XMAS: ItemDef = {
  id: 'xmas',
  label: 'árbol de Navidad',
  n: 'árbol',
  el: 'el árbol',
  doll: XMAS_DOLL,
  r: 0.62,
  weight: 0.25,
  props: { weight: 2, volume: 8, fragile: 7, cog: 9 },
  rope: { x: 0.25, y: -0.02 },
  sfx: (a, kind, s) => a.jingle(kind === 'board' ? 0.4 : s, kind === 'hit' && s > 0.3),
  lines: {
    board: ['¡Sí cabe, nomás agáchele la punta!', '¡Que no se me caigan las esferas!', '¡Es para la cena de hoy, ándele!'],
    air: ['¡Ya voló como Santa!', '¡La estrella, la estrella!', '¡Jo, jo, jooo!'],
    crash: ['¡Se me cayó una esfera!', '¡Ay, mis foquitos!', '¡Así no llega a la Nochebuena!', '¡Me lo despeina!'],
    brake: ['¡Se fue de punta!', '¡Suenan las esferas!'],
    land: ['¿Siguen prendiendo los foquitos?', '¡Se movió la estrella!'],
    late: ['¡Ya están sirviendo el bacalao!', '¡Va a llegar para el Día de Reyes!'],
    wait: ['¡Aquí, con el pino!', '¡Joven, el del arbolito!'],
    good: ['¡Ni una esfera rota!', '¡Así, que no se apaguen!', '¡Usted sí se ganó su regalo!', '¡Feliz Navidad, chofer!'],
    chatter: [
      'Lo compré en el mercado, el señor me juró que era de Canadá.', 'Las esferas eran de mi abuela, las de vidrio.', 'Siempre se funde un foquito y nunca sé cuál.',
      'El nacimiento ya está puesto, nomás faltaba el árbol.', 'En mi casa el Niño Dios se pone hasta las doce.', 'Huele a pino, ¿verdad? Es de aerosol.',
      'El año pasado el gato se subió hasta la estrella.', 'Mi suegra dice que está chueco. Está perfecto.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -XMAS_DOLL.standH + 0.08;
    // the bucket with its gold band, the soil and the trunk: one mesh
    const pot = pickC([0xe8453c, 0xc9473e, 0x2bb3b1]);
    const bucket = [[0.2, 0], [0.23, 0.01], [0.265, 0.3], [0.29, 0.305], [0.295, 0.34], [0.27, 0.345], [0.262, 0.32]].map(([x, y]) => new THREE.Vector2(x, y));
    root.add(merged([
      [new THREE.LatheGeometry(bucket, 14), pot, 0, y0, 0],
      [new THREE.CylinderGeometry(0.262, 0.255, 0.05, 14, 1, true), 0xf9c23c, 0, y0 + 0.24, 0],
      [new THREE.CircleGeometry(0.26, 14).rotateX(-Math.PI / 2), 0x5a3d29, 0, y0 + 0.32, 0],
      [new THREE.CylinderGeometry(0.06, 0.07, 0.2, 8), 0x6b4a32, 0, y0 + 0.42, 0],
    ], 0.6));
    // the tiers, each its own pivot at its base, with its baubles merged in; two sets of lights per tier
    const lightMat = [0, 1].map((k) => new THREE.MeshStandardMaterial({ color: k ? 0xfff0a0 : 0xff9a8a, emissive: k ? 0xf9c23c : 0xf56b60, emissiveIntensity: 1, roughness: 0.4 }));
    const ico = new THREE.SphereGeometry(0.045, 6, 4), bulb = new THREE.OctahedronGeometry(0.022, 0);
    const base = y0 + 0.5;
    const tiers: { g: THREE.Group; sx: Spring1; sz: Spring1 }[] = [];
    let parent: THREE.Object3D = root;
    TREE_TIERS.forEach((t, k) => {
      // each tier hangs from the one under it, so the sway adds up toward the top
      const g = put(parent, new THREE.Group(), 0, k ? t.y - TREE_TIERS[k - 1].y : base, 0);
      parent = g;
      const green = k % 2 ? 0x2f8a4e : 0x3a9a5a;
      const parts: Part[] = [[new THREE.ConeGeometry(t.r, t.h, 13, 1, true), green, 0, t.h / 2, 0]];
      const lights: Part[][] = [[], []];
      const nB = 5 - Math.floor(k / 2);
      for (let b = 0; b < nB; b++) {
        const a = (b / nB) * Math.PI * 2 + k * 0.9, f = 0.22 + (b % 2) * 0.12, rr = t.r * (1 - f) + 0.02;
        parts.push([ico.clone(), BAUBLES[(b + k * 2) % BAUBLES.length], Math.cos(a) * rr, t.h * f, Math.sin(a) * rr]);
      }
      for (let b = 0; b < 6; b++) {
        const a = (b / 6) * Math.PI * 2 + k * 0.4 + 0.35, f = 0.12 + (b % 3) * 0.16, rr = t.r * (1 - f) + 0.012;
        lights[b % 2].push([bulb.clone(), 0xffffff, Math.cos(a) * rr, t.h * f, Math.sin(a) * rr]);
      }
      g.add(merged(parts, 0.75));
      for (const s of [0, 1]) {
        const m = merged(lights[s]);
        m.material = lightMat[s];
        g.add(m);
      }
      tiers.push({ g, sx: new Spring1(), sz: new Spring1() });
    });
    // the star (a flat five-point star, both faces), on its own spring at the top
    const sh = new THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const a = Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 0.055 : 0.13;
      k ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const starG = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 }).translate(0, 0, -0.01);
    const star = put(tiers[3].g, new THREE.Group(), 0, TREE_TIERS[3].h + 0.09, 0);
    star.add(new THREE.Mesh(starG, new THREE.MeshStandardMaterial({ color: 0xf9c23c, emissive: 0xd99a1e, emissiveIntensity: 0.5, roughness: 0.4 })));
    // the ones that drop: they start hanging off the bottom tier's rim, then fall and roll on the bed floor
    const ballR = 0.05;
    const drops = [0, 1, 2].map((k) => {
      const a = 0.6 + k * 2.1, rr = TREE_TIERS[0].r - 0.04;
      const hang = new THREE.Vector3(Math.cos(a) * rr, 0.04, Math.sin(a) * rr);
      const m = put(tiers[0].g, new THREE.Mesh(new THREE.SphereGeometry(ballR, 10, 8), mat(BAUBLES[(k * 2 + 1) % BAUBLES.length], 0.3)), hang.x, hang.y, hang.z);
      return { m, t: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
    });
    let nDropped = 0, blink = 0, fast = 0, phase = 0;
    const hit = hitOf();
    const stx = new Spring1(), stz = new Spring1(), sts = new Spring1();
    const floor = y0 + ballR;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const h = hit(i.impact);
        if (h) {
          fast = 1.2;
          sts.v += h * 30;
          for (const t of tiers) t.sx.v += (Math.random() - 0.5) * h * 3;
          if (h > 0.3 && nDropped < drops.length) {
            // off the tree into the root's space, with a little push outward
            const d = drops[nDropped++], t0 = tiers[0].g, p = d.m.position.clone().applyEuler(t0.rotation).add(t0.position);
            root.add(d.m);
            (d.x = p.x), (d.y = p.y), (d.z = p.z), (d.t = 0);
            (d.vx = p.x * 1.5), (d.vy = 0.6), (d.vz = p.z * 1.5);
          }
        }
        // the cascade: each tier leans against the van's sway (as the doll leans), softer and later toward the top
        tiers.forEach((t, k) => {
          const g = 0.012 + k * 0.004;
          t.sx.step(C(-i.sway.x * g, -0.12, 0.12), 90 - k * 14, 5 - k * 0.6, dt);
          t.sz.step(C(i.sway.z * g, -0.12, 0.12), 90 - k * 14, 5 - k * 0.6, dt);
          t.g.rotation.set(t.sz.x, 0, t.sx.x);
        });
        stx.step(C(-i.sway.x * 0.03, -0.3, 0.3), 70, 3, dt);
        stz.step(C(i.sway.z * 0.03, -0.3, 0.3), 70, 3, dt);
        sts.step(0, 30, 2.5, dt);
        star.rotation.set(stz.x, sts.x * 0.2, stx.x);
        // the lights take turns (twice as fast for a moment after a knock, and while flying)
        fast = Math.max(0, fast - dt);
        blink += dt * (fast > 0 || flying(i.arms) ? 7 : 2.2);
        const on = Math.floor(blink) % 2;
        if (on !== phase) {
          phase = on;
          lightMat[0].emissiveIntensity = on ? 0.15 : 1.1;
          lightMat[1].emissiveIntensity = on ? 1.1 : 0.15;
        }
        // dropped baubles: fall, bounce, then roll toward the low side of the bed (kept inside it)
        for (const d of drops) {
          if (d.t < 0) continue;
          d.t += dt;
          d.vy -= 9 * dt;
          d.vx += (-i.sway.x * 0.05 - i.up.x * 6) * dt;
          d.vz += (-i.sway.z * 0.05 - i.up.z * 6) * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.z += d.vz * dt;
          if (d.y < floor) (d.y = floor), (d.vy = Math.abs(d.vy) > 0.4 ? -d.vy * 0.4 : 0), (d.vx *= 0.97), (d.vz *= 0.97);
          if (Math.abs(d.x) > 0.8) (d.x = Math.sign(d.x) * 0.8), (d.vx *= -0.5);
          if (Math.abs(d.z) > 0.7) (d.z = Math.sign(d.z) * 0.7), (d.vz *= -0.5);
          d.m.position.set(d.x, d.y, d.z);
          d.m.rotation.set(d.z / ballR, 0, -d.x / ballR);
        }
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Arcade cabinet: the screen plays its attract loop (a little red van and the road), "GAME OVER" on knocks and
// "1UP!" while flying; the joystick wiggles with the curves, the buttons jump on bumps, the marquee glows. All the
// screen's pictures are one small canvas painted once (the frames are uv offsets: no uploads while driving).
// Sound: chiptune blips: insert-coin on boarding, a falling "game over" on knocks, a power-up in the air.

/** 3×5 pixel letters for the screen (only the ones it writes). */
const PIX: Record<string, string> = {
  G: '111100101101111', A: '010101111101101', M: '101111111101101', E: '111100110100111', O: '111101101101111', V: '101101101101010',
  R: '110101110101101', U: '101101101101111', P: '111101111100100', '1': '010110010010111', '!': '010010010000010', ' ': '000000000000000',
};
const SW = 64, SH = 48; // one frame; the canvas = 2 × 2 frames over a 128 × 32 marquee strip

function arcadeScreen() {
  const c = document.createElement('canvas');
  c.width = SW * 2;
  c.height = SH * 2 + 32;
  const g = c.getContext('2d')!;
  const rect = (col: string, x: number, y: number, w: number, h: number) => ((g.fillStyle = col), g.fillRect(x, y, w, h));
  const text = (s: string, x: number, y: number, px: number, col: string) => {
    [...s].forEach((ch, k) => {
      const b = PIX[ch] ?? PIX[' '];
      for (let n = 0; n < 15; n++) if (b[n] === '1') rect(col, x + (k * 4 + (n % 3)) * px, y + Math.floor(n / 3) * px, px, px);
    });
  };
  // a little red van in side view, 14 × 8 px
  const van = (x: number, y: number) => {
    rect('#f56b60', x, y + 3, 14, 3);
    rect('#f56b60', x + 8, y, 5, 3);
    rect('#fff0d9', x + 9, y + 1, 3, 2);
    rect('#3a2f2a', x + 2, y + 6, 3, 2);
    rect('#3a2f2a', x + 9, y + 6, 3, 2);
  };
  const scene = (ox: number, oy: number, step: number) => {
    rect('#1d2a30', ox, oy, SW, SH);
    rect('#0e4f56', ox, oy + 30, SW, 18);
    for (let k = 0; k < 5; k++) rect('#fff8e8', ox + ((k * 16 + step * 8) % SW), oy + 38, 7, 2);
    for (let k = 0; k < 6; k++) rect('#f9c23c', ox + ((k * 23 + step * 5) % SW), oy + 4 + ((k * 7) % 18), 1, 1);
    van(ox + 22, oy + 22 + step);
    text('1UP', ox + 2, oy + 2, 1, '#ff86b8');
  };
  scene(0, 0, 0);
  scene(SW, 0, 1);
  rect('#1d2a30', 0, SH, SW, SH);
  text('GAME', 8, SH + 8, 3, '#f56b60');
  text('OVER', 8, SH + 26, 3, '#f56b60');
  rect('#1d2a30', SW, SH, SW, SH);
  text('1UP!', SW + 8, SH + 16, 3, '#f9c23c');
  // the marquee: sun yellow with the van and two sparkles
  rect('#f9c23c', 0, SH * 2, SW * 2, 32);
  rect('#f56b60', 0, SH * 2 + 26, SW * 2, 6);
  for (let s = 0; s < 2; s++) {
    const x = 18 + s * 84;
    rect('#fff8e8', x, SH * 2 + 6, 2, 10);
    rect('#fff8e8', x - 4, SH * 2 + 10, 10, 2);
  }
  g.save();
  g.translate(SW - 28, SH * 2 + 4);
  g.scale(4, 2.4);
  van(0, 0);
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  const H = c.height;
  tex.repeat.set(0.5, SH / H);
  // the marquee shares the picture (a clone shares its source: one upload)
  const marquee = tex.clone();
  marquee.repeat.set(1, 32 / H);
  marquee.offset.set(0, 0);
  marquee.needsUpdate = true;
  return {
    tex,
    marquee,
    /** 0, 1 attract · 2 game over · 3 1UP */
    show(f: number) {
      tex.offset.set((f % 2) * 0.5, 1 - (Math.floor(f / 2) + 1) * (SH / H));
    },
  };
}

export const ARCADE: ItemDef = {
  id: 'arcade',
  label: 'máquina de arcade',
  n: 'maquinita',
  el: 'la maquinita',
  doll: ARCADE_DOLL,
  r: 0.45,
  weight: 0.8,
  props: { weight: 8, volume: 7, fragile: 7, cog: 7 },
  rope: { x: 0.32, y: 0.15 },
  sfx: (a, kind, s) => a.arcade(kind, s),
  lines: {
    board: ['¡Sí cabe, es de las flaquitas!', '¡Trae el récord de toda la colonia!', '¡Cuidado, que todavía tiene fichas adentro!'],
    air: ['¡Vida extra!', '¡Bonus, bonus!', '¡Esto es nivel cinco!'],
    crash: ['¡Game over!', '¡Me borró el récord!', '¡Se le van a salir las fichas!', '¡Así no se juega, joven!'],
    brake: ['¡Se movió la palanca solita!', '¡Pausa, pausa!'],
    land: ['¿Sigue prendida la pantalla?', '¡Tilt!'],
    late: ['¡Ya cerraron las maquinitas de la esquina!', '¡Se me acabaron las vidas esperando!'],
    wait: ['¡Aquí, con la maquinita!', '¡Joven, el de la de fichas!'],
    good: ['¡Nivel completado!', '¡Usted maneja como en las maquinitas!', '¡Ponga sus iniciales, se lo ganó!', '¡Ni una vida perdida!'],
    chatter: [
      'De chavo me gastaba el dinero de las tortillas aquí.', 'El truco es arriba, arriba, abajo, abajo… ya no me acuerdo.', 'La de las peleas era la que más fila hacía.',
      'Funciona con fichas de a peso, las tengo en una lata.', 'Mi récord sigue ahí, desde el noventa y cuatro.', 'La pantalla tiene una raya, pero así se juega mejor.',
      'Mi esposa dice que o la maquinita o ella. Aquí vamos.', 'Si le pegas de ladito te da un crédito.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -ARCADE_DOLL.standH + 0.08;
    const W = 0.62, T = 0.04; // the cabinet's width, the side panels' thickness
    const body = pickC([0x2bb3b1, 0xf56b60, 0x8a5cd8]);
    const dark = 0x1d2a30, sun = 0xf9c23c;
    // the side panels' profile (z forward toward the camera, y up from the floor): foot, control-panel jut, screen
    // recess, marquee hood
    const side = new THREE.Shape();
    [[-0.34, 0], [0.3, 0], [0.3, 0.82], [0.42, 0.9], [0.42, 0.98], [0.22, 1.12], [0.22, 1.52], [0.3, 1.56], [0.3, 1.74], [-0.34, 1.74]]
      .forEach(([z, y], k) => (k ? side.lineTo(z, y) : side.moveTo(z, y)));
    const sideG = () => new THREE.ExtrudeGeometry(side, { depth: T - 0.016, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 1 }).translate(0, 0, 0.008).rotateY(-Math.PI / 2);
    const stripe = new THREE.BoxGeometry(T + 0.006, 0.05, 0.5);
    const parts: Part[] = [
      [sideG(), body, W / 2, y0, 0],
      [sideG(), body, -W / 2 + T, y0, 0],
      [stripe.clone().rotateX(-0.5), sun, W / 2 - T / 2, y0 + 0.5, -0.04],
      [stripe.clone().rotateX(-0.5), sun, -W / 2 + T / 2, y0 + 0.5, -0.04],
      [stripe.clone().rotateX(-0.5), 0xff86b8, W / 2 - T / 2, y0 + 0.4, 0.0],
      [stripe.clone().rotateX(-0.5), 0xff86b8, -W / 2 + T / 2, y0 + 0.4, 0.0],
      // the box between them: back, lower front (with the coin door), the control panel, the screen bezel, the top
      [new THREE.BoxGeometry(W - 2 * T, 1.72, 0.04), dark, 0, y0 + 0.87, -0.32],
      [rbox(W - 2 * T, 0.82, 0.04, 0.015), dark, 0, y0 + 0.41, 0.28],
      [new THREE.BoxGeometry(0.22, 0.26, 0.024), 0x3a4a52, 0, y0 + 0.5, 0.303],
      [rbox(W - 2 * T + 0.02, 0.035, 0.25, 0.016).rotateX(0.61), 0x3a2f2a, 0, y0 + 1.05, 0.32],
      [new THREE.BoxGeometry(W - 2 * T, 0.4, 0.03).rotateX(-0.1), dark, 0, y0 + 1.32, 0.2],
      [new THREE.BoxGeometry(W - 2 * T, 0.03, 0.1), dark, 0, y0 + 1.55, 0.26],
      [rbox(W, 0.035, 0.68, 0.015), body, 0, y0 + 1.735, -0.02],
    ];
    root.add(merged(parts, 0.55));
    // coin slots: two lit tabs on the door
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xfff0a0, emissive: 0xf9c23c, emissiveIntensity: 0.9 });
    for (const x of [-0.05, 0.05]) put(root, new THREE.Mesh(rbox(0.03, 0.06, 0.012, 0.005, 1), coinMat), x, y0 + 0.55, 0.318);
    // the screen and the marquee (unlit pictures, no toon)
    const pic = arcadeScreen();
    const screen = put(root, new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.33), new THREE.MeshBasicMaterial({ map: pic.tex })), 0, y0 + 1.32, 0.218);
    screen.rotation.x = -0.1;
    screen.userData.noLooks = true;
    const marq = put(root, new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * T, 0.15), new THREE.MeshBasicMaterial({ map: pic.marquee })), 0, y0 + 1.645, 0.301);
    marq.userData.noLooks = true;
    // the joystick on its pivot, the three buttons (one mesh, they jump together)
    const panelY = y0 + 1.07, panelZ = 0.32;
    const stick = put(root, new THREE.Group(), -0.12, panelY, panelZ);
    stick.rotation.x = 0.61;
    stick.add(merged([
      [new THREE.CylinderGeometry(0.012, 0.012, 0.11, 8), 0x3a2f2a, 0, 0.055, 0],
      [new THREE.CylinderGeometry(0.035, 0.04, 0.012, 10, 1, true), 0x3a2f2a, 0, 0.004, 0],
      [new THREE.SphereGeometry(0.034, 10, 7), 0xf56b60, 0, 0.12, 0],
    ], 0.4));
    const buttons = put(root, new THREE.Group(), 0.08, panelY, panelZ);
    buttons.rotation.x = 0.61;
    buttons.add(merged([0, 1, 2].map((k): Part => [new THREE.SphereGeometry(0.026, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), [sun, 0x2bb3b1, 0xff86b8][k], (k - 1) * 0.065, 0.004, (k % 2) * -0.02]), 0.4));
    const hit = hitOf();
    const jx = new Spring1(), jz = new Spring1(), bp = new Spring1();
    let over = 0, t = 0, frame = -1;
    pic.show(0);
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        t += dt;
        const h = hit(i.impact);
        if (h) {
          bp.v += h * 4;
          if (h > 0.25) over = 1.6;
        }
        over = Math.max(0, over - dt);
        const f = over > 0 ? 2 : flying(i.arms) ? 3 : Math.floor(t * 3) % 2;
        if (f !== frame) pic.show((frame = f));
        coinMat.emissiveIntensity = over > 0 ? (Math.floor(t * 8) % 2 ? 1.2 : 0.1) : 0.9;
        // the stick lags the curves and the brakes, the buttons pop on bumps and settle
        jx.step(C(-i.sway.x * 0.05, -0.5, 0.5), 90, 4, dt);
        jz.step(C(i.sway.z * 0.05, -0.5, 0.5), 90, 4, dt);
        stick.rotation.set(0.61 + jz.x, 0, jx.x);
        bp.step(0, 200, 9, dt);
        buttons.position.y = panelY + Math.max(0, bp.x) * 0.03;
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Giant cactus in a painted clay pot, wearing a little sombrero: the two arms wave about with the curves (they lag the
// trunk), the sombrero hops off its head on landings and drops back on, a pink flower bobs on an arm's tip.
// Sound: the pot's clay "tok", the sombrero's flap.

export const CACTUS: ItemDef = {
  id: 'cactus',
  label: 'cactus gigante',
  n: 'cactus',
  el: 'el cactus',
  doll: CACTUS_DOLL,
  r: 0.42,
  weight: 0.55,
  props: { weight: 6, volume: 6, fragile: 3, cog: 8 },
  rope: { x: 0.18, y: 0.12 },
  sfx: (a, kind, s) => a.clay(kind === 'board' ? 0.3 : s, kind === 'land' || kind === 'air'),
  lines: {
    board: ['¡Sí cabe, nomás no se le arrime!', '¡Agárrelo de la maceta, no del cuerpo!', '¡Es bien tranquilo, no pica… casi!'],
    air: ['¡Sujétele el sombrero!', '¡Vuela, Cleto, vuela!', '¡Ya hasta saluda!'],
    crash: ['¡Se me espinó todo!', '¡No me lo despeine!', '¡Ay, la maceta es de Talavera!', '¡Así no, que se enoja!'],
    brake: ['¡Ya le dio un abrazo a la cabina!', '¡Se fue de bruces!'],
    land: ['¿Sigue con su sombrero?', '¡Se le voló el sombrero!'],
    late: ['¡Se me va a secar en el camino!', '¡Ya hasta le salió otro brazo de tanto esperar!'],
    wait: ['¡Aquí, con el cactus!', '¡Joven, el del sombrerito!'],
    good: ['¡Ni una espina fuera de lugar!', '¡Así, suavecito!', '¡Hasta le está saludando!', '¡Usted maneja más fresco que un nopal!'],
    chatter: [
      'Se llama Cleto. Tiene cuarenta años.', 'Lo riego una vez al mes y me lo agradece.', 'El sombrero se lo puso mi nieto y ya no se lo quita.',
      'En el desierto crecen así de grandes, nomás que tardan.', 'Le pongo música de mariachi, dicen que les gusta.', 'Una vez floreó y salió en el periódico.',
      'No lo abrace. Ya sabe por qué.', 'Va a la casa de mi comadre, ella sí lo cuida.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -CACTUS_DOLL.standH + 0.08;
    const green = pickC([0x3a9a5a, 0x4fae6a, 0x2f8a4e]), spine = 0xfff0d9;
    // the clay pot with a painted band (Talavera blue and cream), the soil: one mesh
    const potPts = [[0.2, 0], [0.26, 0.04], [0.3, 0.32], [0.33, 0.34], [0.33, 0.39], [0.29, 0.39]].map(([x, y]) => new THREE.Vector2(x, y));
    root.add(merged([
      [new THREE.LatheGeometry(potPts, 16), 0xd2794a, 0, y0, 0],
      [new THREE.CylinderGeometry(0.296, 0.282, 0.07, 16, 1, true), 0x3e6fd8, 0, y0 + 0.22, 0],
      [new THREE.CylinderGeometry(0.302, 0.298, 0.02, 16, 1, true), 0xfff8e8, 0, y0 + 0.27, 0],
      [new THREE.CircleGeometry(0.29, 16).rotateX(-Math.PI / 2), 0x5a3d29, 0, y0 + 0.37, 0],
    ], 0.8));
    // the trunk (a faceted capsule: eight ribs) with little cream spines merged in; it pivots at the soil
    const trunk = put(root, new THREE.Group(), 0, y0 + 0.37, 0);
    const TR = 0.16, TL = 1.0;
    const spines = (r: number, y0s: number, y1s: number, n: number): Part[] => {
      const out: Part[] = [], sp = new THREE.ConeGeometry(0.012, 0.05, 3, 1, true).rotateZ(-Math.PI / 2);
      // on the ribs (the capsule's eight edges), in staggered rows
      const rows = Math.ceil(n / 8);
      for (let k = 0; k < n; k++) {
        const a = ((k * 3) % 8) * (Math.PI / 4), y = y0s + ((Math.floor(k / 8) + 0.5 * (k % 2) + 0.25) / rows) * (y1s - y0s);
        out.push([sp.clone().rotateY(-a), spine, Math.cos(a) * (r + 0.01), y, Math.sin(a) * (r + 0.01)]);
      }
      return out;
    };
    trunk.add(merged([[new THREE.CapsuleGeometry(TR, TL, 4, 10), green, 0, TL / 2 + TR * 0.6, 0], ...spines(TR, 0.15, TL + 0.1, 22)], 0.75));
    // the arms: a short stub out, then up; each on its own pivot at the trunk
    const arm = (sideX: number, y: number, up: number) => {
      const g = put(trunk, new THREE.Group(), sideX * TR * 0.8, y, 0);
      const r = 0.095;
      g.add(merged([
        [new THREE.CapsuleGeometry(r, 0.14, 2, 8).rotateZ(Math.PI / 2), green, sideX * 0.1, 0, 0],
        [new THREE.CapsuleGeometry(r, up, 3, 8), green, sideX * 0.2, up / 2, 0],
        ...spines(r, 0.0, up, 7).map(([gg, c, x, yy, z]): Part => [gg, c, x + sideX * 0.2, yy, z]),
      ], 0.75));
      return g;
    };
    const armL = arm(1, 0.5, 0.36), armR = arm(-1, 0.72, 0.28);
    // the flower on the left arm's tip: five pink petals round a yellow middle
    const flower = put(armL, new THREE.Group(), 0.2, 0.36 + 0.1, 0);
    const petals: Part[] = [[new THREE.SphereGeometry(0.03, 6, 4), 0xf9c23c, 0, 0.02, 0]];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      petals.push([new THREE.SphereGeometry(0.035, 6, 3).scale(1, 0.45, 1), 0xff86b8, Math.cos(a) * 0.045, 0.01, Math.sin(a) * 0.045]);
    }
    flower.add(merged(petals, 0.6));
    // the sombrero: brim + crown (a lathe) with a coral band; it sits on the trunk's top and can hop off
    const hatPts = [[0.001, 0.13], [0.06, 0.13], [0.085, 0.05], [0.11, 0.02], [0.24, 0.01], [0.26, 0.03], [0.25, 0], [0.11, -0.005], [0.001, -0.005]].map(([x, y]) => new THREE.Vector2(x, y));
    const topY = TL + TR * 1.6 - 0.02;
    const hat = put(trunk, new THREE.Group(), 0, topY, 0);
    hat.add(merged([
      [new THREE.LatheGeometry(hatPts, 14), 0xe9c27a, 0, 0, 0],
      [new THREE.CylinderGeometry(0.088, 0.1, 0.025, 14, 1, true), 0xf56b60, 0, 0.04, 0],
    ], 0.85));
    hat.rotation.z = 0.12;
    const hit = hitOf();
    const tx = new Spring1(), tz = new Spring1(), al = new Spring1(), ar = new Spring1(), fl = new Spring1();
    let hatY = 0, hatV = 0, hatSpin = 0, wasFlying = false, t = 0;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        t += dt;
        const h = hit(i.impact);
        if (h) {
          al.v += h * 6;
          ar.v -= h * 6;
          fl.v += h * 8;
          if (h > 0.2 && hatY <= 0) (hatV = 0.8 + h * 1.5), (hatSpin = (Math.random() - 0.5) * 6);
        }
        // the trunk bends a touch, the arms lag it (and wave a little on their own: Cleto says hi)
        tx.step(C(-i.sway.x * 0.006, -0.06, 0.06), 120, 7, dt);
        tz.step(C(i.sway.z * 0.006, -0.06, 0.06), 120, 7, dt);
        trunk.rotation.set(tz.x, 0, tx.x);
        al.step(C(-i.sway.x * 0.04, -0.5, 0.5) + Math.sin(t * 2.1) * 0.05, 50, 2.6, dt);
        ar.step(C(-i.sway.x * 0.04, -0.5, 0.5) - Math.sin(t * 1.7 + 1) * 0.05, 55, 2.6, dt);
        armL.rotation.set(-C(i.sway.z * 0.02, -0.3, 0.3), 0, al.x);
        armR.rotation.set(-C(i.sway.z * 0.02, -0.3, 0.3), 0, ar.x);
        fl.step(0, 80, 3, dt);
        flower.rotation.set(fl.x * 0.4, 0, -fl.x * 0.3);
        // the sombrero: off on landings (and floats a bit while flying), then drops back onto the head
        const fly = flying(i.arms);
        if (fly && !wasFlying && hatY <= 0) (hatV = 0.6), (hatSpin = 2);
        wasFlying = fly;
        if (hatY > 0 || hatV > 0) {
          hatV -= (fly ? 4 : 9) * dt;
          hatY = Math.max(0, hatY + hatV * dt);
          if (hatY === 0) (hatV = 0), (hatSpin = 0);
        }
        hat.position.set(-tx.x * 0.3, topY + hatY, tz.x * 0.3);
        hat.rotation.y += hatSpin * dt;
        hat.rotation.z = 0.12 + hatY * 0.6;
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Motorcycle, tied lengthwise (front wheel toward the cab): the handlebar and the front wheel steer with the curves
// (they lag the van), the mirrors wobble, the tail light comes on when the van brakes, the rear wheel spins a while
// after a landing. Sound: "mec-mec" horn on boarding and landings, a backfire pop on knocks.

export const MOTO: ItemDef = {
  id: 'moto',
  label: 'motocicleta',
  n: 'moto',
  el: 'la moto',
  doll: MOTO_DOLL,
  r: 0.75,
  weight: 0.7,
  props: { weight: 7, volume: 7, fragile: 4, cog: 5 },
  rope: { x: 0.14, y: 0.36 },
  sfx: (a, kind, s) => a.moto(kind, s),
  lines: {
    board: ['¡Sí cabe, nomás no le meta primera!', '¡Cuidado con el escape, todavía está caliente!', '¡Ella sola no sube, ya lo intenté!'],
    air: ['¡Ahora sí vamos de acróbatas!', '¡Así salto yo en la feria!', '¡Que aterrice en la llanta de atrás!'],
    crash: ['¡Mi moto!', '¡Me la va a dejar chueca!', '¡Así no, que es clásica!', '¡Ya se le cayó un espejo… no, ahí sigue!'],
    brake: ['¡Se fue para adelante!', '¡Frénela de la defensa!'],
    land: ['¿Sigue derecha?', '¡Rebotó bonito!'],
    late: ['¡Ya hubiera llegado yo en la moto!', '¡Se me va a ir la rodada!'],
    wait: ['¡Aquí, con la moto!', '¡Joven, el de la moto!'],
    good: ['¡Ni un rayón!', '¡Usted maneja como motociclista!', '¡Así, suavecito, como en carretera!', '¡A la próxima la subo yo y usted me sigue!'],
    chatter: [
      'Se descompuso en la subida del Mirador, por eso voy así.', 'Es del setenta y ocho, motor original.', 'Mi señora dice que la quiero más a ella. Pues…',
      'Los domingos me voy al malecón con los de la rodada.', 'El tanque lo pinté yo, a mano.', 'Le falta el claxon, pero hago el ruido con la boca.',
      'Ya la tengo vendida, pero me la están pagando en abonos.', 'Cuando prende, se escucha hasta el Faro.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -MOTO_DOLL.standH + 0.08;
    const paint = pickC([0x8a5cd8, 0x2bb3b1, 0xf9c23c, 0xe8453c]), chrome = 0xdfe6ee, dark = 0x2b2a2e, ink = 0x3a2f2a;
    const WR = 0.31, rz = 0.55, wy = y0 + WR;
    const wheel = (): Part[] => [
      [new THREE.TorusGeometry(WR - 0.07, 0.07, 6, 16).rotateY(Math.PI / 2), dark, 0, 0, 0],
      [new THREE.CylinderGeometry(0.17, 0.17, 0.04, 14).rotateZ(Math.PI / 2), chrome, 0, 0, 0],
      [new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8).rotateZ(Math.PI / 2), ink, 0, 0, 0],
    ];
    // the frame, engine, tank, seat, exhaust and the rear fender: one mesh
    root.add(merged([
      [tube(0, y0 + 0.86, -0.46, 0, y0 + 0.42, -0.2, 0.03), paint, 0, 0, 0],
      [tube(0, y0 + 0.82, -0.44, 0, y0 + 0.74, 0.42, 0.03), paint, 0, 0, 0],
      [tube(0.08, y0 + 0.42, 0.02, 0.08, wy, rz, 0.025), chrome, 0, 0, 0],
      [tube(-0.08, y0 + 0.42, 0.02, -0.08, wy, rz, 0.025), chrome, 0, 0, 0],
      [tube(0.08, y0 + 0.72, 0.38, 0.08, wy, rz, 0.02), chrome, 0, 0, 0],
      [tube(-0.08, y0 + 0.72, 0.38, -0.08, wy, rz, 0.02), chrome, 0, 0, 0],
      [rbox(0.2, 0.22, 0.28, 0.04), 0x7d8790, 0, y0 + 0.44, -0.06],
      ...[0, 1, 2].map((k): Part => [new THREE.BoxGeometry(0.24, 0.014, 0.2), 0xa9b2ba, 0, y0 + 0.5 + k * 0.035, -0.12]),
      [new THREE.CylinderGeometry(0.06, 0.06, 0.24, 10).rotateZ(Math.PI / 2), chrome, 0, y0 + 0.4, 0.02],
      [new THREE.SphereGeometry(0.17, 12, 8).scale(0.75, 0.6, 1.3), paint, 0, y0 + 0.8, -0.2],
      [new THREE.SphereGeometry(0.06, 6, 4).scale(0.5, 0.45, 1.7), 0xfff8e8, 0.105, y0 + 0.82, -0.2],
      [new THREE.SphereGeometry(0.06, 6, 4).scale(0.5, 0.45, 1.7), 0xfff8e8, -0.105, y0 + 0.82, -0.2],
      [new THREE.CylinderGeometry(0.035, 0.035, 0.015, 8), chrome, 0, y0 + 0.9, -0.24],
      [rbox(0.24, 0.08, 0.46, 0.035), dark, 0, y0 + 0.76, 0.18],
            [tube(0.14, y0 + 0.36, -0.12, 0.14, y0 + 0.44, 0.6, 0.035, 8), chrome, 0, 0, 0],
      [new THREE.TorusGeometry(WR + 0.03, 0.035, 4, 10, Math.PI * 0.6).rotateY(-Math.PI / 2).scale(2.2, 1, 1), paint, 0, wy, rz],
      [tube(-0.1, y0 + 0.4, 0.04, -0.2, y0 + 0.02, 0.12, 0.015, 5), ink, 0, 0, 0],
      [rbox(0.16, 0.1, 0.012, 0.005, 1), 0xfff8e8, 0, y0 + 0.58, 0.69],
    ], 0.5));
    // the tail light (it lights up with the van's brakes)
    const tail = new THREE.MeshStandardMaterial({ color: 0xe8453c, emissive: 0xf56b60, emissiveIntensity: 0.1, roughness: 0.4 });
    put(root, new THREE.Mesh(rbox(0.12, 0.06, 0.04, 0.018), tail), 0, y0 + 0.68, 0.66);
    // the rear wheel on its axle (it spins after landings)
    const rear = put(root, new THREE.Group(), 0, wy, rz);
    rear.add(merged(wheel(), 0.6));
    // the front: the fork leans back (rake) on the steering head, the steering turns about the fork's own axis
    const head = put(root, new THREE.Group(), 0, y0 + 0.88, -0.48);
    head.rotation.x = 0.35;
    const steer = put(head, new THREE.Group(), 0, 0, 0);
    const FORK = 0.6;
    steer.add(merged([
      [tube(0.08, 0.05, 0, 0.08, -FORK, 0, 0.022), chrome, 0, 0, 0],
      [tube(-0.08, 0.05, 0, -0.08, -FORK, 0, 0.022), chrome, 0, 0, 0],
      [tube(-0.3, 0.14, 0.06, 0.3, 0.14, 0.06, 0.016), chrome, 0, 0, 0],
      [tube(0, 0.05, 0, 0, 0.14, 0.06, 0.02), chrome, 0, 0, 0],
      [new THREE.CylinderGeometry(0.025, 0.025, 0.1, 6).rotateZ(Math.PI / 2), dark, 0.27, 0.14, 0.06],
      [new THREE.CylinderGeometry(0.025, 0.025, 0.1, 6).rotateZ(Math.PI / 2), dark, -0.27, 0.14, 0.06],
      [new THREE.SphereGeometry(0.085, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), chrome, 0, 0.02, -0.08],
      [new THREE.CircleGeometry(0.07, 10).rotateY(Math.PI), 0xfff0a0, 0, 0.02, -0.081],
      [new THREE.TorusGeometry(WR + 0.03, 0.03, 4, 8, Math.PI * 0.4).rotateY(Math.PI / 2).rotateX(-0.25), paint, 0, -FORK, 0],
      ...wheel().map(([g, c]): Part => [g, c, 0, -FORK, 0]),
    ], 0.5));
    // the mirrors on stalks, each its own wobble
    const mirrors = [1, -1].map((sx) => {
      const g = put(steer, new THREE.Group(), sx * 0.2, 0.15, 0.06);
      g.add(merged([
        [tube(0, 0, 0, sx * 0.05, 0.16, 0.02, 0.008, 4), chrome, 0, 0, 0],
        [new THREE.CylinderGeometry(0.045, 0.045, 0.015, 10, 1, true).rotateX(Math.PI / 2), dark, sx * 0.05, 0.19, 0.02],
        [new THREE.CircleGeometry(0.036, 10), 0xcfe8f0, sx * 0.05, 0.19, 0.029],
      ], 0.3));
      return { g, s: new Spring1() };
    });
    const hit = hitOf();
    const st = new Spring1();
    let spin = 0, brake = 0;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const h = hit(i.impact);
        if (h) {
          st.v += (Math.random() - 0.5) * h * 12;
          for (const m of mirrors) m.s.v += (Math.random() - 0.5) * h * 25;
          if (h > 0.25) spin = 6 + h * 14;
        }
        // the front wheel lags the curves like a loose handlebar, then centres itself
        st.step(C(i.sway.x * 0.04, -0.55, 0.55), 40, 3.2, dt);
        steer.rotation.y = st.x;
        for (const m of mirrors) {
          m.s.step(C(-i.sway.x * 0.02, -0.4, 0.4), 120, 4, dt);
          m.g.rotation.z = m.s.x;
        }
        spin *= Math.exp(-dt * 0.9);
        rear.rotation.x -= spin * dt;
        // the tail light: on while the van brakes (the load surges toward the cab)
        brake += ((i.sway.z < -1.2 ? 1 : 0) - brake) * Math.min(1, dt * 12);
        tail.emissiveIntensity = 0.1 + brake * 1.2;
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Claw machine (la máquina de peluches): the claw hangs from its carriage and swings like a pendulum with the curves;
// a knock makes it drop into the pile, grab a plush, lift it… and drop it at the top (it always slips); a big landing
// wins one: it rides to the chute and the plush turns up in the prize tray. The roof's bulbs blink in turn.
// Sound: a fairground ditty on boarding, the cable's whirr, a buzzer when it slips, the win jingle.

const PLUSH = [0xff86b8, 0xf9c23c, 0x2bb3b1, 0xfff0d9, 0x8bd450, 0xc39bff, 0xf56b60, 0x9fdcc8];

/** One plush head (a ball with two ears and a cream snout), as merge parts at (x, y, z). */
const plush = (c: number, x: number, y: number, z: number, r = 0.075, face = true): Part[] => [
  [new THREE.SphereGeometry(r, 7, 5), c, x, y, z],
  ...(face
    ? [
        [new THREE.SphereGeometry(r * 0.36, 4, 3), c, x + r * 0.64, y + r * 0.7, z] as Part,
        [new THREE.SphereGeometry(r * 0.36, 4, 3), c, x - r * 0.64, y + r * 0.7, z] as Part,
        [new THREE.SphereGeometry(r * 0.36, 4, 3).scale(1, 0.8, 0.7), 0xfff8e8, x, y - r * 0.15, z + r * 0.85] as Part,
      ]
    : []),
];

export const CLAW: ItemDef = {
  id: 'claw',
  label: 'máquina de peluches',
  n: 'máquina de peluches',
  el: 'la máquina de peluches',
  doll: CLAW_DOLL,
  r: 0.5,
  weight: 0.75,
  props: { weight: 7, volume: 7, fragile: 7, cog: 7 },
  rope: { x: 0.36, y: 0.15 },
  sfx: (a, kind, s) => a.claw(kind, s),
  lines: {
    board: ['¡Sí cabe, pero no le mueva a la palanca!', '¡Adentro van cuarenta peluches, eh!', '¡Es para la fiesta de mi sobrino!'],
    air: ['¡Ahora sí agarra uno!', '¡Se alborotaron los peluches!', '¡Que vuele el osito!'],
    crash: ['¡Ya casi lo agarraba!', '¡Se le volvió a resbalar!', '¡Me revuelve los premios!', '¡Así no, que es de monedas!'],
    brake: ['¡La garra se fue de frente!', '¡Se columpia, se columpia!'],
    land: ['¿Agarró algo?', '¡Ya salió un premio!'],
    late: ['¡Ya se acabó la fiesta!', '¡Los niños ya se fueron a dormir!'],
    wait: ['¡Aquí, con la de peluches!', '¡Joven, la de la garrita!'],
    good: ['¡Hasta un peluche se ganó usted!', '¡Ni un premio se movió!', '¡Así, con pulso de garrita!', '¡Escoja uno, se lo ganó!'],
    chatter: [
      'Esa garra no agarra nada, es puro truco.', 'Le metí como doscientos pesos y saqué un pollito.', 'Dicen que si la mueves rápido sí agarra.',
      'El osito amarillo nunca sale, está pegado.', 'La tenía en la tiendita, ahora va al salón de fiestas.', 'Mi hija ganó una vez, la enmarcamos.',
      'Las monedas se atoran, hay que darle su golpecito.', 'La musiquita se te queda en la cabeza toda la semana.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -CLAW_DOLL.standH + 0.08;
    const W = 0.7, BASE = 0.78, GLASS = 0.78, gy0 = y0 + BASE, top = gy0 + GLASS;
    const body = pickC([0xff86b8, 0x2bb3b1, 0xf9c23c]), dark = 0x1d2a30, chrome = 0xdfe6ee;
    // the cabinet: base, corner posts, roof, the sign board, the front panel with the prize door; the pile inside
    const parts: Part[] = [
      [rbox(W, BASE, W, 0.035), body, 0, y0 + BASE / 2, 0],
      [new THREE.BoxGeometry(W + 0.04, 0.05, W + 0.04), 0xfff8e8, 0, gy0, 0],
      [new THREE.BoxGeometry(0.18, 0.16, 0.024), dark, 0.18, y0 + 0.3, W / 2 + 0.004],
      [new THREE.BoxGeometry(0.1, 0.04, 0.02), 0x3a4a52, -0.18, y0 + 0.5, W / 2 + 0.005],
      [new THREE.BoxGeometry(W - 0.1, 0.05, 0.16).rotateX(0.3), 0x3a2f2a, 0, gy0 - 0.06, W / 2 + 0.05],
      [rbox(W + 0.04, 0.16, W + 0.04, 0.035), body, 0, top + 0.08, 0],
      [new THREE.BoxGeometry(W - 0.06, 0.2, 0.04), 0x0e4f56, 0, top + 0.26, W / 2 - 0.06],
      ...plush(0xf9c23c, 0, top + 0.25, W / 2 - 0.02, 0.07),
      [new THREE.BoxGeometry(0.16, 0.16, 0.16), body, 0.22, gy0 + 0.08, 0.22],
      ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]): Part => [new THREE.CylinderGeometry(0.02, 0.02, GLASS, 6, 1, true), chrome, sx * (W / 2 - 0.02), gy0 + GLASS / 2, sz * (W / 2 - 0.02)]),
      [new THREE.BoxGeometry(W - 0.08, 0.02, 0.03), chrome, 0, top - 0.04, 0],
    ];
    // the pile: two layers of plush heads (none in the chute's corner, front right)
    let n = 0;
    for (let layer = 0; layer < 2; layer++)
      for (let ix = 0; ix < 3; ix++)
        for (let iz = 0; iz < 3; iz++) {
          const x = -0.2 + ix * 0.19 + layer * 0.09, z = -0.19 + iz * 0.19 + layer * 0.08;
          if ((x > 0.08 && z > 0.08) || (layer && (ix + iz) % 2) || (layer && x > 0.2)) continue;
          parts.push(...plush(PLUSH[n++ % PLUSH.length], x, gy0 + 0.09 + layer * 0.12, z, 0.09, layer === 1 || iz === 2)); // (ears and snouts only where they show)
        }
    root.add(merged(parts, 0.7));
    // the glass (one see-through box), drawn after what's inside
    const glass = put(root, new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, GLASS, W - 0.02), new THREE.MeshStandardMaterial({ color: 0xe8f8ff, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false })), 0, gy0 + GLASS / 2, 0);
    glass.renderOrder = 2;
    // the sign's bulbs, two sets taking turns
    const bulbMat = [0, 1].map((k) => new THREE.MeshStandardMaterial({ color: k ? 0xfff0a0 : 0xffc0d8, emissive: k ? 0xf9c23c : 0xff86b8, emissiveIntensity: 1, roughness: 0.4 }));
    const bulbs: Part[][] = [[], []];
    for (let k = 0; k < 8; k++) if (k !== 3 && k !== 4) bulbs[k % 2].push([new THREE.OctahedronGeometry(0.022, 0), 0xffffff, -0.28 + k * 0.08, top + 0.26 + (k % 2 ? 0.07 : -0.07), W / 2 - 0.035]);
    for (const b of [0, 1]) {
      const m = merged(bulbs[b]);
      m.material = bulbMat[b];
      root.add(m);
    }
    // the joystick and the button on the front panel
    const stick = put(root, new THREE.Group(), -0.15, gy0 - 0.04, W / 2 + 0.06);
    stick.rotation.x = 0.3;
    stick.add(merged([
      [new THREE.CylinderGeometry(0.01, 0.01, 0.09, 8), 0x3a2f2a, 0, 0.045, 0],
      [new THREE.SphereGeometry(0.03, 8, 6), 0xf56b60, 0, 0.1, 0],
      [new THREE.SphereGeometry(0.032, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), 0xf9c23c, 0.22, 0.0, 0],
    ], 0.4));
    // the carriage under the roof, the pendulum (the cable and the claw), the three prongs, the plush it holds
    const carriage = put(root, new THREE.Group(), 0, top - 0.06, 0);
    carriage.add(new THREE.Mesh(rbox(0.08, 0.05, 0.08, 0.015, 1), mat(chrome, 0.3)));
    const swing = put(carriage, new THREE.Group(), 0, -0.02, 0);
    const cable = put(swing, new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1, 4).translate(0, -0.5, 0), mat(0x3a2f2a)), 0, 0, 0);
    const clawG = put(swing, new THREE.Group(), 0, -0.15, 0);
    clawG.add(new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.6).rotateX(Math.PI), mat(chrome, 0.3)));
    const prongGeo = new THREE.CapsuleGeometry(0.008, 0.08, 2, 6).translate(0, -0.045, 0), prongMat = mat(chrome, 0.3);
    const prongs = [0, 1, 2].map((k) => {
      const p = put(clawG, new THREE.Group(), 0, -0.02, 0);
      p.rotation.y = (k / 3) * Math.PI * 2;
      const arm = put(p, new THREE.Mesh(prongGeo, prongMat), 0, 0, 0.025);
      return arm;
    });
    const held = put(clawG, merged(plush(PLUSH[1], 0, -0.1, 0)), 0, 0, 0);
    held.visible = false;
    const prize = put(root, merged(plush(PLUSH[0], 0.18, y0 + 0.3, W / 2 - 0.02, 0.06)), 0, 0, 0);
    prize.visible = false;
    const hit = hitOf();
    const sx = new Spring1(), sz = new Spring1();
    // the grab: idle → drop → close → lift → (slip | carry) → idle
    let state: 'idle' | 'drop' | 'close' | 'lift' | 'carry' | 'slip' = 'idle', st = 0, win = false;
    let L = 0.15, close = 0, heldY = 0, heldV = 0, blink = 0, phase = -1;
    const REST = 0.15, LOW = GLASS - 0.34, chute = { x: 0.2, z: 0.2 };
    const go = (s: typeof state) => ((state = s), (st = 0));
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        st += dt;
        const h = hit(i.impact);
        if (h && state === 'idle' && h > 0.15) {
          win = h > 0.55;
          go('drop');
        }
        // the pendulum: the claw swings against the van's sway (longer cable, slower swing)
        const k = 30 / (0.3 + L);
        sx.step(C(-i.sway.x * 0.03, -0.6, 0.6), k, 1.2, dt);
        sz.step(C(i.sway.z * 0.03, -0.6, 0.6), k, 1.2, dt);
        swing.rotation.set(sz.x, 0, sx.x);
        if (state === 'drop') {
          L = REST + (LOW - REST) * Math.min(1, st / 0.7);
          if (st > 0.7) go('close');
        } else if (state === 'close') {
          close = Math.min(1, st / 0.3);
          if (st > 0.3) ((held.visible = true), go('lift'));
        } else if (state === 'lift') {
          L = LOW - (LOW - REST) * Math.min(1, st / 0.8);
          if (st > 0.8) {
            if (win) go('carry');
            else ((heldY = 0), (heldV = 0), go('slip'));
          }
        } else if (state === 'carry') {
          // rides to the chute and lets go: the plush turns up in the tray
          const f = Math.min(1, st / 0.9);
          carriage.position.set(chute.x * f, top - 0.06, chute.z * f);
          if (st > 1.1) ((held.visible = false), (prize.visible = true), (close = 0), go('slip'), (heldY = 1));
        } else if (state === 'slip') {
          if (heldY === 0) close = Math.max(0, 1 - st / 0.12);
          // the slipped plush falls back into the pile
          if (held.visible) {
            heldV -= 9 * dt;
            heldY += heldV * dt;
            held.position.y = heldY;
            if (heldY < -(LOW - REST)) ((held.visible = false), (held.position.y = 0));
          }
          if (!held.visible && st > 0.6) {
            carriage.position.set(carriage.position.x * 0.9, top - 0.06, carriage.position.z * 0.9);
            if (Math.abs(carriage.position.x) < 0.005) {
              close = 0;
              carriage.position.set(0, top - 0.06, 0);
              heldY = 0;
              go('idle');
            }
          }
        }
        cable.scale.y = L;
        clawG.position.y = -L;
        for (const p of prongs) p.rotation.x = 0.5 - close * 0.55;
        // the bulbs take turns (faster while the claw works)
        blink += dt * (state === 'idle' ? 2 : 6);
        const on = Math.floor(blink) % 2;
        if (on !== phase) {
          phase = on;
          bulbMat[0].emissiveIntensity = on ? 0.15 : 1.1;
          bulbMat[1].emissiveIntensity = on ? 1.1 : 0.15;
        }
        stick.rotation.set(0.3 + sz.x * 0.5, 0, sx.x * 0.5);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// The piñata: one big seven-point star (user 2026-12-24: "solo una, grande y ya"), foil ball with a crepe frill,
// striped cones with pompoms on the tips and paper streamers fluttering in the wind (one small mesh moved on the CPU).
// Light as paper: it hops on bumps, turns a little, rolls back upright. Sound: paper crinkle; a party blower in the air.

const PINATA_COLS = [0xff86b8, 0xf9c23c, 0x2bb3b1, 0xf56b60, 0x8a5cd8, 0x8bd450, 0xfff0d9];
const STAR_DIRS = [new THREE.Vector3(0, 1, 0), ...[0, 1, 2, 3, 4, 5].map((k) => new THREE.Vector3(Math.cos((k / 6) * Math.PI * 2 + 0.5), -0.12, Math.sin((k / 6) * Math.PI * 2 + 0.5)).normalize())];

export const PINATA: ItemDef = {
  id: 'pinata',
  label: 'piñata de estrella',
  n: 'piñata',
  el: 'la piñata',
  doll: PINATA_DOLL,
  r: 0.75,
  weight: 0.15,
  props: { weight: 1, volume: 8, fragile: 5, cog: 5 },
  rope: { x: 0.33, y: 0.02 },
  sfx: (a, kind, s) => a.paper(kind === 'board' ? 0.4 : s, kind === 'air'),
  lines: {
    board: ['¡Sí cabe, es pura estrella!', '¡Es para la posada de hoy!', '¡No me la apachurre, que va rellena!'],
    air: ['¡Dale, dale, dale, no pierdas el tino!', '¡Se va a reventar solita!', '¡Uuuy, qué vuelo!'],
    crash: ['¡Ya se le salieron los dulces!', '¡Le dobló un pico!', '¡Así no, que es de papel!', '¡Mi estrella!'],
    brake: ['¡Se fue de pico!', '¡Se alborotaron las tiras!'],
    land: ['¿Sigue entera?', '¡Ya hasta sonaron los dulces!'],
    late: ['¡Ya se acabó la posada!', '¡Los niños ya rompieron la de repuesto!'],
    wait: ['¡Aquí, con la piñata!', '¡Joven, el de la estrella!'],
    good: ['¡Ni un pico doblado!', '¡Así, que llegue entera!', '¡Se ganó sus dulces, chofer!', '¡Venga a la posada, hay ponche!'],
    chatter: [
      'La hice yo, con olla de barro como antes.', 'Lleva siete picos, uno por cada pecado.', 'Adentro lleva cacahuates, tejocotes y caña.',
      'A mi compadre le tocó pegarle con los ojos vendados y le pegó a la tía.', 'Hoy es Nochebuena, ¡todo mundo quiere piñata!',
      'El papel de china se compra en el mercado, el bueno.', 'Esta noche hay ponche y tamales en la casa.', 'La del año pasado aguantó tres rondas.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -PINATA_DOLL.standH + 0.08;
    const R = 0.32, LEN = R * 1.45, base = pickC([0xff86b8, 0xf9c23c, 0x2bb3b1]);
    // the ball, its frill round the middle, the cones (two-colour: a band near the tip), the pompoms: one mesh
    const parts: Part[] = [
      [new THREE.SphereGeometry(R, 14, 10), base, 0, 0, 0],
      [new THREE.TorusGeometry(R * 0.99, 0.035, 6, 24).rotateX(Math.PI / 2), 0xfff0d9, 0, -0.02, 0],
    ];
    const tips: THREE.Vector3[] = [];
    STAR_DIRS.forEach((d, k) => {
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), c = PINATA_COLS[(k + 1) % PINATA_COLS.length];
      const at = (g: THREE.BufferGeometry, y: number) => g.translate(0, y, 0).applyQuaternion(q);
      // a cone in two pieces: the body, then a band of another colour before the tip
      parts.push([at(new THREE.CylinderGeometry(R * 0.17, R * 0.34, LEN * 0.62, 12, 1, true), R * 0.8 + LEN * 0.31), c, 0, 0, 0]);
      parts.push([at(new THREE.CylinderGeometry(R * 0.1, R * 0.17, LEN * 0.14, 12, 1, true), R * 0.8 + LEN * 0.69), PINATA_COLS[(k + 3) % PINATA_COLS.length], 0, 0, 0]);
      parts.push([at(new THREE.ConeGeometry(R * 0.1, LEN * 0.24, 12, 1, true), R * 0.8 + LEN * 0.88), c, 0, 0, 0]);
      parts.push([at(new THREE.IcosahedronGeometry(0.035, 1), R * 0.8 + LEN + 0.01), 0xfff8e8, 0, 0, 0]);
      tips.push(d.clone().multiplyScalar(R * 0.8 + LEN + 0.02));
    });
    const star = put(root, new THREE.Group(), 0, y0 + R + 0.02, 0);
    star.add(merged(parts, 0.45));
    // the streamers: two from every tip and a fringe under the ball, strips of three rows moved here each frame
    const anchors = tips.flatMap((t, k) => [0, 1].map((n) => ({ t, c: PINATA_COLS[(k * 2 + n + 2) % PINATA_COLS.length], len: 0.2 + ((k + n) % 3) * 0.05, w: 0.014 })));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      anchors.push({ t: new THREE.Vector3(Math.cos(a) * R * 0.98, -0.02, Math.sin(a) * R * 0.98), c: PINATA_COLS[k % PINATA_COLS.length], len: 0.12, w: 0.02 });
    }
    const nV = anchors.length * 6, pos = new Float32Array(nV * 3), col = new Float32Array(nV * 3), idx: number[] = [];
    anchors.forEach((a, k) => {
      const cc = new THREE.Color(a.c);
      for (let v = 0; v < 6; v++) col.set([cc.r, cc.g, cc.b], (k * 6 + v) * 3);
      const o = k * 6;
      idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3, o + 2, o + 4, o + 3, o + 3, o + 4, o + 5);
    });
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    sg.setIndex(idx);
    const streamers = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    streamers.userData.noLooks = true;
    streamers.frustumCulled = false;
    root.add(streamers);
    const hit = hitOf();
    const tx = new Spring1(), tz = new Spring1(), ty = new Spring1();
    const p = new THREE.Vector3(), wind = new THREE.Vector3(), baseY = star.position.y;
    let y = 0, vy = 0, t = 0;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        t += dt;
        const h = hit(i.impact);
        if (h) (vy += h * 1.8), (ty.v += (Math.random() - 0.5) * h * 10), (tx.v += (Math.random() - 0.5) * h * 6);
        vy -= 9 * dt;
        y += vy * dt;
        if (y < 0) (y = 0), (vy = vy < -0.5 ? -vy * 0.35 : 0);
        // rocks against the sway on its round belly, turns a little, rights itself
        tx.step(C(-i.sway.x * 0.02, -0.35, 0.35), 50, 3, dt);
        tz.step(C(i.sway.z * 0.02, -0.35, 0.35), 50, 3, dt);
        ty.step(0, 8, 2, dt);
        star.position.y = baseY + y;
        star.rotation.set(tz.x, ty.x, tx.x);
        star.updateMatrix();
        // the streamers trail behind (the van's wind blows them toward the camera), droop, and flutter
        wind.set(C(-i.sway.x * 0.03, -0.6, 0.6), -0.6, 0.85);
        anchors.forEach((a, k) => {
          p.copy(a.t).applyMatrix4(star.matrix);
          const o = k * 18, fl = Math.sin(t * 13 + k * 1.7) * 0.03;
          for (let r = 0; r < 3; r++) {
            const d = (r / 2) * a.len, side = a.w + r * 0.004;
            const x = p.x + wind.x * d + fl * r, yy = p.y + wind.y * d, z = p.z + wind.z * d * 0.6 + fl * r * 0.5;
            pos.set([x - side, yy, z, x + side, yy, z], o + r * 6);
          }
        });
        sg.attributes.position.needsUpdate = true;
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Rolled rug, lengthwise: too long for the bed, its last stretch hangs past the tailgate and flops (it droops, bounces
// on bumps, swings in the curves); the roll rocks on its round side (the seam shows it) and the fringes swing.
// Striped like a sarape; the ends show the roll's rings. Sound: a soft fabric thump and a swish.

const RUG_BANDS = [0xf56b60, 0xfff0d9, 0x2bb3b1, 0xf9c23c, 0xfff0d9, 0x8a5cd8, 0xfff0d9, 0xff86b8];

export const RUG: ItemDef = {
  id: 'rug',
  label: 'rollo de alfombra',
  n: 'alfombra',
  el: 'la alfombra',
  doll: RUG_DOLL,
  r: 0.6,
  weight: 0.4,
  props: { weight: 4, volume: 9, fragile: 1, cog: 2 },
  rope: { x: 0.2, y: 0.08 },
  sfx: (a, kind, s) => a.rug(kind === 'board' ? 0.4 : s),
  lines: {
    board: ['¡Sí cabe, nomás que va a salir tantito!', '¡Que no arrastre la punta!', '¡Es persa… de Tlaxcala!'],
    air: ['¡Alfombra mágica!', '¡Ya nada más falta el genio!', '¡Que no se desenrolle!'],
    crash: ['¡Se me desenrolla!', '¡Le dobló la punta!', '¡Así no, que se arruga!', '¡Mi alfombra!'],
    brake: ['¡Ya le pegó a la cabina!', '¡Se fue para adelante!'],
    land: ['¿Sigue enrollada?', '¡Rebotó la punta!'],
    late: ['¡Ya llegaron las visitas y la sala pelona!', '¡Ya hasta trapeamos el piso!'],
    wait: ['¡Aquí, con la alfombra!', '¡Joven, el del rollo!'],
    good: ['¡Ni una arruga!', '¡Así, suavecito!', '¡Usted maneja como alfombra voladora!', '¡Ni se enteró que traía cola!'],
    chatter: [
      'Mi suegra dice que es persa. La compramos en el tianguis.', 'Es para la sala, ya era hora.', 'Tiene una mancha de mole, pero va abajo del sillón.',
      'La sacudimos en la azotea, salió polvo de los noventas.', 'Pesa más de lo que parece, ¿verdad?', 'El gato la odia, nunca se sube.',
      'Los flecos se los cortaron los niños, ya ni modo.', 'Mi esposo quería una de pelo largo. Ganó la mía.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -RUG_DOLL.standH + 0.08;
    const R = 0.19, Z0 = -0.8, Z1 = 0.95, TAIL = 0.62, cy = y0 + R;
    // the roll in two pieces: the part lying in the bed (rocks on its side), the tail past the tailgate (flops)
    const roll = put(root, new THREE.Group(), 0, cy, 0);
    const bands = (z0: number, z1: number, k0: number, n: number): Part[] => {
      const out: Part[] = [], step = (z1 - z0) / n;
      for (let k = 0; k < n; k++) out.push([new THREE.CylinderGeometry(R, R, step, 12, 1, true).rotateX(Math.PI / 2), RUG_BANDS[(k0 + k) % RUG_BANDS.length], 0, 0, z0 + step * (k + 0.5)]);
      return out;
    };
    // the end's rings (the roll seen end-on) and the seam along the outside
    const rings = (z: number, back: boolean): Part[] =>
      [0, 1, 2, 3].map((k): Part => [new THREE.RingGeometry(R * (k / 4), R * ((k + 1) / 4), 12).rotateY(back ? Math.PI : 0), k % 2 ? 0x9a5a3a : 0xfff0d9, 0, 0, z]);
    const seam = (z0: number, z1: number): Part => [new THREE.BoxGeometry(0.03, 0.012, z1 - z0), 0xc9473e, R * 0.62, R * 0.8, (z0 + z1) / 2];
    roll.add(merged([...bands(Z0, Z1, 0, 9), ...rings(Z0, true), seam(Z0, Z1)], 0.9));
    // fringes: cream strips round the ends
    const fringe = (z: number, dir: number): Part[] => {
      const out: Part[] = [];
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        out.push([new THREE.BoxGeometry(0.012, 0.012, 0.07), 0xfff8e8, Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8, z + dir * 0.035]);
      }
      return out;
    };
    roll.add(merged(fringe(Z0, -1), 0.9));
    const tail = put(roll, new THREE.Group(), 0, 0, Z1);
    tail.add(merged([...bands(0, TAIL, 9, 3), ...rings(TAIL, false), seam(0, TAIL), ...fringe(TAIL, 1)], 0.9));
    const hit = hitOf();
    const rz = new Spring1(), tx = new Spring1(), ty = new Spring1();
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const h = hit(i.impact);
        if (h) (tx.v += h * 5), (rz.v += (Math.random() - 0.5) * h * 4);
        // the roll rocks sideways on its belly; the tail droops (gravity, a touch more on bumps), swings with the curves
        rz.step(C(-i.sway.x * 0.012, -0.25, 0.25), 40, 3, dt);
        roll.rotation.z = rz.x;
        tx.step(0.06 + C(-i.sway.z * 0.01, -0.12, 0.12), 70, 3.5, dt);
        ty.step(C(i.sway.x * 0.015, -0.2, 0.2), 60, 3, dt);
        tail.rotation.set(tx.x, ty.x, 0);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Popcorn machine on its little cart: the kettle hangs inside the glass and swings, kernels pop out of it now and then
// (a lot after a knock), bounce off the glass and land on the pile; in the air they float. One small mesh of kernels
// moved on the CPU. Sound: pops.

export const POPCORN: ItemDef = {
  id: 'popcorn',
  label: 'máquina de palomitas',
  n: 'palomera',
  el: 'la palomera',
  doll: POPCORN_DOLL,
  r: 0.45,
  weight: 0.45,
  props: { weight: 5, volume: 6, fragile: 6, cog: 7 },
  rope: { x: 0.3, y: -0.05 },
  sfx: (a, kind, s) => a.popcorn(kind === 'board' ? 0.5 : s),
  lines: {
    board: ['¡Sí cabe, nomás no la sacuda!', '¡Todavía está calientita!', '¡Es para la función de esta noche!'],
    air: ['¡Palomitas voladoras!', '¡Ya se están reventando solas!', '¡Uy, como en el cine!'],
    crash: ['¡Se reventaron todas de golpe!', '¡Ya hay palomitas en toda la caja!', '¡Así no, que se queman!', '¡Mi palomera!'],
    brake: ['¡Se fueron todas para adelante!', '¡Se columpió la ollita!'],
    land: ['¿Siguen adentro?', '¡Pop, pop, pop!'],
    late: ['¡Ya empezó la película!', '¡Ya se enfriaron!'],
    wait: ['¡Aquí, con la de palomitas!', '¡Joven, el de la palomera!'],
    good: ['¡Ni una se salió!', '¡Así, que no se apachurren!', '¡Agarre unas, invita la casa!', '¡Usted maneja de película!'],
    chatter: [
      'Con mantequilla y chile, como debe ser.', 'Es para el cine de la plaza, la otra se quemó.', 'El secreto es la sal fina, no la gruesa.',
      'Mi abuelo vendía afuera del estadio con una igualita.', 'El olor llega hasta la otra cuadra.', 'Si truenan muy rápido, ya están listas.',
      'Las que no revientan se llaman viejitas.', 'Los domingos vendo como trescientas bolsas.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -POPCORN_DOLL.standH + 0.08;
    const red = pickC([0xe8453c, 0xc9473e, 0x2bb3b1]), cream = 0xfff0d9, sun = 0xf9c23c, chrome = 0xdfe6ee;
    const W = 0.56, D = 0.46, BASE = 0.52, G = 0.5, gy0 = y0 + BASE, top = gy0 + G;
    // the cart: cabinet, wheels, handle, the glass box's frame, the roof with its cupola and the sign: one mesh
    const parts: Part[] = [
      [rbox(W, BASE - 0.06, D, 0.03), red, 0, y0 + 0.06 + (BASE - 0.06) / 2, 0],
      [new THREE.BoxGeometry(W - 0.1, 0.04, 0.01), sun, 0, y0 + 0.35, D / 2 + 0.002],
      [new THREE.BoxGeometry(W - 0.1, 0.04, 0.01), sun, 0, y0 + 0.22, D / 2 + 0.002],
      ...[1, -1].map((sx): Part => [new THREE.CylinderGeometry(0.12, 0.12, 0.04, 14).rotateZ(Math.PI / 2), 0x3a2f2a, sx * (W / 2 + 0.02), y0 + 0.12, 0]),
      ...[1, -1].map((sx): Part => [new THREE.CylinderGeometry(0.06, 0.06, 0.045, 10).rotateZ(Math.PI / 2), sun, sx * (W / 2 + 0.022), y0 + 0.12, 0]),
      [tube(-W / 2 + 0.04, y0 + 0.4, -D / 2, -W / 2 + 0.04, y0 + 0.5, -D / 2 - 0.16, 0.015), chrome, 0, 0, 0],
      [tube(W / 2 - 0.04, y0 + 0.4, -D / 2, W / 2 - 0.04, y0 + 0.5, -D / 2 - 0.16, 0.015), chrome, 0, 0, 0],
      [tube(-W / 2 + 0.04, y0 + 0.5, -D / 2 - 0.16, W / 2 - 0.04, y0 + 0.5, -D / 2 - 0.16, 0.018), chrome, 0, 0, 0],
      [new THREE.BoxGeometry(W, 0.03, D), cream, 0, gy0 + 0.015, 0],
      ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]): Part => [new THREE.BoxGeometry(0.03, G, 0.03), red, sx * (W / 2 - 0.015), gy0 + G / 2, sz * (D / 2 - 0.015)]),
      [rbox(W + 0.06, 0.07, D + 0.06, 0.025), red, 0, top + 0.035, 0],
      [new THREE.CylinderGeometry(0.1, 0.16, 0.12, 12), cream, 0, top + 0.13, 0],
      [new THREE.SphereGeometry(0.06, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, top + 0.19, 0],
      [rbox(W - 0.04, 0.13, 0.03, 0.012), sun, 0, top + 0.13, D / 2 - 0.01],
      ...[0, 1, 2, 3, 4].map((k): Part => [new THREE.BoxGeometry(0.04, 0.09, 0.01), k % 2 ? cream : 0xe8453c, -0.18 + k * 0.09, top + 0.13, D / 2 + 0.008]),
    ];
    // the pile of popcorn on the glass box's floor, heaped toward the back
    // a mound (a squashed dome, heaped toward the back) with fewer, bigger kernels on its top
    parts.push([new THREE.SphereGeometry(0.3, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.95, 0.42, 0.75), 0xfff0c8, 0, gy0 + 0.03, -0.04]);
    const corn = new THREE.IcosahedronGeometry(0.034, 0);
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4, rr = 0.06 + ((k * 0.37) % 1) * 0.18, x = Math.cos(a) * rr, z = -0.04 + Math.sin(a) * rr * 0.75;
      const yy = 0.126 * Math.sqrt(Math.max(0, 1 - (x / 0.285) ** 2 - ((z + 0.04) / 0.225) ** 2));
      parts.push([corn.clone(), k % 4 ? 0xfff6d8 : 0xf7d77a, x, gy0 + 0.04 + yy, z]);
    }
    root.add(merged(parts, 0.65));
    // the kettle on its stem from the roof (swings), with the kernels' mesh
    const kettle = put(root, new THREE.Group(), 0, top - 0.01, 0);
    kettle.add(merged([
      [new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), chrome, 0, -0.09, 0],
      [new THREE.SphereGeometry(0.1, 12, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), chrome, 0, -0.2, 0],
      [new THREE.CylinderGeometry(0.1, 0.1, 0.03, 12, 1, true), 0x7d8790, 0, -0.2, 0],
    ], 0.3));
    const glass = put(root, new THREE.Mesh(new THREE.BoxGeometry(W - 0.03, G, D - 0.03), new THREE.MeshStandardMaterial({ color: 0xe8f8ff, transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false })), 0, gy0 + G / 2, 0);
    glass.renderOrder = 2;
    // the popping kernels: N little puffs, positions rewritten each frame (no ink: tiny)
    const N = 12, tmpl = new THREE.OctahedronGeometry(0.022, 0), tv = tmpl.attributes.position.array as Float32Array, per = tv.length;
    const kp = new Float32Array(per * N);
    const kg = new THREE.BufferGeometry();
    kg.setAttribute('position', new THREE.BufferAttribute(kp, 3).setUsage(THREE.DynamicDrawUsage));
    const kernels = new THREE.Mesh(kg, new THREE.MeshBasicMaterial({ color: 0xfff6d8 }));
    kernels.userData.noLooks = true;
    kernels.frustumCulled = false;
    root.add(kernels);
    const ks = Array.from({ length: N }, () => ({ live: 0, x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0 }));
    const floor = gy0 + 0.1, ceil = top - 0.03, hx = W / 2 - 0.04, hz = D / 2 - 0.04;
    const hit = hitOf();
    const kx = new Spring1(), kz = new Spring1();
    let popT = 0, burst = 0, next = 0;
    const pop = () => {
      const k = ks[next++ % N], a = Math.random() * Math.PI * 2, sp = 0.4 + Math.random() * 0.6;
      // out of the kettle's mouth (its world-ish position: the stem's swing)
      (k.x = kettle.position.x + Math.sin(kz.x) * 0.2), (k.y = top - 0.2), (k.z = kettle.position.z);
      (k.vx = Math.cos(a) * sp), (k.vz = Math.sin(a) * sp), (k.vy = 0.6 + Math.random() * 0.8), (k.live = 3);
    };
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const h = hit(i.impact);
        if (h) burst += Math.round(2 + h * 8);
        kx.step(C(-i.sway.x * 0.03, -0.5, 0.5), 50, 2.5, dt);
        kz.step(C(i.sway.z * 0.03, -0.5, 0.5), 50, 2.5, dt);
        kettle.rotation.set(kz.x, 0, kx.x);
        // a pop now and then, a run of them after a knock
        popT -= dt;
        if (popT <= 0) {
          popT = burst > 0 ? 0.05 : 0.5 + Math.random() * 0.9;
          if (burst > 0) burst--;
          pop();
        }
        const g = flying(i.arms) ? 1.5 : 7;
        for (let n = 0; n < N; n++) {
          const k = ks[n];
          if (k.live > 0) {
            k.live -= dt;
            k.vy -= g * dt;
            k.vx += -i.sway.x * 0.02 * dt;
            k.vz += -i.sway.z * 0.02 * dt;
            k.x += k.vx * dt;
            k.y += k.vy * dt;
            k.z += k.vz * dt;
            if (Math.abs(k.x) > hx) (k.x = Math.sign(k.x) * hx), (k.vx *= -0.5);
            if (Math.abs(k.z) > hz) (k.z = Math.sign(k.z) * hz), (k.vz *= -0.5);
            if (k.y > ceil) (k.y = ceil), (k.vy *= -0.3);
            if (k.y < floor) (k.y = floor), (k.vy = Math.abs(k.vy) > 0.3 ? -k.vy * 0.3 : 0), (k.vx *= 0.8), (k.vz *= 0.8);
          } else k.y = -9;
          const o = n * per;
          for (let v = 0; v < per; v += 3) {
            kp[o + v] = tv[v] + k.x;
            kp[o + v + 1] = tv[v + 1] + k.y;
            kp[o + v + 2] = tv[v + 2] + k.z;
          }
        }
        kg.attributes.position.needsUpdate = true;
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Double bed, lengthwise (headboard by the cab): the mattress bounces on its springs, the two pillows hop on bumps
// (and fly up on landings), the quilt's end hangs over the footboard and flaps in the wind. Sound: bedsprings.

export const BED: ItemDef = {
  id: 'bed',
  label: 'cama matrimonial',
  n: 'cama',
  el: 'la cama',
  doll: BED_DOLL,
  r: 0.85,
  weight: 0.9,
  props: { weight: 7, volume: 10, fragile: 2, cog: 4 },
  rope: { x: 0.7, y: 0.02 },
  sfx: (a, kind, s) => a.bedsprings(kind === 'board' ? 0.4 : s),
  lines: {
    board: ['¡Sí cabe, es matrimonial, no king size!', '¡Cuidado con el colchón, es ortopédico!', '¡Ya me urge dormir en ella!'],
    air: ['¡Como brincar en la cama!', '¡Ya ni los niños brincan así!', '¡Que no salgan volando las almohadas!'],
    crash: ['¡Se me fueron las almohadas!', '¡Ya le tronó un resorte!', '¡Así no, que es de pino!', '¡Mi cama!'],
    brake: ['¡Ya le pegó la cabecera!', '¡Se fue el colchón para adelante!'],
    land: ['¿Siguen ahí las almohadas?', '¡Rebotó el colchón!'],
    late: ['¡Ya es hora de dormir y sin cama!', '¡Ya me dio sueño de tanto esperar!'],
    wait: ['¡Aquí, con la cama!', '¡Joven, el de la cama!'],
    good: ['¡Ni una arruga en la colcha!', '¡Así, que llegue tendida!', '¡Usted maneja como canción de cuna!', '¡Hoy sí duermo como bebé!'],
    chatter: [
      'Es de pino, la hizo mi tío el carpintero.', 'La colcha la tejió mi abuela, tardó un año.', 'Los resortes rechinan, pero ya nos acostumbramos.',
      'Nos casamos el sábado, es la cama nueva.', 'La vieja se la quedó mi cuñado, ni modo.', 'Las almohadas son de pluma, por eso brincan.',
      'Mi esposa duerme del lado de la ventana, eso no se negocia.', 'Ya la medimos tres veces, sí cabe por la puerta.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -BED_DOLL.standH + 0.08;
    const W = 1.4, Z0 = -0.85, Z1 = 1.1, L = Z1 - Z0, zc = (Z0 + Z1) / 2;
    const wood = pickC([0x9a5a3a, 0xc8915a, 0x6b4a32]), woodD = 0x5a3424;
    const quilt = pickC([0xf56b60, 0x2bb3b1, 0x8a5cd8, 0xf9c23c]), quilt2 = 0xfff0d9;
    // the frame: legs, side rails, the headboard (an arched board) and the footboard: one mesh
    const arch = (w: number, h: number, rise: number) => {
      const sh = new THREE.Shape();
      sh.moveTo(-w / 2, 0);
      sh.lineTo(w / 2, 0);
      sh.lineTo(w / 2, h);
      sh.quadraticCurveTo(0, h + rise * 2, -w / 2, h);
      sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 8 });
    };
    const LEG = 0.18, railY = y0 + LEG + 0.06;
    root.add(merged([
      ...[[1, Z0 + 0.05], [-1, Z0 + 0.05], [1, Z1 - 0.05], [-1, Z1 - 0.05]].map(([sx, z]): Part => [new THREE.CylinderGeometry(0.035, 0.03, LEG, 8), woodD, sx * (W / 2 - 0.04), y0 + LEG / 2, z]),
      [rbox(0.06, 0.12, L, 0.02), wood, W / 2 - 0.03, railY, zc],
      [rbox(0.06, 0.12, L, 0.02), wood, -W / 2 + 0.03, railY, zc],
      [arch(W + 0.04, 0.72, 0.12), wood, 0, y0, Z0 - 0.05],
      [new THREE.BoxGeometry(W - 0.2, 0.06, 0.01), woodD, 0, y0 + 0.62, Z0 + 0.012],
      [arch(W + 0.04, 0.4, 0.05), wood, 0, y0, Z1 - 0.01],
    ], 0.75));
    // the mattress on its springs (bounces), the quilt and its folded edge on it; the pillows each on their own
    const mat0 = railY + 0.13;
    const mattress = put(root, new THREE.Group(), 0, mat0, 0);
    const stripes: Part[] = [0, 1, 2, 3].map((k): Part => [new THREE.BoxGeometry(W - 0.06, 0.006, 0.06), quilt2, 0, 0.083, zc + 0.05 + k * 0.32]);
    mattress.add(merged([
      [rbox(W - 0.08, 0.16, L - 0.1, 0.05), 0xfff8e8, 0, 0, zc],
      [rbox(W - 0.04, 0.03, L - 0.5, 0.012), quilt, 0, 0.07, zc + 0.2],
      [rbox(W - 0.04, 0.04, 0.12, 0.018), quilt2, 0, 0.08, Z0 + 0.43],
      ...stripes,
    ], 0.8));
    const pillows = [-1, 1].map((sx) => {
      const g = put(mattress, new THREE.Group(), sx * 0.33, 0.12, Z0 + 0.2);
      g.add(new THREE.Mesh(rbox(0.5, 0.11, 0.26, 0.05, 2), mat(0xffffff, 0.9)));
      return { g, y: 0, vy: 0, r: new Spring1() };
    });
    // the quilt's end hanging over the footboard: a flap that the wind lifts
    const flap = put(mattress, new THREE.Group(), 0, 0.085, Z1 - 0.06);
    flap.add(merged([[new THREE.BoxGeometry(W - 0.04, 0.025, 0.3).translate(0, 0, 0.15), quilt, 0, 0, 0], [new THREE.BoxGeometry(W - 0.04, 0.028, 0.05), quilt2, 0, 0, 0.22]], 0.85));
    const hit = hitOf();
    const sy = new Spring1(), fx = new Spring1();
    let t = 0, wasFlying = false;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        t += dt;
        const h = hit(i.impact);
        const fly = flying(i.arms);
        if (h) sy.v -= h * 2.5;
        // the mattress on its springs
        sy.step(0, 260, 7, dt);
        mattress.position.y = mat0 + C(sy.x * 0.05, -0.04, 0.05);
        // the pillows: hop on bumps (and up off the bed on a landing), tilt as they come down
        for (const p of pillows) {
          if (h) (p.vy += h * (1.2 + Math.random())), (p.r.v += (Math.random() - 0.5) * h * 10);
          if (fly && !wasFlying) p.vy += 0.8;
          p.vy -= (fly ? 3 : 9) * dt;
          p.y += p.vy * dt;
          if (p.y < 0) (p.y = 0), (p.vy = p.vy < -0.6 ? -p.vy * 0.3 : 0);
          p.r.step(0, 60, 4, dt);
          p.g.position.y = 0.12 + p.y;
          p.g.rotation.set(p.r.x * 0.5, 0, p.r.x);
        }
        wasFlying = fly;
        // the flap: hangs down over the footboard, the wind lifts and shakes it
        fx.step(1.15 - Math.min(0.9, Math.abs(i.sway.z) * 0.04) - Math.sin(t * 9) * 0.05, 40, 3, dt);
        flap.rotation.x = fx.x;
      },
    };
  },
};

export const ITEMS_4: ItemDef[] = [XMAS, ARCADE, CACTUS, MOTO, CLAW, PINATA, RUG, POPCORN, BED];
