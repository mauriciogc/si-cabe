// Stage 3 art-direction test: the same scene re-dressed in several visual styles, switchable live.
// Nothing here touches the simulation: it swaps materials and lights only, and draws straight to the screen
// (no post-processing). Ink lines are inverted hulls on the van, people and items only (the scenery gets none).
import * as THREE from 'three';

export type LookId = 'base' | 'cel' | 'caricatura' | 'toon3d';

export const LOOKS: { id: LookId; name: string; note: string }[] = [
  { id: 'base', name: 'Actual', note: 'el greybox de hoy, para comparar' },
  { id: 'cel', name: 'Cel shading', note: 'luz/sombra en 2 bandas duras, cielo azul, borde de luz; línea fina solo en van, gente y objetos' },
  { id: 'caricatura', name: 'Caricatura', note: 'colores planos claros; línea gruesa solo en van, gente y objetos' },
  { id: 'toon3d', name: 'Caricatura 3D', note: 'línea fina en todo, tono oscuro del color de cada pieza (como Pounce), 3 niveles de luz, pastel vivo, brillitos, sombras de orilla suave' },
];

// ---------------------------------------------------------------------------
// materials

type Std = THREE.MeshStandardMaterial;
const isStd = (m: THREE.Material): m is Std => (m as Std).isMeshStandardMaterial === true;

function common(m: Std) {
  return {
    color: m.color.clone(),
    map: m.map,
    emissiveMap: m.emissiveMap,
    transparent: m.transparent,
    opacity: m.opacity,
    side: m.side,
    depthWrite: m.depthWrite,
    vertexColors: m.vertexColors,
    alphaTest: m.alphaTest,
    polygonOffset: m.polygonOffset,
    polygonOffsetFactor: m.polygonOffsetFactor,
    polygonOffsetUnits: m.polygonOffsetUnits,
  };
}

export function shiftColor(c: THREE.Color, dl: number, ds: number): THREE.Color {
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return new THREE.Color().setHSL(hsl.h, THREE.MathUtils.clamp(hsl.s * ds, 0, 1), THREE.MathUtils.clamp(hsl.l + dl, 0, 1));
}

function toonRamp(steps: number[]): THREE.DataTexture {
  const data = new Uint8Array(steps.map((s) => Math.round(s * 255)));
  const t = new THREE.DataTexture(data, steps.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

const RAMP_CEL = toonRamp([0.42, 1]); // two hard bands
const RAMP_CARTOON = toonRamp([0.62, 1, 1]);

/** Three light levels (shadow, mid, lit) with slightly soft steps between them. */
function softRamp(levels: number[], soft: number): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n;
    let v = levels[0];
    for (let k = 1; k < levels.length; k++) {
      const edge = k / levels.length;
      v += (levels[k] - levels[k - 1]) * THREE.MathUtils.smoothstep(x, edge - soft, edge + soft);
    }
    data[i] = Math.round(v * 255);
  }
  const t = new THREE.DataTexture(data, n, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
/** (walker-kit.ts paints the townsfolk with it too) */
export const RAMP_TOON3D = softRamp([0.45, 0.74, 1], 0.03);

/** Small hard cartoon highlight from the sun (glossy parts only). */
function addGlint(m: THREE.Material, strength: number): void {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#if NUM_DIR_LIGHTS > 0
      { vec3 hv = normalize(directionalLights[0].direction + normalize(vViewPosition));
        outgoingLight += vec3(${strength.toFixed(2)}) * smoothstep(0.955, 0.965, dot(normal, hv)); }
      #endif
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => 'glint' + strength;
}

/** Hard white rim on the silhouette edges (anime-style back light). */
function addRim(m: THREE.Material, strength: number): void {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float rimF = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      totalEmissiveRadiance += vec3(${strength.toFixed(2)}) * step(0.78, rimF) * diffuseColor.rgb;`,
    );
  };
  m.customProgramCacheKey = () => 'rim' + strength;
}

/** Ink line as an inverted hull: a slightly fattened back-face copy, one flat colour. Width in metres at 7 m from
 * the camera; up to 21 m it grows so the line keeps its thickness on screen, then thins out; it fades in the fog. */
function hullMat(color: number | THREE.Color, width: number, grow = 3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { c: { value: new THREE.Color(color) }, w: { value: width }, g: { value: grow } }]),
    vertexShader: `uniform float w; uniform float g;
      #include <fog_pars_vertex>
      void main(){
        #ifdef USE_INSTANCING
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.);
          vec3 n = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        #else
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          vec3 n = normalize(normalMatrix * normal);
        #endif
        mv.xyz += n * w * clamp(-mv.z / 7., 1., g);
        gl_Position = projectionMatrix * mv;
        vec4 mvPosition = mv;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 c;
      #include <fog_pars_fragment>
      void main(){ gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    side: THREE.BackSide,
    fog: true,
  });
}

// same ink colours and relative weights the screen-space versions had (1.5 px vs 2.4 px).
// hero = van, people, items; scene = everything else (none in cel/caricatura)
// toon3d copies Pounce (../jump/js/look.js part()): a thin line on every piece, in a dark tone of the piece's own colour.
type Ink = { hero: THREE.ShaderMaterial | number; scene?: THREE.ShaderMaterial | number };
const HULL: Partial<Record<LookId, Ink>> = {
  cel: { hero: hullMat(0x1d2030, 0.014) },
  caricatura: { hero: hullMat(0x3b2440, 0.026) },
  toon3d: { hero: 0.014, scene: 0.011 }, // a width: colour comes from each piece
};
const ownInk = new Map<string, THREE.ShaderMaterial>();
/** People (people-kit.ts marks their meshes `userData.personInk`): a thin, warm dark-brown line, the same for every
 *  piece, instead of the hero's dark tone of each colour (2026-12-21, user's character brief: "contornos finos y
 *  discretos en café oscuro"). */
const PEOPLE_INK = hullMat(0x4a2c20, 0.0085, 3);
const INK_BASE = new THREE.Color(0x1d1238);
/** Ink for merged scenery that carries its colours per vertex: same recipe as inkFor, per vertex. */
const vcInk = new Map<string, THREE.ShaderMaterial>();
/** Scenery lines keep their width on screen out to ~60 m (grow 9; 2026-12-20, user: the houses had lost their line:
 * at grow 3 they thinned under a pixel past ~25 m); the van, people and items keep grow 3. */
const SCENE_GROW = 9;
function inkVC(w: number, grow = SCENE_GROW): THREE.ShaderMaterial {
  let m = vcInk.get(w + ':' + grow);
  if (!m) {
    m = hullMat(INK_BASE, w, grow);
    m.vertexShader = m.vertexShader
      .replace('uniform float w;', 'uniform float w; uniform vec3 c; attribute vec3 color; varying vec3 vInk;')
      .replace('void main(){', 'void main(){ vInk = mix(color * 0.3, c, 0.4);');
    m.fragmentShader = m.fragmentShader.replace('uniform vec3 c;', 'varying vec3 vInk;').replace('vec4(c, 1.)', 'vec4(vInk, 1.)');
    vcInk.set(w + ':' + grow, m);
  }
  return m;
}
function inkFor(w: THREE.ShaderMaterial | number | undefined, color: THREE.Color, grow = SCENE_GROW): THREE.ShaderMaterial | undefined {
  if (w === undefined || typeof w !== 'number') return w;
  const key = color.getHexString() + ':' + w + ':' + grow;
  let m = ownInk.get(key);
  if (!m) ownInk.set(key, (m = hullMat(color.clone().multiplyScalar(0.3).lerp(new THREE.Color(0x1d1238), 0.4), w, grow)));
  return m;
}

/** World matrices by hand before a render of a Looks scene (its matrixWorldAutoUpdate is off), skipping the sealed
 *  subtrees (town tiles, terrain LODs: built frozen, never move; their ink hulls make their own): three's own pass
 *  walked all ~12,800 objects every frame, ~20 % of the game's CPU (fps-drops session 2026-12-22). */
export function updateWorld(scene: THREE.Scene): void {
  const ch = scene.children;
  for (let i = 0; i < ch.length; i++) if (!ch[i].userData.sealed) ch[i].updateMatrixWorld();
}

/** Instanced meshes get their own material objects (fps-drops session 2026-12-22, scripts/spike-hunt.ts): three keeps
 *  one program state per material, so a material drawn by both a plain and an instanced mesh (or instanced with and
 *  without per-instance colours) had its program looked up again on every switch: getParameters + a cache key a draw,
 *  ~10 MB/s of garbage. A twin has the same shaders, so it reuses the compiled program (no new compile). */
function instSig(o: THREE.Object3D): string {
  const i = o as THREE.InstancedMesh;
  return i.isInstancedMesh ? (i.instanceColor ? 'ic' : 'i') : '';
}
const twins = new WeakMap<THREE.Material, Map<string, THREE.Material>>();
function twin<M extends THREE.Material>(m: M, sig: string): M {
  if (!sig) return m;
  let t = twins.get(m);
  if (!t) twins.set(m, (t = new Map()));
  let c = t.get(sig);
  if (!c) t.set(sig, (c = m.clone()));
  return c as M;
}
/** The same in the shadow pass: every caster shares three's one depth material, and the ~60 instanced casters
 *  (trees, props, traffic) among ~7,800 plain ones switched its program back and forth. A map + alphaTest caster
 *  keeps its own (three would make it a variant of its own anyway). */
const instDepth = new Map<string, THREE.MeshDepthMaterial>();
function depthFor(o: THREE.Mesh, sig: string): THREE.MeshDepthMaterial {
  const m = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial;
  const key = sig + (m.map && m.alphaTest > 0 ? m.uuid : '');
  let d = instDepth.get(key);
  if (!d) instDepth.set(key, (d = new THREE.MeshDepthMaterial()));
  return d;
}

function convert(look: LookId, m: Std, ground: boolean): THREE.Material {
  const p = common(m);
  const emissive = m.emissive.clone();
  const ei = m.emissiveIntensity;
  switch (look) {
    case 'cel': {
      // saturation 1.3 here × 1.1 the old grade pass did on screen
      const t = new THREE.MeshToonMaterial({ ...p, color: shiftColor(p.color, 0, 1.43), gradientMap: RAMP_CEL, emissive, emissiveIntensity: ei });
      if (!ground && !p.transparent) addRim(t, 0.45);
      return t;
    }
    case 'caricatura':
      return new THREE.MeshToonMaterial({ ...p, color: shiftColor(p.color, 0.06, 1.05), gradientMap: RAMP_CARTOON, emissive, emissiveIntensity: ei });
    case 'toon3d': {
      const t = new THREE.MeshToonMaterial({
        ...p,
        color: ground ? p.color : shiftColor(p.color, 0.04, 1.2),
        gradientMap: RAMP_TOON3D,
        emissive,
        emissiveIntensity: ei,
      });
      if (!ground && !p.transparent && m.roughness < 0.55) addGlint(t, 0.55);
      return t;
    }
    default:
      return m;
  }
}

/** Where the looks page parks the van for its comparison photo: on the main street, facing the centre. */
export const PHOTO_SPOT = { x: -365.7, z: 800.4, yaw: Math.PI }; // el Mirador, looking south over the bay to the central island

// ---------------------------------------------------------------------------
// the switcher

interface LightRig {
  bg: number;
  fog: [number, number, number] | null;
  hemi: [number, number, number];
  sun: [number, number, [number, number, number]];
  exposure: number;
  tone: THREE.ToneMapping;
  ground?: number; // tint of the yard texture
  outer?: number;
  shadowRadius?: number; // blur of the cast-shadow edge
}

const RIGS: Record<LookId, LightRig> = {
  base: { bg: 0xf6e7d2, fog: [0xf6e7d2, 70, 190], hemi: [0xfff3e0, 0xc9a98a, 1.5], sun: [0xfff1dc, 2.4, [-30, 50, -20]], exposure: 1.05, tone: THREE.ACESFilmicToneMapping },
  cel: { bg: 0x7cc8f4, fog: [0xb4e0f6, 80, 200], hemi: [0xc8d8ff, 0x5a6aa8, 1.3], sun: [0xfff6e0, 3.0, [-30, 50, -20]], exposure: 1.0, tone: THREE.NoToneMapping, ground: 0xc6e6a0, outer: 0xa9d48a },
  toon3d: { bg: 0x9ed8f5, fog: [0xc4e8f7, 205, 775], hemi: [0xdce6ff, 0x9a8ad4, 1.45], sun: [0xffe7c6, 2.7, [-30, 50, -20]], exposure: 1.0, tone: THREE.NoToneMapping, ground: 0xc9eaa6, outer: 0xb4dc94, shadowRadius: 3 },
  caricatura: { bg: 0xe3ebbb, fog: [0xe3ebbb, 80, 210], hemi: [0xffffff, 0xd8c8b0, 1.9], sun: [0xfff6e8, 1.7, [-25, 60, -15]], exposure: 1.0, tone: THREE.NoToneMapping, ground: 0xf3e6c8, outer: 0xdfe6b0 },
};

export class Looks {
  current: LookId = 'base';
  private origMat = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private matCache = new Map<string, THREE.Material>();
  private hemi?: THREE.HemisphereLight;
  private sun?: THREE.DirectionalLight;
  private ground?: THREE.Mesh;
  private outer?: THREE.Mesh;
  private sweepT = 0;
  /** Only meshes under these roots get an ink line (the van, its riders, customers and items). */
  inkRoots: () => THREE.Object3D[] = () => [];
  private hulls = new WeakMap<THREE.Mesh, THREE.Mesh>(); // (weak: customers and portraits come and go)

  private inkRootOf(mesh: THREE.Object3D): boolean {
    const roots = this.inkRoots();
    for (let o: THREE.Object3D | null = mesh; o; o = o.parent) if (roots.includes(o)) return true;
    return false;
  }

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    scene.matrixWorldAutoUpdate = false; // (updateWorld instead, every render)
    scene.traverse((o) => {
      if ((o as THREE.HemisphereLight).isHemisphereLight) this.hemi = o as THREE.HemisphereLight;
      if ((o as THREE.DirectionalLight).isDirectionalLight) this.sun = o as THREE.DirectionalLight;
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !mesh.userData.ground && mesh.geometry.type === 'PlaneGeometry') {
        const w = (mesh.geometry as THREE.PlaneGeometry).parameters.width;
        if (w > 500) this.outer = mesh;
        else if (w > 100) this.ground = mesh;
      }
    });
  }

  set(look: LookId): void {
    this.current = look;
    this.applyRig(RIGS[look]);
    this.sweep(true);
  }

  /** Call every frame: re-dresses meshes created since (customers, items) and renders. */
  render(dt: number): void {
    this.sweepT -= dt;
    if (this.sweepT <= 0) {
      this.sweep(false);
      this.sweepT = 0.25;
    }
    updateWorld(this.scene);
    this.renderer.render(this.scene, this.camera);
  }

  private applyRig(r: LightRig) {
    this.scene.background = new THREE.Color(r.bg);
    this.scene.fog = r.fog ? new THREE.Fog(r.fog[0], r.fog[1], r.fog[2]) : null;
    if (this.hemi) {
      this.hemi.color.set(r.hemi[0]);
      this.hemi.groundColor.set(r.hemi[1]);
      this.hemi.intensity = r.hemi[2];
    }
    if (this.sun) {
      this.sun.color.set(r.sun[0]);
      this.sun.intensity = r.sun[1];
      this.sun.position.set(...r.sun[2]);
      this.sun.shadow.radius = r.shadowRadius ?? 1;
    }
    this.renderer.toneMapping = r.tone;
    this.renderer.toneMappingExposure = r.exposure;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Swap every standard material in the scene for this look's version (cached per original), plus ink hulls. */
  private sweep(force: boolean) {
    const look = this.current;
    const inks = HULL[look];
    // (optimization 2026-12-21: subtrees marked userData.sealed (town tiles, terrain LODs: never change after they
    // are built) are walked once per look, then skipped: the full walk over ~10k objects ran every 0.25 s)
    const walk = (o: THREE.Object3D, f: (o: THREE.Object3D) => void) => {
      if (o.userData.sealed) {
        if (!force && o.userData.sealedLook === look) return;
        o.userData.sealedLook = look;
      }
      f(o);
      const ch = o.children;
      for (let i = 0; i < ch.length; i++) walk(ch[i], f);
    };
    walk(this.scene, (o) => this.dressMesh(o, look, inks, force));
    // ground tint after the swap (the converted ground material is a copy)
    const r = RIGS[look];
    for (const mesh of [this.ground, this.outer]) {
      if (!mesh) continue;
      const m = mesh.material as THREE.MeshStandardMaterial;
      m.color.set((mesh === this.outer ? r.outer : r.ground) ?? (look === 'base' && mesh === this.outer ? 0xe3cfae : 0xffffff));
    }
  }

  /** Dress a subtree that lives outside the scene (the customer's portrait) in the current look. */
  dress(root: THREE.Object3D): void {
    root.traverse((o) => this.dressMesh(o, this.current, HULL[this.current], false));
  }

  private dressMesh(o: THREE.Object3D, look: LookId, inks: (typeof HULL)[LookId], force: boolean): void {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.isHull || mesh.userData.noLooks) return; // (noLooks: the dev pen's strokes)
      if (!this.origMat.has(mesh)) this.origMat.set(mesh, mesh.material);
      else if (!force && mesh.userData.look === look) return;
      mesh.userData.look = look;
      const orig = this.origMat.get(mesh)!;
      const ground = mesh === this.ground || mesh === this.outer || !!mesh.userData.ground;
      const sig = instSig(mesh);
      if (sig && mesh.castShadow && !mesh.customDepthMaterial) mesh.customDepthMaterial = depthFor(mesh, sig);
      const conv = (m: THREE.Material) => {
        if (look === 'base' || !isStd(m)) return m;
        const key = `${look}:${m.uuid}:${ground}:${sig}`;
        let c = this.matCache.get(key);
        if (!c) {
          c = convert(look, m, ground);
          // (see-through, double-sided, one colour, no depth writes (the van's glass, the items' bowls): one pass looks
          // the same, and three's two (back faces, then front) looked its program up twice a frame, fps-drops session)
          if (c.transparent && c.side === THREE.DoubleSide && !c.depthWrite) c.forceSinglePass = true;
          this.matCache.set(key, c);
        }
        return c;
      };
      mesh.material = Array.isArray(orig) ? orig.map(conv) : conv(orig);
      let hull = this.hulls.get(mesh);
      if (inks && !hull && !ground) {
        const om = (Array.isArray(orig) ? orig[0] : orig) as Std;
        const inst = mesh as THREE.InstancedMesh;
        if (isStd(om) && !om.transparent && (!inst.isInstancedMesh || inst.userData.ink)) {
          if (inst.isInstancedMesh) {
            // (instanced props, 2026-12-20: the hull shares their instances; userData.ink opts a mesh in)
            const h = new THREE.InstancedMesh(mesh.geometry, undefined, inst.instanceMatrix.count);
            h.instanceMatrix = inst.instanceMatrix;
            // (userData.inkN: only the first ones get the line, view.ts's props past PROP_INK don't)
            Object.defineProperty(h, 'count', { get: () => Math.min(inst.count, inst.userData.inkN ?? Infinity), set: () => {} });
            h.frustumCulled = false;
            hull = h;
          } else hull = new THREE.Mesh(mesh.geometry);
          hull.userData.color = om.color.clone();
          hull.userData.isHull = true;
          hull.userData.hero = this.inkRootOf(mesh);
          hull.userData.vc = om.vertexColors && !!mesh.geometry.getAttribute('color');
          hull.userData.people = !!mesh.userData.personInk;
          mesh.add(hull);
          // (a frozen parent (town tiles, matrixAutoUpdate off) gets a frozen hull: its world matrix made here)
          if (!mesh.matrixAutoUpdate) (hull.matrixAutoUpdate = false), hull.updateMatrixWorld(true);
          this.hulls.set(mesh, hull);
        }
      }
      if (hull) {
        const w = inks && (hull.userData.hero ? inks.hero : inks.scene);
        const grow = hull.userData.hero ? 3 : SCENE_GROW;
        const mat = inks && (hull.userData.people ? PEOPLE_INK : hull.userData.vc && typeof w === 'number' ? inkVC(w, grow) : inkFor(w, hull.userData.color, grow));
        hull.visible = !!mat;
        hull.userData.inkOn = !!mat; // (town.ts hides far scenery ink)
        if (mat) hull.material = twin(mat, instSig(hull));
      }
  }
}
