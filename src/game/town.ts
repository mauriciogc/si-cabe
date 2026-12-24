// The islands' look (greybox for now, user's call: shapes first, colour later): terrain (sand, sidewalks, grass,
// rock, the sea floor), a see-through sea, roads draped on the ground, the four bridges and the piers, the highway's
// guard rails, el Túnel, la Plaza Comercial's roof, the stadium, the zone pads, plain blocks of buildings, signs.
// Colliders come from sim/level.ts; this only dresses them.
// Loaded in phases: the terrain and the tiles near the van first, the rest a few at a time while you drive. Each tile
// is merged into a few meshes (solid colours baked per vertex, 3 shared materials).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shiftColor } from './looks.ts';
import { palm, roundTree } from './flora.ts';
import { torreStatic, torreTop, miradorLight } from './torre.ts';
import { plazaPiece } from './plaza-dress.ts';
import { bumpMesh } from '../sim/bumps.ts';
import { fanRim, inPolygon, markPlan, markY, deckZebraNear, laneLineOK, type Mark } from '../sim/marks.ts';
import { Builder, kitHouse, kitEndWall, kitMats, withLod, addBuilt, WHITE_UV, NEAR_MATS, KIT_NEAR, MID_MATS, MID_FAR, FAR_MATS, pickKind, floorsOf, seedAt, paletteOf, SETBACK, type Kind } from './facade-kit.ts';
import {
  BLOCKS, DECOR, ROADS, ROAD_GRAPH, HEIGHTS, PAVED, GRID_N, CELL, MAP_HALF, WATER_Y, FENCES, BARRIER_ENDS, type BarrierEnd, BRIDGE_JOINS, type BridgeJoin, LOOKOUT_DRESS, STADIUM_DRESS, STADIUM_RAIL, HOTEL, MIRADOR_WALK, COVERS, SPOTS, SPAWN,
  groundY, surfaceY, landDist, nearRoad, deckRails, deckOnRoad, deckSpan, deckY, ISLANDS, PAVED_GAPS, PLANTERS, PARK_PATHS, streetEdge, sidewalkOf, STREET_TREES, type Rail, MASSES, type Mass, type BlockDef, type RoadDef, type P2,
  MONUMENTS, ISLAND_TREES, JACARANDA, LANDMARKS, DEPOT, MALL_INFO, PARKS, BUMPS, bumpLift, streetY,
  ferrisAt, torreAt, HOTEL_PASS, HOTEL_PASS_HW, MALL_RAIL, MALL_PLAZA, PLAZAS, PASEO_RAIL, superellipse, TOP_PLAZAS, MIRADOR_RAIL, MIRADOR_LIGHT, PLAZA_DRESS,
  PLAYA_DRESS, inPlaya, BEACHES,
} from '../sim/level.ts';
import { playaItem, gateBoard, archBoard, setPlayaGround } from './playa.ts';
import { shoreFoam } from './shore-foam.ts';
import { parkDress } from './park-dress.ts';
import { ducks } from './ducks.ts';
import { PARK_GREEN } from '../sim/park.ts';
import { Kit, monument, stadiumSector, stadiumStall, stadiumRail, stadiumExtras, landmarkAtlas, atlasQuad, boat, pierHut, ferrisWheel, ferrisBase, lighthouse, faroBeam, house, letters, faroRocks, salidaArch, jalonDepot, bandstand, lookoutTower, bakeGeo } from './landmarks.ts';
import type { Biz } from '../sim/business.ts';
import { iconParts } from './shop-icons.ts';
import { shopDress, civicDress, iconMount } from './shop-dress.ts';
import { bridgeJobs, lookoutRails } from './bridges.ts';
import { lookoutItem, walkJobs } from './lookouts.ts';
import { hotel } from './hotel.ts';
import { hallChunk, mallRoof as mallRoofPiece, mallPlanters, muralPiece, muralSticker } from './mall.ts';

/** ?nolm in the URL: the landmarks' dress (2026-12-20 pass) off, to compare its cost (dev). */
const mats = new Map<string, THREE.MeshStandardMaterial>();
/** Shared material per colour/roughness, so merging can bucket by material. */
function M(color: number, rough = 0.7, emissive = 0): THREE.MeshStandardMaterial {
  const k = `${color}:${rough}:${emissive}`;
  let m = mats.get(k);
  if (!m) mats.set(k, (m = new THREE.MeshStandardMaterial({ color, roughness: rough, emissive, emissiveIntensity: emissive ? 0.5 : 0 })));
  return m;
}

const ROAD = 0x7a7f92;
const LINE = 0xfff6e0;
const STONE = 0xd6cbbb;
/** Materials of flat things on the ground: no ink line, no shadow casting. */
const FLAT = new Set<THREE.Material>();
const flatMat = (m: THREE.MeshStandardMaterial) => (FLAT.add(m), m);
/** Road paint and asphalt: drawn over the ground they are draped on (no z-fighting, no grass poking through). */
const decal = (m: THREE.MeshStandardMaterial, k: number) => Object.assign(flatMat(m), { polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -k });
/** The bridges' expansion joints: a faint dark strip across the deck. */
const JOINT = decal(M(0x5d6273, 0.8), 4);

let seed = 777;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function add(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  g.add(mesh);
  return mesh;
}
const boxG = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

const baseOf = (b: BlockDef) => b.y ?? groundY(b.x, b.z);
/** A group placed and turned like the block (local +z = its front). */
function local(g: THREE.Object3D, b: BlockDef): THREE.Group {
  const s = new THREE.Group();
  s.position.set(b.x, baseOf(b), b.z);
  s.rotation.y = b.yaw ?? 0;
  g.add(s);
  return s;
}

// ---- terrain and sea -----------------------------------------------------------

const GRASS = new THREE.Color(0xc4e39a);
const GRASS_HI = new THREE.Color(0x9fcf84);
const ROCK = new THREE.Color(0xbab3aa);
const SAND = new THREE.Color(0xf6e4b6);
const SEABED = new THREE.Color(0xd8c79c);
const SEA_DEEP = new THREE.Color(0x2f8fae);
const FOAM = new THREE.Color(0xfbfaf2);
const PAVE = new THREE.Color(0xe9e3d8);

/** Inside a beach's box, out to 30 m past its waterline. */
const atBeach = (x: number, z: number) => BEACHES.some((b) => x > b.box.x0 && x < b.box.x1 && z > b.box.z0 && z < b.box.z1 + 30);

function terrainColor(i: number, j: number, x: number, z: number, y: number, slope: number, c: THREE.Color): THREE.Color {
  const L = landDist(x, z);
  // under the see-through sea: a pale band of foam at the waterline, sand in the shallows, deepening to teal
  // (2026-12-20: one colour all over made the sea read flat)
  // (raised out of the sea or off the beach: el Mirador's top falls to the sea in a rocky cliff, 2026-12-21)
  if (L < 12 && y > WATER_Y + 3 && slope > 0.5) return c.copy(GRASS).lerp(ROCK, Math.min(1, (slope - 0.3) * 1.5));
  if (L < 0) {
    // (not on the beaches: their waterline is ~6 m further out and the moving foam is shore-foam.ts's; this band lay
    // on their dry sand)
    if (atBeach(x, z)) return c.copy(y > WATER_Y ? SAND : SEABED);
    if (L > -2.6 && y > WATER_Y - 1.2) return c.copy(FOAM);
    return c.copy(SEABED).lerp(SEA_DEEP, Math.max(0, Math.min(1, (WATER_Y - y - 0.6) / 6)));
  }
  if (L < 12 || inPlaya(x, z)) return c.copy(SAND); // (the beaches: sand right up to their loops)
  if (PAVED[i * (GRID_N + 1) + j]) return c.copy(PAVE);
  c.copy(GRASS).lerp(GRASS_HI, Math.max(0, Math.min(1, (y - 12) / 40)));
  if (slope > 0.7) c.lerp(ROCK, Math.min(1, (slope - 0.7) * 2));
  return c;
}

/** The height field as tiles of mesh (vertex colours, normals from the grid), with coarser copies far away. */
function terrain(scene: THREE.Scene): THREE.LOD[] {
  const lods: THREE.LOD[] = [];
  const S = GRID_N + 1;
  const TILE = 40; // cells per tile side
  const mat = flatMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, vertexColors: true }));
  const h = (i: number, j: number) => HEIGHTS[Math.max(0, Math.min(GRID_N, i)) * S + Math.max(0, Math.min(GRID_N, j))];
  // drawn only, the physics keeps HEIGHTS: vertices well inside a street's asphalt sink 0.3 m (2026-12-20, map audit:
  // the asphalt is draped every 2 m on the ground while the ground bends along its 4.6 m cells' diagonals, so where it
  // bulged inside a cell it poked a few cm through the road as loose beige shapes)
  const SINK_UNDER = 0.3;
  // (every drawn asphalt counts: the streets, the crossings' fans and the fill under a deck's ends)
  const under = new Uint8Array(S * S);
  for (let v = 0; v < S * S; v++) {
    if (!PAVED[v]) continue;
    const i = Math.floor(v / S), j = v % S;
    if (nearRoad(-MAP_HALF + i * CELL, -MAP_HALF + j * CELL, -0.6, undefined, true)) under[v] = 1;
  }
  const mark = (x0: number, z0: number, x1: number, z1: number, inside: (x: number, z: number) => boolean) => {
    for (let i = Math.max(0, Math.ceil((x0 + MAP_HALF) / CELL)); i <= Math.min(GRID_N, Math.floor((x1 + MAP_HALF) / CELL)); i++)
      for (let j = Math.max(0, Math.ceil((z0 + MAP_HALF) / CELL)); j <= Math.min(GRID_N, Math.floor((z1 + MAP_HALF) / CELL)); j++)
        if (inside(-MAP_HALF + i * CELL, -MAP_HALF + j * CELL)) under[i * S + j] = 1;
  };
  // the parks' sand ways (no sidewalk tint, so not PAVED: their own outline, user 2026-12-22: grass showed through it)
  for (const k of PARKS) mark(k.c.x - k.A - 8, k.c.z - k.B - 8, k.c.x + k.A + 8, k.c.z + k.B + 8, (x, z) => k.onWay(x, z, 0.4));
  for (let ni = 0; ni < ROAD_GRAPH.nodes.length; ni++) {
    const rim = fanRim(ni);
    if (!rim) continue;
    const c = ROAD_GRAPH.nodes[ni];
    const poly = rim.map(({ p }) => ({ x: c.x + (p.x - c.x) * 0.92, z: c.z + (p.z - c.z) * 0.92 })); // (a little inside its rim)
    const xs = poly.map((p) => p.x), zs = poly.map((p) => p.z);
    mark(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (x, z) => inPolygon({ x, z }, poly));
  }
  for (let ni = 0; ni < ROAD_GRAPH.nodes.length; ni++) {
    const c = ROAD_GRAPH.nodes[ni];
    for (const { fx, fz, hw } of capsAt(ni))
      mark(c.x - hw, c.z - hw, c.x + hw, c.z + hw, (x, z) => Math.hypot(x - c.x, z - c.z) < hw - 0.3 && (x - c.x) * fx + (z - c.z) * fz > -0.5);
  }
  for (const j of BRIDGE_JOINS) {
    const poly = j.fill, xs = poly.map((p) => p.x), zs = poly.map((p) => p.z);
    mark(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (x, z) => inPolygon({ x, z }, poly));
  }
  for (const r of ROADS) {
    if (!r.deck) continue;
    const n = r.dense.length, hw = r.w / 2 - 0.6;
    for (let k = 0; k < n; k++) {
      // the fill: on the street it leaves and 6 m on
      let on = false;
      for (let q = Math.max(0, k - 3); q <= Math.min(n - 1, k + 3) && !on; q++) on = deckOnRoad(r, q);
      if (!on) continue;
      const p = r.dense[k];
      mark(p.x - hw, p.z - hw, p.x + hw, p.z + hw, (x, z) => Math.hypot(x - p.x, z - p.z) < hw);
    }
  }
  const hd = (i: number, j: number) => h(i, j) - (under[Math.max(0, Math.min(GRID_N, i)) * S + Math.max(0, Math.min(GRID_N, j))] ? SINK_UNDER : 0);
  const c = new THREE.Color();
  // vertices are relative to the tile's centre: THREE.LOD picks a level by the distance to its own position (with
  // world-space vertices every tile sat at the origin, so far from (0, 0) the coarsest level was drawn under your
  // wheels and poked through the roads: the "sand" patches). Coarse levels sink a little and every tile has a skirt.
  const tile = (ti: number, tj: number, step: number, ox: number, oz: number) => {
    const n = Math.min(TILE, GRID_N - ti) / step, m = Math.min(TILE, GRID_N - tj) / step;
    const sink = step === 1 ? 0 : step === 2 ? 0.15 : 0.45;
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
    for (let a = 0; a <= n; a++)
      for (let b = 0; b <= m; b++) {
        const i = ti + a * step, j = tj + b * step;
        const x = -MAP_HALF + i * CELL, z = -MAP_HALF + j * CELL, y = hd(i, j) - sink;
        pos.push(x - ox, y, z - oz);
        const nx = h(i - 1, j) - h(i + 1, j), nz = h(i, j - 1) - h(i, j + 1), ny = 2 * CELL;
        const l = Math.hypot(nx, ny, nz);
        nor.push(nx / l, ny / l, nz / l);
        terrainColor(i, j, x, z, y, Math.hypot(nx, nz) / ny, c);
        col.push(c.r, c.g, c.b);
      }
    const row = m + 1;
    for (let a = 0; a < n; a++)
      for (let b = 0; b < m; b++) {
        const v00 = a * row + b, v10 = (a + 1) * row + b, v01 = a * row + b + 1, v11 = (a + 1) * row + b + 1;
        idx.push(v00, v01, v10, v10, v01, v11); // same split as the physics
      }
    // the skirt: the border hangs 3 m down, so tiles of different levels never show a crack
    const border: number[] = [];
    for (let b = 0; b <= m; b++) border.push(b);
    for (let a = 1; a <= n; a++) border.push(a * row + m);
    for (let b = m - 1; b >= 0; b--) border.push(n * row + b);
    for (let a = n - 1; a >= 0; a--) border.push(a * row);
    const base = pos.length / 3;
    for (const v of border) {
      pos.push(pos[v * 3], pos[v * 3 + 1] - 3, pos[v * 3 + 2]);
      nor.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]);
      col.push(col[v * 3], col[v * 3 + 1], col[v * 3 + 2]);
    }
    for (let k = 0; k + 1 < border.length; k++) {
      const a = border[k], b = border[k + 1], c = base + k, d = base + k + 1;
      idx.push(a, c, b, b, c, d, a, b, c, b, d, c); // both windings: it's seen from whichever side is open
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    mesh.userData.ground = true;
    return mesh;
  };
  for (let ti = 0; ti < GRID_N; ti += TILE)
    for (let tj = 0; tj < GRID_N; tj += TILE) {
      // tiles that are all deep sea: one coarse level is plenty
      let land = false;
      for (let i = ti; i <= Math.min(GRID_N, ti + TILE) && !land; i += 4)
        for (let j = tj; j <= Math.min(GRID_N, tj + TILE); j += 4) if (h(i, j) > -6) (land = true);
      const lod = new THREE.LOD();
      const ox = -MAP_HALF + (ti + TILE / 2) * CELL, oz = -MAP_HALF + (tj + TILE / 2) * CELL;
      lod.position.set(ox, 0, oz);
      if (land) {
        lod.addLevel(tile(ti, tj, 1, ox, oz), 0);
        lod.addLevel(tile(ti, tj, 2, ox, oz), 300);
      }
      lod.addLevel(tile(ti, tj, 4, ox, oz), land ? 600 : 0);
      lod.userData.sealed = true;
      lod.traverse((o) => (o.updateMatrix(), (o.matrixAutoUpdate = false)));
      scene.add(lod);
      lod.updateMatrixWorld(true);
      lods.push(lod);
    }
  // the sea, to the horizon: see-through, so you can watch the van crawl along the bottom
  const seaMat = flatMat(new THREE.MeshStandardMaterial({ color: 0x5cc4ea, roughness: 0.3, transparent: true, opacity: 0.72, depthWrite: false }));
  // the sea floor goes on past the map's edge
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3200, 48).rotateX(-Math.PI / 2), flatMat(new THREE.MeshStandardMaterial({ color: SEA_DEEP.getHex(), roughness: 1 })));
  floor.position.y = -9.05;
  floor.userData.ground = true;
  scene.add(floor);
  const sea = new THREE.Mesh(new THREE.CircleGeometry(3200, 64).rotateX(-Math.PI / 2), seaMat);
  sea.position.y = WATER_Y;
  sea.renderOrder = 2;
  sea.userData.ground = true;
  scene.add(sea);
  return lods;
}

// ---- roads ----------------------------------------------------------------------

/** A strip draped along a centre line: `across` = lateral offsets of its vertex columns; heights from the ground,
 * or from `ys` (one per point: decks). `ends` = the points just before and after (a piece of a longer road): its
 * ends are then cut square to the road like the neighbouring pieces' (they used to leave wedges of bare ground at
 * every piece's joint, big on tight rings). */
function drape(pts: P2[], across: number[], lift: number, ys?: number[], ends?: [P2 | undefined, P2 | undefined]): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], uv: number[] = [];
  const cols = across.length;
  for (let i = 0; i < pts.length; i++) {
    const a = i > 0 ? pts[i - 1] : (ends?.[0] ?? pts[0]), b = i < pts.length - 1 ? pts[i + 1] : (ends?.[1] ?? pts[pts.length - 1]);
    const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
    const nx = -tz / tl, nz = tx / tl;
    for (const o of across) {
      const x = pts[i].x + nx * o, z = pts[i].z + nz * o;
      pos.push(x, (ys ? ys[i] : groundY(x, z)) + lift, z);
      uv.push(x / ASPH_TILE, z / ASPH_TILE); // (world-space: the asphalt's texture runs on across pieces)
    }
    if (i > 0)
      for (let k = 0; k < cols - 1; k++) {
        const p0 = (i - 1) * cols + k, p1 = p0 + 1, q0 = i * cols + k, q1 = q0 + 1;
        idx.push(p0, p1, q0, p1, q1, q0);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // (normals straight up, 2026-12-20: sloped ones put the toon light a step apart between a street and the patch
  // beside it, which showed as lighter/darker shapes on the asphalt)
  const up = new Float32Array(pos.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  return g;
}

/** Asphalt texture size (m): one canvas of soft blotches, speckle and the odd repair patch (2026-12-20: the streets
 * were one flat colour). Mostly white: the road's colour tints it. */
const ASPH_TILE = 24;
let asphT: THREE.Texture | null = null;
function asphaltTexture(): THREE.Texture {
  if (asphT) return asphT;
  const N = 512, c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!;
  let sd = 4242;
  const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  x.fillStyle = '#f4f4f4';
  x.fillRect(0, 0, N, N);
  // big soft blotches (wrapped so the tile repeats seamlessly)
  for (let i = 0; i < 70; i++) {
    const cx = r() * N, cy = r() * N, rad = 20 + r() * 70, v = r() < 0.5 ? 255 : 222;
    for (const ox of [-N, 0, N])
      for (const oy of [-N, 0, N]) {
        const gr = x.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, rad);
        gr.addColorStop(0, `rgba(${v},${v},${v + 4},0.35)`);
        gr.addColorStop(1, `rgba(${v},${v},${v + 4},0)`);
        x.fillStyle = gr;
        x.fillRect(cx + ox - rad, cy + oy - rad, rad * 2, rad * 2);
      }
  }
  // speckle
  for (let i = 0; i < 9000; i++) {
    const v = 200 + Math.floor(r() * 55);
    x.fillStyle = `rgba(${v},${v},${v + 6},0.55)`;
    x.fillRect(Math.floor(r() * N), Math.floor(r() * N), 2, 2);
  }
  // a faint crack (2026-12-20: the repair patches went: repeating every tile they read as dark boxes on the road)
  x.strokeStyle = 'rgba(190,190,200,0.45)';
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(250, 420);
  for (let i = 0; i < 8; i++) x.lineTo(250 + i * 14 + r() * 8, 420 - i * 9 + r() * 10);
  x.stroke();
  asphT = new THREE.CanvasTexture(c);
  asphT.colorSpace = THREE.SRGBColorSpace;
  asphT.wrapS = asphT.wrapT = THREE.RepeatWrapping;
  asphT.anisotropy = 8;
  return asphT;
}
const asphaltMats = new Map<number, THREE.MeshStandardMaterial>();
/** The asphalt: textured, drawn over the ground with offset k (ribbons 2, patches under them 1). */
function asphaltMat(k: number): THREE.MeshStandardMaterial {
  let m = asphaltMats.get(k);
  if (!m) {
    asphaltMats.set(k, (m = decal(new THREE.MeshStandardMaterial({ color: ROAD, roughness: 0.95, map: asphaltTexture() }), k)));
    m.userData.worldUV = ASPH_TILE; // (mergeStatic gives every piece world-space UVs: fans, gaps and decks too)
  }
  return m;
}


/** A ~40 m piece of a ground road: asphalt and dashes. */
function roadPiece(g: THREE.Object3D, r: RoadDef, s: number) {
  if (r.floor === 'mall') return mallFloorPiece(g, r, s);
  if (r.floor === 'park') return; // (the parks' sand ways: park-dress.ts draws them)
  const asphalt = asphaltMat(2);
  const line = decal(M(LINE, 0.8), 4);
  const pts = r.dense.slice(s, s + 21);
  const n = r.dense.length, last = s + pts.length - 1;
  // the neighbours past both ends (around a ring: its dense line repeats its first point at the end)
  const ends: [P2 | undefined, P2 | undefined] = [
    s > 0 ? r.dense[s - 1] : r.closed ? r.dense[n - 2] : undefined,
    last < n - 1 ? r.dense[last + 1] : r.closed ? r.dense[1] : undefined,
  ];
  const hw = r.w / 2;
  // fenced roads: the asphalt runs right up to the guard rail (no strip of sand between, user 2026-12-19)
  const ew = r.kind === 'loop' || r.kind === 'highway' || r.name.endsWith(' del Lago') ? hw + 0.75 : hw;
  add(g, drape(pts, [-ew, -hw * 0.66, -hw * 0.33, 0, hw * 0.33, hw * 0.66, ew], 0.12, undefined, ends), asphalt, 0, 0, 0);
  const lanes = r.w > 15 ? [-hw / 2, 0, hw / 2] : r.w > 9 ? [0] : []; // (one-lane glorietas: no centre line)
  for (let i = s + 1; i < Math.min(r.dense.length - 1, s + 20); i += 3) {
    // (map audit stage 4: broken only by the crossings' outlines, the zebras and other roads: markings in marks.ts)
    for (const o of lanes) {
      if (!laneLineOK(r, i, o)) continue;
      const a = r.dense[i], b = r.dense[i + 1], ob = overBump(a, b, o, (_t, x, z) => groundY(x, z));
      add(g, ob ? drape(ob.pts, [o - 0.13, o + 0.13], 0.17, ob.ys) : drape([a, b], [o - 0.13, o + 0.13], 0.17), line, 0, 0, 0);
    }
  }
}

/** A paint strip from a to b at `o` across, where it runs over a jump bump: its points in 0.5 m steps and their
 *  heights (`base` at t along, at the strip's own spot) with the hump added; null where no bump is under it. */
function overBump(a: P2, b: P2, o: number, base: (t: number, x: number, z: number) => number): { pts: P2[]; ys: number[] } | null {
  const tl = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / tl, nz = (b.x - a.x) / tl;
  if (bumpLift(a.x + nx * o, a.z + nz * o) + bumpLift(b.x + nx * o, b.z + nz * o) === 0) return null;
  const pts: P2[] = [], ys: number[] = [], n = Math.max(2, Math.ceil(tl / 0.5));
  for (let k = 0; k <= n; k++) {
    const t = k / n, p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, x = p.x + nx * o, z = p.z + nz * o;
    pts.push(p), ys.push(base(t, x, z) + bumpLift(x, z));
  }
  return { pts, ys };
}

/** A jump bump (level.ts BUMPS, user 2026-12-23: "liso sin nada", part of the asphalt): the street's own asphalt
 *  humped over it (same material and world UVs, 1.5 cm over the flat piece under it, normals tilted half as much: a
 *  soft step of light at most), and a slim cream post with a sun reflector band at each kerb to spot it by. */
const BUMP_POST = { w: 0.14, h: 1.05, band: 0.2 };
function bumpPiece(g: THREE.Object3D, b: (typeof BUMPS)[number]) {
  // (on the drawn asphalt: the ground's 0.12 m up, a deck's ~0.02; 1.5 cm over it)
  const m = bumpMesh(b, (x, z) => {
    const gy = groundY(x, z), d = deckY(x, z);
    return d !== null && d > gy ? d + 0.035 : gy + 0.135;
  }, true);
  const uv = new Float32Array((m.pos.length / 3) * 2);
  for (let i = 0, j = 0; i < m.pos.length; i += 3, j += 2) (uv[j] = m.pos[i] / ASPH_TILE), (uv[j + 1] = m.pos[i + 2] / ASPH_TILE);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.BufferAttribute(m.nrm!, 3));
  geo.setIndex(new THREE.BufferAttribute(m.idx, 1));
  add(g, geo, asphaltMat(2), 0, 0, 0);
  const px = Math.cos(b.yaw), pz = -Math.sin(b.yaw), off = b.w / 2 - 0.5 + 0.45, P = BUMP_POST;
  for (const sd of [-1, 1]) {
    const x = b.x + px * off * sd, z = b.z + pz * off * sd, y = surfaceY(x, z) + 0.05;
    add(g, boxG(P.w, P.h, P.w), M(0xfff8e8, 0.6), x, y + P.h / 2, z, b.yaw);
    add(g, boxG(P.w + 0.02, P.band, P.w + 0.02), M(0xf9c23c, 0.4), x, y + P.h - 0.1 - P.band / 2, z, b.yaw);
  }
}

/** la Plaza Comercial's floor (user 2026-12-21: "piso de centro comercial", no asphalt): cream tiles with grout and a
 *  terracotta star inlay every 4 m, from shop front to shop front (world UVs, 4 m a tile of the texture). */
let mallFloorM: THREE.MeshStandardMaterial | null = null;
function mallFloorMat(): THREE.MeshStandardMaterial {
  if (mallFloorM) return mallFloorM;
  const N = 256, c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!;
  x.fillStyle = '#c9b89a';
  x.fillRect(0, 0, N, N);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      x.fillStyle = (i + j) % 2 ? '#f6ecd9' : '#efe2c9';
      x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    }
  // the inlay: a terracotta diamond with a teal heart at the tile's centre (and its quarters at the corners)
  for (const [cx, cy] of [[128, 128], [0, 0], [256, 0], [0, 256], [256, 256]]) {
    x.fillStyle = '#d9825f';
    x.beginPath();
    x.moveTo(cx, cy - 40);
    x.lineTo(cx + 40, cy);
    x.lineTo(cx, cy + 40);
    x.lineTo(cx - 40, cy);
    x.fill();
    x.fillStyle = '#2bb3b1';
    x.beginPath();
    x.moveTo(cx, cy - 16);
    x.lineTo(cx + 16, cy);
    x.lineTo(cx, cy + 16);
    x.lineTo(cx - 16, cy);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  mallFloorM = decal(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, map: t }), 3);
  mallFloorM.userData.worldUV = 4;
  return mallFloorM;
}
function mallFloorPiece(g: THREE.Object3D, r: RoadDef, s: number) {
  // (only up to the ring's inner edge: past it the tiles ran out over la vuelta de la Plaza's asphalt, user 2026-12-21)
  const lim = MALL_INFO.ringA - 6.4, ks: number[] = [];
  for (let i = s; i < Math.min(r.dense.length, s + 21); i++) if (Math.abs(r.dense[i].x - MALL_INFO.c.x) < lim) ks.push(i);
  if (ks.length < 2) return;
  const pts = ks.map((i) => r.dense[i]), hw = r.w / 2 + 3.2;
  add(g, drape(pts, [-hw, -hw / 2, 0, hw / 2, hw], 0.14, ks.map((i) => r.prof[i])), mallFloorMat(), 0, 0, 0);
}

/** Round asphalt caps where a road ends on a node it shares with another (map audit stage 3): the ribbons end square,
 *  but the blocks and the colliders take a road's end as round, so a crescent of bare ground showed where a wide road
 *  carries on as a narrower one (la Sierra into el Mirador's street). */
function capsAt(ni: number): { fx: number; fz: number; hw: number }[] {
  const node = ROAD_GRAPH.nodes[ni], adj = ROAD_GRAPH.adj[ni], out: { fx: number; fz: number; hw: number }[] = [];
  if (adj.length < 2) return out;
  for (const k of adj) {
    const e = ROAD_GRAPH.edges[k], r = e.r;
    if (r.deck || r.closed || (r.kind !== 'town' && r.kind !== 'loop' && r.kind !== 'highway' && r.kind !== 'path')) continue;
    const end = r.pts[0], last = r.pts[r.pts.length - 1];
    const atStart = Math.hypot(end.x - node.x, end.z - node.z) < 0.5, atEnd = Math.hypot(last.x - node.x, last.z - node.z) < 0.5;
    if (!atStart && !atEnd) continue;
    // only where the cap reaches past every other road here (a wider road carrying on into a narrower one)
    if (!adj.some((j) => ROAD_GRAPH.edges[j].r !== r && ROAD_GRAPH.edges[j].r.w < r.w)) continue;
    const q = atStart ? r.pts[1] : r.pts[r.pts.length - 2], l = Math.hypot(node.x - q.x, node.z - q.z) || 1;
    out.push({ fx: (node.x - q.x) / l, fz: (node.z - q.z) / l, hw: r.w / 2 });
  }
  return out;
}
function endCaps(g: THREE.Object3D, ni: number) {
  const node = ROAD_GRAPH.nodes[ni];
  const pos: number[] = [];
  const Y = (x: number, z: number) => Math.max(groundY(x, z), surfaceY(x, z)) + 0.12;
  for (const { fx, fz, hw } of capsAt(ni)) {
    const steps = 12, c = [node.x, Y(node.x, node.z), node.z];
    const P = (i: number) => {
      const a = -Math.PI / 2 + (Math.PI * i) / steps, ca = Math.cos(a), sa = Math.sin(a);
      // (f is forward, (-fz, fx) its left)
      const x = node.x + (fx * ca - fz * sa) * hw, z = node.z + (fz * ca + fx * sa) * hw;
      return [x, Y(x, z), z];
    };
    for (let i = 0; i < steps; i++) pos.push(...c, ...P(i + 1), ...P(i));
  }
  if (!pos.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const ps = geo.getAttribute('position'), nrm = geo.getAttribute('normal');
  for (let i = 0; i < pos.length / 9; i++)
    if (nrm.getY(i * 3) < 0)
      for (const cc of [0, 1, 2]) {
        const t = ps.getComponent(i * 3 + 1, cc);
        ps.setComponent(i * 3 + 1, cc, ps.getComponent(i * 3 + 2, cc));
        ps.setComponent(i * 3 + 2, cc, t);
      }
  const up = new Float32Array(pos.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  g.add(new THREE.Mesh(geo, asphaltMat(2)));
}

function junctionPatch(g: THREE.Object3D, ni: number) {
  const node = ROAD_GRAPH.nodes[ni];
  endCaps(g, ni);
  const rim0 = fanRim(ni);
  if (!rim0) return;
  // (never into a glorieta's island: the fan's points pushed out to its kerb; it ate a bite of la glorieta del Parque)
  const isls = ISLANDS.filter((i) => Math.hypot(i.c.x - node.x, i.c.z - node.z) < i.r + 40);
  const rim = rim0.map((q) => {
    let p = q.p;
    for (const i of isls) {
      const d = Math.hypot(p.x - i.c.x, p.z - i.c.z);
      if (d < i.r + 0.3) p = { x: i.c.x + ((p.x - i.c.x) / (d || 1)) * (i.r + 0.3), z: i.c.z + ((p.z - i.c.z) / (d || 1)) * (i.r + 0.3) };
    }
    return { ...q, p };
  });
  // a fan, two rings deep, every vertex on the ground
  const pos: number[] = [];
  // (streetY: a jump bump's hump is drawn over the patch, not lifted into it)
  const Y = (x: number, z: number) => Math.max(groundY(x, z), streetY(x, z)) + 0.1;
  const P = (t: number, p: P2) => {
    const x = node.x + (p.x - node.x) * t, z = node.z + (p.z - node.z) * t;
    return [x, Y(x, z), z];
  };
  for (let k = 0; k < rim.length; k++) {
    const a = rim[k].p, b = rim[(k + 1) % rim.length].p;
    const c0 = [node.x, Y(node.x, node.z), node.z], a1 = P(0.5, a), b1 = P(0.5, b), a2 = P(1, a), b2 = P(1, b);
    pos.push(...c0, ...b1, ...a1, ...a1, ...b1, ...b2, ...a1, ...b2, ...a2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  // (winding: the fan goes round counter-clockwise in x/z, which faces down in three's y-up: fix any that do)
  const nrm = geo.getAttribute('normal'), ps = geo.getAttribute('position');
  for (let i = 0; i < pos.length / 9; i++)
    if (nrm.getY(i * 3) < 0)
      for (const c of [0, 1, 2]) {
        const t = ps.getComponent(i * 3 + 1, c);
        ps.setComponent(i * 3 + 1, c, ps.getComponent(i * 3 + 2, c));
        ps.setComponent(i * 3 + 2, c, t);
      }
  // (straight up like the street ribbons: sloped normals put the toon light a step off and the patch showed lighter)
  const up = new Float32Array(pos.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  g.add(new THREE.Mesh(geo, asphaltMat(2)));
}

/** Flat 2D triangles (a list of corners, 3 a triangle) each cut in 4 at its edges' middles, wound the same. */
function split(tris: number[][]): number[][] {
  const out: number[][] = [], mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (let i = 0; i + 2 < tris.length; i += 3) {
    const a = tris[i], b = tris[i + 1], c = tris[i + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return out;
}

function crossingMarks(g: THREE.Object3D, ni: number) {
  const plan = markPlan();
  const line = decal(M(LINE, 0.8), 4);
  /** Flat 2D shape (local x across, y along) laid on the ground at p, facing f. */
  const paint = (m: Mark, tris: number[][], acrossHW = 0) => {
    const pos: number[] = [];
    // (over a jump bump, markY follows its hump: each triangle cut in 16 so the paint doesn't cut through it)
    if (BUMPS.some((b) => Math.hypot(b.x - m.p.x, b.z - m.p.z) < 30)) tris = split(split(tris));
    // (heights from marks.ts `markY`, shared with scripts/zebra-check.ts; on a deck: over the deck)
    for (const [x, y] of tris) pos.push(m.p.x + -m.fz * x + m.fx * y, markY(m, x, y, acrossHW), m.p.z + m.fx * x + m.fz * y);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.add(new THREE.Mesh(geo, line));
  };
  // (wound to face up)
  const quad = (x0: number, y0: number, x1: number, y1: number) => [[x0, y0], [x1, y1], [x0, y1], [x0, y0], [x1, y0], [x1, y1]];
  for (const z of plan.zebras) {
    if (z.ni !== ni) continue;
    // the zebra: bars along the street, across its width
    const tris: number[][] = [];
    // (each bar in 0.5 m pieces so it follows the surface: one 3 m quad sank under the asphalt where a bridge's start
    // bulged, and the zebra showed cut, 2026-12-20)
    for (let x = -z.hw + 0.9; x <= z.hw - 0.6; x += 1.2) for (let y = -1.5; y < 1.49; y += 0.5) tris.push(...quad(x - 0.3, y, x + 0.3, y + 0.5));
    paint(z, tris, z.deck ? z.hw : 0);
  }
  for (const a of plan.arrows) if (a.ni === ni) paint(a, [...quad(-0.16, -2.2, 0.16, 0.6), [0.65, 0.6], [0, 2.0], [-0.65, 0.6]]);
}

/** The gore where a bridge leaves a road at a slant: the strip of grass between the deck's edge and that road's edge
 *  is paved (user 2026-12-19: "pulir el piso" at el Puente del Mirador's start). */
function gorePiece(g: THREE.Object3D, r: RoadDef, k0: number, k1: number) {
  const pts = r.dense, hw = r.w / 2;
  const pos: number[] = [];
  for (const side of [-1, 1]) {
    let prev: number[][] | null = null;
    for (let k = k0; k <= Math.min(k1, pts.length - 2); k++) {
      const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = (-(b.z - a.z) / l) * side, nz = ((b.x - a.x) / l) * side;
      // out from the deck's edge to the first other (ground) road
      let reach = -1;
      for (let t = 0.5; t <= 16; t += 0.5)
        if (nearRoad(a.x + nx * (hw + t), a.z + nz * (hw + t), 0, r, true)) {
          reach = t;
          break;
        }
      if (reach < 0 || deckSpan(r, k)) {
        prev = null;
        continue;
      }
      const e0 = { x: a.x + nx * (hw - 0.3), z: a.z + nz * (hw - 0.3) }, e1 = { x: a.x + nx * (hw + reach + 0.6), z: a.z + nz * (hw + reach + 0.6) };
      const cur = [[e0.x, groundY(e0.x, e0.z) + 0.1, e0.z], [e1.x, groundY(e1.x, e1.z) + 0.1, e1.z]];
      if (prev) pos.push(...prev[0], ...cur[0], ...cur[1], ...prev[0], ...cur[1], ...prev[1]);
      prev = cur;
    }
  }
  if (!pos.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const nrm = geo.getAttribute('normal');
  // (either winding: make every normal face up, the material is single-sided so flip faces that point down)
  for (let i = 0; i < pos.length / 9; i++)
    if (nrm.getY(i * 3) < 0) {
      const p = geo.getAttribute('position');
      for (const c of [0, 1, 2]) {
        const t = p.getComponent(i * 3 + 1, c);
        p.setComponent(i * 3 + 1, c, p.getComponent(i * 3 + 2, c));
        p.setComponent(i * 3 + 2, c, t);
      }
    }
  // (straight up like the street ribbons: sloped normals put the toon light a step off and the patch showed lighter)
  const up = new Float32Array(pos.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  g.add(new THREE.Mesh(geo, asphaltMat(2)));
}

/** The mitred side offset of a road's dense line at k (the average of the segments either side). */
export function mitre(pts: P2[], k: number): { nx: number; nz: number } {
  const a = pts[Math.max(0, k - 1)], b = pts[k], c = pts[Math.min(pts.length - 1, k + 1)];
  const l1 = Math.hypot(b.x - a.x, b.z - a.z) || 1, l2 = Math.hypot(c.x - b.x, c.z - b.z) || 1;
  const t1x = (b.x - a.x) / l1, t1z = (b.z - a.z) / l1, t2x = (c.x - b.x) / l2, t2z = (c.z - b.z) / l2;
  let tx = t1x + t2x, tz = t1z + t2z;
  const tl = Math.hypot(tx, tz) || 1;
  (tx /= tl), (tz /= tl);
  // (scaled so the strip keeps its width round a bend; capped for hairpins)
  const cos = Math.max(0.5, tx * (k > 0 ? t1x : t2x) + tz * (k > 0 ? t1z : t2z));
  return { nx: tz / cos, nz: -tx / cos };
}

/** A deck strip over the dense points ks: top at the road height, sides down `h`, mitred at the bends. */
function woodStrip(r: RoadDef, ks: number[], hw: number, h: number, dip: [boolean, boolean] = [false, false]): THREE.BufferGeometry {
  const pts = r.dense, pos: number[] = [];
  const ring = ks.map((k, i) => {
    const { nx, nz } = mitre(pts, k), p = pts[k];
    // (where the boards come out from under a street's asphalt they start 20 cm under it and rise over 8 m: level with
    // it, the two fought and the boards' edge showed as a saw-tooth, el Muelle Grande, 2026-12-20)
    const fromEnd = Math.min(dip[0] ? i : Infinity, dip[1] ? ks.length - 1 - i : Infinity);
    const y = r.prof[k] - (fromEnd < 4 ? 0.2 * (1 - fromEnd / 4) : 0); // (8 m: a pier leaving at a slant keeps a corner on the street that far)
    return [[p.x + nx * hw, y, p.z + nz * hw], [p.x - nx * hw, y, p.z - nz * hw], [p.x - nx * hw, y - h, p.z - nz * hw], [p.x + nx * hw, y - h, p.z + nz * hw]];
  });
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...c, ...b, ...a, ...d, ...c); // (wound to face out)
  for (let i = 0; i + 1 < ring.length; i++) {
    const A = ring[i], B = ring[i + 1];
    for (let f = 0; f < 4; f++) {
      const f2 = (f + 1) % 4;
      quad(A[f], B[f], B[f2], A[f2]);
    }
  }
  // the end caps
  const c0 = ring[0], c1 = ring[ring.length - 1];
  quad(c0[0], c0[1], c0[2], c0[3]);
  quad(c1[3], c1[2], c1[1], c1[0]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Boards (2026-12-20): one small canvas of planks with tone changes, joints and nail dots, repeated in world space
 *  (4 m a tile; the piers mostly run east-west, so the boards lie across them). */
let woodM: THREE.MeshStandardMaterial | null = null;
function woodMat(): THREE.MeshStandardMaterial {
  if (woodM) return woodM;
  const N = 256, c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!;
  let sd = 3131;
  const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const B = 12, bw = N / B;
  for (let i = 0; i < B; i++) {
    const v = 196 + Math.floor(r() * 44);
    x.fillStyle = `rgb(${v},${Math.floor(v * 0.74)},${Math.floor(v * 0.5)})`;
    x.fillRect(i * bw, 0, bw, N);
    // grain
    x.strokeStyle = 'rgba(120,70,40,0.18)';
    x.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      x.beginPath();
      const gx = i * bw + 3 + r() * (bw - 6);
      x.moveTo(gx, 0);
      x.bezierCurveTo(gx + 3, N * 0.3, gx - 3, N * 0.6, gx + 1, N);
      x.stroke();
    }
    // a joint somewhere along the board, nails beside it
    const jy = Math.floor(r() * N);
    x.fillStyle = 'rgba(90,55,30,0.55)';
    x.fillRect(i * bw, jy, bw, 2);
    x.fillStyle = 'rgba(70,50,40,0.6)';
    for (const ny of [jy - 5, jy + 6]) for (const nx of [i * bw + 5, i * bw + bw - 6]) x.fillRect(nx, ny, 2, 2);
    x.fillStyle = 'rgba(80,45,25,0.6)';
    x.fillRect(i * bw, 0, 2, N);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  woodM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: t });
  woodM.userData.worldUV = 4;
  return woodM;
}

/** A piece of a deck (bridge, pier): slabs following the arch, rails, piers into the water, the centre dashes. */
function deckPiece(g: THREE.Object3D, r: RoadDef, k0: number, k1: number) {
  const pts = r.dense, prof = r.prof;
  const wood = !!r.deck?.wood;
  const slab = M(wood ? 0xc89a6a : 0xe2ddd4, 0.85);
  const line = decal(M(LINE, 0.8), 4);
  const asphalt = asphaltMat(2);
  const piece = (k: number, k2: number, w: number, h: number, dy: number, m: THREE.Material, ox = 0, oz = 0) => {
    const a = pts[k], b = pts[k2];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const mesh = new THREE.Mesh(boxG(w, h, Math.hypot(len, prof[k2] - prof[k]) + 0.1), m);
    mesh.position.set((a.x + b.x) / 2 + ox, (prof[k] + prof[k2]) / 2 + dy, (a.z + b.z) / 2 + oz);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(-Math.atan2(prof[k2] - prof[k], len), Math.atan2(b.x - a.x, b.z - a.z), 0);
    g.add(mesh);
  };
  for (let k = k0; k < k1 && k + 1 < pts.length; k += 2) {
    const k2 = Math.min(pts.length - 1, k + 2);
    // (where the deck still runs over the street it leaves from, that street is the floor: no slab sticking out)
    // (on the embankments at its ends the ground is the floor: a slab there stood up as a lip across the road)
    if (!wood && !deckOnRoad(r, k) && !deckOnRoad(r, k2) && deckSpan(r, k) && deckSpan(r, k2)) piece(k, k2, r.w + 0.4, 1.4, -0.72, slab);
    const yaw = Math.atan2(pts[k2].x - pts[k].x, pts[k2].z - pts[k].z);
    const under = groundY(pts[k].x, pts[k].z);
    if (k % (wood ? 8 : 30) === 0 && under < prof[k] - 2) {
      // (the top stays inside the slab: flat-topped under a sloping deck, it poked through it like a patch of sand)
      const h = prof[k] - (wood ? 0.3 : 0.8) - under + 1;
      if (wood)
        for (const s of [-1, 1]) {
          const px = pts[k].x + Math.cos(yaw) * s * (r.w / 2 - 0.4), pz = pts[k].z - Math.sin(yaw) * s * (r.w / 2 - 0.4);
          add(g, new THREE.CylinderGeometry(0.35, 0.35, h, 8), M(0x8a5a3c, 0.8), px, under + h / 2 - 1, pz);
          // a dark wet band where it meets the water
          if (under < WATER_Y) add(g, new THREE.CylinderGeometry(0.39, 0.39, 0.9, 8), M(0x4a3526, 0.9), px, WATER_Y + 0.1, pz);
        }
      // (the bridges' piers: bridges.ts)
    }
  }
  if (wood) {
    // the boards: one continuous strip with mitred corners (box pieces per 4 m left wedge-shaped holes at every bend
    // of el Muelle Grande, user 2026-12-19)
    const end = Math.min(pts.length - 1, k1 + 1);
    let run: number[] = [];
    const flush = () => {
      const dip: [boolean, boolean] = [run.length > 0 && run[0] > 0 && deckOnRoad(r, run[0] - 1), run.length > 0 && run[run.length - 1] + 1 < pts.length && deckOnRoad(r, run[run.length - 1] + 1)];
      if (run.length > 1) g.add(new THREE.Mesh(woodStrip(r, run, r.w / 2 + 0.2, 0.6, dip), woodMat()));
      run = [];
    };
    for (let k = k0; k <= end; k++) {
      if (deckOnRoad(r, k)) flush();
      else run.push(k);
    }
    flush();
    // where it still lies on the street it leaves from: asphalt just under that street's, run 6 m on under the boards
    // (2026-12-20, map audit: a pier leaving at a slant left a sliver of sand between the street and its square start)
    let a = k0;
    while (a < end && deckOnRoad(r, a)) a++;
    let b = end;
    while (b > a && deckOnRoad(r, b)) b--;
    // (flat across at the deck's own height, sinking under the boards past their start: draped on the ground, three
    // points across, it rose and fell round the boards' top and their edge showed as a saw-tooth, el Muelle Grande)
    if (a > k0) {
      const i1 = Math.min(end, a + 3);
      add(g, drape(pts.slice(k0, i1 + 1), [-r.w / 2, 0, r.w / 2], 0, prof.slice(k0, i1 + 1).map((y, j) => y - 0.02 - 0.15 * Math.max(0, k0 + j - a))), asphalt, 0, 0, 0);
    }
    if (b < end) {
      const i0 = Math.max(k0, b - 3);
      add(g, drape(pts.slice(i0, end + 1), [-r.w / 2, 0, r.w / 2], 0, prof.slice(i0, end + 1).map((y, j) => y - 0.02 - 0.15 * Math.max(0, b - (i0 + j)))), asphalt, 0, 0, 0);
    }
  }
  if (!wood) {
    const end = Math.min(pts.length - 1, k1);
    let a = k0;
    while (a < end && deckOnRoad(r, a)) a++;
    let b = end;
    while (b > a && deckOnRoad(r, b)) b--;
    // where it still lies on the street it leaves from: asphalt just under that street's (it fills the wedge between
    // that street's edge and the deck when the deck leaves at a slant, no sand between)
    // (run 6 m on under the deck: a wide slant left its wedge past one 2 m piece)
    if (a > k0) add(g, drape(pts.slice(k0, Math.min(end, a + 3) + 1), [-r.w / 2, 0, r.w / 2], 0.09), asphalt, 0, 0, 0);
    if (b < end) add(g, drape(pts.slice(Math.max(k0, b - 3), end + 1), [-r.w / 2, 0, r.w / 2], 0.09), asphalt, 0, 0, 0);
    // (on the embankments the ground may sit a few cm over the deck's profile: the deck is drawn over it, else a bump
    // of grass showed through the road where el Puente del Mirador leaves its loop, user 2026-12-20)
    const top = prof.map((y, i) => {
      if (i < a || i > b || deckSpan(r, i)) return y;
      const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      const l = Math.hypot(q.x - o.x, q.z - o.z) || 1, nx = -(q.z - o.z) / l, nz = (q.x - o.x) / l;
      let gy = -Infinity;
      for (const t of [-1, -0.5, 0, 0.5, 1]) gy = Math.max(gy, groundY(p.x + nx * t * r.w / 2, p.z + nz * t * r.w / 2));
      return Math.max(y, gy + 0.06);
    });
    if (b > a) {
      const sl = pts.slice(a, b + 1);
      add(g, drape(sl, [-r.w / 2, 0, r.w / 2], 0.02, top.slice(a, b + 1)), asphalt, 0, 0, 0);
      // where it leaves the street, the deck stands a little over that street's asphalt: close the step (a line of
      // sand showed through it across the road, el paso del Malecón, user 2026-12-20)
      // (only where it really leaves a street: a > k0 / b < end; a piece's own cut ends need nothing)
      for (const i of [a > k0 ? a : -1, b < end ? b : -1]) {
        if (i < 0) continue;
        const p = pts[i], q = pts[i + 1 < pts.length ? i + 1 : i - 1], l = Math.hypot(q.x - p.x, q.z - p.z) || 1, nx = -(q.z - p.z) / l, nz = (q.x - p.x) / l;
        const pos: number[] = [];
        const hw = r.w / 2;
        const L = { x: p.x + nx * hw, z: p.z + nz * hw }, R = { x: p.x - nx * hw, z: p.z - nz * hw };
        const y0L = groundY(L.x, L.z) - 0.3, y0R = groundY(R.x, R.z) - 0.3, y1 = top[i] + 0.02;
        // both windings (seen from either side)
        pos.push(L.x, y0L, L.z, R.x, y0R, R.z, R.x, y1, R.z, L.x, y0L, L.z, R.x, y1, R.z, L.x, y1, L.z);
        pos.push(L.x, y0L, L.z, R.x, y1, R.z, R.x, y0R, R.z, L.x, y0L, L.z, L.x, y1, L.z, R.x, y1, R.z);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.computeVertexNormals();
        add(g, geo, asphalt, 0, 0, 0);
      }
    }
    /** a paint strip on the deck at o across (half width hw), over a jump bump's hump where there is one */
    const deckLine = (p: P2, q: P2, y0: number, y1: number, o: number, hw: number) => {
      const ob = overBump(p, q, o, (t) => y0 + (y1 - y0) * t);
      add(g, ob ? drape(ob.pts, [o - hw, o + hw], 0.07, ob.ys) : drape([p, q], [o - hw, o + hw], 0.07, [y0, y1]), line, 0, 0, 0);
    };
    for (let i = a + 1; i < b; i += 3) {
      if (deckZebraNear(pts[i].x, pts[i].z, 4)) continue; // (not through a zebra)
      for (const o of [-r.w / 4, 0, r.w / 4]) deckLine(pts[i], pts[i + 1], top[i], top[i + 1], o, 0.13);
    }
    // (bridges 2026-12-20) solid edge lines, and a faint expansion joint across every ~40 m of the span
    for (let i = a + 1; i < b; i++) {
      // (on the span only: where a deck leaves its street at a slant, its edge ran across that street's lanes)
      if (!deckSpan(r, i) || !deckSpan(r, i + 1) || deckZebraNear(pts[i].x, pts[i].z, 6)) continue;
      const hw = r.w / 2;
      deckLine(pts[i], pts[i + 1], top[i], top[i + 1], -hw + 0.535, 0.085);
      deckLine(pts[i], pts[i + 1], top[i], top[i + 1], hw - 0.535, 0.085);
      if (i % 26 === 0 && deckSpan(r, i)) {
        const p = pts[i], q = pts[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z) || 1, ux = ((q.x - p.x) / l) * 0.2, uz = ((q.z - p.z) / l) * 0.2;
        add(g, drape([{ x: p.x - ux, z: p.z - uz }, { x: p.x + ux, z: p.z + uz }], [-hw + 0.2, hw - 0.2], 0.065, [top[i], top[i]]), JOINT, 0, 0, 0);
      }
    }
  }
}

/** A piece of a deck's rail (bridge, pier; a pier's closed end too): the bar and a post every ~4 m. */
function railPiece(g: THREE.Object3D, rl: Rail, i0: number, i1: number, wood: boolean) {
  const m = M(wood ? 0xfff1dc : 0xf0ece4, 0.6);
  const postM = wood ? M(0xa86f45, 0.8) : m;
  // (stage 6) a low cream kerb along the deck's side under the rail, and a reflector on every third post (red on the
  // right, white on the left as you drive out; emissive colour, no lights)
  const kerbM = M(0xf3e6cc, 0.85), refl = M(rl.side > 0 ? 0xe2524a : 0xfff7e6, 0.4, rl.side > 0 ? 0xe2524a : 0xfff1c8);
  let posts = Math.floor(i0 / 2);
  let acc = 0;
  for (let i = i0; i < i1 && i + 1 < rl.pts.length; i++) {
    const a = rl.pts[i], b = rl.pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 0.05) continue;
    if (!wood && rl.side !== 0) {
      // inward of the rail (its offset was +side along (tz, -tx))
      const tx = (b.x - a.x) / len, tz = (b.z - a.z) / len, ix = -tz * rl.side * 0.3, iz = tx * rl.side * 0.3;
      const k = new THREE.Mesh(boxG(0.45, 0.22, len + 0.04), kerbM);
      k.position.set((a.x + b.x) / 2 + ix, (rl.ys[i] + rl.ys[i + 1]) / 2 + 0.11, (a.z + b.z) / 2 + iz);
      k.rotation.order = 'YXZ';
      k.rotation.set(-Math.atan2(rl.ys[i + 1] - rl.ys[i], len), Math.atan2(b.x - a.x, b.z - a.z), 0);
      g.add(k);
    }
    // (piers, 2026-12-20: two white rails between wooden posts)
    for (const yb of wood ? [1.1, 0.6] : [1.1]) {
      const mesh = new THREE.Mesh(boxG(wood ? 0.14 : 0.3, wood ? 0.16 : 0.2, Math.hypot(len, rl.ys[i + 1] - rl.ys[i]) + 0.12), m);
      mesh.position.set((a.x + b.x) / 2, (rl.ys[i] + rl.ys[i + 1]) / 2 + yb, (a.z + b.z) / 2);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.set(-Math.atan2(rl.ys[i + 1] - rl.ys[i], len), Math.atan2(b.x - a.x, b.z - a.z), 0);
      g.add(mesh);
    }
    if (i === 0 || acc >= 4) {
      add(g, boxG(wood ? 0.26 : 0.16, wood ? 1.3 : 1.1, wood ? 0.26 : 0.16), postM, a.x, rl.ys[i] + (wood ? 0.65 : 0.55), a.z);
      // a life ring on every sixth post, hung on the outside
      if (wood && rl.side !== 0 && posts++ % 6 === 3) {
        const yaw = Math.atan2(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / len, tz = (b.z - a.z) / len;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.12, 5, 12), M(0xff6a4d, 0.6));
        ring.position.set(a.x + tz * rl.side * 0.22 + tx * 0.6, rl.ys[i] + 0.8, a.z - tx * rl.side * 0.22 + tz * 0.6);
        ring.rotation.y = yaw + Math.PI / 2;
        g.add(ring);
      }
      if (!wood && posts++ % 3 === 0) add(g, boxG(0.18, 0.14, 0.06), refl, a.x, rl.ys[i] + 0.82, a.z, Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2);
      acc = 0;
    }
    acc += len;
  }
  if (i1 >= rl.pts.length - 1) {
    const e = rl.pts[rl.pts.length - 1];
    add(g, boxG(0.16, 1.1, 0.16), m, e.x, rl.ys[rl.ys.length - 1] + 0.55, e.z);
  }
}

/** Guard rail along a fence segment. */
function fencePiece(g: THREE.Object3D, f: (typeof FENCES)[number], post: boolean) {
  const len = Math.hypot(f.b.x - f.a.x, f.b.z - f.a.z);
  const yaw = Math.atan2(f.b.x - f.a.x, f.b.z - f.a.z);
  const m = new THREE.Mesh(boxG(0.25, 0.35, len + 0.05), M(0xf4f1ea, 0.5));
  m.position.set((f.a.x + f.b.x) / 2, (f.ya + f.yb) / 2 + 0.85, (f.a.z + f.b.z) / 2);
  m.rotation.order = 'YXZ';
  m.rotation.set(-Math.atan2(f.yb - f.ya, len), yaw, 0);
  g.add(m);
  if (post) add(g, boxG(0.15, 0.9, 0.15), M(0x8b8f9c, 0.6), f.a.x, f.ya + 0.45, f.a.z);
}

/** A fence's or rail's end piece (map audit stage 3): the beam turned down into the ground off the road, a stout
 *  post on the end with a red and white reflector. */
function barrierEnd(g: THREE.Object3D, b: BarrierEnd) {
  if (b.wood) {
    // a wood railing's end: a stout post on a stone foot, an ivory cap and a coral band
    add(g, boxG(0.7, 0.3, 0.7), M(0xeadcc0, 0.7), b.x, b.y + 0.15, b.z);
    add(g, boxG(0.42, 1.5, 0.42), M(0xa8723f, 0.8), b.x, b.y + 1.05, b.z);
    add(g, boxG(0.46, 0.14, 0.46), M(0xe8665c, 0.6), b.x, b.y + 1.45, b.z);
    add(g, new THREE.SphereGeometry(0.22, 10, 8), M(0xfbf1dc, 0.6), b.x, b.y + 1.95, b.z);
    return;
  }
  const beamM = M(b.kind === 'fence' ? 0xf4f1ea : 0xf0ece4, 0.5);
  const top = b.y + b.top;
  if (b.len > 0.3) {
    const tx = b.x + b.dx * b.len, tz = b.z + b.dz * b.len, ty = Math.max(groundY(tx, tz), surfaceY(tx, tz)) + 0.12;
    const dy = ty - top, len = Math.hypot(b.len, dy);
    const m = new THREE.Mesh(boxG(b.kind === 'fence' ? 0.25 : 0.3, b.kind === 'fence' ? 0.35 : 0.2, len + 0.1), beamM);
    m.position.set((b.x + tx) / 2, (top + ty) / 2, (b.z + tz) / 2);
    m.rotation.order = 'YXZ';
    m.rotation.set(-Math.atan2(dy, b.len), Math.atan2(b.dx, b.dz), 0);
    g.add(m);
    // a little foot where it meets the ground
    add(g, boxG(0.5, 0.2, 0.5), M(STONE, 0.85), tx, ty - 0.05, tz, Math.atan2(b.dx, b.dz));
  }
  const ph = b.top + 0.35, yaw = Math.atan2(b.dx, b.dz);
  // (stage 6) a small grey concrete base
  add(g, boxG(0.6, 0.22, 0.6), M(0xb9b4ad, 0.9), b.x, b.y + 0.06, b.z, yaw);
  add(g, boxG(0.32, ph, 0.32), M(0x8b8f9c, 0.6), b.x, b.y + ph / 2 - 0.05, b.z, yaw);
  // the reflector: red band over white, facing both ways along the run
  add(g, boxG(0.34, 0.16, 0.34), M(0xf4f1ea, 0.4), b.x, b.y + ph - 0.32, b.z, yaw);
  add(g, boxG(0.34, 0.16, 0.34), M(0xe2524a, 0.4), b.x, b.y + ph - 0.16, b.z, yaw);
}

/** The asphalt of a bridge's rounded corner (BRIDGE_JOINS): a fan from the corner out to the curve. */
function joinFill(g: THREE.Object3D, j: BridgeJoin) {
  const Y = (p: P2) => Math.max(groundY(p.x, p.z), surfaceY(p.x, p.z)) + 0.11;
  const pos: number[] = [];
  const c = j.fill[0];
  for (let i = 1; i + 1 < j.fill.length; i++) {
    const a = j.fill[i], b = j.fill[i + 1];
    pos.push(c.x, Y(c), c.z, a.x, Y(a), a.z, b.x, Y(b), b.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const ps = geo.getAttribute('position'), nrm = geo.getAttribute('normal');
  for (let i = 0; i < pos.length / 9; i++)
    if (nrm.getY(i * 3) < 0)
      for (const cc of [0, 1, 2]) {
        const t = ps.getComponent(i * 3 + 1, cc);
        ps.setComponent(i * 3 + 1, cc, ps.getComponent(i * 3 + 2, cc));
        ps.setComponent(i * 3 + 2, cc, t);
      }
  const up = new Float32Array(pos.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  g.add(new THREE.Mesh(geo, asphaltMat(2)));
}

/** el Túnel's vault: walls straight up to VH, then a quarter ellipse in to the crown VT (k 0 → 1: wall top → crown),
 *  as (across from the centre, up from the road). The portals' arch follows the same curve. */
const VH = 6.2, VT = 11.4, VN = 6;
const vaultAt = (hw: number, k: number): [number, number] => {
  const a = (k * Math.PI) / 2;
  return [Math.cos(a) * hw, VH + Math.sin(a) * (VT - VH)];
};
const TUNNEL_LAMP = new THREE.MeshStandardMaterial({ color: 0xfff3b0, roughness: 0.4, emissive: 0xffd06a, emissiveIntensity: 2.2 });
/** Inside the tunnel: lighter blue-grey with a strong lift of its own (the roof keeps the sun and sky out: in toon
 *  shading it went dark purple). */
const TUNNEL_IN = {
  wall: new THREE.MeshStandardMaterial({ color: 0xaeb8cc, roughness: 0.95, emissive: 0x5d6680, emissiveIntensity: 1 }),
  vault: new THREE.MeshStandardMaterial({ color: 0xc2c8d6, roughness: 0.95, emissive: 0x686f86, emissiveIntensity: 1 }),
  chev: new THREE.MeshStandardMaterial({ color: 0xffc23a, roughness: 0.5, emissive: 0xffb020, emissiveIntensity: 0.5 }),
  chevBg: new THREE.MeshStandardMaterial({ color: 0x2f3a5a, roughness: 0.8 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x2bb3b1, roughness: 0.7, emissive: 0x2bb3b1, emissiveIntensity: 0.5 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xf3e6cc, roughness: 0.8, emissive: 0xb8ab90, emissiveIntensity: 0.5 }),
};
/** Everything only seen from inside the tunnel (~47k tris: vault strips, lamp rows, bands, chevrons): drawn only
 *  within `INSIDE_FAR` of its tile (from 500–900 m off they were drawn though nothing of them can be seen). */
const TUNNEL_INSIDE = new Set<THREE.Material>([TUNNEL_IN.wall, TUNNEL_IN.vault, TUNNEL_IN.chev, TUNNEL_IN.chevBg, TUNNEL_IN.teal, TUNNEL_IN.cream, TUNNEL_LAMP]);
const INSIDE_FAR = 260;
/** The camera's distance to the nearest tunnel's centre line (its tile is one ~550 m box, so the tile's distance
 *  said nothing). */
function tunnelDist(x: number, z: number): number {
  let best = Infinity;
  for (const c of COVERS) {
    if (c.kind !== 'tunnel') continue;
    for (let i = 0; i < c.pts.length; i += 4) best = Math.min(best, Math.hypot(c.pts[i].x - x, c.pts[i].z - z));
  }
  return best;
}

/** el Túnel ("Túnel Marea", 2026-12-20): a long building straight over the road (walls on both sides, a thick roof
 *  slab). Inside: concrete walkways along both walls (the grass strip between the asphalt and the wall is gone),
 *  teal and cream bands on the walls, two rows of warm lamp strips (emissive, no lights). Over each mouth a big
 *  portal with the name and a teal band. */
function tunnel(g: THREE.Object3D, c: (typeof COVERS)[number]) {
  // (inside, user 2026-12-20 "más producción", their picture: a vault, lamp rows that glow, chevrons; lighter
  // tones with a little lift, since the roof keeps the sun out and it read dark purple)
  const wallM = M(0xf1e6d2, 0.9), roofM = M(0xe4ded4, 0.85), inM = TUNNEL_IN.wall;
  const vaultM = TUNNEL_IN.vault;
  const lampM = TUNNEL_LAMP, chevM = TUNNEL_IN.chev, chevBg = TUNNEL_IN.chevBg;
  const tealM = M(0x2bb3b1, 0.7), creamM = M(0xf3e6cc, 0.8), coralM = M(0xe8665c, 0.6);
  const tealIn = TUNNEL_IN.teal, creamIn = TUNNEL_IN.cream;
  const walk = decal(M(0xd9d3c9, 0.9), 3);
  const step = 2;
  let sArc = 0;
  for (let i = 0; i + step < c.pts.length; i += step) {
    const a = c.pts[i], b = c.pts[i + step];
    const len = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const y = (c.prof[i] + c.prof[i + step]) / 2, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    const nx = Math.cos(yaw), nz = -Math.sin(yaw);
    const seg = i / step, H = c.height + 9; // (the building's full height over the road: walls + the block on top)
    for (const sd of [-1, 1]) {
      // the wall: grey inside, a cream building facade outside (World Polish 2026-12-20, user: "falta la parte de afuera
      // del túnel": it was one flat grey slab under a dark overhang)
      add(g, boxG(1.2, H + 1, len + 0.3), wallM, mx + nx * sd * (c.hw + 0.6), y + (H + 1) / 2 - 1.5, mz + nz * sd * (c.hw + 0.6), yaw);
      add(g, boxG(0.12, c.height + 1, len + 0.3), inM, mx + nx * sd * (c.hw - 0.07), y + (c.height + 1) / 2 - 0.5, mz + nz * sd * (c.hw - 0.07), yaw);
      const ox = mx + nx * sd * (c.hw + 1.25), oz = mz + nz * sd * (c.hw + 1.25);
      add(g, boxG(0.4, 0.7, len + 0.3), M(0xe2d3b8, 0.85), ox, y + H - 0.1, oz, yaw); // the cap
      // (user 2026-12-20, their picture: a cream wall in panels with a mural of soft sea waves over its lower half,
      // fish swimming in it, a sun now and then; not a hotel)
      const ry = yaw + (sd > 0 ? Math.PI / 2 : -Math.PI / 2), tx = Math.sin(yaw), tz = Math.cos(yaw);
      // the face's +z after ry points outward; its +x runs along -tangent on the +side: flip arc length there so the
      // mural reads continuous on both sides
      const s0 = sArc, s1 = sArc + len;
      const px = ox + nx * sd * 0.16, pz = oz + nz * sd * 0.16;
      if (sd > 0) muralPiece(g, 4000 - s1, 4000 - s0, H + 1.4, px, y + (H + 1.4) / 2 - 1.5, pz, ry, -tx, -tz);
      else muralPiece(g, s0, s1, H + 1.4, px, y + (H + 1.4) / 2 - 1.5, pz, ry, tx, tz);
      // panel joints every ~12 m
      const j0 = Math.ceil(s0 / 12), j1 = Math.floor(s1 / 12);
      for (let j = j0; j <= j1; j++) {
        const t = j * 12 - (s0 + s1) / 2;
        add(g, boxG(0.5, H + 1, 0.6), M(0xe8dbc2, 0.85), px + tx * t + nx * sd * 0.1, y + (H + 1) / 2 - 1.5, pz + tz * t + nz * sd * 0.1, yaw);
      }
      // a fish every ~26 m (in the wave bands), a sun every ~90 m
      const fr = Math.abs(Math.sin(Math.round(s0) * 12.9898 + sd * 78.233) * 43758.5453) % 1;
      if (Math.floor(s1 / 26) > Math.floor(s0 / 26)) {
        const fs = 3.6 + fr * 2.8, fh = 2.5 + fr * (H * 0.3);
        muralSticker(g, 'fish', fs, fs / 2, px + nx * sd * 0.18, y + fh, pz + nz * sd * 0.18, ry);
      }
      if (Math.floor(s1 / 90) > Math.floor(s0 / 90)) muralSticker(g, 'sun', 4.5, 4.5, px + nx * sd * 0.18, y + H * 0.72, pz + nz * sd * 0.18, ry);
      // (no agaves at the foot: user 2026-12-20, less weight)
      // bands on the wall's inner face
      add(g, boxG(0.08, 0.9, len + 0.3), tealIn, mx + nx * sd * (c.hw - 0.17), y + 1.9, mz + nz * sd * (c.hw - 0.17), yaw);
      add(g, boxG(0.08, 0.35, len + 0.3), creamIn, mx + nx * sd * (c.hw - 0.17), y + 2.6, mz + nz * sd * (c.hw - 0.17), yaw);
      add(g, boxG(0.08, 0.3, len + 0.3), creamIn, mx + nx * sd * (c.hw - 0.17), y + VH - 0.4, mz + nz * sd * (c.hw - 0.17), yaw);
      // the walkway from the asphalt's edge to the wall
      add(g, drape([a, b], sd < 0 ? [-c.hw - 0.2, -c.hw + 2.6] : [c.hw - 2.6, c.hw + 0.2], 0.2, [c.prof[i], c.prof[i + step]]), walk, 0, 0, 0);
      add(g, boxG(0.14, 0.2, len + 0.3), creamM, mx + nx * sd * (c.hw - 2.6), y + 0.11, mz + nz * sd * (c.hw - 2.6), yaw);
      // the vault: from the wall's top (VH) curving in to the crown (VT), in strips
      for (let k = 0; k < VN; k++) {
        const [x0, y0] = vaultAt(c.hw, k / VN), [x1, y1] = vaultAt(c.hw, (k + 1) / VN);
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = Math.hypot(x1 - x0, y1 - y0) + 0.06;
        const m = add(g, boxG(w, 0.16, len + 0.3), vaultM, mx + nx * sd * cx, y + cy, mz + nz * sd * cx, 0);
        m.rotation.set(0, yaw, sd * Math.atan2(y1 - y0, x1 - x0), 'YXZ');
      }
      // two rows of lamps on the vault, one every segment, glowing
      {
        const [lx, ly] = vaultAt(c.hw, 0.62), [lx2, ly2] = vaultAt(c.hw, 0.68);
        const m = add(g, boxG(0.9, 0.12, Math.min(2.4, len * 0.6)), lampM, mx + nx * sd * lx, y + ly - 0.12, mz + nz * sd * lx, 0);
        m.rotation.set(0, yaw, sd * Math.atan2(ly2 - ly, lx2 - lx), 'YXZ');
      }
      // yellow chevrons on a navy panel every ~42 m, pointing the way that side's traffic goes (right-hand lanes)
      if (Math.floor(s1 / 42) > Math.floor(s0 / 42)) {
        const dir = sd < 0 ? 1 : -1, wx = mx + nx * sd * (c.hw - 0.1), wz = mz + nz * sd * (c.hw - 0.1);
        add(g, boxG(0.08, 1.5, 4.4), chevBg, wx, y + 4.4, wz, yaw);
        for (const t of [-1.3, 0, 1.3])
          for (const up of [1, -1]) {
            // a '<' is two bars from its tip; tip toward `dir`
            const ox2 = wx - nx * sd * 0.06 + tx * (t * dir + dir * -0.22), oz2 = wz - nz * sd * 0.06 + tz * (t * dir + dir * -0.22);
            const m = add(g, boxG(0.06, 0.22, 0.75), chevM, ox2, y + 4.4 + up * 0.24, oz2, 0);
            m.rotation.set(up * dir * 0.62, yaw, 0, 'YXZ');
          }
      }
    }
    sArc += len;
    // the building on top, flush with the walls (it overhung 4 m each side: a dark underside from outside)
    add(g, boxG(c.hw * 2 + 2.4, 9, len + 0.3), roofM, mx, y + c.height + 4.5, mz, yaw);
    if (seg % 5 === 2) add(g, boxG(2.2, 1.4, 1.6), M(0xd8d2c8, 0.8), mx + nx * 3, y + H + 0.7, mz + nz * 3, yaw); // roof units
    if (seg % 7 === 4) add(g, boxG(2.6, 2.2, 2.6), M(0xf1e6d2, 0.8), mx - nx * 5, y + H + 1.1, mz - nz * 5, yaw);
  }
  // portals over both mouths (user 2026-12-20, their picture: a cream face with an arched mouth ringed in teal, teal
  // bands on the piers, the wave logo over the name in fat letters, a cornice on top)
  const A = landmarkAtlas(groundDecal);
  for (const i of [0, c.pts.length - 1]) {
    const a = c.pts[Math.max(0, i - 1)], b = c.pts[Math.min(c.pts.length - 1, i + 1)];
    const yaw = Math.atan2(b.x - a.x, b.z - a.z), nx = Math.cos(yaw), nz = -Math.sin(yaw);
    const out = i === 0 ? -1 : 1, fx = Math.sin(yaw) * out, fz = Math.cos(yaw) * out; // (outward, along the road)
    const face = yaw + (out > 0 ? 0 : Math.PI);
    const p = c.pts[i], y = c.prof[i], W = c.hw + 5, TOP = c.height + 9;
    // the face: a slab with the arch cut out (its local +z faces out of the tunnel)
    const arch = (grow: number) => {
      const pts: THREE.Vector2[] = [];
      for (let k = 0; k <= 16; k++) {
        const [x, yy] = vaultAt(c.hw + grow, k / 16);
        pts.push(new THREE.Vector2(x, yy + grow * 0.6));
      }
      return [new THREE.Vector2(c.hw + grow, -1 - grow), ...pts, ...pts.slice(0, -1).reverse().map((v) => new THREE.Vector2(-v.x, v.y)), new THREE.Vector2(-c.hw - grow, -1 - grow)];
    };
    const slab = (outer: THREE.Vector2[], hole: THREE.Vector2[], depth: number, m: THREE.Material, dz: number) => {
      const sh = new THREE.Shape(outer);
      sh.holes.push(new THREE.Path(hole));
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 1 });
      geo.translate(0, 0, dz - depth / 2);
      add(g, geo, m, p.x, y, p.z, face);
    };
    const rect = (w: number, y0: number, y1: number) => [new THREE.Vector2(-w, y0), new THREE.Vector2(w, y0), new THREE.Vector2(w, y1), new THREE.Vector2(-w, y1)];
    slab(rect(W, -1.5, TOP), arch(0), 3, wallM, 0.4);
    // the teal ring round the arch, standing proud, and a thin coral line outside it
    slab(arch(1.3), arch(0), 0.5, tealM, 2.05);
    slab(arch(1.6), arch(1.3), 0.3, coralM, 2.0);
    // piers: proud cream blocks each side with two teal bands, a coral cap
    for (const sd of [-1, 1]) {
      const qx = p.x + nx * sd * (W - 1.6) + fx * 2.1, qz = p.z + nz * sd * (W - 1.6) + fz * 2.1;
      add(g, boxG(3.4, TOP + 1.5, 1.2), wallM, qx, y + (TOP + 1.5) / 2 - 1.5, qz, yaw);
      for (const by of [c.height * 0.55, c.height * 0.55 + 1.3]) add(g, boxG(3.5, 0.6, 1.3), tealM, qx, y + by, qz, yaw);
      add(g, boxG(3.8, 0.8, 1.6), coralM, qx, y + TOP + 0.4, qz, yaw);
    }
    // the cornice along the top
    add(g, boxG(W * 2 + 0.6, 0.7, 3.8), M(0xe9dcc3, 0.85), p.x + fx * 0.6, y + TOP + 0.35, p.z + fz * 0.6, yaw);
    // the wave logo: three teal waves (little slabs along a sine) over the name
    const ly = y + c.height + 6.4, lw = Math.min(10, c.hw);
    for (let r = 0; r < 3; r++) {
      const N = 14, ww = lw * (1 - r * 0.18), yy = ly + 2.3 - r * 0.62;
      for (let k = 0; k < N; k++) {
        const u0 = -ww / 2 + (ww * k) / N, u1 = u0 + ww / N;
        const v0 = Math.sin((u0 / ww) * Math.PI * 4) * 0.22, v1 = Math.sin((u1 / ww) * Math.PI * 4) * 0.22;
        const m = add(g, boxG(Math.hypot(u1 - u0, v1 - v0) + 0.05, 0.26, 0.3), r === 1 ? M(0x5fd0cb, 0.7) : tealM, p.x + nx * ((u0 + u1) / 2) * (out > 0 ? 1 : -1) + fx * 2.1, yy + (v0 + v1) / 2, p.z + nz * ((u0 + u1) / 2) * (out > 0 ? 1 : -1) + fz * 2.1, 0);
        m.rotation.set(0, face, Math.atan2(v1 - v0, u1 - u0), 'YXZ');
      }
    }
    const sw = Math.min(26, c.hw * 2 + 4);
    atlasQuad(g, A.sign, 'tunel', sw, sw / 4, p.x + fx * 2.0, y + c.height + 3.6, p.z + fz * 2.0, face);
  }
}

/** A wedge of land between streets too small for houses: paved like the streets around it. */
function pavedGap(g: THREE.Object3D, gap: P2[]) {
  // grown past the 1 m sidewalk it was cut at, so it meets the streets' asphalt (mitred outward normals)
  const n = gap.length;
  const loop = gap.map((p, k) => {
    const a = gap[(k - 1 + n) % n], b = gap[(k + 1) % n];
    const e0 = { x: p.z - a.z, z: -(p.x - a.x) }, e1 = { x: b.z - p.z, z: -(b.x - p.x) };
    const l0 = Math.hypot(e0.x, e0.z) || 1, l1 = Math.hypot(e1.x, e1.z) || 1;
    let x = e0.x / l0 + e1.x / l1, z = e0.z / l0 + e1.z / l1;
    const l = Math.hypot(x, z) || 1, cos = Math.max(0.5, (x / l) * (e1.x / l1) + (z / l) * (e1.z / l1));
    (x /= l), (z /= l);
    return { x: p.x + (x * 1.4) / cos, z: p.z + (z * 1.4) / cos };
  });
  const shape = loop.map((p) => new THREE.Vector2(p.x, p.z));
  const pos: number[] = [];
  for (const tri of THREE.ShapeUtils.triangulateShape(shape, []))
    // (counter-clockwise in x, z faces down: each triangle reversed to face up)
    for (const i of [tri[0], tri[2], tri[1]]) pos.push(loop[i].x, groundY(loop[i].x, loop[i].z) + 0.11, loop[i].z);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.add(new THREE.Mesh(geo, asphaltMat(2)));
}

/** A glorieta's island: a kerb, a grass top and a tree or three (el Mirador's holds the lookout). Draped on the ground
 *  (a flat one on a slope stood 2.5 m out of the low side like a wall, user 2026-12-19). */
function island(g: THREE.Object3D, isl: (typeof ISLANDS)[number]) {
  const n = Math.max(20, Math.round(isl.r * 3)), KERB = isl.drive ? 0.14 : 0.35;
  const ring = (r: number, dy: number) =>
    Array.from({ length: n }, (_, k) => {
      const a = (k / n) * Math.PI * 2, x = isl.c.x + Math.cos(a) * r, z = isl.c.z + Math.sin(a) * r;
      return new THREE.Vector3(x, groundY(x, z) + dy, z);
    });
  const lo = ring(isl.r + 0.05, -0.6), hi = ring(isl.r, KERB), top = ring(isl.r - 0.4, KERB + 0.04);
  const cy = groundY(isl.c.x, isl.c.z) + KERB + 0.04;
  const kerb: number[] = [], grass: number[] = [];
  // (the grass in rings every ~3 m, each on the ground under it: one fan from the rim to the middle let the terrain
  // poke through in pale patches and spikes, World Polish 2026-12-20, user's picture of la glorieta del Parque)
  const NR = Math.max(1, Math.round((isl.r - 0.4) / 3));
  const rings = [top, ...Array.from({ length: NR - 1 }, (_, i) => ring((isl.r - 0.4) * (1 - (i + 1) / NR), KERB + 0.04))];
  for (let k = 0; k < n; k++) {
    const k1 = (k + 1) % n;
    kerb.push(...lo[k].toArray(), ...lo[k1].toArray(), ...hi[k1].toArray(), ...lo[k].toArray(), ...hi[k1].toArray(), ...hi[k].toArray());
    kerb.push(...hi[k].toArray(), ...hi[k1].toArray(), ...top[k1].toArray(), ...hi[k].toArray(), ...top[k1].toArray(), ...top[k].toArray());
    for (let i = 0; i + 1 < rings.length; i++) {
      const A = rings[i], B = rings[i + 1];
      grass.push(...A[k].toArray(), ...A[k1].toArray(), ...B[k1].toArray(), ...A[k].toArray(), ...B[k1].toArray(), ...B[k].toArray());
    }
    const L = rings[rings.length - 1];
    grass.push(...L[k].toArray(), ...L[k1].toArray(), isl.c.x, cy, isl.c.z);
  }
  for (const [pos, col] of [[kerb, STONE], [grass, /glorieta del (Mirador|Faro)/.test(isl.name) ? 0xd9d2c3 : 0x9fcf84]] as const) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    // (wound clockwise seen from above: flip to face up/out)
    const idx = [];
    for (let i = 0; i < pos.length / 3; i += 3) idx.push(i, i + 2, i + 1);
    geo.setIndex(idx);
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, M(col, 0.9)));
  }
  // its piece (2026-12-20: by size and town, MONUMENTS); its trees are ISLAND_TREES, drawn with the blocks
  const m = MONUMENTS.find((q) => q.island === isl.name);
  if (m) withKit(g, (b) => monument(b, m));
  // el Mirador's plaza: a compass rose round the kiosk
  if (/glorieta del Mirador/.test(isl.name)) atlasQuad(g, landmarkAtlas(groundDecal).ground, 'rose', 26, 26, isl.c.x, groundY(isl.c.x, isl.c.z) + KERB + 0.09, isl.c.z, 0, true);
}

/** A straight line split every 2 m (for draping). */
const dense2 = (l: P2[]) => {
  const out: P2[] = [];
  for (let i = 0; i + 1 < l.length; i++) {
    const n = Math.max(1, Math.ceil(Math.hypot(l[i + 1].x - l[i].x, l[i + 1].z - l[i].z) / 2));
    for (let k = 0; k < n; k++) out.push({ x: l[i].x + ((l[i + 1].x - l[i].x) * k) / n, z: l[i].z + ((l[i + 1].z - l[i].z) * k) / n });
  }
  out.push(l[l.length - 1]);
  return out;
};

/** A Builder whose triangles go into the kit's atlas material (merged into the tile's one mesh). */
function withKit(g: THREE.Object3D, fn: (b: Builder) => void) {
  const b = withLod(new Builder());
  b.small = new Builder(); // (landmarks' small pieces: city LOD, see Kit.geo)
  fn(b);
  addBuilt(g, b, kitMats().kit);
  addBuilt(g, b.small, kitMats().mid);
}
const groundDecal = (m: THREE.MeshStandardMaterial) => decal(m, 3);

/** A leftover wedge between streets as a little planted island: kerb, grass, a tree if there is room. */
function planter(g: THREE.Object3D, poly: P2[]) {
  const KERB = 0.35, n = poly.length;
  const v = (p: P2, dy: number) => new THREE.Vector3(p.x, groundY(p.x, p.z) + dy, p.z);
  const kerb: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = poly[k], b = poly[(k + 1) % n];
    const a0 = v(a, -0.6), b0 = v(b, -0.6), a1 = v(a, KERB), b1 = v(b, KERB);
    // (counter-clockwise in x, z: the outside is on the right of a→b; wound to face out)
    kerb.push(...a0.toArray(), ...a1.toArray(), ...b1.toArray(), ...a0.toArray(), ...b1.toArray(), ...b0.toArray());
  }
  const shape = poly.map((p) => new THREE.Vector2(p.x, p.z));
  const grass: number[] = [];
  let best = { A: 0, x: 0, z: 0 };
  for (const tri of THREE.ShapeUtils.triangulateShape(shape, [])) {
    const [p, q, r] = tri.map((i) => poly[i]);
    for (const t of [p, r, q]) grass.push(t.x, groundY(t.x, t.z) + KERB + 0.04, t.z);
    const A = Math.abs((q.x - p.x) * (r.z - p.z) - (r.x - p.x) * (q.z - p.z)) / 2;
    if (A > best.A) best = { A, x: (p.x + q.x + r.x) / 3, z: (p.z + q.z + r.z) / 3 };
  }
  for (const [pos, col] of [[kerb, STONE], [grass, 0x9fcf84]] as const) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, M(col, 0.9)));
  }
  if (best.A > 25) tree(g, { kind: 'block', look: 'tree', x: best.x, z: best.z, y: groundY(best.x, best.z) + KERB, w: 1, d: 1, h: best.A > 80 ? 4.5 : 3, color: 0 });
}

// ---- pieces -----------------------------------------------------------------

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
/** A sign's face. With a business: its proper name big, its kind small under it, in its colours (phase 6,
 *  docs/negocios.md); else the place's name on cream. The text shrinks to fit. */
function signDraw(x: CanvasRenderingContext2D, text: string, bg: string, biz?: Biz) {
  const ink = biz ? hex(biz.accent) : '#2a2240';
  x.fillStyle = biz ? '#fff8ea' : bg;
  x.beginPath();
  x.roundRect(4, 4, 504, 120, 30);
  x.fill();
  x.lineWidth = 10;
  x.strokeStyle = ink;
  x.stroke();
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const fit = (t: string, px: number, maxW: number) => {
    let f = px;
    do x.font = `800 ${f}px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif`;
    while (x.measureText(t).width > maxW && --f > 18);
  };
  const strip = (t: string) => t.replace(/^(el|la|los|las) /, '');
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  if (biz && text.startsWith(biz.type + ' ')) {
    const proper = text.slice(biz.type.length + 1), kind = strip(biz.type);
    x.fillStyle = ink;
    fit(proper, 60, 470);
    x.fillText(proper, 256, 54);
    x.fillStyle = '#5a5060';
    fit(kind.toUpperCase(), 26, 400);
    x.fillText(kind.toUpperCase(), 256, 100);
  } else {
    x.fillStyle = ink;
    fit(cap(strip(text)), 66, 470);
    x.fillText(cap(strip(text)), 256, 68);
  }
}

// Sign atlas (optimization 2026-12-21): every sign used to be its own 512×128 canvas texture + material, so none merged
// into its tile (one draw call + one ink hull each, ~250 of them). Now they share 1024² pages of 16 cells (2 × 8),
// one material per page, so a tile's signs merge into one mesh; a page's texture is re-uploaded at most once a frame
// (`flushSigns`, from the town update) after it gains a sign. The two faces of a sign share one cell.
const SIGN_COLS = 2, SIGN_ROWS = 8;
interface SignPage { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; mat: THREE.MeshStandardMaterial; n: number; dirty: boolean }
const signPages: SignPage[] = [];
const signCells = new Map<string, { mat: THREE.MeshStandardMaterial; col: number; row: number }>();
function signCell(text: string, bg: string, biz?: Biz) {
  const key = `${text}|${bg}|${biz ? biz.type + biz.accent : ''}`;
  let c = signCells.get(key);
  if (c) return c;
  let p = signPages[signPages.length - 1];
  if (!p || p.n >= SIGN_COLS * SIGN_ROWS) {
    const cv = document.createElement('canvas');
    cv.width = 512 * SIGN_COLS;
    cv.height = 128 * SIGN_ROWS;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    p = { ctx: cv.getContext('2d')!, tex, mat: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }), n: 0, dirty: false };
    signPages.push(p);
  }
  const col = p.n % SIGN_COLS, row = Math.floor(p.n / SIGN_COLS);
  p.n++;
  p.ctx.save();
  p.ctx.translate(col * 512, row * 128);
  signDraw(p.ctx, text, bg, biz);
  p.ctx.restore();
  p.dirty = true;
  signCells.set(key, (c = { mat: p.mat, col, row }));
  return c;
}
function flushSigns() {
  for (const p of signPages) if (p.dirty) (p.tex.needsUpdate = true), (p.dirty = false);
}

function sign(g: THREE.Object3D, text: string, w: number, x: number, y: number, z: number, ry: number, biz?: Biz) {
  const c = signCell(text, '#fff6e0', biz);
  const geo = new THREE.PlaneGeometry(w, w / 4), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (c.col + uv.getX(i)) / SIGN_COLS, 1 - (c.row + 1 - uv.getY(i)) / SIGN_ROWS);
  const m = new THREE.Mesh(geo, c.mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  g.add(m);
}

/** A business's rooftop icon (shop-icons.ts), `size` m tall, standing at (x, y, z) of `g`, facing +z. */
function bizIcon(g: THREE.Object3D, biz: Biz, size: number, x: number, y: number, z: number) {
  for (const p of iconParts(biz.icon, biz.main, biz.accent)) {
    p.geo.scale(size, size, size);
    add(g, p.geo, M(p.color, 0.55), x, y, z);
  }
}

/** A place with no shop of its own (a pad, a pier, a park): its sign on a post with the icon on top. */
function postSign(g: THREE.Object3D, s: (typeof SPOTS)[number]) {
  const biz = s.biz!, z = s.zone, c = Math.cos(z.yaw), sn = Math.sin(z.yaw);
  const ry = z.yaw + Math.PI, rc = Math.cos(ry), rs = Math.sin(ry); // (the face looks back across the zone, at the street)
  // the back corner as before; where a pad squeezed between two streets has its back on the other one (user 2026-12-21,
  // 'Diente de Oro': the sign stood over the lane), the first spot further in where the board is off every street and
  // both posts stand on the ground; none = no sign
  const fits = (x: number, zz: number) => {
    const y = surfaceY(x, zz);
    for (const sx of [-3.2, -1.6, 0, 1.6, 3.2]) {
      const px = x + sx * rc, pz = zz - sx * rs;
      if (nearRoad(px, pz, 0.5, undefined, true)) return null;
      if (Math.abs(sx) === 3.2 && Math.abs(Math.max(groundY(px, pz), surfaceY(px, pz)) - y) > 0.35) return null;
    }
    return y;
  };
  let at: { x: number; z: number; y: number } | null = null;
  for (let lz = z.d / 2 - 1.2; lz > -z.d / 2 + 4 && !at; lz -= 1)
    for (const lx of [z.w / 2 - 1.2, -(z.w / 2 - 1.2), 0]) {
      const x = z.x + lx * c + lz * sn, zz = z.z - lx * sn + lz * c, y = fits(x, zz);
      if (y !== null) { at = { x, z: zz, y }; break; }
    }
  if (!at) return;
  const q = new THREE.Group();
  q.position.set(at.x, at.y, at.z);
  q.rotation.y = ry;
  g.add(q);
  for (const sx of [-2.6, 2.6]) add(q, boxG(0.22, 5.6, 0.22), M(0x6a6a78, 0.6), sx, 2.8, 0);
  add(q, boxG(6.3, 1.65, 0.16), M(biz.accent, 0.6), 0, 4.8, -0.02);
  sign(q, s.name, 6, 0, 4.8, 0.07, 0, biz);
  sign(q, s.name, 6, 0, 4.8, -0.11, Math.PI, biz);
  bizIcon(q, biz, 2.6, 0, 5.62, 0);
}

/** A plain block: body and a slightly wider flat roof. */
function plain(g: THREE.Object3D, b: BlockDef) {
  const s = local(g, b);
  add(s, boxG(b.w, b.h, b.d), M(b.color, 0.85), 0, b.h / 2, 0);
  if (!b.flat) add(s, boxG(b.w + 0.5, 0.5, b.d + 0.5), M(shade(b.color, 0.92), 0.8), 0, b.h + 0.1, 0);
}
const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

/** A zone's building: a plain block with its sign and a door on the street side. */
function shop(g: THREE.Object3D, b: BlockDef) {
  plain(g, b);
  const s = local(g, b);
  const floor = groundY(b.x + Math.sin(b.yaw ?? 0) * b.d * 0.5, b.z + Math.cos(b.yaw ?? 0) * b.d * 0.5) - baseOf(b);
  if (b.biz?.civic !== 'church') {
    add(s, boxG(b.w * 0.6, 2.2, 0.15), M(0xbfe3f2, 0.2), -b.w * 0.1, floor + 1.4, b.d / 2 + 0.05);
    add(s, boxG(1.6, 2.5, 0.2), M(0x7a5038, 0.6), b.w * 0.36, floor + 1.25, b.d / 2 + 0.06);
  }
  if (b.sign) sign(s, b.sign, Math.min(b.w * 0.8, 13), 0, floor + Math.min(b.h - 2, 6.2), b.d / 2 + 0.14, 0, b.biz);
  if (b.biz) {
    // its colours: a striped awning over the window, a band under the roof, and its icon big on the roof's front edge
    const a = b.biz.accent, biz = b.biz;
    // (sloped down toward the street: flat, from the street it read as a thin line)
    if (!biz.civic) {
      for (let i = 0; i < 6; i++) add(s, boxG(b.w * 0.1, 0.1, 2).rotateX(0.45).translate(0, 0, 1), M(i % 2 ? 0xfff8ea : a, 0.6), -b.w * 0.1 + (i - 2.5) * b.w * 0.1, floor + 3.3, b.d / 2);
      add(s, boxG(b.w * 0.6, 0.35, 0.12), M(a, 0.6), -b.w * 0.1, floor + 2.5, b.d / 2 + 1.85);
    }
    add(s, boxG(b.w + 0.6, 0.6, b.d + 0.6), M(a, 0.6), 0, b.h - 0.2, 0);
    // (identity, 2nd pass 2026-12-20: what stands in front by its family, or a civic place's own building; the icon
    // on a mount in its town's manner)
    let mount = { dy: 0, s: 1 };
    withKit(s, (bl) => {
      const k = new Kit(bl, 0, floor, b.d / 2, 0), seed = Math.round(b.x * 13 + b.z * 7);
      // (the shop's things at 1.6×: at life size they read as toys in front of these big cartoon shops)
      if (biz.civic) civicDress(k, biz, b.w, b.h - floor, b.d, seed);
      else shopDress(new Kit(bl, 0, floor, b.d / 2, 0, PROP_S), biz, b.w / PROP_S, seed);
      if (biz.icon !== 'none' && !biz.civic) mount = iconMount(k, biz, b.h - floor + 0.1, -2.6);
    });
    bizIcon(s, biz, 4.2 * mount.s, 0, b.h + 0.15 + mount.dy, b.d / 2 - 2.6);
  }
}

/** The paving between a zone's street and its shop, sidewalk tiles just under the sidewalks' top (world UVs). */
let courtM: THREE.MeshStandardMaterial | null = null;
function forecourt(g: THREE.Object3D, s: (typeof SPOTS)[number]) {
  if (!courtM) {
    const t = (walkMat().map as THREE.Texture).clone();
    t.repeat.set(1, 1);
    t.needsUpdate = true;
    courtM = flatMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, map: t }));
    courtM.userData.worldUV = TILE_M * 2;
  }
  const z = s.zone, c = Math.cos(z.yaw), sn = Math.sin(z.yaw);
  const at = (lx: number, lz: number): P2 => ({ x: z.x + lx * c + lz * sn, z: z.z - lx * sn + lz * c });
  // (a place on a pier or a deck plaza: the boards are its floor, no tiles laid on them, user 2026-12-22)
  if (nearRoad(z.x, z.z) && !nearRoad(z.x, z.z, 0, undefined, true)) return;
  const back = z.d / 2 + 0.6, front = -z.d / 2 + Math.min(z.d * 0.4, 7);
  // (a pad whose back runs onto another street, squeezed between two: no paving at all, it lay across that street's
  // lanes, user 2026-12-21. The front row may touch its own street's kerb)
  for (let i = 0; i <= 8; i++)
    for (let j = 1; j <= 6; j++) {
      const p = at(-z.w / 2 - 0.4 + ((z.w + 0.8) * i) / 8, front + ((back - front) * j) / 6);
      if (nearRoad(p.x, p.z, 0.3, undefined, true)) return;
    }
  // (every ~2 m both ways: draped on the hills)
  const nw = Math.max(2, Math.ceil(z.w / 2)), hd = (back - front) / 2, nd = Math.max(2, Math.ceil((back - front) / 2));
  const line = Array.from({ length: nw + 1 }, (_, i) => at(-z.w / 2 - 0.4 + ((z.w + 0.8) * i) / nw, (front + back) / 2));
  const geo = drape(line, Array.from({ length: nd + 1 }, (_, j) => -hd + (2 * hd * j) / nd), WALK_TOP - 0.02);
  // the sidewalk's rule (its top follows the higher of the ground and the street beside it): on the bare ground alone
  // the paving lay up to ~0.2 m under the sidewalk round it, and whoever stood on it sank into the floor
  // (user 2026-12-21: "se ve cortado en el piso")
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), zz = pos.getZ(i);
    const lx = (x - z.x) * c - (zz - z.z) * sn;
    const st = at(lx, -z.d / 2 - 1.5);
    const street = Math.max(groundY(st.x, st.z), surfaceY(st.x, st.z));
    pos.setY(i, Math.max(groundY(x, zz), street) + WALK_TOP - 0.02);
  }
  geo.computeBoundingSphere();
  add(g, geo, courtM, 0, 0, 0);
}

/** Stadium stands (Estadio Bahía, landmarks.ts). */
function stand(g: THREE.Object3D, b: BlockDef) {
  withKit(g, (k) => stadiumSector(k, b, LANDMARKS.stadium.c, LANDMARKS.stadium.gates));
  // el Túnel's wave mural on the facade between the pilasters (2026-12-21, user: "esas olas"); the arc length runs
  // clockwise round the stadium so the waves carry on from block to block
  const yaw = b.yaw ?? 0, sn = Math.sin(yaw), cs = Math.cos(yaw), c = LANDMARKS.stadium.c;
  const a = Math.atan2(b.z - c.z, b.x - c.x), s0 = (Math.PI * 2 - ((a + Math.PI * 2) % (Math.PI * 2))) * (LANDMARKS.stadium.r + 16), w = b.w - 2.6, h = 22.6;
  muralPiece(g, s0, s0 + w, h, b.x - sn * 8.07, (b.y ?? 0) + h / 2, b.z - cs * 8.07, yaw + Math.PI, -cs, sn);
}

function faro(g: THREE.Object3D, b: BlockDef) {
  withKit(g, (k) => lighthouse(k, b));
}
function kiosk(g: THREE.Object3D, b: BlockDef) {
  withKit(g, (k) => bandstand(k, b, baseOf(b)));
}
function lookout(g: THREE.Object3D, b: BlockDef) {
  withKit(g, (k) => lookoutTower(k, b, baseOf(b)));
}

const JACA = [new THREE.Color(0xb48be0), new THREE.Color(0xa178d6), new THREE.Color(0xc39cea)];
function tree(g: THREE.Object3D, b: BlockDef) {
  const s = (0.9 + rnd() * 0.6) * Math.max(1, b.h / 3), y = baseOf(b); // (the park's trees are taller: h 4–7)
  // jacarandas (2026-12-20): marked ones (islands, el Mirador) and about one of la Loma's park trees in four, in
  // groups; el Parque de las Jacarandas' trees carry their own leaf colour (park.ts; PARK_GREEN = any green)
  const jac = b.color === JACARANDA || (b.color === 0x6fbf5a && Math.sin(b.x * 0.021) * Math.cos(b.z * 0.017) > 0.35);
  const own = b.color !== JACARANDA && b.color !== 0x6fbf5a && b.color !== 0 && b.color !== PARK_GREEN ? new THREE.Color(b.color) : undefined;
  // (2026-12-20: a crown of faceted blobs; was one ball on a stick)
  const bl = withLod(new Builder());
  roundTree(bl, b.x, y, b.z, s, rnd, own ?? (jac ? JACA[Math.abs(Math.round(b.x + b.z)) % 3] : undefined));
  addBuilt(g, bl, kitMats().kit);
}
/** A palm on a sidewalk (STREET_TREES), on the sidewalk's top. */
function palmTree(g: THREE.Object3D, b: BlockDef) {
  const bl = withLod(new Builder());
  palm(bl, b.x, b.y ?? groundY(b.x, b.z) + WALK_TOP, b.z, b.h, seedAt(b.x, b.z));
  addBuilt(g, bl, kitMats().kit);
}

// ---- the piers' dress (2026-12-20): boats, a fishermen's shack, a seafood terrace, Muelle Alegría --------------------

/** Where the Ferris wheel stands: on la plaza de la Rueda (level.ts `ferrisAt`, 2026-12-21). */
const FERRIS = ferrisAt();

/** On el Hotel Brisa's drive-through (level.ts HOTEL_PASS)? */
function inHotelPass(x: number, z: number): boolean {
  const P = HOTEL_PASS;
  if (!P) return false;
  const dx = P.b.x - P.a.x, dz = P.b.z - P.a.z, l2 = dx * dx + dz * dz, t = ((x - P.a.x) * dx + (z - P.a.z) * dz) / l2;
  return t > -0.05 && t < 1.05 && Math.abs((x - P.a.x) * dz - (z - P.a.z) * dx) / Math.sqrt(l2) < HOTEL_PASS_HW + 0.5;
}

/** Open water at (x, z): sea a few metres deep, no deck or road near. */
const openWater = (x: number, z: number, room: number) =>
  landDist(x, z) < -room && groundY(x, z) < WATER_Y - 1.2 && !nearRoad(x, z, room) &&
  [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].every(([ox, oz]) => deckY(x + ox, z + oz) === null);

function pierExtras(r: RoadDef, at: (x: number, z: number, fn: (g: THREE.Object3D) => void) => void, LA: ReturnType<typeof landmarkAtlas>) {
  const pts = r.dense, n = pts.length, hw = r.w / 2;
  const frame = (k: number) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { p: pts[k], tx: (b.x - a.x) / l, tz: (b.z - a.z) / l, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
  };
  let h = Math.abs(Math.round(pts[0].x * 7 + pts[0].z * 3));
  const hr = () => ((h = (h * 16807) % 2147483647) / 2147483647);
  // boats moored along both sides, every ~50 m where there's open water
  for (let k = 14; k < n - 6; k += 25) {
    const { p, tx, tz, yaw } = frame(k);
    for (const sd of [-1, 1]) {
      if (hr() < 0.35) continue;
      const off = hw + 5 + hr() * 3, x = p.x + tz * sd * off, z = p.z - tx * sd * off;
      if (!openWater(x, z, 3.5)) continue;
      const hull = [0xfbf7ee, 0x2f6fa8, 0xe8665c, 0x2bb3b1][Math.floor(hr() * 4)];
      const yy = yaw + (hr() - 0.5) * 0.3 + (hr() < 0.5 ? Math.PI : 0), s = 0.9 + hr() * 0.4;
      at(x, z, (g) => withKit(g, (b) => boat(b, x, WATER_Y - 0.15, z, yy, s, hull)));
    }
  }
  const hut = (k: number, kind: 'shack' | 'terraza') => {
    const { p, tx, tz, yaw } = frame(k);
    for (const sd of [1, -1]) {
      const off = hw + (kind === 'shack' ? 5.2 : 6.2), x = p.x + tz * sd * off, z = p.z - tx * sd * off;
      if (!openWater(x, z, 3)) continue;
      // facing the pier
      at(x, z, (g) => withKit(g, (b) => pierHut(b, x, r.prof[k] + 0.1, z, yaw + (sd > 0 ? -Math.PI / 2 : Math.PI / 2), kind, WATER_Y)));
      return;
    }
  };
  if (r.name === 'el Muelle Uno') hut(n - 10, 'shack');
  if (r.name === 'el Muelle Dos') hut(Math.round(n * 0.55), 'terraza');
  if (r.name === 'el Muelle Tres') hut(Math.round(n * 0.7), 'shack');
  if (r.name === 'el Muelle del Estadio') {
    // "Muelle Alegría": a sign over the way in, posts outside the rails (8 m clear), and the Ferris wheel's legs
    let k0 = 0;
    while (k0 < n - 1 && deckOnRoad(r, k0)) k0++;
    const { p, yaw } = frame(k0 + 4);
    const y = r.prof[k0 + 4];
    at(p.x, p.z, (g) =>
      withKit(g, (b) => {
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        for (const sd of [-1, 1]) {
          const x = p.x + c * sd * (hw + 1), z = p.z - sn * sd * (hw + 1);
          const kk = new THREE.Matrix4().makeTranslation(x, y + 5, z);
          bakeGeo(b, new THREE.BoxGeometry(0.7, 10, 0.7), 0xa86f45, kk);
          bakeGeo(b, new THREE.SphereGeometry(0.6, 8, 6), 0xffd34d, new THREE.Matrix4().makeTranslation(x, y + 10.3, z));
        }
        const beam = new THREE.Matrix4().compose(new THREE.Vector3(p.x, y + 9.2, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
        bakeGeo(b, new THREE.BoxGeometry(r.w + 2.6, 3.4, 0.5), 0xfff4e2, beam);
        for (const f of [1, -1]) atlasQuad(g, LA.sign, 'alegria', r.w - 1, (r.w - 1) / 4, p.x - sn * f * 0.27, y + 9.2, p.z - c * f * 0.27, yaw + (f > 0 ? Math.PI : 0));
      }),
    );
    if (FERRIS) at(FERRIS.x, FERRIS.z, (g) => withKit(g, (b) => ferrisBase(b, FERRIS.x, FERRIS.y, FERRIS.z, FERRIS.yaw, WATER_Y)));
  }
}

// ---- the towns' blocks: each mass dressed as a row of houses ----------------------------------------------------
// (user 2026-12-19: one shape per block, houses made with textures, like the big games' long rows). Around every
// outline loop: houses 8–15 m wide and up to 8 m deep, each its own height and tint, a facade texture (a shop front on
// the ground floor, a window per bay above) and a flat roof; the block's middle is one low roof. Few, big meshes.

const GF = 3.4; // ground floor height
const FLOOR = 3.2; // upper floors
const BAY = 3.6; // one window bay
/** A spot of plain wall in both textures (roofs, sides, backs). */
const PLAIN_UV: [number, number] = [0.04, 0.06];

function facadeTexture(ground: boolean): THREE.Texture {
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!;
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, N, N);
  // (canvas y runs down; texture v runs up: v = 1 - y / N)
  if (ground) {
    x.fillStyle = '#dcd6cc'; // plinth
    x.fillRect(0, N - 10, N, 10);
    x.fillStyle = '#8f98a6'; // shop window frame
    x.fillRect(12, 26, N - 24, N - 46);
    x.fillStyle = '#b4c3d1';
    x.fillRect(17, 31, N - 34, N - 56);
    x.fillStyle = 'rgba(255,255,255,0.35)'; // a glint
    x.beginPath();
    x.moveTo(30, N - 25);
    x.lineTo(60, 31);
    x.lineTo(74, 31);
    x.lineTo(44, N - 25);
    x.fill();
    x.fillStyle = '#e7e2d9'; // the band over it
    x.fillRect(0, 8, N, 10);
  } else {
    x.fillStyle = '#9aa2ae'; // frame
    x.fillRect(32, 22, 64, 66);
    x.fillStyle = '#bfcdd9';
    x.fillRect(36, 26, 56, 58);
    x.fillStyle = '#9aa2ae'; // mullion
    x.fillRect(62, 26, 4, 58);
    x.fillStyle = '#ebe6dd'; // sill
    x.fillRect(28, 88, 72, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
let facadeMats: { up: THREE.MeshStandardMaterial; gf: THREE.MeshStandardMaterial } | null = null;
function facades() {
  facadeMats ??= {
    up: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: facadeTexture(false), vertexColors: true }),
    gf: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: facadeTexture(true), vertexColors: true }),
  };
  return facadeMats;
}

const HOUSE_TINTS = [0xece6dc, 0xe4ded3, 0xddd7cd, 0xf1ece3, 0xd8d2c8, 0xe8e0d2, 0xe2dccf];
/** floors per house in each town (index as TOWNS): el Centro and el Barrio del Lago build taller */
const FLOORS: Record<number, [number, number]> = { 0: [1, 3], 1: [1, 3], 2: [1, 3], 3: [2, 5], 4: [1, 3], 5: [2, 4] };
/** Towns dressed with the facade kit (facade-kit.ts): el Malecón first, as the test street (user 2026-12-20). */

/** Width of the shade on the ground along the foot of each block (m). */
const FOOT_W = 1.1;
/** Asphalt is draped this far over the ground; the sidewalk's top a kerb (12 cm) over that. */
const ASPH_LIFT = 0.12, WALK_TOP = ASPH_LIFT + 0.12;
/** Sidewalk tiles (m). */
const TILE_M = 0.8;
const KERB_UV = [[0.25, 0.25], [0.3, 0.25], [0.3, 0.3], [0.25, 0.3]];
let walkM: THREE.MeshStandardMaterial | null = null;
function walkMat(): THREE.MeshStandardMaterial {
  if (walkM) return walkM;
  // 2×2 tiles a shade apart, with joints (drawn once, repeated)
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!;
  const tones = ['#ece5d8', '#e6dfd1', '#e9e2d5', '#efe8dc'];
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) ((x.fillStyle = tones[i * 2 + j]), x.fillRect(i * 64, j * 64, 64, 64));
  x.fillStyle = '#cfc5b4';
  for (const v of [0, 64]) (x.fillRect(v, 0, 3, N), x.fillRect(0, v, N, 3));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.5, 0.5); // (one canvas = 2×2 tiles)
  t.anisotropy = 8;
  walkM = flatMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, map: t, vertexColors: true }));
  return walkM;
}
let footM: THREE.MeshBasicMaterial | null = null;
function footMat(): THREE.MeshBasicMaterial {
  if (footM) return footM;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 4;
  const x = c.getContext('2d')!;
  const gr = x.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, 'rgba(48,38,92,0.42)');
  gr.addColorStop(0.45, 'rgba(48,38,92,0.14)');
  gr.addColorStop(1, 'rgba(48,38,92,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  footM = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });
  return footM;
}

/** How much bigger than life the things in front of a shop are. */
const PROP_S = 1.6;
/** Most of these points lie against a zone shop's block (within its footprint + 1.5 m). */
const SHOP_BOXES = BLOCKS.filter((b) => b.look === 'shop').map((b) => ({ x: b.x, z: b.z, c: Math.cos(b.yaw ?? 0), s: Math.sin(b.yaw ?? 0), hw: b.w / 2 + 1.5, hd: b.d / 2 + 1.5, r: Math.hypot(b.w, b.d) / 2 + 2 }));
function onShopFront(pts: P2[]): boolean {
  let n = 0;
  for (const p of pts)
    for (const q of SHOP_BOXES) {
      const dx = p.x - q.x, dz = p.z - q.z;
      if (Math.abs(dx) > q.r || Math.abs(dz) > q.r) continue;
      if (Math.abs(dx * q.c - dz * q.s) < q.hw && Math.abs(dx * q.s + dz * q.c) < q.hd) {
        n++;
        break;
      }
    }
  return n * 2 > pts.length;
}
function massPiece(g: THREE.Object3D, m: Mass, seed0: number, bare = false) {
  let sd = seed0 * 9301 + 49297;
  const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const up = new Builder(), gf = new Builder();
  const kb = { kit: new Builder(), near: new Builder(), rail: new Builder(), mid: withLod(new Builder()) };
  let lastTint = -1;
  // garden houses' yards stay out of the block's low middle roof: its outline takes their facade line instead
  const inset = new Map<P2, P2>();
  const P = PLAIN_UV;
  const plain = [P, P, P, P];
  // depth of the houses: never more than ~40 % of the block's half width
  let perim = 0;
  for (const l of m.loops) for (let k = 0; k < l.length; k++) perim += Math.hypot(l[(k + 1) % l.length].x - l[k].x, l[(k + 1) % l.length].z - l[k].z);
  const D = Math.max(3, Math.min(8, ((2 * m.area) / perim) * 0.8));
  let [f0, f1] = FLOORS[m.town] ?? [1, 3];
  // narrow blocks (wedges between streets) stay low: tall thin ones read as slabs
  if ((2 * m.area) / perim < 7) (f1 = Math.min(f1, 2)), (f0 = Math.min(f0, f1));
  let lowest = Infinity;
  const grounds: number[] = [];
  // every edge of the block, to keep each house's back inside it
  const edges: [P2, P2][] = [];
  for (const l of m.loops) for (let k = 0; k < l.length; k++) edges.push([l[k], l[(k + 1) % l.length]]);
  /** How far in from `a` along (dx, dz) (unit) before meeting another side of the block. */
  const room = (a: P2, dx: number, dz: number) => {
    let best = Infinity;
    for (const [p, q] of edges) {
      const ex = q.x - p.x, ez = q.z - p.z, den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const wx = p.x - a.x, wz = p.z - a.z;
      const t = (wx * ez - wz * ex) / den, u = (wx * dz - wz * dx) / den;
      if (t > 0.05 && u >= 0 && u <= 1) best = Math.min(best, t);
    }
    return best;
  };
  for (const l of m.loops) {
    const n = l.length;
    // outward normals per vertex (mitred, clamped)
    const en = l.map((a, k) => {
      const b = l[(k + 1) % n], len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { x: (b.z - a.z) / len, z: -(b.x - a.x) / len, len };
    });
    const width: number[] = []; // the block's width behind each vertex
    const vn = l.map((_p, k) => {
      const e0 = en[(k - 1 + n) % n], e1 = en[k];
      let x = e0.x + e1.x, z = e0.z + e1.z;
      const len = Math.hypot(x, z) || 1;
      (x /= len), (z /= len);
      const miter = 1 / Math.max(0.6, x * e1.x + z * e1.z);
      // (thin blocks, sharp tips: never deeper than ~45 % of the room behind, or the back pokes out the other side)
      const rm = room(l[k], -x, -z);
      width.push(rm);
      const depth = Math.min(D * miter, rm * 0.45) / D;
      return { x: x * depth, z: z * depth };
    });
    const gy = l.map((p) => groundY(p.x, p.z));
    grounds.push(...gy);
    // cut the loop into houses at vertices: start at the sharpest corner so a house rarely wraps one
    let start = 0, sharp = 2;
    for (let k = 0; k < n; k++) {
      const e0 = en[(k - 1 + n) % n], e1 = en[k], dot = e0.x * e1.x + e0.z * e1.z;
      if (dot < sharp) (sharp = dot), (start = k);
    }
    const houses: number[][] = [];
    let cur = [start], acc = 0, target = 8 + rr() * 7;
    // (el Hotel Brisa's block: no houses, no middle roof; hotel.ts draws it, the sidewalk stays)
    if (bare) continue;
    for (let s = 0; s < n; s++) {
      const k = (start + s) % n;
      acc += en[k].len;
      const nk = (k + 1) % n;
      cur.push(nk);
      if ((acc >= target && n - s > 2) || s === n - 1) {
        houses.push(cur);
        cur = [nk];
        acc = 0;
        target = 8 + rr() * 7;
      }
    }
    for (const h of houses) {
      // a narrow stretch of block stays low (a 4 m strip: one floor), else the houses read as knife blades
      let wmin = Infinity;
      for (const k of h) wmin = Math.min(wmin, width[k]);
      // a building type and its own random stream from where it stands (it keeps its look when other
      // streets change)
      const mid = l[h[h.length >> 1]];
      const hr = seedAt(mid.x, mid.z);
      let kind: Kind | null = pickKind(hr(), m.town);
      let minDepth = Infinity;
      for (const k of h) minDepth = Math.min(minDepth, Math.hypot(vn[k].x, vn[k].z) * D);
      if (kind === 'jardin' && minDepth < SETBACK + 3.5) kind = 'vivienda';
      const want = kind ? floorsOf(kind, hr(), m.town) : f0 + Math.floor(rr() * (f1 - f0 + 1));
      const floors = Math.max(1, Math.min(want, kind ? Math.max(f1, 5) : want, Math.floor((wmin * 1.2) / FLOOR)));
      const gfH = kind ? 3.2 + hr() * 1.0 : GF;
      const tall = gfH + (floors - 1) * FLOOR + 0.6;
      let yRef = -Infinity;
      for (const k of h) yRef = Math.max(yRef, gy[k]);
      const top = yRef + tall;
      lowest = Math.min(lowest, top);
      let c: THREE.Color;
      if (kind) {
        // never two neighbours of one colour
        const pal = paletteOf(m.town);
        let ci = Math.floor(hr() * pal.length);
        if (ci === lastTint) ci = (ci + 1) % pal.length;
        lastTint = ci;
        c = new THREE.Color(pal[ci]);
      } else c = new THREE.Color(HOUSE_TINTS[Math.floor(rr() * HOUSE_TINTS.length)]);
      const roofC = c.clone().multiplyScalar(0.86);
      // the facade line: garden houses stand SETBACK behind the block's edge (their wall stays on it, as the collider)
      const back = kind === 'jardin' ? SETBACK : 0;
      const F = (k: number) => {
        const v = vn[k], vl = Math.hypot(v.x, v.z) || 1;
        return back ? { x: l[k].x - (v.x / vl) * back, z: l[k].z - (v.z / vl) * back } : l[k];
      };
      let len = 0;
      for (let q = 0; q + 1 < h.length; q++) len += en[h[q]].len;
      const bay = len / Math.max(1, Math.round(len / BAY));
      let u = 0;
      for (let q = 0; q + 1 < h.length; q++) {
        const ka = h[q], kb = h[q + 1], a = F(ka), b = F(kb), e = en[ka];
        const nrm = [e.x, 0, e.z];
        const u0 = u / bay, u1 = (u + e.len) / bay;
        u += e.len;
        if (!kind) {
          const ya = gy[ka] - 1, yb = gy[kb] - 1, g1 = yRef + GF;
          // ground floor (its texture's bottom sits at yRef: lower ground on a slope just shows more plinth)
          const c0 = c.clone().multiplyScalar(0.8); // (baked occlusion at the foot of the wall)
          gf.quad([[a.x, ya, a.z], [b.x, yb, b.z], [b.x, g1, b.z], [a.x, g1, a.z]],
            [[u0, (ya - yRef) / GF], [u1, (yb - yRef) / GF], [u1, 1], [u0, 1]], nrm, [c0, c0, c, c]);
          // upper floors (a 0.6 m parapet on top: the bottom of the next floor's texture, plain wall)
          const vt = (top - g1) / FLOOR;
          up.quad([[a.x, g1, a.z], [b.x, g1, b.z], [b.x, top, b.z], [a.x, top, a.z]], [[u0, 0], [u1, 0], [u1, vt], [u0, vt]], nrm, c);
        }
        // roof and the back wall down to the block's middle
        const ia = { x: l[ka].x - vn[ka].x * D, z: l[ka].z - vn[ka].z * D }, ib = { x: l[kb].x - vn[kb].x * D, z: l[kb].z - vn[kb].z * D };
        up.quad([[a.x, top, a.z], [b.x, top, b.z], [ib.x, top, ib.z], [ia.x, top, ia.z]], plain, [0, 1, 0], roofC);
        up.quad([[ia.x, yRef, ia.z], [ib.x, yRef, ib.z], [ib.x, top, ib.z], [ia.x, top, ia.z]], plain, [-e.x, 0, -e.z], c);
      }
      // the house's two ends (seen where the neighbour is lower)
      for (const [k, sgn] of [[h[0], -1], [h[h.length - 1], 1]] as const) {
        const a = F(k), i = { x: l[k].x - vn[k].x * D, z: l[k].z - vn[k].z * D };
        const e = en[sgn < 0 ? k : (k - 1 + n) % n];
        // facing along the loop (forward at the house's end, backward at its start)
        const along = [-e.z * sgn, 0, e.x * sgn]; // the loop's direction is (-e.z, e.x)
        up.quad([[a.x, yRef, a.z], [i.x, yRef, i.z], [i.x, top, i.z], [a.x, top, a.z]], plain, along, c);
        if (kind) kitEndWall(kb.mid, a, i, along, yRef, gfH, floors, FLOOR, hr);
      }
      if (back) for (const k of h) inset.set(l[k], F(k));
      // (no house dress on a facade a zone's shop stands against: its railings and awnings showed through the shop's
      // sign, user 2026-12-20 identity pass)
      if (kind && !onShopFront(h.map((k) => l[k])))
        kitHouse({ kind, pts: h.map(F), front: back ? h.map((k) => l[k]) : undefined, gy: h.map((k) => gy[k]), yRef, gfH, floors, floorH: FLOOR, top, wall: c, rr: hr, town: m.town }, kb);
    }
  }
  // the sidewalk (2026-12-20: was only the ground's colour, in 4.6 m squares: notches and steps at every corner):
  // from the block's edge out to the street's edge, raised a kerb over the asphalt, following the block's outline
  // (rounded corners included); and a soft shade on it along the foot of the walls (ambient occlusion)
  const walk = new Builder(), foot = new Builder(), tar = new Builder();
  const white = new THREE.Color(1, 1, 1), kerbC = new THREE.Color(0.86, 0.84, 0.82);
  for (const l of m.loops) {
    const n = l.length;
    const out = l.map((a, k) => {
      const b = l[(k + 1) % n], o = l[(k - 1 + n) % n];
      const x = b.z - a.z + (a.z - o.z), z = -(b.x - a.x) - (a.x - o.x);
      const len = Math.hypot(x, z) || 1;
      return { x: x / len, z: z / len };
    });
    // the sidewalk's width at each corner: the way out to the nearest street's edge (none where the block faces no
    // street: a zone pad, a park, the beach)
    const wid = l.map((a, k) => {
      // (none along el Hotel Brisa's drive-through: hotel.ts paves it)
      if (inHotelPass(a.x + out[k].x * 1.5, a.z + out[k].z * 1.5)) return 0;
      const e = streetEdge(a.x + out[k].x * 0.3, a.z + out[k].z * 0.3);
      const w = e.d + 0.3;
      // (2026-12-20, map audit stage 2: at most the street's own sidewalk wide, so the kerb follows the block's
      // rounded corner at a constant width; out to the street's edge it filled the corner back to a sharp point)
      return e.r && w > 0.4 && w < 8 ? Math.min(w, sidewalkOf(e.r) + 0.3) : 0;
    });
    // ...and the way on out to the street's edge, where the corner is now rounded: asphalt (the bare ground showed in
    // a sharp wedge between the curb and the street)
    const full = l.map((a, k) => {
      if (!wid[k]) return 0;
      const e = streetEdge(a.x + out[k].x * 0.3, a.z + out[k].z * 0.3);
      if (e.d + 0.3 <= wid[k] + 0.05) return 0;
      // out along the corner's normal until it's on a street (the nearest edge is not the one straight out where two
      // streets meet in a sharp V: the ground showed in a long wedge between them)
      for (let t = wid[k]; t < 14; t += 0.25) if (nearRoad(a.x + out[k].x * t, a.z + out[k].z * t, -0.3)) return t + 0.3;
      return Math.min(e.d + 0.6, 14);
    });
    const gy = l.map((a) => groundY(a.x, a.z));
    let u = 0;
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n, a = l[k], b = l[k1];
      const el = Math.hypot(b.x - a.x, b.z - a.z);
      const u0 = u / TILE_M, u1 = (u + el) / TILE_M;
      u += el;
      const onA = wid[k] > 0, onB = wid[k1] > 0;
      if (onA && onB) {
        const A = { x: a.x + out[k].x * wid[k], z: a.z + out[k].z * wid[k] }, B = { x: b.x + out[k1].x * wid[k1], z: b.z + out[k1].z * wid[k1] };
        const yA = Math.max(groundY(A.x, A.z), surfaceY(A.x, A.z)), yB = Math.max(groundY(B.x, B.z), surfaceY(B.x, B.z));
        const ta = Math.max(gy[k], yA) + WALK_TOP, tb = Math.max(gy[k1], yB) + WALK_TOP;
        walk.quad([[a.x, ta, a.z], [b.x, tb, b.z], [B.x, tb, B.z], [A.x, ta, A.z]],
          [[u0, 0], [u1, 0], [u1, wid[k1] / TILE_M], [u0, wid[k] / TILE_M]], [0, 1, 0], white);
        // the kerb's face, down past the asphalt
        const ex = b.z - a.z, ez = -(b.x - a.x), el2 = Math.hypot(ex, ez) || 1;
        walk.quad([[A.x, ta, A.z], [B.x, tb, B.z], [B.x, yB - 0.1, B.z], [A.x, yA - 0.1, A.z]], KERB_UV, [ex / el2, 0, ez / el2], kerbC);
        if (full[k] > wid[k] + 0.1 || full[k1] > wid[k1] + 0.1) {
          const fa = Math.max(full[k], wid[k]), fb = Math.max(full[k1], wid[k1]);
          const A2 = { x: a.x + out[k].x * fa, z: a.z + out[k].z * fa }, B2 = { x: b.x + out[k1].x * fb, z: b.z + out[k1].z * fb };
          const Y = (p: P2) => Math.max(groundY(p.x, p.z), surfaceY(p.x, p.z)) + 0.11;
          tar.quad([[A.x, Y(A), A.z], [B.x, Y(B), B.z], [B2.x, Y(B2), B2.z], [A2.x, Y(A2), A2.z]], KERB_UV, [0, 1, 0], white);
        }
      }
      // the shade at the foot of the wall, on whatever is there
      const fa = onA ? Math.min(FOOT_W, wid[k]) : FOOT_W, fb = onB ? Math.min(FOOT_W, wid[k1]) : FOOT_W;
      const ya = gy[k] + (onA ? WALK_TOP + 0.02 : 0.05), yb = gy[k1] + (onB ? WALK_TOP + 0.02 : 0.05);
      foot.quad([[a.x, ya, a.z], [b.x, yb, b.z], [b.x + out[k1].x * fb, yb, b.z + out[k1].z * fb], [a.x + out[k].x * fa, ya, a.z + out[k].z * fa]],
        [[0, 0.5], [0, 0.5], [1, 0.5], [1, 0.5]], [0, 1, 0], white);
    }
  }
  const wg = walk.geo();
  if (wg) g.add(new THREE.Mesh(wg, walkMat()));
  const tg = tar.geo();
  if (tg) {
    // (straight up like the street ribbons, whichever way the quad turned)
    const nrm = tg.getAttribute('normal');
    for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
    g.add(new THREE.Mesh(tg, asphaltMat(2)));
  }
  const fg = foot.geo();
  if (fg) g.add(new THREE.Mesh(fg, footMat()));
  // the block's middle: one low roof under all the houses' roofs
  const sorted = grounds.slice().sort((p, q) => p - q);
  const coreY = Math.min(lowest - 0.6, sorted[sorted.length >> 1] + 3);
  const V = (p: P2) => ((p = inset.get(p) ?? p), new THREE.Vector2(p.x, p.z));
  const shape = m.loops[0].map(V);
  const holes = m.loops.slice(1).map((l) => l.map(V));
  const all = [...shape, ...holes.flat()];
  const coreC = new THREE.Color(0xcfc8bd);
  if (!bare) for (const [i0, i1, i2] of THREE.ShapeUtils.triangulateShape(shape, holes))
    // (each corner at least 1.5 m over its ground: on a slope a flat core sank under the hill, grass showed through)
    up.tri([i0, i1, i2].map((i) => [all[i].x, Math.max(coreY, groundY(all[i].x, all[i].y) + 1.5), all[i].y]), [P, P, P], [0, 1, 0], coreC);
  const { up: mu, gf: mg } = facades();
  for (const [b, mat] of [[up, mu], [gf, mg]] as const) {
    const geo = b.geo();
    if (geo) g.add(new THREE.Mesh(geo, mat));
  }
  if (kb) {
    const km = kitMats();
    for (const [b, mat] of [[kb.kit, km.kit], [kb.near, km.near], [kb.rail, km.rail], [kb.mid, km.mid]] as const) addBuilt(g, b, mat);
  }
}

/** Solid-colour pieces share one material per (glossy/matte, glow): their colour goes in the vertices. */
const shared = new Map<string, THREE.MeshStandardMaterial>();
function sharedFor(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const rough = m.roughness < 0.55 ? 0.3 : 0.8;
  const k = `${rough}:${m.emissive.getHex()}`;
  let s = shared.get(k);
  if (!s) shared.set(k, (s = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, vertexColors: true })));
  return s;
}

/** One mesh per material: few draw calls. */
/** (optimization 2026-12-21) normals and vertex colours as normalized 8-bit (44 → 26 bytes a vertex, ~40 % less GPU
 *  memory and vertex fetch; the toon steps can't tell). Positions and atlas UVs stay float. */
function packAttributes(g: THREE.BufferGeometry) {
  const n = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (n && n.array instanceof Float32Array) {
    const a = n.array, o = new Int8Array(a.length);
    for (let i = 0; i < a.length; i++) o[i] = Math.round(Math.max(-1, Math.min(1, a[i])) * 127);
    g.setAttribute('normal', new THREE.BufferAttribute(o, 3, true));
  }
  const c = g.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (c && c.array instanceof Float32Array && c.itemSize === 3) {
    const a = c.array, o = new Uint8Array(a.length);
    for (let i = 0; i < a.length; i++) o[i] = Math.round(Math.max(0, Math.min(1, a[i])) * 255);
    g.setAttribute('color', new THREE.BufferAttribute(o, 3, true));
  }
}
function dropArray(this: THREE.BufferAttribute) {
  (this as unknown as { array: null }).array = null;
}
/** The layer only the sun's shadow camera sees (view.ts enables it there): a tile's shadow chunks live on it. */
export const SHADOW_LAYER = 1;
/** Shadow chunks (m): a tile's casters go into the sun's shadow pass in squares this size, not whole. */
// (optimization 2026-12-22: the sun's box is ±38 m but a 120 m tile threw all of it into the shadow map, 25–135k tris
// a frame; the shadow pass culls each chunk against its own box now)
const SHADOW_CHUNK = 40;
/** Sorts a merged caster's triangles by SHADOW_CHUNK square and adds one shadow-only mesh per square to `out`, each
 *  a draw range over the same GPU buffers (no extra memory). Call before packAttributes (it reorders the arrays). */
function shadowChunks(mesh: THREE.Mesh, out: THREE.Object3D) {
  if (mesh.geometry.index) return void (mesh.castShadow = true); // (merged tiles are triangle soups; just in case)
  const g = mesh.geometry, bb = g.boundingBox!, pos = g.attributes.position.array as Float32Array, nt = pos.length / 9;
  const nx = Math.max(1, Math.ceil((bb.max.x - bb.min.x) / SHADOW_CHUNK)), nz = Math.max(1, Math.ceil((bb.max.z - bb.min.z) / SHADOW_CHUNK));
  const cellOf = new Uint32Array(nt), count = new Uint32Array(nx * nz);
  for (let t = 0; t < nt; t++) {
    const o = t * 9, cx = (pos[o] + pos[o + 3] + pos[o + 6]) / 3, cz = (pos[o + 2] + pos[o + 5] + pos[o + 8]) / 3;
    const i = Math.min(nx - 1, Math.floor((cx - bb.min.x) / SHADOW_CHUNK)), j = Math.min(nz - 1, Math.floor((cz - bb.min.z) / SHADOW_CHUNK));
    count[(cellOf[t] = j * nx + i)]++;
  }
  const start = new Uint32Array(nx * nz);
  for (let c = 1; c < nx * nz; c++) start[c] = start[c - 1] + count[c - 1];
  if (nx * nz > 1) {
    const next = start.slice(), dest = new Uint32Array(nt);
    for (let t = 0; t < nt; t++) dest[t] = next[cellOf[t]]++;
    for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) {
      const src = a.array as Float32Array, k = a.itemSize * 3, to = new (src.constructor as Float32ArrayConstructor)(src.length);
      for (let t = 0; t < nt; t++) to.set(src.subarray(t * k, t * k + k), dest[t] * k);
      a.array = to;
    }
  }
  const p = g.attributes.position.array as Float32Array;
  const chunks: number[] = [];
  for (let c = 0; c < nx * nz; c++) {
    if (!count[c]) continue;
    const cg = new THREE.BufferGeometry();
    cg.setDrawRange(start[c] * 3, count[c] * 3);
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = start[c] * 9, e = (start[c] + count[c]) * 9; i < e; i += 3) box.expandByPoint(v.set(p[i], p[i + 1], p[i + 2]));
    chunks.push(start[c] * 3, count[c] * 3, box.min.x, box.max.x, box.min.z, box.max.z);
    cg.boundingBox = box;
    cg.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const ch = new THREE.Mesh(cg, mesh.material);
    ch.layers.set(SHADOW_LAYER);
    ch.castShadow = true;
    ch.userData.noLooks = true;
    out.add(ch);
  }
  if (nx * nz > 1) mesh.userData.chunks = chunks;
  mesh.castShadow = false;
}
/** The vertex range of a chunked mesh (shadowChunks' order) from its first to its last chunk within r m of (x, z),
 *  written into `out`; false if none is. */
// (phase 8, 2026-12-23: a tile's near pieces, its house dress and their ink hulls were drawn whole as soon as the
// nearest edge of its 120 m box came in range; now only the stretch of 40 m chunks that does: no extra draw calls)
function chunkRange(ch: number[], x: number, z: number, r: number, out: number[]): boolean {
  let a = -1, b = -1;
  for (let o = 0; o < ch.length; o += 6) {
    const dx = Math.max(ch[o + 2] - x, 0, x - ch[o + 3]), dz = Math.max(ch[o + 4] - z, 0, z - ch[o + 5]);
    if (dx * dx + dz * dz < r * r) (a < 0 && (a = o)), (b = o);
  }
  if (a < 0) return false;
  out[0] = ch[a];
  out[1] = ch[b] + ch[b + 1] - ch[a];
  return true;
}
/** An ink hull drawn over `userData.range` of the geometry it shares with its mesh (restored after). */
function rangedHull(h: THREE.Object3D) {
  h.userData.range = [0, 0];
  h.userData.saved = [0, Infinity];
  h.onBeforeRender = function (_r, _s, _c, g) {
    const sv = this.userData.saved, r = this.userData.range;
    sv[0] = g.drawRange.start, sv[1] = g.drawRange.count;
    g.setDrawRange(r[0], r[1]);
  };
  h.onAfterRender = function (_r, _s, _c, g) {
    const sv = this.userData.saved;
    g.setDrawRange(sv[0], sv[1]);
  };
}
/** After packAttributes: the shadow chunks share the mesh's final attributes. */
function shareAttributes(mesh: THREE.Mesh, out: THREE.Object3D) {
  for (const ch of out.children as THREE.Mesh[]) {
    if (ch.material !== mesh.material || ch.geometry.attributes.position) continue;
    for (const [k, a] of Object.entries(mesh.geometry.attributes)) ch.geometry.setAttribute(k, a);
  }
}

function mergeStatic(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const buckets = new Map<string, { m: THREE.Material; list: THREE.BufferGeometry[]; inside: boolean }>();
  const keep: THREE.Object3D[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const om = mesh.material as THREE.MeshStandardMaterial;
    if (om.side === THREE.DoubleSide || mesh.userData.ground) {
      keep.push(mesh); // the tunnel's vault and lid stay as they are
      return;
    }
    let geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    if (geo.index) geo = geo.toNonIndexed();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && !(k === 'color' && om.vertexColors)) geo.deleteAttribute(k);
    if (om.userData.worldUV) {
      const ps = geo.attributes.position, uv = new Float32Array(ps.count * 2), k = om.userData.worldUV as number;
      for (let i = 0; i < ps.count; i++) (uv[i * 2] = ps.getX(i) / k), (uv[i * 2 + 1] = ps.getZ(i) / k);
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (!geo.attributes.normal) geo.computeVertexNormals();
    let m = om;
    if (!m.map && !FLAT.has(m)) {
      const c = shiftColor(m.color, 0.04, 1.2);
      const n = geo.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (m.emissive.getHex() === 0) {
        // (perf 2026-12-20: plain solids join the facade kit's atlas on its white cell: one mesh and one ink hull per
        // tile instead of three)
        const uv = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) uv.set(WHITE_UV, i * 2);
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        m = kitMats().kit;
      } else m = sharedFor(m);
    }
    // (the tunnel's inside keeps buckets of its own, so they can be hidden from afar)
    const inside = TUNNEL_INSIDE.has(om);
    const key = (inside ? 'in:' : '') + m.uuid;
    let bk = buckets.get(key);
    if (!bk) buckets.set(key, (bk = { m, list: [], inside }));
    bk.list.push(geo);
  });
  const out = new THREE.Group();
  // (a tile's shadow chunks: one group, so the main pass skips them all at once (they're on SHADOW_LAYER anyway) and
  // the tile loader shows it only while the tile is near the sun's box)
  const shadow = new THREE.Group();
  shadow.userData.shadow = true;
  for (const { m, list, inside } of buckets.values()) {
    const merged = new THREE.Mesh(mergeGeometries(list), m);
    if (inside) merged.userData.inside = true;
    merged.geometry.computeBoundingSphere();
    merged.geometry.computeBoundingBox();
    const flat = FLAT.has(m);
    const casts = !flat && !m.transparent && !FAR_MATS.has(m);
    if (casts) shadowChunks(merged, shadow);
    packAttributes(merged.geometry);
    if (casts) shareAttributes(merged, shadow);
    // (optimization 2026-12-21: nothing reads a tile's vertices after the GPU has them (ink hulls share the
    // geometry, culling uses the bounds above): drop the CPU copy once uploaded: ~45 % of the JS heap was this)
    for (const a of Object.values(merged.geometry.attributes)) (a as THREE.BufferAttribute).onUpload(dropArray);
    if (merged.geometry.index) merged.geometry.index.onUpload(dropArray);
    // paint on the ground (lines, zebras, sidewalks, pads, paths, shade): only up close; the asphalt goes on to the fog
    if (flat && !m.userData.worldUV) merged.userData.detail = true;
    if (NEAR_MATS.has(m)) merged.userData.near = true;
    if (MID_MATS.has(m)) merged.userData.mid = true;
    if (FAR_MATS.has(m)) merged.userData.far = true;
    merged.receiveShadow = true;
    if (flat) merged.userData.ground = true;
    out.add(merged);
    for (const g of list) g.dispose();
  }
  for (const k of keep) {
    k.removeFromParent();
    out.add(k);
  }
  if (shadow.children.length) out.add(shadow);
  return out;
}

// ---- phased build ---------------------------------------------------------------

function uploaded(this: THREE.Object3D) {
  this.frustumCulled = true;
  this.onAfterRender = THREE.Object3D.prototype.onAfterRender;
  if (this.parent) this.parent.userData.fresh--;
}

const TILE = 120;
/** Scenery ink (inverted hulls) only this close to the camera (m): further away the line is under a pixel anyway. */
// (optimization 2026-12-21: 260 → 180; past ~180 m the line is a pixel and the hulls were ~20 % of the frame's tris;
// the near detail pieces' hulls only within NEAR_INK)
// (2026-12-22: 180 → KIT_NEAR, so the line ends where the full detail does; past 150 m it is under a pixel)
const INK_NEAR = KIT_NEAR, NEAR_INK = 90;
const RANGE = [0, 0];
/** Paint on the ground (lines, zebras, sidewalk tiles, pads, paths) only this close (m). */
const DETAIL_FAR = 280;
/** Half the diagonal of a terrain tile (40 cells). */
const TERRAIN_HALF_DIAG = 40 * CELL * 0.71;
/** How far past the sun's shadow box a tile still casts into it (m). */
const SHADOW_REACH = 18;
/** casters: the tile's shadow-chunk group and any mesh kept whole that casts (the tunnel's vault) */
interface Built { obj: THREE.Object3D; box: THREE.Box3; casters: THREE.Object3D[] }
const tileKey = (x: number, z: number) => `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;

/** Dresses the level: the terrain at once, the rest tile by tile around the camera (`update` keeps building while you
 * drive, a few milliseconds per frame). */
/** The tile loader's handle: tiles still to build, build those near a point at once (dev tools), and `menu` (set by
 *  menus.ts while the start screen or Mi cochera is up): there it builds 25 ms a frame, the menus don't need 60 fps
 *  and the shift then starts with the town done; while driving only 3 ms, so what's left barely shows. */
export const townLoader = { pending: () => 0, flushNear: (_x: number, _z: number, _r: number) => {}, menu: false };
export function buildTown(scene: THREE.Scene): (dt: number, cam?: THREE.Vector3) => void {
  const lods = terrain(scene);
  const jobs = new Map<string, { x: number; z: number; work: ((g: THREE.Object3D) => void)[] }>();
  const at = (x: number, z: number, fn: (g: THREE.Object3D) => void) => {
    const k = tileKey(x, z);
    let j = jobs.get(k);
    if (!j) jobs.set(k, (j = { x: (Math.floor(x / TILE) + 0.5) * TILE, z: (Math.floor(z / TILE) + 0.5) * TILE, work: [] }));
    j.work.push(fn);
  };
  for (const r of ROADS) {
    if (r.deck) {
      for (let k = 0; k < r.dense.length - 1; k += 20) {
        const p = r.dense[Math.min(r.dense.length - 1, k + 10)];
        at(p.x, p.z, (g) => deckPiece(g, r, k, k + 20));
        at(p.x, p.z, (g) => gorePiece(g, r, k, k + 20)); // (piers too: the sand wedge where one leaves the coast road at a slant)
      }
      if (r.deck.wood)
        for (const rl of deckRails(r))
          for (let i = 0; i < rl.pts.length - 1; i += 20) {
            const p = rl.pts[Math.min(rl.pts.length - 1, i + 10)];
            at(p.x, p.z, (g) => railPiece(g, rl, i, i + 20, true));
          }
      // the bridges' dress (2026-12-20, bridges.ts): rails, piers and arches, el Puente Coral's towers, cables, lamps
      else for (const j of bridgeJobs(r)) at(j.x, j.z, (g) => withKit(g, (b) => j.fn(b, g)));
      continue;
    }
    for (let s = 0; s < r.dense.length - 1; s += 20) {
      const p = r.dense[Math.min(r.dense.length - 1, s + 10)];
      at(p.x, p.z, (g) => roadPiece(g, r, s));
    }
  }
  for (const b of BUMPS) at(b.x, b.z, (g) => bumpPiece(g, b));
  // the climbs to el Faro and el Mirador: a bridge's balustrade instead of the guard rail (bridges.ts, 2026-12-20)
  const LK = lookoutRails();
  for (const j of LK.jobs) at(j.x, j.z, (g) => withKit(g, (b) => j.fn(b, g)));
  FENCES.forEach((f, i) => !LK.skip.has(i) && at(f.a.x, f.a.z, (g) => fencePiece(g, f, i % 2 === 0)));
  BARRIER_ENDS.forEach((b) => !LK.ends.some((e) => Math.hypot(e.x - b.x, e.z - b.z) < 1.5) && at(b.x, b.z, (g) => barrierEnd(g, b)));
  BRIDGE_JOINS.forEach((j) => at(j.c.x, j.c.z, (g) => joinFill(g, j)));
  for (const c of COVERS) {
    const p = c.pts[c.pts.length >> 1];
    if (c.kind === 'tunnel') at(p.x, p.z, (g) => tunnel(g, c));
    // (el Hotel Brisa's drive-through has its own ceiling, hotel.ts: Plaza Marea's roof was drawn over it too and its
    // eave stood out over the hotel's side street once that street was made straight, user 2026-12-21)
    else if (c.kind === 'mall') {
      // Plaza Marea's roof, in 40 m pieces (each in its own tile)
      const a = c.pts[0], b = c.pts[c.pts.length - 1], len = Math.hypot(b.x - a.x, b.z - a.z), y0 = Math.max(...c.prof);
      for (let x0 = 0; x0 < len; x0 += 40) {
        const t = Math.min(1, (x0 + 20) / len), px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t;
        at(px, pz, (g) => withKit(g, (k) => mallRoofPiece(g, k, a, b, y0, c.hw, x0 - (x0 === 0 ? 1 : 0), Math.min(len, x0 + 40) + (x0 + 40 >= len ? 1 : 0))));
      }
    }
  }
  // (no grey pads with a dashed border: user 2026-12-20, "quitar los pisos"; the drop-off is marked by its own fill
  // and curtain of light. What's left between the street and the shop is paved like the sidewalk: as grass it read
  // as an unfinished patch in front of every shop)
  for (const s of SPOTS) if (s.zone.d > 14 && !s.ctx) at(s.zone.x, s.zone.z, (g) => forecourt(g, s));
  // (phase 6: a business with no shop of its own gets its sign on a post)
  const shopSigns = new Set(BLOCKS.filter((b) => b.look === 'shop' && b.sign).map((b) => b.sign));
  // (World Polish 2026-12-20, user: a plaza in a park, an island or el Estadio needs no sign, its ring says it's the
  // meeting point; on a pier a little stall beside it instead of a post)
  for (const s of SPOTS) {
    // (2026-12-21, user: a place off the streets, on a pier, a deck or a plaza, is just an invisible floor: no post sign
    // and no stall there)
    if (!s.biz || shopSigns.has(s.name) || s.ctx || surfaceY(s.zone.x, s.zone.z) > groundY(s.zone.x, s.zone.z) + 0.5) continue;
    at(s.zone.x, s.zone.z, (g) => postSign(g, s));
  }
  for (const isl of ISLANDS) at(isl.c.x, isl.c.z, (g) => island(g, isl));
  ROAD_GRAPH.nodes.forEach((n, ni) => at(n.x, n.z, (g) => (junctionPatch(g, ni), crossingMarks(g, ni))));
  for (const l of PAVED_GAPS) at(l[0].x, l[0].z, (g) => pavedGap(g, l));
  for (const l of PLANTERS) at(l[0].x, l[0].z, (g) => planter(g, l));
  // the parks' sand footpaths (user 2026-12-20), in short pieces so each lands in its own tile
  // (cream, lighter than el paseo del Parque's warm sand: brief 2026-12-22)
  const pathMat = decal(M(0xf2e3c0, 0.95), 1);
  PARK_PATHS.forEach((p, i) => {
    for (let s = 0; s < p.pts.length - 1; s += 8) {
      const pts = p.pts.slice(s, s + 9);
      at(pts[0].x, pts[0].z, (g) => g.add(new THREE.Mesh(drape(pts, [-p.w / 2, 0, p.w / 2], 0.05 + (i % 3) * 0.01), pathMat)));
    }
  });
  // el Parque de las Jacarandas (park-dress.ts)
  parkDress({ at, withKit, decal, groundY });
  MASSES.forEach((m, i) => {
    let cx = 0, cz = 0;
    for (const p of m.loops[0]) (cx += p.x), (cz += p.z);
    // (seeded from where the block stands, not its index: editing one street no longer re-rolls every block)
    const sx = cx / m.loops[0].length, sz = cz / m.loops[0].length;
    at(sx, sz, (g) => massPiece(g, m, (Math.abs(Math.round(sx) * 92821 + Math.round(sz) * 68917) % 999983) + 1, !!HOTEL?.masses.includes(m)));
  });
  // el Hotel Brisa (hotel.ts, 2026-12-20) and el Mirador's boardwalk (lookouts.ts)
  if (HOTEL?.masses.length) {
    const H = { ...HOTEL, pass: HOTEL_PASS, passHw: HOTEL_PASS_HW };
    at(H.pad.x, H.pad.z, (g) => withKit(g, (b) => hotel(g, b, H, groundY)));
  }
  for (const j of walkJobs(MIRADOR_WALK, woodMat(), groundY)) at(j.x, j.z, (g) => withKit(g, (b) => j.fn(b, g)));
  for (const b of [...BLOCKS, ...DECOR, ...STREET_TREES, ...ISLAND_TREES]) {
    if (b.look === 'hidden') continue;
    if (b.look === 'mall') {
      const pass = COVERS.find((c) => c.kind === 'mall')!, y0 = Math.max(...pass.prof), H = { ...b, y: baseOf(b), yaw: b.yaw ?? 0, off: 0, full: MALL_INFO.w };
      const c = Math.cos(H.yaw), sn = Math.sin(H.yaw);
      H.off = (b.x - MALL_INFO.c.x) * c; // (this half's centre along the whole hall's local x)
      for (let x0 = -b.w / 2; x0 < b.w / 2 - 0.01; x0 += 40) {
        const x1 = Math.min(b.w / 2, x0 + 40), lx = (x0 + x1) / 2;
        at(b.x + lx * c, b.z - lx * sn, (g) => withKit(g, (k) => hallChunk(g, k, H, y0, x0, x1, pass.hw)));
      }
      continue;
    }
    const fn =
      b.look === 'palm' ? palmTree : b.look === 'shop' ? shop : b.look === 'stand' ? stand : b.look === 'faro' ? faro : b.look === 'kiosk' ? kiosk : b.look === 'lookout' ? lookout : b.look === 'tree' ? tree
        : b.look === 'house' ? (g: THREE.Object3D, bb: BlockDef) => withKit(g, (k) => house(k, bb)) : b.look === 'letters' ? (g: THREE.Object3D, bb: BlockDef) => withKit(g, (k) => letters(k, bb)) : plain;
    at(b.x, b.z, (g) => fn(g, b));
  }
  // the landmarks' own dress (2026-12-20)
  const LA = landmarkAtlas(groundDecal);
  const S = LANDMARKS.stadium;
  at(S.c.x, S.c.z, (g) => withKit(g, (b) => stadiumExtras(g, b, S, LA)));
  // each gate paved from the ring road in to the pitch's grass (the way through the stands)
  for (const ga of S.gates) {
    const ox = Math.cos(ga), oz = Math.sin(ga);
    const line = [S.pitch.track[1] - 0.6, S.ring - 5].map((d) => ({ x: S.c.x + ox * d, z: S.c.z + oz * d }));
    at(line[1].x, line[1].z, (g) => add(g, drape(dense2(line), [-6.5, -3, 0, 3, 6.5], 0.1), asphaltMat(1), 0, 0, 0));
    // (between the stands' end walls, out to the esplanade, wall to wall: grass wedges showed either side, 2026-12-21)
    const neck = [S.r + 1, S.r + 16.5].map((d) => ({ x: S.c.x + ox * d, z: S.c.z + oz * d }));
    at(neck[1].x, neck[1].z, (g) => add(g, drape(dense2(neck), [-12.6, -6.5, 0, 6.5, 12.6], 0.095), asphaltMat(1), 0, 0, 0));
    // (its mouth flared out to the ring road: square, it left wedges of grass either side, user's photo)
    const mouth = [S.ring - 13, S.ring - 5].map((d) => ({ x: S.c.x + ox * d, z: S.c.z + oz * d }));
    at(line[1].x, line[1].z, (g) => add(g, drape(dense2(mouth), [-10.5, -6, 0, 6, 10.5], 0.09), asphaltMat(1), 0, 0, 0));
  }
  // the esplanade between the facade and la vuelta del Estadio paved in setts (2026-12-21: it was bare grass), two
  // warm tones in a checker, a terracotta band at both edges; cut round the gates' asphalt; 16 sectors (one per tile)
  {
    const R0 = S.r + 15.6, R1 = S.ring - 7.15, NR = 7, NA = 432, SEC = 16, dr = (R1 - R0) / NR;
    // (cells are trimmed to the gates' asphalt edge, row by row: dropped whole they left a stepped coral edge)
    const cut = (rad: number) => S.gates.map((ga) => {
      const L = rad > S.ring - 12.6 ? 10.1 : 6.2, h = Math.asin(Math.min(1, L / rad));
      return [ga - h, ga + h] as [number, number];
    });
    const wrap = (a: number, ref: number) => ref + Math.atan2(Math.sin(a - ref), Math.cos(a - ref));
    for (let q = 0; q < SEC; q++) {
      const tones = [[] as number[], [] as number[], [] as number[]];
      const pt = (a: number, rad: number) => {
        const x = S.c.x + Math.cos(a) * rad, z = S.c.z + Math.sin(a) * rad;
        return [x, groundY(x, z) + 0.06, z]; // (under the gates' asphalt, 0.09–0.1)
      };
      for (let i = (q * NA) / SEC; i < ((q + 1) * NA) / SEC; i++) {
        for (let j = 0; j < NR; j++) {
          let a0 = (i / NA) * Math.PI * 2, a1 = ((i + 1) / NA) * Math.PI * 2;
          const r0 = R0 + j * dr, r1 = r0 + dr;
          let skip = false;
          for (const [g0, g1] of cut((r0 + r1) / 2)) {
            const b0 = wrap(g0, a0), b1 = b0 + (g1 - g0);
            if (b1 <= a0 || b0 >= a1) continue;
            if (b0 <= a0 && b1 >= a1) { skip = true; break; }
            if (b0 > a0) a1 = b0; else a0 = b1;
          }
          if (skip || a1 - a0 < 1e-4) continue;
          const v = [pt(a0, r0), pt(a1, r0), pt(a1, r1), pt(a0, r1)];
          tones[j === 0 || j === NR - 1 ? 2 : (i + j) % 2].push(...v[0], ...v[1], ...v[2], ...v[0], ...v[2], ...v[3]); // (wound to face up)
        }
      }
      const am = ((q + 0.5) / SEC) * Math.PI * 2, mid = (R0 + R1) / 2;
      at(S.c.x + Math.cos(am) * mid, S.c.z + Math.sin(am) * mid, (g) => withKit(g, (b) => {
        const k = new Kit(b, 0, 0, 0, 0);
        [0xf2d6ae, 0xe9c99b, 0xd59a72].forEach((col, t) => {
          if (!tones[t].length) return;
          const pg = new THREE.BufferGeometry();
          pg.setAttribute('position', new THREE.Float32BufferAttribute(tones[t], 3));
          k.geo(pg, col);
        });
      }));
    }
  }
  // the railing along its street edge, ~40 points (~50 m) per tile
  for (const run of STADIUM_RAIL)
    for (let i0 = 0; i0 < run.pts.length - 1; i0 += 40) {
      const i1 = Math.min(run.pts.length, i0 + 41), m = run.pts[(i0 + i1) >> 1];
      at(m.x, m.z, (g) => withKit(g, (b) => stadiumRail(b, run.pts.slice(i0, i1), run.ys.slice(i0, i1), i0, i0 === 0, i1 === run.pts.length)));
    }
  // the stalls, ticket booths and planters at the facade's foot
  STADIUM_DRESS.forEach((it) => at(it.x, it.z, (g) => withKit(g, (b) => stadiumStall(b, it))));
  const F = LANDMARKS.faro;
  at(F.c.x, F.c.z, (g) => withKit(g, (b) => faroRocks(b, F.c, landDist, groundY, (x, z, m) => nearRoad(x, z, m))));
  // the tops' things (lookouts.ts, 2026-12-20): telescopes, stalls, tables, planters
  LOOKOUT_DRESS.forEach((it, i) => at(it.x, it.z, (g) => withKit(g, (b) => lookoutItem(b, g, it, i))));
  // the beaches (playa.ts, 2026-12-22): the compacted sand track (draped, in short pieces), its dress, the name
  // board at the way in
  const trackMat = decal(M(0xe2c690, 0.95), 1);
  setPlayaGround(groundY);
  for (const it of PLAYA_DRESS) {
    if (it.kind === 'boardwalk') {
      // the planks (world UVs: they run across it), 0.15 m over the sand; the edge beams are playa.ts's
      const pts = it.pts!, across = [-it.w! / 2, 0, it.w! / 2];
      for (let s = 0; s < pts.length - 1; s += 8) {
        const part = pts.slice(s, s + 9);
        at(part[0].x, part[0].z, (g) => g.add(new THREE.Mesh(drape(part, across, 0.15), woodMat())));
      }
      at(it.x, it.z, (g) => withKit(g, (b) => playaItem(b, it)));
      continue;
    }
    if (it.kind === 'track') {
      const pts = it.v === 1 ? [...Array(25)].map((_, i) => ({ x: it.x + Math.cos((i / 24) * Math.PI * 2) * it.w! / 2, z: it.z + Math.sin((i / 24) * Math.PI * 2) * it.w! / 2 })) : it.pts!;
      const across = it.v === 1 ? [-it.w! / 2, 0, it.w! / 2] : [-it.w! / 2, -it.w! / 4, 0, it.w! / 4, it.w! / 2];
      for (let s = 0; s < pts.length - 1; s += 8) {
        const part = pts.slice(s, s + 9);
        at(part[0].x, part[0].z, (g) => g.add(new THREE.Mesh(drape(part, across, 0.04), trackMat)));
      }
      continue;
    }
    at(it.x, it.z, (g) => withKit(g, (b) => playaItem(b, it)));
    if (it.kind === 'arch') {
      const B = archBoard(it.w!), c = Math.cos(it.yaw), sn = Math.sin(it.yaw);
      const biz = { type: 'Playa', icon: 'none', main: 0x2bb3b1, accent: 0x1f8f8e, town: it.town! } as Biz;
      at(it.x, it.z, (g) => {
        sign(g, it.name!, B.w, it.x + sn * 0.08, it.y + B.y, it.z + c * 0.08, it.yaw, biz);
        sign(g, it.name!, B.w, it.x - sn * 0.08, it.y + B.y, it.z - c * 0.08, it.yaw + Math.PI, biz);
      });
    }
    if (it.kind === 'gate') {
      const B = gateBoard(it.w!), c = Math.cos(it.yaw), sn = Math.sin(it.yaw);
      const wx = it.x + B.x * c + B.z * sn, wz = it.z - B.x * sn + B.z * c;
      const biz = { type: 'Playa', icon: 'none', main: 0x2bb3b1, accent: 0x1f8f8e, town: it.town! } as Biz;
      at(it.x, it.z, (g) => {
        sign(g, it.name!, B.w, wx + sn * 0.07, it.y + B.y, wz + c * 0.07, it.yaw, biz);
        sign(g, it.name!, B.w, wx - sn * 0.07, it.y + B.y, wz - c * 0.07, it.yaw + Math.PI, biz);
      });
    }
  }
  const L = LANDMARKS.salida;
  at(L.c.x, L.c.z, (g) => withKit(g, (b) => salidaArch(g, b, L, LA, groundY)));
  at(DEPOT.c.x, DEPOT.c.z, (g) => withKit(g, (b) => jalonDepot(g, b, DEPOT, LA, groundY)));
  // Plaza Marea's palms at both mouths (colliders: level.ts)
  {
    const M2 = MALL_INFO, pts = [-1, 1].flatMap((ex) => [-1, 1].map((ez) => {
      const x = M2.c.x + ex * (M2.w / 2 + 3), z = M2.c.z + ez * (M2.streetW / 2 + 5);
      return { x, y: groundY(x, z) - 0.1, z };
    }));
    at(M2.c.x, M2.c.z, (g) => withKit(g, (b) => mallPlanters(b, pts)));
  }
  // its outside (user 2026-12-21): a wood boardwalk over the whole inside of the ring (the halls stand on it, the
  // passages' tiles lie over it), the tiled way across, the pier railing; and the open plaza toward the coast road
  {
    const M2 = MALL_INFO, c = M2.c;
    at(c.x, c.z, (g) => {
      const outl = superellipse(c, M2.ringA - 6.2, M2.ringB - 6.2, M2.p, 3);
      const tris = THREE.ShapeUtils.triangulateShape(outl.map((p) => new THREE.Vector2(p.x, p.z)), []);
      const pos: number[] = [], nrm: number[] = [];
      for (const t of tris) {
        const [A, B, C] = t.map((i) => outl[i]);
        // (facing up: (B-A)×(C-A) has +y)
        const tt = (B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z) > 0 ? [A, B, C] : [A, C, B];
        for (const p of tt) (pos.push(p.x, groundY(p.x, p.z) + 0.08, p.z), nrm.push(0, 1, 0));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
      add(g, geo, woodMat(), 0, 0, 0);
      const half = M2.ringB - 6.2, line: P2[] = [];
      for (let z = c.z - half; z <= c.z + half + 0.01; z += 4) line.push({ x: c.x, z });
      add(g, drape(line, [-M2.cross / 2, -M2.cross / 4, 0, M2.cross / 4, M2.cross / 2], 0.13), mallFloorMat(), 0, 0, 0);
    });
    for (const run of [...MALL_RAIL, ...PASEO_RAIL, ...MIRADOR_RAIL])
      for (let i0 = 0; i0 < run.pts.length - 1; i0 += 40) {
        const i1 = Math.min(run.pts.length, i0 + 41), m = run.pts[(i0 + i1) >> 1];
        at(m.x, m.z, (g) => railPiece(g, run, i0, i1, true));
      }
    // (only on the town side of the coast road: past it lie the beach and the fence)
    const coast = ROADS.find((r) => r.name === 'la vuelta de los Residenciales')!;
    const sideOf = (x: number, z: number) => {
      let k = 0, best = Infinity;
      coast.dense.forEach((q, i) => { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < best) (best = d), (k = i); });
      const a = coast.dense[Math.max(0, k - 1)], b = coast.dense[Math.min(coast.dense.length - 1, k + 1)];
      return Math.sign((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x));
    };
    const townSide = sideOf(MALL_INFO.c.x, MALL_INFO.c.z), landSide = (x: number, z: number) => sideOf(x, z) === townSide;
    // el Mirador's top (2026-12-21): its outline, the roundabout's island left as it was
    // (and 3.5 m past its edge: the 2.5 m setts left a staircase of grass against the lookout's boards)
    const edgeD = (poly: P2[], x: number, z: number) => {
      let b = Infinity;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], q = poly[(i + 1) % poly.length], dx = q.x - a.x, dz = q.z - a.z, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
        b = Math.min(b, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
      }
      return b;
    };
    // their pattern: coral rings round the centre (el Mirador's big lamp, el Faro) every 15 m and eight spokes
    const tops = TOP_PLAZAS.map((T) => ({
      poly: T.poly,
      test: (x: number, z: number) => {
        const dc = Math.hypot(x - T.c.x, z - T.c.z);
        return dc > T.hole && (inPolygon({ x, z }, T.poly) || (dc > T.dilateFrom && edgeD(T.poly, x, z) < 3.5));
      },
    }));
    // the rings and spokes as smooth bands over the setts (on a 2.5 m grid they came out as staircases)
    for (const T of TOP_PLAZAS) {
      const t = tops[TOP_PLAZAS.indexOf(T)], C = T.centre, ok = (x: number, z: number) => { const e = streetEdge(x, z); return t.test(x, z) && !(e.r && !e.r.deck?.wood && e.d < 0.3); };
      let far = 0;
      for (const p of T.poly) far = Math.max(far, Math.hypot(p.x - C.x, p.z - C.z));
      at(C.x, C.z, (g) => withKit(g, (b) => {
        const BAND = new THREE.Color(0xd9825f), Y = (x: number, z: number) => groundY(x, z) + 0.16;
        const quad = (q: [number, number][]) => {
          const mx = q.reduce((s, p) => s + p[0], 0) / 4, mz = q.reduce((s, p) => s + p[1], 0) / 4;
          if (!ok(mx, mz)) return;
          b.quad(q.map(([x, z]) => [x, Y(x, z), z]), [WHITE_UV, WHITE_UV, WHITE_UV, WHITE_UV], [0, 1, 0], BAND);
        };
        for (let R0 = 15; R0 < far; R0 += 15) {
          const n = Math.max(24, Math.ceil((2 * Math.PI * R0) / 2.5));
          for (let i = 0; i < n; i++) {
            const a0 = (i / n) * 2 * Math.PI, a1 = ((i + 1) / n) * 2 * Math.PI, R1 = R0 + 1.6;
            quad([[C.x + Math.cos(a0) * R1, C.z + Math.sin(a0) * R1], [C.x + Math.cos(a1) * R1, C.z + Math.sin(a1) * R1], [C.x + Math.cos(a1) * R0, C.z + Math.sin(a1) * R0], [C.x + Math.cos(a0) * R0, C.z + Math.sin(a0) * R0]]);
          }
        }
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4, ux = Math.cos(a), uz = Math.sin(a), vx = -uz * 0.8, vz = ux * 0.8;
          for (let d = 5; d < far; d += 2.5)
            quad([[C.x + ux * d + vx, C.z + uz * d + vz], [C.x + ux * d - vx, C.z + uz * d - vz], [C.x + ux * (d + 2.5) - vx, C.z + uz * (d + 2.5) - vz], [C.x + ux * (d + 2.5) + vx, C.z + uz * (d + 2.5) + vz]]);
        }
      }));
    }
    for (const [pl, coastOnly, test] of [
      ...MALL_PLAZA.map((p) => [p, true, null] as const),
      ...PLAZAS.map((p) => [p, false, null] as const),
      ...tops.map((t) => [t.poly, false, t] as const),
    ]) {
      const x0 = Math.min(...pl.map((p) => p.x)), x1 = Math.max(...pl.map((p) => p.x)), z0 = Math.min(...pl.map((p) => p.z)), z1 = Math.max(...pl.map((p) => p.z));
      for (let bx = x0; bx < x1; bx += 40)
        at(bx + 20, (z0 + z1) / 2, (g) => withKit(g, (b) => {
          const S = 2.5, SETT = [new THREE.Color(0xeadbc0), new THREE.Color(0xdccaa8)], BAND = new THREE.Color(0xd9825f);
          for (let x = bx; x < Math.min(bx + 40, x1) - 0.01; x += S)
            for (let z = z0; z < z1 - 0.01; z += S) {
              const cx = x + S / 2, cz = z + S / 2;
              // (the tops: under their wood decks too, else a strip of grass showed against the boards)
              if ((!test && streetEdge(cx, cz).d < 0.4) || (coastOnly && !landSide(cx, cz)) || (test && !test.test(cx, cz))) continue;
              const band = !test && (Math.round((x - x0) / S) % 8 === 0 || Math.round((z - z0) / S) % 6 === 0);
              const col = band ? BAND : SETT[Math.abs(Math.round(x / S) + Math.round(z / S)) % 2];
              const q = [[x, z], [x + S, z], [x + S, z + S], [x, z + S]];
              if (test) {
                // (2026-12-22, user's picture of la Bajada del Mirador's mouth: whole setts stood over the asphalt, a
                // saw-tooth edge) cut each sett at the asphalt's edge, streets and bridges alike (not the wood decks)
                const ed = q.map(([px, pz]) => { const e = streetEdge(px, pz); return e.r && !e.r.deck?.wood ? e.d : 9; });
                if (ed.every((d) => d < 0)) continue;
                if (ed.some((d) => d < 0)) {
                  const out: number[][] = [];
                  for (let i = 0; i < 4; i++) {
                    const j = (i + 1) % 4, a = q[i], c = q[j], da = ed[i], dc = ed[j];
                    if (da >= 0) out.push(a);
                    if ((da >= 0) !== (dc >= 0)) { const t = da / (da - dc); out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); }
                  }
                  for (let i = 1; i + 1 < out.length; i++)
                    b.tri([out[0], out[i], out[i + 1]].map(([px, pz]) => [px, groundY(px, pz) + 0.12, pz]), [WHITE_UV, WHITE_UV, WHITE_UV], [0, 1, 0], col);
                  continue;
                }
              }
              b.quad(q.map(([px, pz]) => [px, groundY(px, pz) + 0.12, pz]), [WHITE_UV, WHITE_UV, WHITE_UV, WHITE_UV], [0, 1, 0], col);
            }
        }));
    }
  }
  const T = torreAt();
  if (T) at(T.x, T.z, (g) => withKit(g, (b) => torreStatic(b, T.x, T.y, T.z, T.yaw)));
  for (const p of PLAZA_DRESS) {
    const m = p.pts?.length ? p.pts[p.pts.length >> 1] : p;
    at(m.x, m.z, (g) => withKit(g, (b) => plazaPiece(b, p, groundY)));
  }
  const ML = MIRADOR_LIGHT;
  at(ML.x, ML.z, (g) => withKit(g, (b) => miradorLight(g, b, ML.x, ML.y, ML.z)));
  for (const r of ROADS) if (r.deck?.wood) pierExtras(r, at, LA);
  const moving: { root: THREE.Object3D; update: (t: number) => void; x: number; z: number }[] = [];
  {
    const fb = BLOCKS.find((b) => b.look === 'faro');
    if (fb) {
      const beam = faroBeam(fb);
      moving.push({ ...beam, x: fb.x, z: fb.z });
    }
    const wheel = FERRIS && ferrisWheel(FERRIS.x, FERRIS.y, FERRIS.z, FERRIS.yaw, kitMats().kit);
    if (wheel) moving.push({ ...wheel, x: FERRIS!.x, z: FERRIS!.z });
    // la Torre de la Bahía's turning top (torre.ts)
    const T = torreAt(), top = T && torreTop(T.x, T.y, T.z, T.yaw, kitMats().kit);
    if (top) moving.push({ ...top, x: T!.x, z: T!.z });
    // the beaches' foam (shore-foam.ts)
    moving.push(...shoreFoam());
    // el Lago de los Patos' ducks (ducks.ts)
    moving.push(ducks(kitMats().kit, groundY));
    for (const m of moving) scene.add(m.root);
  }
  const pending = [...jobs.values()];
  const built: Built[] = [];
  const build = (j: (typeof pending)[number]) => {
    const g = new THREE.Group();
    for (const w of j.work) w(g);
    const obj = mergeStatic(g);
    obj.userData.sealed = true; // (Looks dresses it once)
    // (optimization 2026-12-21: a tile never moves: its matrices are made once, not every frame)
    obj.traverse((o) => (o.updateMatrix(), (o.matrixAutoUpdate = false)));
    // (2026-12-22: every mesh is drawn once, uncut, the frame after it's built: its buffers go up to the GPU and the CPU
    // copy is dropped (dropArray). Pieces hidden by distance (`near`, `far`, `mid`, ground detail) were never drawn on
    // the far tiles, so their arrays sat in the JS heap until you drove there)
    // (fps-drops pass 2: and the tick doesn't hide them, by distance or behind the fog, until they have been: those first
    // drew when you drove up to them, 750–1000 meshes and ~200 MB of uploads in a lap of the map, the GPU stalling 15–100 ms)
    obj.userData.fresh = 0;
    for (const m of obj.children) if ((m as THREE.Mesh).isMesh && m.frustumCulled) ((m.frustumCulled = false), (m.onAfterRender = uploaded), obj.userData.fresh++);
    scene.add(obj);
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (!box.isEmpty()) built.push({ obj, box, casters: obj.children.filter((c) => c.userData.shadow || ((c as THREE.Mesh).isMesh && c.castShadow)) });
  };
  const byDist = (x: number, z: number) => pending.sort((a, b) => Math.hypot(b.x - x, b.z - z) - Math.hypot(a.x - x, a.z - z));
  // phase one: what's around the start, right away
  byDist(SPAWN.pos.x, SPAWN.pos.z);
  while (pending.length && Math.hypot(pending[pending.length - 1].x - SPAWN.pos.x, pending[pending.length - 1].z - SPAWN.pos.z) < 300) build(pending.pop()!);
  // (dev World Review: build every tile left within r m of a point now, before a capture)
  townLoader.pending = () => pending.length;
  townLoader.flushNear = (x, z, r) => {
    for (let i = pending.length - 1; i >= 0; i--) if (Math.hypot(pending[i].x - x, pending[i].z - z) < r) build(pending.splice(i, 1)[0]);
  };
  let sortT = 0, visT = 0;
  let sun: THREE.DirectionalLight | undefined;
  let lastNow = performance.now();
  return (_dt, cam) => {
    flushSigns();
    // its own clock: the game's dt is 0 while the world is frozen (dev fly mode), and then the tiles nearest the view
    // were never re-sorted to the front
    const now = performance.now(), dt = Math.min(0.25, (now - lastNow) / 1000);
    lastNow = now;
    for (const m of moving) {
      m.root.visible = !cam || Math.hypot(m.x - cam.x, m.z - cam.z) < ((scene.fog as THREE.Fog | null)?.far ?? 1e9) + 40;
      if (m.root.visible) m.update(now / 1000);
    }
    if (cam) {
      // shadows only from the tiles that can throw one into the sun's box around the van (it's ±38 m; houses up to
      // ~20 m tall throw ~15 m away from the sun): the rest of the merged scenery stays out of the shadow pass
      sun ??= scene.children.find((o): o is THREE.DirectionalLight => (o as THREE.DirectionalLight).isDirectionalLight && o.castShadow);
      if (sun) {
        const f = sun.target.position, R = sun.shadow.camera.right + SHADOW_REACH;
        for (const t of built) {
          const on = t.box.max.x > f.x - R && t.box.min.x < f.x + R && t.box.max.z > f.z - R && t.box.min.z < f.z + R;
          for (const c of t.casters) if (c.userData.shadow) c.visible = on; else c.castShadow = on;
        }
      }
      visT -= dt;
      if (visT <= 0) {
        visT = 0.1;
        // behind the fog a tile is pure fog colour, same as the ground there: don't draw it; ink lines only up close
        const fog = scene.fog as THREE.Fog | null;
        const far = fog?.isFog ? fog.far : Infinity;
        // terrain tiles wholly behind the fog: pure fog colour, like the sky's horizon (they were all ~290 drawn)
        for (const l of lods) l.visible = Math.hypot(l.position.x - cam.x, l.position.z - cam.z) < far + TERRAIN_HALF_DIAG;
        const inTunnelView = tunnelDist(cam.x, cam.z) < INSIDE_FAR;
        for (const t of built) {
          const dx = Math.max(t.box.min.x - cam.x, 0, cam.x - t.box.max.x), dz = Math.max(t.box.min.z - cam.z, 0, cam.z - t.box.max.z);
          const d = Math.hypot(dx, dz), fresh = t.obj.userData.fresh > 0;
          t.obj.visible = d < far || fresh;
          const ink = d < INK_NEAR;
          if (t.obj.visible)
            for (const m of t.obj.children) {
              if (fresh && m.onAfterRender === uploaded) m.visible = true; // (not drawn yet: once, to upload it)
              else if (m.userData.near || m.userData.mid) {
                const r = m.userData.near ? KIT_NEAR : MID_FAR, ch = m.userData.chunks as number[] | undefined;
                m.visible = d < r && (!ch || chunkRange(ch, cam.x, cam.z, r, RANGE));
                if (m.visible && ch) (m as THREE.Mesh).geometry.setDrawRange(RANGE[0], RANGE[1]);
              } else if (m.userData.far) m.visible = d >= KIT_NEAR;
              else if (m.userData.inside) m.visible = inTunnelView;
              else if (m.userData.detail) m.visible = d < DETAIL_FAR;
            }
          if (t.obj.visible)
            for (const m of t.obj.children)
              for (const h of m.children) {
                if (!h.userData.isHull) continue;
                let on = (m.userData.near ? d < NEAR_INK : ink && !m.userData.far) && !!h.userData.inkOn;
                const ch = m.userData.chunks as number[] | undefined;
                if (on && ch) {
                  if (!h.userData.range) rangedHull(h);
                  on = chunkRange(ch, cam.x, cam.z, m.userData.near ? NEAR_INK : INK_NEAR, h.userData.range);
                }
                if (h.visible !== on) h.visible = on;
              }
        }
      }
    }
    if (!pending.length) return;
    sortT -= dt;
    if (cam && sortT <= 0) {
      sortT = 0.5;
      byDist(cam.x, cam.z);
    }
    // the rest, nearest first, a few milliseconds per frame (many more in the menus)
    const t0 = performance.now(), budget = townLoader.menu ? 25 : 3;
    while (pending.length && performance.now() - t0 < budget) build(pending.pop()!);
  };
}
