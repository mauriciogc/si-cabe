// Deliverable items: model, how the extra bits move, and what customers say about them.
// The base wobble of every item is the Doll spring model; each item adds its own secondary motion.
import * as THREE from 'three';
import { BEAR_DOLL, LAMP_DOLL, SOFA_DOLL, CAKE_DOLL, BOWL_DOLL, FRIDGE_DOLL, TV_DOLL, BOXES_DOLL, PLANT_DOLL, WASHER_DOLL, DRESSER_DOLL, CART_DOLL, type DollTuning } from '../sim/doll.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Spring1 } from './passenger.ts';
import { mat, pickC, type ItemDef, type ItemRig } from './item-kit.ts';
import { ITEMS_3 } from './items-2.ts';
import { ITEMS_4 } from './items-3.ts';

export type { RigInput, ItemRig, LineCat, ItemDef, SfxKind, ItemProps } from './item-kit.ts';

// ---------------------------------------------------------------------------
// Giant teddy bear: soft, squashes and stretches, flails its arms.

const FUR = [0xc98d5b, 0xe7b98a, 0xb98fd6, 0xf2a2b8, 0x8fc6e8];
const RIBBON = [0xe8453c, 0x2f9f7e, 0x3e6fd8, 0xf2b630];

export const BEAR: ItemDef = {
  id: 'bear',
  label: 'oso gigante',
  n: 'oso',
  el: 'el oso',
  doll: BEAR_DOLL,
  r: 0.6,
  weight: 0.5,
  props: { weight: 1, volume: 4, fragile: 1, cog: 3 },
  rope: { x: 0.45, y: 0.25 },
  sfx: (a, kind, s) => a.squeak(kind === 'air' ? 0.3 : s),
  lines: {
    board: ['¡Súbale, osito!', '¡El oso va atrás, yo adelante!', '¡Es grandote, pero sí cabe!'],
    air: ['¡Agárrate, osito!', '¡Osito, abre los brazos!', '¡Mi osito!'],
    crash: ['¡Mi peluche!'],
    land: ['¡Osito, ¿estás bien?!'],
    late: ['¡Mi oso ya se durmió!', '¡Le salieron canas a mi oso!'],
    good: ['¡Panchito va feliz!', '¡Mire, va saludando!', 'Es para mi sobrina, ¡se va a poner feliz!', '¡Panchito dice que maneja bonito!'],
    chatter: [
      'Mi oso se llama Panchito.', '¿Usted también le habla a sus peluches?', 'Este oso es para mi abuelita.',
      'Lo gané en la feria.', 'Panchito se marea en las curvas.', 'Bonito día para repartir osos.',
      'Mi oso es más grande que mi depa.', 'Panchito dice que maneja bien.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const bear = new THREE.Group();
    const armL = new THREE.Group();
    const armR = new THREE.Group();
    const furHex = pickC(FUR);
    const fur = mat(furHex);
    const light = mat(new THREE.Color(furHex).lerp(new THREE.Color(0xfff4e6), 0.6).getHex());
    const dark = new THREE.MeshStandardMaterial({ color: 0x241c1c, roughness: 0.25 });

    // origin = base of the bear (doll hip); head point at y = BEAR_DOLL.neck
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), fur);
    body.position.y = 0.1;
    body.scale.set(1, 1.04, 0.92);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), light);
    belly.position.set(0, 0.06, 0.32);
    belly.scale.z = 0.5;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), fur);
    head.position.y = 0.95;
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), light);
    muzzle.position.set(0, 0.86, 0.34);
    muzzle.scale.z = 0.65;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), dark);
    nose.position.set(0, 0.92, 0.44);
    nose.scale.set(1.3, 0.9, 0.8);
    bear.add(body, belly, head, muzzle, nose);
    for (const x of [-0.14, 0.14]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), dark);
      eye.position.set(x, 1.03, 0.34);
      bear.add(eye);
    }
    for (const x of [-0.28, 0.28]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 7), fur);
      ear.position.set(x, 1.24, -0.02);
      ear.scale.z = 0.6;
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), light);
      inner.position.set(x, 1.24, 0.06);
      inner.scale.z = 0.4;
      bear.add(ear, inner);
    }
    for (const x of [-0.25, 0.25]) {
      const leg = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), fur);
      leg.position.set(x, -0.28, 0.3);
      leg.scale.set(1, 0.9, 1.3);
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), light);
      pad.position.set(x, -0.27, 0.53);
      pad.scale.z = 0.35;
      bear.add(leg, pad);
    }
    for (const [a, side] of [
      [armL, 1],
      [armR, -1],
    ] as const) {
      a.position.set(0.42 * side, 0.38, 0.05);
      const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.28, 4, 10), fur);
      limb.position.y = -0.2;
      a.add(limb);
      bear.add(a);
    }
    const rib = mat(pickC(RIBBON), 0.5);
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), rib);
      loop.position.set(0.1 * side, 0.6, 0.36);
      loop.scale.set(1.2, 0.75, 0.4);
      bear.add(loop);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), rib);
    knot.position.set(0, 0.6, 0.4);
    bear.add(knot);
    root.add(bear);

    const arm = new Spring1();
    return {
      root,
      update(i) {
        // plush squash & stretch
        bear.scale.set(1 + i.squash * 0.5, 1 - i.squash, 1 + i.squash * 0.5);
        arm.step(i.arms, 110, 7, Math.min(i.dt, 1 / 30));
        armL.rotation.z = arm.x + Math.sin(i.t * 13) * 0.08 * arm.x;
        armR.rotation.z = -arm.x - Math.sin(i.t * 11) * 0.08 * arm.x;
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Floor lamp: stiff tall pole that whips around; the shade swings on its own,
// the bulb flickers on bumps and the pull-chain dangles.

const SHADES = [0xf6d6a8, 0xf2a2b8, 0x9fd4c3, 0xf7e08f, 0xc9b6f0];

export const LAMP: ItemDef = {
  id: 'lamp',
  label: 'lámpara de pie',
  n: 'lámpara',
  el: 'la lámpara',
  doll: LAMP_DOLL,
  r: 0.45,
  weight: 0.25,
  props: { weight: 2, volume: 3, fragile: 9, cog: 10 },
  rope: { x: 0.07, y: 0.75 },
  sfx: (a, kind, s) => a.clink(kind === 'air' ? 0.2 : s),
  lines: {
    board: ['¡Cuidado con la pantalla!', '¡Que no se pegue en el techo!', '¿Seguro que la lámpara sí cabe?'],
    air: ['¡La lámpara está volando!', '¡Se va a fundir el foco!', '¡Alúmbrale el camino, lamparita!'],
    crash: ['¡El foco!', '¡Mi lámpara de la abuela!', '¡Se va a desarmar!'],
    land: ['¡¿Sigue prendida?!', '¡Ay, la pantalla!'],
    late: ['¡Ya se hizo de noche y no llegamos!', '¡Hasta la lámpara se aburrió!'],
    good: ['¡La lámpara va derechita!', 'Era de mi abuela, ¡y va a llegar entera!', '¡Ni parpadeó el foco!', '¡Así, que no se despeine la pantalla!'],
    chatter: [
      'Esta lámpara era de mi abuela.', 'Alumbra bonito, ¿verdad?', 'Es para leer en la noche.',
      '¿Usted cree que combine con mi sala?', 'La compré en el tianguis.', 'Se llama Lucecita.',
      'Mi gato le tiene miedo.', 'Dicen que da buena suerte.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x3a3340, roughness: 0.35, metalness: 0.4 });
    const shadeMat = new THREE.MeshStandardMaterial({ color: pickC(SHADES), roughness: 0.9, side: THREE.DoubleSide });
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd98a, emissiveIntensity: 1.6, roughness: 0.3 });
    const H = LAMP_DOLL.neck;

    // heavy base and a slightly tapered pole up to the shade
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.12, 28), metal);
    base.position.y = -0.06;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, H, 10), metal);
    pole.position.y = H / 2;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), metal);
    knob.position.y = H * 0.45;
    root.add(base, pole, knob);

    // shade hangs from a pivot at the top of the pole
    const shadePivot = new THREE.Group();
    shadePivot.position.y = H;
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.48, 0.5, 28, 1, true), shadeMat);
    shade.position.y = -0.05;
    const rimMat = mat(0xfff4e6, 0.6);
    const rimTop = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.02, 6, 28), rimMat);
    rimTop.rotation.x = Math.PI / 2;
    rimTop.position.y = 0.2;
    const rimBot = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.025, 6, 32), rimMat);
    rimBot.rotation.x = Math.PI / 2;
    rimBot.position.y = -0.3;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), bulbMat);
    bulb.position.y = -0.08;
    shadePivot.add(shade, rimTop, rimBot, bulb);

    // pull chain: little beads under the shade, swinging from the rim
    const chainPivot = new THREE.Group();
    chainPivot.position.set(0.2, -0.3, 0);
    const beadGeo = new THREE.SphereGeometry(0.022, 6, 5);
    for (let k = 0; k < 7; k++) {
      const b = new THREE.Mesh(beadGeo, metal);
      b.position.y = -k * 0.05;
      chainPivot.add(b);
    }
    const tassel = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), rimMat);
    tassel.position.y = -0.37;
    chainPivot.add(tassel);
    shadePivot.add(chainPivot);
    root.add(shadePivot);

    const swayX = new Spring1(); // shade tilt around Z (sideways)
    const swayZ = new Spring1(); // shade tilt around X (fore/aft)
    const chainX = new Spring1();
    const chainZ = new Spring1();
    let flick = 0;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        // the shade lags behind the pole's motion, the chain lags behind the shade
        swayX.step(THREE.MathUtils.clamp(i.sway.x * 0.12, -0.7, 0.7), 60, 3.5, dt);
        swayZ.step(THREE.MathUtils.clamp(-i.sway.z * 0.12, -0.7, 0.7), 60, 3.5, dt);
        shadePivot.rotation.set(swayZ.x, 0, -swayX.x);
        chainX.step(swayX.x * 2.2 + i.sway.x * 0.15, 25, 1.5, dt);
        chainZ.step(swayZ.x * 2.2 - i.sway.z * 0.15, 25, 1.5, dt);
        chainPivot.rotation.set(chainZ.x, 0, -chainX.x);
        // flicker: the bulb stutters for a moment after a hit
        if (i.impact > 0.25 && Math.random() < i.impact * 0.6) flick = 0.06 + Math.random() * 0.08;
        flick -= i.dt;
        bulbMat.emissiveIntensity = flick > 0 ? 0.05 : 1.6;
        // a lamp doesn't squash, it just dips a little
        root.scale.set(1, 1 - i.squash * 0.12, 1);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Sofa: way wider than the van, balanced on top of the bed walls and roped down.
// Heavy slow rocking; seat cushions jump on every hit, throw pillows flop sideways,
// and the customer's cat sleeps on it until a bump wakes it up.

const FABRIC = [0x5aa38a, 0xe07a5f, 0x7d8bd8, 0xe9c46a, 0xb5838d];
const CATS = [0xf0a04b, 0x8a8a8a, 0x3a3434, 0xf2efe8];

export const SOFA: ItemDef = {
  id: 'sofa',
  label: 'sofá de tres plazas',
  n: 'sofá',
  el: 'el sofá',
  doll: SOFA_DOLL,
  r: 1.4,
  weight: 1,
  props: { weight: 6, volume: 10, fragile: 4, cog: 4 },
  rope: { x: 1.0, y: -0.1 },
  sfx: (a, kind, s) => {
    if (kind !== 'air') a.springs(s);
    // the cat has opinions about your driving
    const meowOdds = { hit: 0.55, air: 0.6, land: 0.35, board: 0.8 }[kind];
    if (Math.random() < meowOdds) setTimeout(() => a.meow(kind === 'hit'), kind === 'air' ? 0 : 180);
  },
  lines: {
    board: ['¡Ese sofá no cabe… bueno, sí cabe!', '¡El sofá atrás, el gato también!', '¡Que no se raye!'],
    air: ['¡El sofá está volando!', '¡Michi, agárrate!', '¡Nunca había volado en mi sala!', '¡Sofá voladoooor!'],
    crash: ['¡Mi sala!', '¡Los cojines!', '¡El gato!', '¡Se salió un resorte!'],
    land: ['¡Michi cayó parado!', '¡Ay, los resortes!'],
    late: ['¡Ya me hubiera dormido en el sofá!', '¡Hasta el gato se aburrió!'],
    good: [
      '¡Este sofá era de mi abuela, y va como reina!', '¡El gato ni se despertó!', '¡Así, bien suavecito!',
      'Dan ganas de sentarse atrás, ¿verdad?', '¡Mi sofá nunca había paseado tan bonito!',
    ],
    wait: ['¡Aquí, con el sofá!', '¡Joven, el sofá no se sube solo!'],
    chatter: [
      'Este sofá era de mi tía.', 'El gato viene incluido.', 'Se llama Michi, no lo despierte.',
      'En ese sofá vi todo el mundial.', 'Hay monedas entre los cojines, no las agarre.', 'Lo compré a meses sin intereses.',
      '¿Usted cree que pase por la puerta?', 'Se hace cama si le jala de abajo.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const sofa = new THREE.Group();
    const fabHex = pickC(FABRIC);
    const fabric = mat(fabHex, 0.95);
    const cushionMat = mat(new THREE.Color(fabHex).lerp(new THREE.Color(0xfff4e6), 0.25).getHex(), 0.95);
    const wood = mat(0x6b4a33, 0.6);
    const W = 2.7; // the van bed is 1.9 wide: it sticks out on both sides
    const D = 0.95;
    const B = -0.36; // bottom of the frame = top of the bed walls (origin is the doll hip)

    // origin = doll hip; +z = front of the sofa (faces the camera)
    const frame = new THREE.Mesh(new RoundedBoxGeometry(W, 0.3, D, 2, 0.08), fabric);
    frame.position.y = B + 0.15;
    const back = new THREE.Mesh(new RoundedBoxGeometry(W - 0.3, 0.62, 0.26, 2, 0.1), fabric);
    back.position.set(0, B + 0.6, -D / 2 + 0.13);
    sofa.add(frame, back);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.52, D, 2, 0.12), fabric);
      arm.position.set(s * (W / 2 - 0.15), B + 0.42, 0);
      sofa.add(arm);
      for (const z of [-0.36, 0.36]) {
        // little legs dangling in the air past the bed walls
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.028, 0.14, 8), wood);
        leg.position.set(s * (W / 2 - 0.12), B - 0.07, z);
        sofa.add(leg);
      }
    }
    // back cushions (fixed) and seat cushions (bouncy)
    const cw = (W - 0.62) / 3;
    const seats: THREE.Group[] = [];
    for (let k = -1; k <= 1; k++) {
      const bc = new THREE.Mesh(new RoundedBoxGeometry(cw - 0.03, 0.46, 0.2, 2, 0.09), cushionMat);
      bc.position.set(k * cw, B + 0.6, -D / 2 + 0.33);
      bc.rotation.x = -0.12;
      const g = new THREE.Group();
      g.position.set(k * cw, B + 0.3, 0.08);
      const seat = new THREE.Mesh(new RoundedBoxGeometry(cw - 0.03, 0.18, D - 0.36, 2, 0.08), cushionMat);
      seat.position.y = 0.09;
      g.add(seat);
      sofa.add(bc, g);
      seats.push(g);
    }
    // throw pillows leaning on the arms, pivoting at their bottom
    const pillows: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const p = new THREE.Group();
      p.position.set(s * (W / 2 - 0.45), B + 0.48, -0.12);
      const pm = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.36, 0.13, 2, 0.06), mat(pickC(RIBBON), 0.9));
      pm.position.y = 0.17;
      p.rotation.set(-0.2, 0, s * 0.25);
      p.add(pm);
      sofa.add(p);
      pillows.push(p);
    }

    // the cat: a sleeping loaf on the right seat cushion
    const catHex = pickC(CATS);
    const catMat = mat(catHex, 0.9);
    const catInk = new THREE.MeshStandardMaterial({ color: catHex === 0x3a3434 ? 0xf2efe8 : 0x241c1c, roughness: 0.4 });
    const cat = new THREE.Group();
    const catBody = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 9), catMat);
    catBody.scale.set(1.25, 0.72, 1);
    catBody.position.y = 0.11;
    const catHead = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), catMat);
    catHead.position.set(0, 0.17, 0.15);
    cat.add(catBody, catHead);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 4), catMat);
      ear.position.set(s * 0.055, 0.27, 0.14);
      ear.rotation.z = -s * 0.25;
      cat.add(ear);
    }
    const shut: THREE.Mesh[] = [];
    const open: THREE.Mesh[] = [];
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.01), catInk);
      c.position.set(s * 0.04, 0.18, 0.245);
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), catInk);
      o.position.set(s * 0.04, 0.185, 0.24);
      o.visible = false;
      cat.add(c, o);
      shut.push(c);
      open.push(o);
    }
    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 6, 14, Math.PI * 1.1), catMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0.02, 0.05, 0);
    cat.add(tail);
    cat.position.set(0, 0.18, 0);
    cat.rotation.y = -0.4;
    seats[2].add(cat);
    root.add(sofa);

    const seatY = seats.map(() => new Spring1());
    const seatR = seats.map(() => new Spring1());
    const flop = pillows.map(() => new Spring1());
    const catY = new Spring1();
    let lastImpact = 0;
    let awake = 0;
    const pending: { k: number; t: number; v: number }[] = [];
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        // a hit: each seat cushion jumps, a moment apart, and the cat wakes up and leaps
        const hit = i.impact - lastImpact;
        lastImpact = i.impact;
        if (hit > 0.08) {
          seats.forEach((_, k) => pending.push({ k, t: Math.random() * 0.12, v: 2 + hit * 5 + Math.random() * 1.5 }));
          catY.v += 3 + hit * 6;
          awake = 1.6;
        }
        for (let n = pending.length - 1; n >= 0; n--) {
          const p = pending[n];
          p.t -= i.dt;
          if (p.t <= 0) {
            seatY[p.k].v += p.v;
            seatR[p.k].v += (Math.random() - 0.5) * p.v * 3;
            pending.splice(n, 1);
          }
        }
        seats.forEach((g, k) => {
          seatY[k].step(0, 90, 4, dt);
          seatR[k].step(0, 70, 4, dt);
          g.position.y = B + 0.3 + Math.max(-0.05, seatY[k].x);
          g.rotation.z = seatR[k].x * 0.3;
          g.rotation.x = -seatR[k].x * 0.15;
          g.scale.set(1 + i.squash * 0.15, 1 - i.squash * 0.7, 1);
        });
        // throw pillows flop with the sideways sway, and fall over a bit on hits
        pillows.forEach((p, k) => {
          const s = k === 0 ? -1 : 1;
          flop[k].step(THREE.MathUtils.clamp(-i.sway.x * 0.18, -0.9, 0.9) + i.impact * s * 0.6, 40, 3, dt);
          p.rotation.z = s * 0.25 + flop[k].x;
        });
        // cat: asleep and breathing; on a hit, eyes open and it leaps
        catY.step(0, 60, 4, dt);
        cat.position.y = 0.18 + Math.max(0, catY.x);
        awake -= i.dt;
        const isAwake = awake > 0;
        shut.forEach((m) => (m.visible = !isAwake));
        open.forEach((m) => (m.visible = isAwake));
        catBody.scale.set(1.25, 0.72 + (isAwake ? 0.25 : Math.sin(i.t * 2) * 0.03), 1);
        tail.rotation.z = isAwake ? Math.sin(i.t * 18) * 0.5 : Math.sin(i.t * 1.5) * 0.15;
        // heavy sofa: it sags wide rather than squashing
        sofa.scale.set(1 + i.squash * 0.08, 1 - i.squash * 0.25, 1);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Wedding cake, three tiers: each tier rides on the one below with its own lag, so the cake leans
// like jelly in the curves; the bride and groom on top wobble, hop on bumps and bump into each other.

const FROSTING = [0xfff6e8, 0xf9d3dc, 0xd4f0e4, 0xe4d8f6];
const CAKE_RIB = [0xe8665c, 0x2bb3b1, 0xf2c14e, 0xf2a2b8];
const CAKE_TIERS = [
  { r: 0.62, h: 0.36, n: 10 },
  { r: 0.46, h: 0.32, n: 8 },
  { r: 0.3, h: 0.28, n: 6 },
];

export const CAKE: ItemDef = {
  id: 'cake',
  label: 'pastel de bodas',
  n: 'pastel',
  el: 'el pastel',
  doll: CAKE_DOLL,
  r: 0.75,
  weight: 0.4,
  props: { weight: 3, volume: 5, fragile: 10, cog: 8 },
  rope: { x: 0.63, y: -0.1 },
  sfx: (a, kind, s) => (kind === 'hit' || kind === 'land' ? a.squish(s) : a.bells(s)),
  lines: {
    board: ['¡Despacito, que es de tres pisos!', '¡La boda es a las seis!', '¡Que no se despeinen los novios!', '¡Tres pisos, y sí caben!'],
    air: ['¡El pastel no vuela, joven!', '¡Los novios, los novios!', '¡Pastel volador!', '¡Se va a hacer malteada!'],
    crash: ['¡El betún!', '¡Se ladeó el segundo piso!', '¡Ay, los novios!', '¡Ahora es de dos pisos!'],
    brake: ['¡Se me recorrió el piso de arriba!', '¡Los novios se dieron un beso a fuerzas!'],
    land: ['¡¿Siguen parados los novios?!', '¡Uff, aguantó el betún!'],
    late: ['¡Ya se casaron sin pastel!', '¡Los invitados ya se comieron los totopos!'],
    wait: ['¡Aquí, con el pastel!', '¡Joven, que se derrite!'],
    good: [
      '¡Va derechito, como los novios al altar!', '¡Ni una gota de betún fuera de lugar!', '¡Así, que lleguen enteritos!',
      '¡Mi comadre va a llorar de bonito!',
    ],
    chatter: [
      'Son tres pisos: uno por cada suegra.', 'Es de tres leches, ¿eh?', 'Los novios se conocieron en una mudanza.',
      'El de arriba es de fresa.', 'Si llega entero, le guardo una rebanada.', 'Me desvelé toda la noche haciéndolo.',
      '¿Usted cree que la novia diga que sí?', 'El muñequito del novio es igualito a mi sobrino.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const frost = mat(pickC(FROSTING), 0.7);
    const ribbon = mat(pickC(CAKE_RIB), 0.6);
    const pearl = new THREE.MeshStandardMaterial({ color: 0xfffbf2, roughness: 0.35 });
    const rose = mat(pickC([0xf27a8a, 0xf2a2b8, 0xe8665c]), 0.6);
    const B = -CAKE_DOLL.standH; // the bed floor (origin = doll hip)
    const board = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.05, 18), new THREE.MeshStandardMaterial({ color: 0xd9dde4, roughness: 0.3, metalness: 0.5 }));
    board.position.y = B + 0.025;
    root.add(board);

    // each tier's pivot = the centre of its bottom, sitting on the top of the one below
    const tiers: THREE.Group[] = [];
    let parent: THREE.Object3D = root;
    CAKE_TIERS.forEach((T, k) => {
      const g = new THREE.Group();
      g.position.y = k === 0 ? B + 0.05 : CAKE_TIERS[k - 1].h;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(T.r, T.r, T.h, 18), frost);
      body.position.y = T.h / 2;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(T.r + 0.012, T.r + 0.012, 0.06, 18, 1, true), ribbon);
      band.position.y = 0.07;
      const beads: THREE.BufferGeometry[] = [];
      for (let j = 0; j < T.n; j++) {
        const a = (j / T.n) * Math.PI * 2;
        beads.push(new THREE.SphereGeometry(0.04, 5, 3).translate(Math.cos(a) * (T.r - 0.03), T.h, Math.sin(a) * (T.r - 0.03)));
      }
      const pearls = new THREE.Mesh(mergeGeometries(beads), pearl);
      beads.forEach((b) => b.dispose());
      // a sugar rose on the front of every tier (toward the camera)
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), rose);
      flower.position.set(0.08 * (k - 1), T.h * 0.55, T.r + 0.01);
      flower.scale.z = 0.6;
      g.add(body, band, pearls, flower);
      parent.add(g);
      tiers.push(g);
      parent = g;
    });

    // the bride and groom (way bigger than real toppers: you have to see them sway)
    const white = mat(0xfffdf8, 0.6);
    const black = mat(0x2a2630, 0.5);
    const skin = mat(pickC([0xf2c7a5, 0xd9a27a, 0xa8714f]), 0.7);
    const bride = new THREE.Group();
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 12), white);
    skirt.position.y = 0.12;
    const bTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.1, 8), white);
    bTorso.position.y = 0.28;
    const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin);
    bHead.position.y = 0.38;
    const veil = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 8), white);
    veil.position.set(0, 0.37, -0.03);
    const bouquet = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), rose);
    bouquet.position.set(0, 0.24, 0.06);
    bride.add(skirt, bTorso, bHead, veil, bouquet);
    const groom = new THREE.Group();
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8), black);
    legs.position.y = 0.08;
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.16, 8), black);
    coat.position.y = 0.24;
    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.02), white);
    shirt.position.set(0, 0.26, 0.058);
    const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin);
    gHead.position.y = 0.38;
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 10), black);
    hat.position.y = 0.46;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 12), black);
    brim.position.y = 0.425;
    groom.add(legs, coat, shirt, gHead, hat, brim);
    const top = CAKE_TIERS[2].h;
    bride.position.set(0.09, top, 0.02);
    groom.position.set(-0.09, top, 0.02);
    tiers[2].add(bride, groom);
    const couple = [bride, groom];

    const sx = tiers.map(() => new Spring1());
    const sz = tiers.map(() => new Spring1());
    const jig = tiers.map(() => new Spring1());
    const lean = couple.map(() => ({ x: new Spring1(), z: new Spring1(), hop: new Spring1() }));
    let lastImpact = 0;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const hit = i.impact - lastImpact;
        lastImpact = i.impact;
        const C = THREE.MathUtils.clamp;
        tiers.forEach((g, k) => {
          // the upper tiers lag behind more (and swing slower): the cake leans progressively
          const f = 0.02 * (k + 1);
          if (hit > 0.08) {
            sx[k].v += (Math.random() - 0.5) * hit * 1.5;
            sz[k].v += (Math.random() - 0.5) * hit * 1.5;
            jig[k].v += hit * (4 + k * 2);
          }
          sx[k].step(C(-i.sway.x * f, -0.1, 0.1), 80 - k * 15, 3.2, dt);
          sz[k].step(C(-i.sway.z * f, -0.1, 0.1), 80 - k * 15, 3.2, dt);
          jig[k].step(0, 120, 5, dt);
          g.position.x = sx[k].x;
          g.position.z = sz[k].x;
          g.rotation.set(sz[k].x * 1.4, 0, -sx[k].x * 1.4);
          const j = C(jig[k].x + i.squash * 0.5, -0.25, 0.3);
          g.scale.set(1 + j * 0.3, 1 - j * 0.6, 1 + j * 0.3);
        });
        couple.forEach((p, k) => {
          const L = lean[k];
          if (hit > 0.08) {
            L.hop.v += 1.5 + hit * 3 + Math.random();
            L.x.v += (Math.random() - 0.5) * hit * 6;
          }
          L.x.step(C(-i.sway.x * 0.14, -0.7, 0.7), 40 + k * 8, 2, dt);
          L.z.step(C(-i.sway.z * 0.14, -0.7, 0.7), 40 + k * 8, 2, dt);
          L.hop.step(0, 90, 5, dt);
          p.rotation.set(L.z.x, 0, -L.x.x);
          p.position.y = top + Math.max(0, L.hop.x * 0.15);
        });
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Giant fishbowl: the water stays level with the world and sloshes (a spherical cap turned about the
// bowl's centre, so it always fits the glass); Goyo the goldfish swims laps and panics on bumps;
// hard hits splash droplets out of the top.

const FISH = [0xf28c28, 0xf26b3a, 0xf7c03a, 0xf2f0ea];

export const BOWL: ItemDef = {
  id: 'bowl',
  label: 'pecera gigante',
  n: 'pecera',
  el: 'la pecera',
  doll: BOWL_DOLL,
  r: 0.65,
  weight: 0.35,
  props: { weight: 6, volume: 5, fragile: 10, cog: 5 },
  rope: { x: 0.56, y: 0.3 },
  sfx: (a, kind, s) => a.bloop(s, kind === 'hit' || kind === 'land'),
  lines: {
    board: ['¡Cuidado, que se salpica!', '¡Goyo, ya nos vamos!', '¡Que no se derrame el agua!', '¡El agua sí cabe, Goyo también!'],
    air: ['¡Goyo está volando!', '¡Pez volador!', '¡El agua, el agua!', '¡Goyo nunca había visto el cielo!'],
    crash: ['¡Me salpicó!', '¡Goyo se asustó!', '¡Ya se salió la mitad del agua!', '¡Mi pescadito!'],
    brake: ['¡Hizo olas!', '¡Goyo se pegó al vidrio!'],
    land: ['¡¿Goyo sigue ahí?!', '¡Ay, maremoto!'],
    late: ['¡Goyo ya se aburrió de dar vueltas!', '¡Hasta el pez se quedó dormido!'],
    wait: ['¡Aquí, con la pecera!', '¡Joven, el pez no espera!'],
    good: ['¡Ni una ola!', '¡Goyo va tranquilito!', '¡Así, que no se maree Goyo!', '¡El agua ni se mueve!'],
    chatter: [
      'El pez se llama Goyo.', 'Goyo tiene memoria de tres segundos: ya se le olvidó usted.', 'Es su primer viaje en camioneta.',
      'Lo saqué en la feria, junto con el oso de mi vecina.', 'Le cambio el agua los domingos.', 'Goyo es más listo de lo que parece.',
      '¿Los peces se marean?', 'Le traje su castillito.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const B = -BOWL_DOLL.standH;
    const R = 0.55;
    const C = B + 0.1 + R; // bowl centre
    const OPEN = 0.62; // opening half-angle from the top
    const wood = mat(0x8a5a3a, 0.6);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.14, 20), wood);
    stand.position.y = B + 0.07;
    root.add(stand);

    const glass = new THREE.MeshStandardMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide });
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(R, 22, 12, 0, Math.PI * 2, OPEN, Math.PI - OPEN), glass);
    bowl.position.y = C;
    bowl.renderOrder = 2;
    const lip = new THREE.Mesh(new THREE.TorusGeometry(R * Math.sin(OPEN), 0.03, 6, 28), mat(0xbfe9f7, 0.3));
    lip.rotation.x = Math.PI / 2;
    lip.position.y = C + R * Math.cos(OPEN);
    root.add(bowl, lip);

    // the bottom: pink gravel, a little castle, two weeds
    const bottom = C - R;
    const gravel = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 6), mat(0xf2a2b8, 0.9));
    gravel.scale.y = 0.2;
    gravel.position.y = bottom + 0.06;
    const castle = new THREE.Group();
    const keep = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.1), mat(0xe9d8b0, 0.8));
    keep.position.y = 0.065;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.09, 4), mat(0xe8665c, 0.7));
    roof.position.y = 0.175;
    roof.rotation.y = Math.PI / 4;
    castle.add(keep, roof);
    castle.position.set(0.1, bottom + 0.08, -0.08);
    root.add(gravel, castle);
    const weedMat = mat(0x4fb26a, 0.8);
    const weeds = [-0.12, -0.02].map((x, k) => {
      const w = new THREE.Group();
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.26 - k * 0.05, 5), weedMat);
      m.position.y = 0.13 - k * 0.025;
      w.add(m);
      w.position.set(x, bottom + 0.08, 0.05 - k * 0.1);
      root.add(w);
      return w;
    });

    // the water: a cap of a sphere a bit smaller than the glass, cut flat SURF above the centre
    const SURF = 0.18;
    const RW = R - 0.02;
    const cut = Math.acos(SURF / RW);
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x5cc6e8, transparent: true, opacity: 0.45, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide });
    const surfMat = new THREE.MeshStandardMaterial({ color: 0xa8e8f7, transparent: true, opacity: 0.6, roughness: 0.15, depthWrite: false, side: THREE.DoubleSide });
    const water = new THREE.Group();
    water.position.y = C;
    const body = new THREE.Mesh(new THREE.SphereGeometry(RW, 18, 8, 0, Math.PI * 2, cut, Math.PI - cut), waterMat);
    const surf = new THREE.Mesh(new THREE.CircleGeometry(RW * Math.sin(cut), 18).rotateX(-Math.PI / 2), surfMat);
    surf.position.y = SURF;
    body.renderOrder = surf.renderOrder = 1;
    water.add(body, surf);
    root.add(water);

    // Goyo
    const fishMat = mat(pickC(FISH), 0.5);
    const fish = new THREE.Group();
    const fBody = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), fishMat);
    fBody.scale.set(1.5, 1, 0.75);
    const tail = new THREE.Group();
    const tailM = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.11, 4), fishMat);
    tailM.rotation.z = -Math.PI / 2;
    tailM.position.x = -0.05;
    tailM.scale.z = 0.3;
    tail.add(tailM);
    tail.position.x = -0.1;
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 4), fishMat);
    fin.position.set(0, 0.085, 0);
    fin.scale.z = 0.3;
    fish.add(fBody, tail, fin);
    const eyeW = mat(0xffffff, 0.3);
    const eyeB = new THREE.MeshStandardMaterial({ color: 0x1c1820, roughness: 0.3 });
    const eyes: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Group();
      const w = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), eyeW);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 4), eyeB);
      p.position.set(0.008, 0, 0.022 * s);
      e.add(w, p);
      e.position.set(0.07, 0.025, 0.045 * s);
      fish.add(e);
      eyes.push(e);
    }
    water.add(fish);

    // bubbles from the castle (in the water, so they stop at its surface)
    const bubMat = mat(0xeaffff, 0.2);
    const bubbles = [0, 1, 2].map((k) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.02 + k * 0.006, 6, 4), bubMat);
      water.add(b);
      return b;
    });
    // splash droplets (item space)
    const dropMat = mat(0x7fd6ef, 0.2);
    const drops = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), dropMat);
      m.visible = false;
      root.add(m);
      return { m, v: new THREE.Vector3(), life: 0 };
    });

    const wx = new Spring1();
    const wz = new Spring1();
    const dir = new THREE.Vector3();
    const Y = new THREE.Vector3(0, 1, 0);
    let lastImpact = 0;
    let scared = 0;
    let lap = Math.random() * 6;
    let lapDir = 1;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const hit = i.impact - lastImpact;
        lastImpact = i.impact;
        // water: level with the world, sloshing against the bowl's motion
        if (hit > 0.08) {
          wx.v += (Math.random() - 0.5) * hit * 4;
          wz.v += (Math.random() - 0.5) * hit * 4;
        }
        wx.step(i.up.x - i.sway.x * 0.1, 45, 2.2, dt);
        wz.step(i.up.z - i.sway.z * 0.1, 45, 2.2, dt);
        dir.set(wx.x, Math.max(0.3, i.up.y), wz.x).normalize();
        if (dir.y < Math.cos(0.55)) {
          const h = Math.sin(0.55) / Math.hypot(dir.x, dir.z);
          dir.set(dir.x * h, Math.cos(0.55), dir.z * h);
        }
        water.quaternion.setFromUnitVectors(Y, dir);
        // Goyo: calm laps; a bump scares him: wide eyes, fast and the other way round
        if (hit > 0.08) {
          scared = 1.5 + hit * 2;
          if (Math.random() < 0.6) lapDir = -lapDir;
        }
        scared -= i.dt;
        const fear = scared > 0;
        lap += lapDir * dt * (fear ? 4.5 : 0.9);
        const rr = fear ? 0.2 + Math.sin(i.t * 9) * 0.05 : 0.22;
        fish.position.set(Math.cos(lap) * rr, -0.1 + Math.sin(i.t * (fear ? 6 : 1.3)) * (fear ? 0.07 : 0.04), Math.sin(lap) * rr);
        fish.rotation.y = -(lap + (lapDir * Math.PI) / 2);
        tail.rotation.y = Math.sin(i.t * (fear ? 30 : 8)) * 0.5;
        for (const e of eyes) e.scale.setScalar(fear ? 1.6 : 1);
        weeds.forEach((w, k) => {
          w.rotation.z = Math.sin(i.t * 1.8 + k) * 0.15 + (wx.x - i.up.x) * 1.5;
          w.rotation.x = -(wz.x - i.up.z) * 1.5;
        });
        bubbles.forEach((b, k) => {
          const u = (i.t * 0.35 + k / 3) % 1;
          b.position.set(0.1 + Math.sin(i.t * 3 + k) * 0.02, -R + 0.2 + u * (SURF + R - 0.22), -0.08);
        });
        // splash
        if (hit > 0.12) {
          const n = Math.min(drops.length, 3 + Math.round(hit * 8));
          let made = 0;
          for (const d of drops) {
            if (d.life > 0 || made >= n) continue;
            made++;
            const a = Math.random() * Math.PI * 2;
            const rr2 = Math.random() * 0.25;
            d.m.position.set(Math.cos(a) * rr2, C + SURF + 0.05, Math.sin(a) * rr2);
            d.v.set(Math.cos(a) * (0.6 + Math.random()), 1.8 + Math.random() * 1.6 + hit * 1.5, Math.sin(a) * (0.6 + Math.random()));
            d.life = 0.6 + Math.random() * 0.3;
            d.m.visible = true;
          }
        }
        for (const d of drops) {
          if (d.life <= 0) continue;
          d.life -= i.dt;
          d.v.y -= 9 * dt;
          d.m.position.addScaledVector(d.v, dt);
          d.m.scale.setScalar(Math.min(1, d.life * 3));
          if (d.life <= 0) d.m.visible = false;
        }
        root.scale.set(1 + i.squash * 0.06, 1 - i.squash * 0.12, 1 + i.squash * 0.06);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Retro fridge: tall, heavy and rounded. The latch gives way in the curves and on hard starts: the
// door swings open (the little light comes on, the jello wobbles inside) and slams shut again;
// the freezer door pops open on bumps.

const FRIDGE_PAINT = [0x9fdcc8, 0xf4b6c2, 0xf7e08f, 0x9cc9ea, 0xfff4e2];

export const FRIDGE: ItemDef = {
  id: 'fridge',
  label: 'refrigerador retro',
  n: 'refri',
  el: 'el refri',
  doll: FRIDGE_DOLL,
  r: 0.6,
  weight: 0.8,
  props: { weight: 9, volume: 7, fragile: 7, cog: 9 },
  rope: { x: 0.42, y: 0.2 },
  sfx: (a, kind, s) => (kind === 'air' ? a.clink(0.15) : a.clunk(kind === 'board' ? 0.5 : s)),
  lines: {
    board: ['¡Que no se abra la puerta!', '¡Adentro va la gelatina!', '¡Amárrelo bien, es de los de antes!', '¡Sí cabe, ya lo medí!'],
    air: ['¡Refri volador!', '¡Se van a salir los huevos!', '¡Ya se abrió, ya se abrió!'],
    crash: ['¡La gelatina!', '¡Se abolló!', '¡Los huevos!', '¡Mi refri de colección!'],
    brake: ['¡Se abrió la puerta!', '¡Se recorrió la leche!'],
    land: ['¡¿Siguen enteros los huevos?!', '¡Ay, el congelador!'],
    late: ['¡Ya se descongeló todo!', '¡La gelatina ya es agua!'],
    wait: ['¡Aquí, con el refri!', '¡Joven, que se calienta!'],
    good: [
      '¡Ni se abrió la puerta!', '¡La gelatina va temblando de gusto!', '¡Así, fresquecito!',
      'Es de los de antes, ¡y usted maneja como los de antes!',
    ],
    chatter: [
      'Este refri tiene más años que yo.', 'Adentro va la gelatina de mi suegra.', 'Ya no los hacen así.',
      'Hace un ruidito, pero enfría bien.', 'Tiene imanes de todas las playas.', 'No lo vaya a abrir, que se sale el frío.',
      'Era de mi abuelita, ¡todavía tiene su leche!', '¿Usted sabe si la lucecita se apaga al cerrar?',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const paint = mat(pickC(FRIDGE_PAINT), 0.55);
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe4e8ee, roughness: 0.25, metalness: 0.6 });
    const liner = new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.6, emissive: 0xfff0c0, emissiveIntensity: 0 });
    const W = 0.82, H = 1.62, D = 0.72, T = 0.06;
    const y0 = -FRIDGE_DOLL.standH + 0.08; // on its feet
    const FZ = 0.42; // freezer height at the top
    const split = y0 + H - FZ;
    const rb = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.03) => {
      const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 1, r), m);
      o.position.set(x, y, z);
      return o;
    };
    // the shell: a back block and four walls around the open front, a divider under the freezer
    const zw = 0.12, dw = 0.48; // walls' centre and depth (front at D/2)
    root.add(
      rb(W, H, 0.3, paint, 0, y0 + H / 2, -D / 2 + 0.15, 0.1),
      rb(T, H, dw, paint, -W / 2 + T / 2, y0 + H / 2, zw),
      rb(T, H, dw, paint, W / 2 - T / 2, y0 + H / 2, zw),
      rb(W, T, dw, paint, 0, y0 + H - T / 2, zw),
      rb(W, T, dw, paint, 0, y0 + T / 2, zw),
      rb(W, 0.04, dw, paint, 0, split, zw, 0.015),
    );
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * T, H - 2 * T), liner);
    back.position.set(0, y0 + H / 2, -0.055);
    root.add(back);
    for (const x of [-W / 2 + 0.1, W / 2 - 0.1]) for (const z of [-D / 2 + 0.1, D / 2 - 0.1]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.08, 8), chrome);
      foot.position.set(x, y0 - 0.04, z);
      root.add(foot);
    }
    // inside: two glass shelves, milk, salsa, eggs, the jello; ice and a popsicle in the freezer
    const shelfMat = mat(0xd6eef6, 0.2);
    const sh1 = y0 + 0.42, sh2 = y0 + 0.78;
    for (const y of [sh1, sh2]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(W - 2 * T, 0.02, 0.4), shelfMat);
      s.position.set(0, y, 0.12);
      root.add(s);
    }
    const milk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 10), mat(0xfbfbf6, 0.5));
    milk.position.set(-0.2, y0 + T + 0.12, 0.12);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 8), mat(0x3e6fd8, 0.5));
    cap.position.set(-0.2, y0 + T + 0.26, 0.12);
    const salsa = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.2, 8), mat(0xd8352a, 0.4));
    salsa.position.set(0.18, sh1 + 0.1, 0.1);
    root.add(milk, cap, salsa);
    const eggMat = mat(0xfff1dc, 0.7);
    for (let k = 0; k < 4; k++) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 5), eggMat);
      e.scale.y = 1.25;
      e.position.set(-0.22 + k * 0.08, sh2 + 0.045, 0.2);
      root.add(e);
    }
    const jello = new THREE.Group();
    const jMat = new THREE.MeshStandardMaterial({ color: pickC([0xf25c7a, 0x8fd14f, 0xf7a43a]), roughness: 0.15, transparent: true, opacity: 0.85 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), jMat);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.015, 16), mat(0xffffff, 0.4));
    jello.add(plate, dome);
    jello.position.set(0.02, sh1 + 0.018, 0.16);
    root.add(jello);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.25), mat(0xcfeefc, 0.2));
    ice.position.set(-0.12, split + 0.08, 0.08);
    const pop = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.16, 0.04, 1, 0.02), mat(0xf27a8a, 0.5));
    pop.position.set(0.2, split + 0.12, 0.12);
    pop.rotation.z = 0.5;
    root.add(ice, pop);

    // doors: hinged on the left (as seen from the camera), front at D/2
    const doorD = 0.07;
    const mkDoor = (h: number, y: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(-W / 2, y, D / 2);
      const panel = rb(W, h, doorD, paint, W / 2, h / 2, doorD / 2, 0.035);
      const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, h * 0.3, 3, 8), chrome);
      handle.position.set(W - 0.08, h * (y < split ? 0.78 : 0.4), doorD + 0.035);
      pivot.add(panel, handle);
      root.add(pivot);
      return pivot;
    };
    const door = mkDoor(H - FZ - 0.01, y0);
    const freezer = mkDoor(FZ - 0.01, split + 0.01);
    // on the main door: a rack with a bottle (seen when it swings), magnets and a chrome badge
    const rack = new THREE.Mesh(new THREE.BoxGeometry(W - 0.18, 0.05, 0.08), shelfMat);
    rack.position.set(W / 2, 0.55, -0.04);
    const soda = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), mat(0x4fb26a, 0.3));
    soda.position.set(W / 2 - 0.15, 0.63, -0.04);
    const badge = rb(0.22, 0.05, 0.012, chrome, W / 2, H - FZ - 0.12, doorD + 0.006, 0.02);
    door.add(rack, soda, badge);
    [0xe8665c, 0x2bb3b1, 0xf2c14e].forEach((c, k) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 10).rotateX(Math.PI / 2), mat(c, 0.5));
      m.position.set(0.22 + k * 0.12, 0.75 + (k % 2) * 0.1, doorD + 0.006);
      door.add(m);
    });

    const doorS = new Spring1();
    const frzS = new Spring1();
    const jig = new Spring1();
    const OPEN_MAX = 1.9;
    const hinge = (s: Spring1) => {
      if (s.x < 0) {
        s.x = 0;
        s.v = -s.v * 0.3; // slam
      } else if (s.x > OPEN_MAX) {
        s.x = OPEN_MAX;
        s.v = -s.v * 0.4;
      }
    };
    let lastImpact = 0;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const hit = i.impact - lastImpact;
        lastImpact = i.impact;
        // the latch holds the door shut until the curve (or the start) pulls hard enough
        const pull = Math.abs(i.sway.x) * 0.3 + Math.max(0, i.sway.z) * 0.3;
        const target = pull > 0.3 ? Math.min(OPEN_MAX, (pull - 0.3) * 3) : 0;
        if (hit > 0.08) {
          doorS.v += hit * 5;
          frzS.v += hit * 7 + Math.random() * 2;
          jig.v += hit * 6;
        }
        doorS.step(target, 14, 2.4, dt);
        frzS.step(0, 30, 3, dt);
        hinge(doorS);
        hinge(frzS);
        door.rotation.y = -doorS.x;
        freezer.rotation.y = -frzS.x;
        liner.emissiveIntensity = Math.min(1, Math.max(doorS.x, frzS.x) * 1.5) * 0.9;
        // the jello: never still
        jig.step(0, 160, 3, dt);
        const j = THREE.MathUtils.clamp(jig.x + i.sway.x * 0.02 + Math.sin(i.t * 17) * 0.02 * Math.min(1, Math.abs(i.sway.x)), -0.3, 0.3);
        jello.scale.set(1 + j * 0.4, 1 - j * 0.8, 1 + j * 0.4);
        jello.rotation.z = j * 0.6;
        root.scale.set(1, 1 - i.squash * 0.08, 1);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Old TV on legs: rabbit-ear antennas that whip in the curves and the jumps; a knock gives static and changes the
// channel (the knob turns, the picture rolls); a crochet doily and a little vase on top.

const TV_CASE = [0x8a5a3a, 0xa86f45, 0xe8665c, 0x2bb3b1, 0xf2c14e];
const TV_BARS = ['#f6f0e0', '#f2c14e', '#2bb3b1', '#8bd450', '#ff86b8', '#e8665c', '#3e6fd8'];

/** The picture: 64×48, drawn flat (three channels and the static between them). */
function tvScreen() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 48;
  const g = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.wrapT = THREE.RepeatWrapping;
  const img = g.createImageData(64, 48);
  const rect = (col: string, x: number, y: number, w: number, h: number) => ((g.fillStyle = col), g.fillRect(x, y, w, h));
  const disc = (col: string, x: number, y: number, r: number) => (g.beginPath(), g.arc(x, y, r, 0, Math.PI * 2), (g.fillStyle = col), g.fill());
  return {
    tex,
    show(ch: number) {
      if (ch === 0) {
        // colour bars
        TV_BARS.forEach((col, k) => rect(col, Math.floor((k * 64) / 7), 0, Math.ceil(64 / 7) + 1, 34));
        rect('#1d2a30', 0, 34, 64, 14);
        rect('#f6f0e0', 8, 38, 14, 6);
        rect('#3e6fd8', 30, 38, 10, 6);
      } else if (ch === 1) {
        // a sunset over the sea
        rect('#ff9a5a', 0, 0, 64, 12);
        rect('#ffc06a', 0, 12, 64, 10);
        rect('#ffe2a0', 0, 22, 64, 6);
        disc('#fff3da', 32, 28, 9);
        rect('#2bb3b1', 0, 28, 64, 20);
        for (let k = 0; k < 4; k++) rect('#bfeee6', 18 + (k % 2) * 6, 31 + k * 4, 28 - k * 4, 1);
      } else {
        // a luchador
        rect('#f2c14e', 0, 0, 64, 48);
        disc('#e8453c', 32, 26, 19);
        rect('#e8453c', 13, 26, 38, 22);
        for (const x of [24, 40]) {
          disc('#fff3da', x, 22, 6);
          disc('#1d2a30', x, 22, 2.5);
        }
        rect('#fff3da', 25, 34, 14, 5);
        rect('#1d2a30', 27, 35, 10, 2);
        rect('#fff3da', 31, 6, 2, 10);
      }
      tex.needsUpdate = true;
    },
    noise() {
      const d = img.data;
      for (let k = 0; k < d.length; k += 4) {
        const v = Math.random() < 0.5 ? 40 + Math.random() * 60 : 180 + Math.random() * 75;
        d[k] = d[k + 1] = d[k + 2] = v;
        d[k + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      tex.needsUpdate = true;
    },
  };
}

export const TV: ItemDef = {
  id: 'tv',
  label: 'televisión antigua',
  n: 'tele',
  el: 'la tele',
  doll: TV_DOLL,
  r: 0.6,
  weight: 0.45,
  props: { weight: 3, volume: 6, fragile: 10, cog: 6 },
  rope: { x: 0.5, y: 0.05 },
  sfx: (a, kind, s) => a.tvStatic(kind === 'board' ? 0.3 : kind === 'air' ? 0.4 : s),
  lines: {
    board: ['¡Es de bulbos, trátela bonito!', '¡Que no se muevan las antenas, que se va la señal!', '¡Sí cabe, es tele, no pantalla!'],
    air: ['¡Se fue la señal!', '¡Tele voladoraaa!', '¡Agarre la antena!'],
    crash: ['¡Ya se fue a rayitas!', '¡Péguele tantito, a ver si agarra!', '¡El cinescopio!', '¡Ahora solo agarra el canal de las caricaturas!'],
    brake: ['¡Se cambió de canal!', '¡Ya se perdió la novela!'],
    land: ['¿Todavía prende?', '¡Muévale a la antena!'],
    late: ['¡Ya me perdí el final de la novela!', '¡Ya empezó el partido!'],
    wait: ['¡Aquí, con la tele!', '¡Joven, la de las orejas de conejo!'],
    good: ['¡Ni se fue la imagen!', '¡Así se ve clarito!', '¡Con usted hasta agarra más canales!', '¡Va mejor que en mi sala!'],
    chatter: [
      'Esta tele aguantó tres mundiales.', 'Si se va la imagen, un golpecito y agarra.', 'Tiene su tapetito, no se lo quite.',
      'Las antenas las mejoré con papel aluminio.', 'No es plana, pero es de corazón.', 'Para que agarre bien, hay que tenerle fe.',
      'El florerito va encima, así es la tradición.', 'Usted nomás muévale tantito a la antena y verá cómo agarra.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const caseMat = mat(pickC(TV_CASE), 0.6);
    const dark = mat(0x2a2a2e, 0.5);
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9b45a, roughness: 0.35, metalness: 0.5 });
    const W = 1.0, H = 0.72, D = 0.62, LEG = 0.26;
    const y0 = -TV_DOLL.standH + 0.08, yb = y0 + LEG, top = yb + H;
    const rb = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.03) => {
      const o = new THREE.Mesh(r > 0.01 ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z);
      root.add(o);
      return o;
    };
    rb(W, H, D, caseMat, 0, yb + H / 2, 0, 0.07);
    // splayed legs
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, LEG + 0.04, 6), mat(0x4a3424, 0.6));
      leg.position.set(sx * (W / 2 - 0.12), y0 + LEG / 2, sz * (D / 2 - 0.1));
      leg.rotation.set(sz * 0.18, 0, -sx * 0.18);
      root.add(leg);
    }
    // the screen in its bezel (left), the speaker and the knobs (right)
    rb(0.68, 0.54, 0.06, dark, -0.13, yb + H / 2 + 0.02, D / 2, 0.08);
    const screen = tvScreen();
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.44), new THREE.MeshBasicMaterial({ map: screen.tex }));
    glass.position.set(-0.13, yb + H / 2 + 0.02, D / 2 + 0.032);
    glass.userData.noLooks = true;
    root.add(glass);
    rb(0.2, 0.3, 0.03, mat(0x5a3d29, 0.8), 0.36, yb + H / 2 + 0.12, D / 2, 0);
    for (let k = 0; k < 4; k++) rb(0.17, 0.018, 0.02, brass, 0.36, yb + H / 2 + 0.01 + k * 0.07, D / 2 + 0.02, 0);
    const knobs = [0.3, 0.42].map((x) => {
      const kn = new THREE.Group();
      kn.position.set(x, yb + 0.15, D / 2 + 0.02);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 10).rotateX(Math.PI / 2), brass);
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.04, 0.012), dark);
      tick.position.set(0, 0.022, 0.03);
      kn.add(body, tick);
      root.add(kn);
      return kn;
    });
    // the rabbit ears
    const base = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), dark);
    base.position.set(0.18, top, -0.1);
    root.add(base);
    const ears = [-1, 1].map((s) => {
      const p = new THREE.Group();
      p.position.set(0.18, top + 0.04, -0.1);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.78, 5), new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.3, metalness: 0.6 }));
      rod.position.y = 0.39;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), dark);
      tip.position.y = 0.78;
      p.add(rod, tip);
      root.add(p);
      return { p, s, x: new Spring1(), z: new Spring1() };
    });
    // a crochet doily and a vase with a flower
    const doily = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.008, 14), mat(0xfbf6ea, 0.95));
    doily.position.set(-0.22, top + 0.004, 0.04);
    const vase = new THREE.Group();
    vase.position.set(-0.22, top + 0.008, 0.04);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.16, 10), mat(0x2bb3b1, 0.35));
    pot.position.y = 0.08;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 4), mat(0x3f8a3c, 0.7));
    stem.position.y = 0.22;
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mat(0xff5fa2, 0.6));
    bloom.position.y = 0.31;
    bloom.scale.y = 0.7;
    vase.add(pot, stem, bloom);
    root.add(doily, vase);

    let ch = 0, staticT = 0, noiseT = 0, lastImpact = 0;
    screen.show(0);
    const roll = new Spring1();
    const vx = new Spring1(), vz = new Spring1();
    const C = THREE.MathUtils.clamp;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const hit = i.impact - lastImpact;
        lastImpact = i.impact;
        if (hit > 0.08) {
          // a knock: static, then the next channel; the picture rolls; the ears and the vase jump
          staticT = 0.25 + hit * 0.6;
          ch = (ch + 1) % 3;
          knobs[0].rotation.z -= 1.05;
          roll.v += 2 + hit * 6;
          for (const e of ears) (e.x.v += (Math.random() - 0.5) * hit * 16), (e.z.v += (Math.random() - 0.5) * hit * 12);
          vx.v += (Math.random() - 0.5) * hit * 8;
        }
        if (staticT > 0) {
          staticT -= dt;
          noiseT -= dt;
          if (noiseT <= 0) (noiseT = 0.05), screen.noise();
          if (staticT <= 0) screen.show(ch);
        }
        roll.step(0, 18, 3.5, dt);
        screen.tex.offset.y = roll.x;
        // the ears: long and whippy, each its own spring
        for (const e of ears) {
          e.x.step(C(-i.sway.x * 0.07, -0.6, 0.6), 50 + e.s * 6, 1.1, dt);
          e.z.step(C(i.sway.z * 0.06, -0.5, 0.5), 46 - e.s * 5, 1.1, dt);
          e.p.rotation.set(e.z.x, 0, e.s * 0.48 + e.x.x);
        }
        vx.step(C(-i.sway.x * 0.03, -0.35, 0.35), 70, 3, dt);
        vz.step(C(i.sway.z * 0.03, -0.35, 0.35), 70, 3, dt);
        vase.rotation.set(vz.x, 0, vx.x);
        root.scale.set(1, 1 - i.squash * 0.07, 1);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Moving boxes: a stack of three tied together, each lagging a little more than the one under it; the top one is
// open and the cat lives in it: it peeks out when the driving is calm and ducks on the bumps.

const CARDBOARD = [0xd9a066, 0xcf9a5e, 0xe0b07a];

export const BOXES: ItemDef = {
  id: 'boxes',
  label: 'cajas de mudanza',
  n: 'mudanza',
  el: 'la mudanza',
  doll: BOXES_DOLL,
  r: 0.6,
  weight: 0.5,
  props: { weight: 4, volume: 6, fragile: 3, cog: 7 },
  rope: { x: 0.48, y: 0.0 },
  sfx: (a, kind, s) => {
    if (kind !== 'air') a.cardboard(kind === 'board' ? 0.5 : s);
    const meowOdds = { hit: 0.45, air: 0.55, land: 0.3, board: 0.7 }[kind];
    if (Math.random() < meowOdds) setTimeout(() => a.meow(kind === 'hit'), kind === 'air' ? 0 : 200);
  },
  lines: {
    board: ['¡Todo cabe en una caja sabiéndolo acomodar!', '¡Con cuidado, que la de arriba va con sorpresa!', '¿Seguro que sí caben?', '¡Dice FRÁGIL, eh!'],
    air: ['¡Mis cajas!', '¡Michi, agárrate de la cinta!', '¡Que no se abran!'],
    crash: ['¡Ahí iban los platos!', '¡Se rompió algo, lo oí!', '¡Michi!', '¡La de los vasos!'],
    brake: ['¡La torre, la torre!', '¡Se recorrieron todas!'],
    land: ['¡¿El michi cayó parado?!', '¿Sigue todo en su caja?'],
    late: ['¡Ya me cobraron otro día de renta!', '¡El michi ya tiene hambre!'],
    wait: ['¡Aquí, con la mudanza!', '¡Joven, son poquitas cajas, sí caben!'],
    good: ['¡Ni se movieron!', '¡Mire, se asomó el michi, va contento!', '¡Así, que el gato ni se entere!', 'Usted acomoda mejor que mi suegra.'],
    chatter: [
      'El michi se metió solito, no lo saqué.', 'Son poquitas, nomás toda mi vida.', 'En la de abajo van los platos, creo.',
      'Todo lo que no cupo se lo quedó mi ex.', 'Le puse FRÁGIL a todas, por si acaso.', 'Mi casero no sabe del gato, eh.',
      'Llevo tres mudanzas este año.', 'En la que menos se espera, ahí cabe todo.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const tape = mat(0xe8c98e, 0.4);
    const ink = mat(0x3a2e28, 0.8);
    const y0 = -BOXES_DOLL.standH + 0.08;
    // [w, h, d, yaw]
    const SIZES: [number, number, number, number][] = [[0.92, 0.5, 0.72, 0], [0.8, 0.42, 0.64, 0.1], [0.7, 0.4, 0.58, -0.07]];
    const boxes: THREE.Group[] = [];
    let parent: THREE.Object3D = root;
    SIZES.forEach(([w, h, d, yaw], k) => {
      const g = new THREE.Group();
      g.position.y = k === 0 ? y0 : SIZES[k - 1][1];
      g.rotation.y = yaw;
      parent.add(g);
      const card = mat(pickC(CARDBOARD), 0.95);
      const add = (o: THREE.Mesh, x: number, yy: number, z: number) => (o.position.set(x, yy, z), g.add(o), o);
      const open = k === SIZES.length - 1;
      if (!open) {
        add(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 1, 0.02), card), 0, h / 2, 0);
        add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.006, d + 0.01), tape), 0, h + 0.003, 0);
      } else {
        // open on top: a floor and four walls, the flaps folded out
        const T = 0.025;
        add(new THREE.Mesh(new THREE.BoxGeometry(w, T, d), card), 0, T / 2, 0);
        for (const s of [-1, 1]) {
          add(new THREE.Mesh(new THREE.BoxGeometry(T, h, d), card), s * (w / 2 - T / 2), h / 2, 0);
          add(new THREE.Mesh(new THREE.BoxGeometry(w, h, T), card), 0, h / 2, s * (d / 2 - T / 2));
        }
      }
      // tape down the front, a FRÁGIL sticker (red), a marker scribble
      add(new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.006), tape), 0, h / 2, d / 2 + 0.004);
      if (k !== 1) add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.006), mat(0xe8453c, 0.6)), -w / 2 + 0.17, h * 0.62, d / 2 + 0.006);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.006), ink), w / 2 - 0.2, h * 0.7, d / 2 + 0.006);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.006), ink), w / 2 - 0.23, h * 0.55, d / 2 + 0.006);
      boxes.push(g);
      parent = g;
    });
    const [tw, th, td] = SIZES[2];
    const topBox = boxes[2];
    // the flaps, hinged on the top edges and folded out
    const flapMat = mat(CARDBOARD[0], 0.95);
    const flaps = [
      { len: td / 2, w: tw, x: 0, z: td / 2, ry: 0 },
      { len: td / 2, w: tw, x: 0, z: -td / 2, ry: Math.PI },
      { len: tw / 2, w: td, x: tw / 2, z: 0, ry: Math.PI / 2 },
      { len: tw / 2, w: td, x: -tw / 2, z: 0, ry: -Math.PI / 2 },
    ].map((f) => {
      const p = new THREE.Group();
      p.position.set(f.x, th, f.z);
      p.rotation.y = f.ry;
      const hinge = new THREE.Group();
      p.add(hinge);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(f.w - 0.02, 0.02, f.len * 0.95), flapMat);
      leaf.position.z = (f.len * 0.95) / 2;
      hinge.add(leaf);
      topBox.add(p);
      return { hinge, s: new Spring1() };
    });
    // the cat (sofa's palette): head, ears, eyes, muzzle, two paws on the rim
    const fur = mat(pickC(CATS), 0.9);
    const cat = new THREE.Group();
    const head = new THREE.Group();
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 9), fur);
    skull.scale.set(1.1, 0.92, 1);
    head.add(skull);
    const ears = [-1, 1].map((s) => {
      const e = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 4), fur);
      e.position.set(s * 0.085, 0.11, -0.01);
      e.rotation.z = -s * 0.35;
      head.add(e);
      return e;
    });
    const black = mat(0x1d1d22, 0.4);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), black);
      eye.position.set(s * 0.05, 0.02, 0.115);
      head.add(eye);
    }
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mat(0xfff6ec, 0.9));
    muzzle.scale.set(1.2, 0.7, 0.7);
    muzzle.position.set(0, -0.045, 0.1);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), mat(0xf28aa0, 0.5));
    nose.position.set(0, -0.02, 0.14);
    head.add(muzzle, nose);
    const paws = [-1, 1].map((s) => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), fur);
      p.scale.set(1, 0.7, 1.3);
      p.position.set(s * 0.07, -0.12, 0.13);
      cat.add(p);
      return p;
    });
    cat.add(head);
    cat.position.set(0.05, 0, td / 2 - 0.16);
    topBox.add(cat);
    const HIDE = th - 0.2, PEEK = th + 0.12;
    cat.position.y = HIDE;

    const sx = boxes.map(() => new Spring1()), sz = boxes.map(() => new Spring1());
    const peek = new Spring1();
    peek.x = HIDE;
    let calm = 0, lastImpact = 0, twitchT = 1;
    const C = THREE.MathUtils.clamp;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const hit = i.impact - lastImpact;
        lastImpact = i.impact;
        boxes.forEach((g, k) => {
          // each box slides and leans a little more than the one under it
          const f = 0.012 * (k + 1);
          if (hit > 0.08) (sx[k].v += (Math.random() - 0.5) * hit * 1.2), (sz[k].v += (Math.random() - 0.5) * hit * 1.2);
          sx[k].step(C(-i.sway.x * f, -0.06, 0.06), 110 - k * 20, 4, dt);
          sz[k].step(C(-i.sway.z * f, -0.06, 0.06), 110 - k * 20, 4, dt);
          g.position.x = sx[k].x;
          g.position.z = sz[k].x;
          g.rotation.x = sz[k].x * 1.2;
          g.rotation.z = -sx[k].x * 1.2;
        });
        flaps.forEach((f, k) => {
          if (hit > 0.08) f.s.v += (Math.random() * 0.5 + 0.5) * hit * 10;
          const swing = k < 2 ? -i.sway.z * (k === 0 ? 1 : -1) : -i.sway.x * (k === 2 ? 1 : -1);
          f.s.step(C(swing * 0.04, -0.4, 0.4), 60, 2, dt);
          f.hinge.rotation.x = -0.7 + f.s.x + Math.max(0, i.squash) * 0.6; // (standing up and out)
        });
        // the cat: comes up after a while of calm driving, ducks at once on a bump or a hard swing
        const rough = Math.hypot(i.sway.x, i.sway.z) > 1.6 || i.impact > 0.15;
        calm = rough ? 0 : calm + dt;
        if (hit > 0.08) peek.v -= 3;
        peek.step(calm > 1.2 ? PEEK : HIDE, rough ? 260 : 90, rough ? 24 : 9, dt);
        cat.position.y = peek.x;
        const up = C((peek.x - HIDE) / (PEEK - HIDE), 0, 1);
        head.rotation.y = Math.sin(i.t * 0.7) * 0.6 * up;
        head.rotation.z = Math.sin(i.t * 0.45 + 1) * 0.15 * up;
        for (const p of paws) p.visible = up > 0.6;
        twitchT -= dt;
        if (twitchT <= 0) (twitchT = 0.6 + Math.random() * 2.5), (ears[Math.random() < 0.5 ? 0 : 1].rotation.x = -0.5);
        for (const e of ears) e.rotation.x *= Math.exp(-dt * 10);
        root.scale.set(1, 1 - i.squash * 0.1, 1);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Giant potted plant (Clotilde): a terracotta pot and big leaves on long stems, each swinging on its own spring
// (the tall ones lag more); they flop down on landings and shake on bumps.

export const PLANT: ItemDef = {
  id: 'plant',
  label: 'planta gigante',
  n: 'planta',
  el: 'la planta',
  doll: PLANT_DOLL,
  r: 0.55,
  weight: 0.4,
  props: { weight: 7, volume: 5, fragile: 8, cog: 7 },
  rope: { x: 0.36, y: -0.1 },
  sfx: (a, kind, s) => a.rustle(kind === 'board' ? 0.5 : s),
  lines: {
    board: ['¡Cuidado con las hojas, que es delicada!', '¡Sí cabe, nomás dóblele tantito las hojas… no, mejor no!', '¡Clotilde va atrás, yo adelante!'],
    air: ['¡Clotilde está volando!', '¡Las hojas, las hojaaas!', '¡Nunca había salido de la sala!'],
    crash: ['¡Se le dobló una hoja!', '¡Clotilde!', '¡La tierra, se está saliendo la tierra!'],
    brake: ['¡Se fue de hojas!', '¡Despacito, que tiene raíces!'],
    land: ['¿Sigue enterita?', '¡Ay, mi matita!'],
    late: ['¡Ya se me marchitó del puro coraje!', '¡Ya le tocaba riego!'],
    wait: ['¡Aquí, con la planta!', '¡Joven, la de las hojotas!'],
    good: ['¡Mire cómo se mece, va feliz!', '¡Le está dando el airecito rico!', '¡Así, que crezca contenta!', 'Con usted hasta florea.'],
    chatter: [
      'Le hablo todos los días, por eso está así de grande.', 'Se llama Clotilde.', 'No le dé mucho sol, es de sombra.',
      'Mi vecina dice que la suya crece más; mírela.', 'La riego con agua de arroz.', 'Tiene más hojas que yo pelos.',
      'Si la ve triste, cántele algo.', 'Con cuidadito, que la tengo bien plantada.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const y0 = -PLANT_DOLL.standH + 0.08;
    // the pot: a lathe with a lip, a cream band painted round it, the soil
    const PH = 0.52;
    const prof = [[0, 0], [0.25, 0], [0.27, 0.02], [0.33, PH - 0.1], [0.37, PH - 0.09], [0.38, PH], [0.34, PH], [0.33, PH - 0.04], [0, PH - 0.04]].map(([r, h]) => new THREE.Vector2(r, h));
    const pot = new THREE.Mesh(new THREE.LatheGeometry(prof, 16), mat(0xd9774a, 0.85));
    pot.position.y = y0;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.315, 0.3, 0.06, 16, 1, true), mat(0xfff3da, 0.8));
    band.position.y = y0 + 0.24;
    const dots = mat(0x2bb3b1, 0.6);
    root.add(pot, band);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, d = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), dots);
      d.position.set(Math.sin(a) * 0.31, y0 + 0.24, Math.cos(a) * 0.31);
      root.add(d);
    }
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.02, 16), mat(0x5a3d29, 1));
    soil.position.y = y0 + PH - 0.05;
    root.add(soil);
    // the leaves: a stem out and up, a big blade at its end (one shared blade, scaled)
    const leafMats = [mat(0x5fb55a, 0.7), mat(0x4aa24c, 0.7), mat(0x7cc76a, 0.7)];
    const stemMat = mat(0x3f8a3c, 0.8);
    const blade = new THREE.SphereGeometry(1, 10, 6);
    const N = 9, GOLD = 2.39996;
    const leaves = [...Array(N)].map((_, k) => {
      const a = k * GOLD, tall = 0.55 + ((k * 37) % 10) / 10 * 0.6, lean = 0.25 + (k % 3) * 0.17;
      const pivot = new THREE.Group(); // swings (springs)
      pivot.position.set(Math.sin(a) * 0.06, y0 + PH - 0.05, Math.cos(a) * 0.06);
      const aim = new THREE.Group(); // its rest pose: turned round, leaning out
      aim.rotation.set(0, a, 0);
      const out = new THREE.Group();
      out.rotation.x = lean;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, tall, 5), stemMat);
      stem.position.y = tall / 2;
      const leaf = new THREE.Mesh(blade, leafMats[k % 3]);
      const s = 0.22 + tall * 0.12;
      leaf.scale.set(s * 0.75, 0.018, s);
      leaf.position.set(0, tall + 0.02, s * 0.8);
      leaf.rotation.x = 0.5 - lean;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, s * 1.7), stemMat);
      rib.position.copy(leaf.position).y += 0.012;
      rib.rotation.x = leaf.rotation.x;
      out.add(stem, leaf, rib);
      aim.add(out);
      pivot.add(aim);
      root.add(pivot);
      return { pivot, out, lean, x: new Spring1(), z: new Spring1(), droop: new Spring1(), k: 30 + (1.15 - tall) * 60 };
    });
    let lastImpact = 0;
    const C = THREE.MathUtils.clamp;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const hit = i.impact - lastImpact;
        lastImpact = i.impact;
        for (const l of leaves) {
          if (hit > 0.08) (l.x.v += (Math.random() - 0.5) * hit * 10), (l.z.v += (Math.random() - 0.5) * hit * 10), (l.droop.v += hit * 6);
          l.x.step(C(-i.sway.x * 0.06, -0.55, 0.55), l.k, 1.6, dt);
          l.z.step(C(-i.sway.z * 0.06, -0.55, 0.55), l.k, 1.6, dt);
          l.droop.step(Math.max(0, i.squash) * 1.2, 50, 3, dt);
          l.pivot.rotation.set(l.z.x, 0, -l.x.x);
          l.out.rotation.x = l.lean + C(l.droop.x, -0.3, 0.8) * 0.6;
        }
        root.scale.set(1, 1 - i.squash * 0.06, 1);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Washing machine: the clothes tumble behind the porthole, a sock caught in the door flaps in the wind, and a knock
// starts the spin cycle (it shakes and rattles for a second).

const WASHER_PAINT = [0xfff4e2, 0x9fdcc8, 0xf4b6c2, 0xf7e08f];
const CLOTHES = [0xe8665c, 0x2bb3b1, 0xf2c14e, 0xff86b8, 0x3e6fd8, 0x8bd450];

export const WASHER: ItemDef = {
  id: 'washer',
  label: 'lavadora',
  n: 'lavadora',
  el: 'la lavadora',
  doll: WASHER_DOLL,
  r: 0.55,
  weight: 0.7,
  props: { weight: 9, volume: 6, fragile: 6, cog: 5 },
  rope: { x: 0.42, y: 0.1 },
  sfx: (a, kind, s) => a.washer(kind === 'board' ? 0.4 : kind === 'air' ? 0.3 : s),
  lines: {
    board: ['¡Lleva ropa adentro, no la vaya a centrifugar!', '¡Sí cabe, es de las compactas!', '¡Cuidado con el calcetín, es el único que tiene par!'],
    air: ['¡Ya entró en centrifugado!', '¡Mi ropa va dando vueltas!', '¡El calcetín, que no se vuele!'],
    crash: ['¡Se le soltó la manguera!', '¡Ya se desbalanceó!', '¡Mi ropa blanca!'],
    brake: ['¡Se le fue todo para adelante!', '¡Ya hasta se enjuagó!'],
    land: ['¿Ya terminó el ciclo?', '¡Así ni la secadora!'],
    late: ['¡La ropa ya agarró olor a humedad!', '¡Ya se me arrugó todo!'],
    wait: ['¡Aquí, con la lavadora!', '¡Joven, la del calcetín!'],
    good: ['¡Lavado delicado, así me gusta!', '¡Ni se desbalanceó!', '¡Va dando vueltas de gusto!', 'Usted maneja en ciclo suave.'],
    chatter: [
      'El calcetín se atoró en la puerta, ya ni lo saco.', 'Lava, pero hace un ruido como avión.', 'Adentro va la ropa sucia de toda la semana.',
      'Aquí se perdió el otro calcetín, estoy segura.', 'Es de las que caminan solas cuando centrifugan.', 'Mi suegra dice que a mano queda mejor.',
      '¿Usted sabe para qué es el botón de en medio?', 'Échele poquito jabón, que hace mucha espuma.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const paint = mat(pickC(WASHER_PAINT), 0.5);
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe4e8ee, roughness: 0.25, metalness: 0.6 });
    const dark = mat(0x2a2a2e, 0.5);
    const W = 0.8, H = 0.9, D = 0.7;
    const y0 = -WASHER_DOLL.standH + 0.08 + 0.04;
    const box = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 1, 0.06), paint);
    box.position.y = y0 + H / 2;
    body.add(box);
    for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) for (const z of [-D / 2 + 0.08, D / 2 - 0.08]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.05, 6), dark);
      foot.position.set(x, y0 - 0.02, z);
      body.add(foot);
    }
    // the control strip: a dark display, two knobs, a little orange light
    const strip = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.14, 0.02), mat(0xf6f0e6, 0.4));
    strip.position.set(0, y0 + H - 0.1, D / 2 + 0.005);
    const disp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.012), dark);
    disp.position.set(0.02, y0 + H - 0.1, D / 2 + 0.02);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), new THREE.MeshStandardMaterial({ color: 0xffb43d, emissive: 0xffa020, emissiveIntensity: 1.2 }));
    led.position.set(0.15, y0 + H - 0.1, D / 2 + 0.02);
    body.add(strip, disp, led);
    const knobs = [-0.26, 0.28].map((x) => {
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.04, 10).rotateX(Math.PI / 2), chrome);
      k.position.set(x, y0 + H - 0.1, D / 2 + 0.03);
      body.add(k);
      return k;
    });
    // the drum behind the porthole: a dark back, the clothes tumbling
    const cy = y0 + 0.4;
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), mat(0x5d6872, 0.4));
    back.position.set(0, cy, D / 2 - 0.08);
    body.add(back);
    const drum = new THREE.Group();
    drum.position.set(0, cy, D / 2 - 0.05);
    body.add(drum);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2, c = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 5), mat(CLOTHES[k % CLOTHES.length], 0.9));
      c.scale.set(1.3, 0.8, 0.5);
      c.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0);
      c.rotation.z = a;
      drum.add(c);
    }
    // the door: chrome ring and glass, hinged on the left
    const door = new THREE.Group();
    door.position.set(-0.26, cy, D / 2 + 0.01);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 6, 20), chrome);
    ring.position.x = 0.26;
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), new THREE.MeshStandardMaterial({ color: 0x9fd4ea, roughness: 0.1, transparent: true, opacity: 0.45 }));
    glass.position.set(0.26, 0, 0.005);
    door.add(ring, glass);
    body.add(door);
    // the sock: caught in the door at the bottom right, four links flapping
    const sockCols = [pickC([0xffffff, 0xf2c14e, 0xff86b8]), pickC([0xe8665c, 0x2bb3b1, 0x3e6fd8])];
    const links: THREE.Group[] = [];
    let parent: THREE.Object3D = body;
    const sockAt = new THREE.Vector3(0.17, cy - 0.17, D / 2 + 0.03);
    for (let k = 0; k < 4; k++) {
      const g = new THREE.Group();
      if (k === 0) g.position.copy(sockAt);
      else g.position.y = -0.07;
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.05, 2, 6), mat(sockCols[k % 2], 0.95));
      seg.position.y = -0.035;
      if (k === 3) (seg.scale.set(1.15, 1, 1.4), (seg.position.z = 0.015));
      g.add(seg);
      parent.add(g);
      links.push(g);
      parent = g;
    }
    let lastImpact = 0, spinT = 0;
    const doorS = new Spring1();
    const C = THREE.MathUtils.clamp;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const hit = i.impact - lastImpact;
        lastImpact = i.impact;
        if (hit > 0.08) (spinT = 0.8 + hit), (doorS.v += hit * 3), (knobs[1].rotation.z -= 0.8);
        spinT = Math.max(0, spinT - dt);
        // the drum: a slow wash, a fast spin after a knock
        drum.rotation.z -= dt * (spinT > 0 ? 18 : 2.2);
        const shake = spinT > 0 ? 0.012 * Math.min(1, spinT) : 0;
        body.position.set(Math.sin(i.t * 47) * shake, Math.abs(Math.sin(i.t * 31)) * shake, Math.cos(i.t * 53) * shake);
        doorS.step(0, 60, 4, dt);
        door.rotation.y = -C(Math.abs(doorS.x), 0, 0.5);
        // the sock flaps harder the more the van swings (and always a little: the wind)
        const wind = 0.25 + Math.min(1, Math.hypot(i.sway.x, i.sway.z) * 0.2);
        links.forEach((g, k) => {
          g.rotation.x = C(i.sway.z * 0.05, -0.6, 0.6) * (k === 0 ? 1 : 0.4) - wind * 0.5 * (k === 0 ? 1 : 0.3) + Math.sin(i.t * 13 + k * 1.3) * 0.22 * wind;
          g.rotation.z = C(-i.sway.x * 0.05, -0.6, 0.6) + Math.sin(i.t * 9 + k) * 0.15 * wind;
        });
        root.scale.set(1, 1 - i.squash * 0.06, 1);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Chest of drawers: the drawers slide out when the van pulls away and slam back on the brakes; a framed photo falls
// on its face on a knock and stands back up when things calm down; a piggy bank hops on top.

const DRESSER_WOOD = [0xc98a55, 0xa86f45, 0x9fdcc8, 0xf4b6c2];

export const DRESSER: ItemDef = {
  id: 'dresser',
  label: 'cajonera',
  n: 'cajonera',
  el: 'la cajonera',
  doll: DRESSER_DOLL,
  r: 0.6,
  weight: 0.75,
  props: { weight: 7, volume: 7, fragile: 4, cog: 7 },
  rope: { x: 0.48, y: 0.15 },
  sfx: (a, kind, s) => a.drawer(kind === 'board' ? 0.5 : kind === 'air' ? 0.3 : s),
  lines: {
    board: ['¡Que no se abran los cajones!', '¡Ahí va mi ropa interior, no se asome!', '¡Sí cabe, ya le quité las patas… ah no, tiene patas!'],
    air: ['¡Los cajones, los cajones!', '¡Mi cochinito!', '¡Se van a salir los calcetines!'],
    crash: ['¡Se cayó la foto de mi mamá!', '¡Se rayó la madera!', '¡Mi cochinito de ahorros!'],
    brake: ['¡Pum, se cerraron todos!', '¡Casi me machuca el dedo!'],
    land: ['¿Sigue parada la foto?', '¡Ay, mi cochinito!'],
    late: ['¡Ya hasta me dio tiempo de doblar la ropa!', '¡Ya ni sé qué cajón es cuál!'],
    wait: ['¡Aquí, con la cajonera!', '¡Joven, la de los cajones!'],
    good: ['¡Ni un cajón se abrió!', '¡Así, que la foto ni se mueva!', '¡Mi cochinito va feliz!', 'Usted maneja bien ordenadito.'],
    chatter: [
      'El de arriba no abre bien, hay que jalarle de lado.', 'En el cochinito van mis ahorros, no le diga a nadie.', 'La foto es de mi boda, ¡qué joven!',
      'Cada cajón es de alguien en la casa.', 'En el de abajo van los papeles importantes… y los recibos.', 'Era de mi abuela, huele a naftalina.',
      'Todo cabe en un cajón sabiéndolo acomodar.', 'No abra el tercero, ahí va el desorden.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const wood = mat(pickC(DRESSER_WOOD), 0.75);
    const trim = mat(0xfff3da, 0.6);
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9b45a, roughness: 0.35, metalness: 0.5 });
    const W = 0.95, H = 1.05, D = 0.52, LEG = 0.1;
    const y0 = -DRESSER_DOLL.standH + 0.08, yb = y0 + LEG;
    // the carcass: back, sides, top (a lip over the front), the plinth; four drawers in it
    const add = (g: THREE.Mesh, x: number, y: number, z: number) => (g.position.set(x, y, z), root.add(g), g);
    add(new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.03), wood), 0, yb + H / 2, -D / 2 + 0.015);
    for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(0.04, H, D), wood), s * (W / 2 - 0.02), yb + H / 2, 0);
    add(new THREE.Mesh(new RoundedBoxGeometry(W + 0.06, 0.05, D + 0.05, 1, 0.02), trim), 0, yb + H + 0.025, 0.01);
    add(new THREE.Mesh(new THREE.BoxGeometry(W, 0.04, D), wood), 0, yb + 0.02, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, LEG, 6), mat(0x4a3424, 0.6));
      add(leg, sx * (W / 2 - 0.06), y0 + LEG / 2, sz * (D / 2 - 0.06));
    }
    const DH = (H - 0.06) / 4;
    const clothes = [0xe8665c, 0x2bb3b1, 0xf2c14e, 0xff86b8];
    const drawers = [0, 1, 2, 3].map((k) => {
      const g = new THREE.Group();
      g.position.set(0, yb + 0.04 + k * DH, 0);
      const front = new THREE.Mesh(new RoundedBoxGeometry(W - 0.1, DH - 0.03, 0.04, 1, 0.012), wood);
      front.position.set(0, DH / 2, D / 2 - 0.02);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(W - 0.22, DH - 0.11, 0.01), trim);
      panel.position.set(0, DH / 2, D / 2 + 0.004);
      const tray = new THREE.Mesh(new THREE.BoxGeometry(W - 0.14, 0.02, D - 0.08), wood);
      tray.position.set(0, 0.02, 0);
      const stuff = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 5), mat(clothes[k], 0.9));
      stuff.scale.set(2.6, 0.5, 1.6);
      stuff.position.set(0, 0.07, 0.02);
      g.add(front, panel, tray, stuff);
      for (const x of [-0.22, 0.22]) {
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), brass);
        knob.position.set(x, DH / 2, D / 2 + 0.02);
        g.add(knob);
      }
      root.add(g);
      return { g, s: new Spring1(), max: 0.18 + k * 0.03 };
    });
    // a sleeve hanging out of the top drawer
    const sleeve = new THREE.Group();
    sleeve.position.set(0.25, DH - 0.02, D / 2 - 0.01);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.02), mat(clothes[3], 0.9));
    cloth.position.y = -0.1;
    sleeve.add(cloth);
    drawers[3].g.add(sleeve);
    // on top: a framed photo and a piggy bank
    const top = yb + H + 0.05;
    const photo = new THREE.Group();
    photo.position.set(-0.22, top, -0.05);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.27, 0.02), mat(0xd9b45a, 0.4));
    frame.position.set(0, 0.135, 0);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.21), mat(0x8dbbe6, 0.8));
    pic.position.set(0, 0.135, 0.011);
    const faceA = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), mat(0xf2c7a5, 0.8));
    faceA.position.set(-0.035, 0.16, 0.012);
    const faceB = faceA.clone();
    faceB.position.x = 0.035;
    photo.add(frame, pic, faceA, faceB);
    photo.rotation.x = -0.18;
    root.add(photo);
    const pig = new THREE.Group();
    pig.position.set(0.22, top, 0.04);
    const pmat = mat(0xff9fb5, 0.5);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), pmat);
    belly.scale.set(1, 0.85, 1.2);
    belly.position.y = 0.1;
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 10).rotateX(Math.PI / 2), pmat);
    snout.position.set(0, 0.1, 0.13);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.005, 0.012), mat(0x3a2e28, 0.8));
    slot.position.set(0, 0.185, 0);
    pig.add(belly, snout, slot);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.05, 4), pmat);
      ear.position.set(s * 0.05, 0.18, 0.07);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 6), pmat);
      leg.position.set(s * 0.05, 0.02, 0.05);
      const leg2 = leg.clone();
      leg2.position.z = -0.05;
      pig.add(ear, leg, leg2);
    }
    root.add(pig);
    let lastImpact = 0, calm = 0;
    const fall = new Spring1(), hop = new Spring1(), sl = new Spring1();
    let down = false;
    const C = THREE.MathUtils.clamp;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const hit = i.impact - lastImpact;
        lastImpact = i.impact;
        // drawers: pulled out by the start (sway.z > 0), slammed shut by the brakes; the lower ones go further
        drawers.forEach((d, k) => {
          if (hit > 0.08) d.s.v += hit * (1.5 + Math.random());
          d.s.step(C(i.sway.z * 0.04 * (1 + k * 0.15), 0, d.max), 40 + k * 6, 4, dt);
          if (d.s.x < 0) (d.s.x = 0), (d.s.v = -d.s.v * 0.25); // the slam
          if (d.s.x > d.max) (d.s.x = d.max), (d.s.v = -d.s.v * 0.3);
          d.g.position.z = d.s.x;
        });
        sl.step(C(-i.sway.x * 0.08, -0.6, 0.6), 30, 1.5, dt);
        sleeve.rotation.set(C(i.sway.z * 0.05, -0.5, 0.5) + drawers[3].s.x * 2, 0, sl.x);
        // the photo falls on its face on a knock, back up after a calm while
        const rough = Math.hypot(i.sway.x, i.sway.z) > 1.6 || i.impact > 0.15;
        calm = rough ? 0 : calm + dt;
        if (hit > 0.12) down = true;
        if (down && calm > 2) down = false;
        fall.step(down ? 1.45 : -0.18, down ? 120 : 25, down ? 9 : 5, dt);
        photo.rotation.x = Math.min(1.5, fall.x);
        // the piggy bank hops and turns a little
        if (hit > 0.08) (hop.v += 2 + hit * 4), (pig.rotation.y += (Math.random() - 0.5) * 0.8);
        hop.step(0, 120, 6, dt);
        pig.position.y = top + Math.max(0, hop.x) * 0.12;
        pig.rotation.z = C(-i.sway.x * 0.03, -0.25, 0.25);
        root.scale.set(1, 1 - i.squash * 0.06, 1);
      },
    };
  },
};

// ---------------------------------------------------------------------------
// Popsicle cart (the paletero's): an insulated box on two bicycle wheels with a push bar; the lids bounce open on
// bumps (paletas inside, frost), the hand bell on the bar swings and rings, the striped sunshade sways.

const CART_TRIM = [0x2bb3b1, 0xe8665c, 0x3e6fd8];
const PALETAS = [0xe8453c, 0xf2c14e, 0x8bd450, 0xff86b8, 0xf7a43a, 0xfff3da];

export const CART: ItemDef = {
  id: 'cart',
  label: 'carrito de paletas',
  n: 'carrito',
  el: 'el carrito',
  doll: CART_DOLL,
  r: 0.6,
  weight: 0.35,
  props: { weight: 4, volume: 5, fragile: 3, cog: 5 },
  rope: { x: 0.45, y: 0.05 },
  sfx: (a, kind, s) => a.handbell(kind === 'board' ? 0.6 : kind === 'air' ? 0.8 : s),
  lines: {
    board: ['¡Se me van a derretir las de mango!', '¡Sí caben, son de agua y de leche!', '¡Rápido, que el hielo no dura!'],
    air: ['¡Paletas voladoras!', '¡Se abrió la tapa!', '¡Tilín, tilín… agárrese!'],
    crash: ['¡Ya se embarró la de fresa!', '¡Se salieron las de nuez!', '¡Mi campanita!'],
    brake: ['¡Se recorrió el hielo!', '¡Se abrió la tapa!'],
    land: ['¿Siguen enteras?', '¡Ay, mis paletitas!'],
    late: ['¡Ya son puro jarabe!', '¡Ya se derritieron todas!'],
    wait: ['¡Aquí, con el carrito!', '¡Paletas, paletas! ¡Ah no, voy de pasajero!'],
    good: ['¡Ni se derritieron!', '¡Así, fresquecitas!', '¡Hasta la campanita va contenta!', 'Le regalo una de grosella al llegar.'],
    chatter: [
      'Llevo de mango con chile, de limón y de rompope.', 'La de grosella es la que más se vende.', 'Antes empujaba el carrito, ahora me lo llevan.',
      'La campanita era de mi papá.', 'Si le doy una, ¿me hace descuento?', 'Las de leche se derriten más rápido, no sé por qué.',
      'Voy a una fiesta infantil, son puro niño goloso.', 'Todo cabe en el carrito sabiéndolo acomodar… bueno, casi todo.',
    ],
  },
  build(): ItemRig {
    const root = new THREE.Group();
    const white = mat(0xfbf7ee, 0.5);
    const trimC = pickC(CART_TRIM), trimM = mat(trimC, 0.5);
    const steel = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.3, metalness: 0.6 });
    const tyre = mat(0x2a2a2e, 0.8);
    const W = 0.95, H = 0.55, D = 0.6, WR = 0.24;
    const y0 = -CART_DOLL.standH + 0.08, yb = y0 + WR + 0.04;
    const add = (o: THREE.Object3D, x: number, y: number, z: number, p: THREE.Object3D = root) => (o.position.set(x, y, z), p.add(o), o);
    add(new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 1, 0.05), white), 0, yb + H / 2, 0);
    add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.01, 0.07, D + 0.01), trimM), 0, yb + 0.1, 0);
    add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.01, 0.025, D + 0.01), trimM), 0, yb + H - 0.03, 0);
    // paletas painted on the front: three, each a rounded bar on a stick
    PALETAS.slice(0, 3).forEach((c, k) => {
      const x = -0.25 + k * 0.25;
      add(new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.16, 0.012, 1, 0.04), mat(c, 0.5)), x, yb + 0.32, D / 2 + 0.006);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.01), mat(0xe8c98e, 0.7)), x, yb + 0.21, D / 2 + 0.006);
    });
    // two bicycle wheels on the sides, the axle under the box, a little leg in front
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      w.rotation.z = Math.PI / 2;
      add(w, s * (W / 2 + 0.05), y0 + WR, 0);
      w.add(new THREE.Mesh(new THREE.TorusGeometry(WR - 0.02, 0.025, 5, 18).rotateX(Math.PI / 2), tyre));
      for (let k = 0; k < 4; k++) {
        const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, (WR - 0.03) * 2, 3).rotateZ(Math.PI / 2), steel);
        sp.rotation.y = (k / 4) * Math.PI; // (in the ring's plane)
        w.add(sp);
      }
    }
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, W + 0.1, 5).rotateZ(Math.PI / 2), steel), 0, y0 + WR, 0);
    // the push bar at the back (+z faces the camera: the bar on the far side, -z), and the bell on it
    const barY = yb + H + 0.18;
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 6), steel);
      add(post, s * (W / 2 - 0.08), yb + H + 0.03, -D / 2 - 0.06);
      post.rotation.x = 0.4;
    }
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, W - 0.1, 6).rotateZ(Math.PI / 2), steel), 0, barY, -D / 2 - 0.12);
    const bell = add(new THREE.Group(), W / 2 - 0.2, barY - 0.02, -D / 2 - 0.12);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.07, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xe8c04a, roughness: 0.3, metalness: 0.6, side: THREE.DoubleSide }));
    cup.position.y = -0.05;
    const clap = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), steel);
    clap.position.y = -0.085;
    bell.add(cup, clap);
    // the lids: two halves hinged at the middle, opening out to the sides; frost and paletas under them
    const frost = add(new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.02, D - 0.12), mat(0xe6f6fb, 0.3)), 0, yb + H - 0.06, 0);
    void frost;
    for (let k = 0; k < 6; k++) {
      const p = new THREE.Group();
      add(p, -0.3 + (k % 3) * 0.3 + (k > 2 ? 0.08 : 0), yb + H - 0.2, k > 2 ? 0.1 : -0.1); // (sticks just under the lids)
      p.rotation.z = (k % 2 ? 1 : -1) * 0.25;
      const bar = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.11, 0.025, 1, 0.025), mat(PALETAS[k], 0.5));
      bar.position.y = 0.04;
      const stick = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.06, 0.008), mat(0xe8c98e, 0.7));
      stick.position.y = 0.11;
      p.add(bar, stick);
    }
    const lids = [-1, 1].map((s) => {
      const hinge = add(new THREE.Group(), 0, yb + H + 0.005, 0);
      const lid = new THREE.Mesh(new RoundedBoxGeometry(W / 2 - 0.02, 0.04, D - 0.02, 1, 0.015), white);
      lid.position.x = s * (W / 4);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.03), trimM);
      handle.position.set(s * 0.08, 0.03, 0);
      hinge.add(lid, handle);
      return { hinge, s, sp: new Spring1() };
    });
    // the sunshade: a pole at the corner, a striped canopy (vertex colours per wedge)
    const shade = add(new THREE.Group(), -W / 2 + 0.08, yb + H, -D / 2 + 0.08);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 5), steel);
    pole.position.y = 0.5;
    const canG = new THREE.ConeGeometry(0.6, 0.22, 10, 1, true).toNonIndexed();
    const pos = canG.attributes.position, cols: number[] = [];
    const stripe = [new THREE.Color(trimC), new THREE.Color(0xfff3da)];
    for (let t = 0; t < pos.count; t += 3) {
      const cx = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3, cz = (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3;
      const c = stripe[Math.floor(((Math.atan2(cz, cx) + Math.PI) / (Math.PI * 2)) * 10) % 2];
      for (let v = 0; v < 3; v++) cols.push(c.r, c.g, c.b);
    }
    canG.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const canopy = new THREE.Mesh(canG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
    canopy.position.y = 1.0;
    shade.add(pole, canopy);
    let lastImpact = 0;
    const bx = new Spring1(), bz = new Spring1(), shx = new Spring1(), shz = new Spring1();
    const C = THREE.MathUtils.clamp;
    return {
      root,
      update(i) {
        const dt = Math.min(i.dt, 1 / 30);
        const hit = i.impact - lastImpact;
        lastImpact = i.impact;
        if (hit > 0.08) {
          for (const l of lids) l.sp.v += hit * (5 + Math.random() * 4);
          bx.v += (Math.random() - 0.5) * hit * 20;
          shx.v += (Math.random() - 0.5) * hit * 4;
        }
        // the lids flap open on bumps and on hard swings, and clap shut
        lids.forEach((l) => {
          l.sp.step(C(Math.abs(i.sway.x) * 0.04 - 0.05, 0, 0.5), 70, 3, dt);
          if (l.sp.x < 0) (l.sp.x = 0), (l.sp.v = -l.sp.v * 0.3);
          l.hinge.rotation.z = -l.s * Math.min(1.4, l.sp.x * 1.6);
        });
        // the bell swings (fast, loose); the sunshade sways slower
        bx.step(C(-i.sway.x * 0.15, -1, 1), 70, 1.2, dt);
        bz.step(C(i.sway.z * 0.15, -1, 1), 70, 1.2, dt);
        bell.rotation.set(bz.x, 0, bx.x);
        shx.step(C(-i.sway.x * 0.03, -0.3, 0.3), 30, 2, dt);
        shz.step(C(-i.sway.z * 0.03, -0.3, 0.3), 30, 2, dt);
        shade.rotation.set(shz.x, 0, shx.x);
        root.scale.set(1, 1 - i.squash * 0.08, 1);
      },
    };
  },
};

/** Every item: the vitrina and dev's 'siguiente objeto' show them all; rides pick from all of them (user 2026-12-22:
 *  every built item goes into play). */
export const ITEMS: ItemDef[] = [BEAR, LAMP, SOFA, CAKE, BOWL, FRIDGE, TV, BOXES, PLANT, WASHER, DRESSER, CART, ...ITEMS_3, ...ITEMS_4];

/** Pick the next item: never the same twice in a row (unless forced from dev). */
let lastItem: ItemDef | null = null;
export let forcedItem: string | null = null;
export function forceItem(id: string | null): void {
  forcedItem = id;
}
export function nextItem(): ItemDef {
  if (forcedItem) {
    const f = ITEMS.find((d) => d.id === forcedItem);
    if (f) return (lastItem = f);
  }
  const pool = ITEMS.filter((d) => d !== lastItem);
  return (lastItem = pool[Math.floor(Math.random() * pool.length)]);
}
