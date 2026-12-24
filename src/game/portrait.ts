// The customer's face in the "cab radio" plate: their own head (people kit, toon + ink), drawn once per ride in four
// expressions side by side into one small strip; the plate shows the cell that fits the line (CSS background-position).
// One render + one readPixels when the ride is taken; nothing per frame.
import * as THREE from 'three';
import { buildPerson, setFace, disposePerson, HEAD_R, type Recipe } from './people-kit.ts';
import type { Looks } from './looks.ts';

export type Expr = 'normal' | 'happy' | 'wow' | 'angry';
/** Order of the cells in the strip (CSS: background-position x = index / 3 * 100 %). */
export const EXPRS: Expr[] = ['normal', 'happy', 'wow', 'angry'];
const FACE: Record<Expr, [mood: 'normal' | 'happy' | 'angry', open: number]> = {
  normal: ['normal', 0],
  happy: ['happy', 0.4],
  wow: ['normal', 1],
  angry: ['angry', 0],
};

const S = 192; // one cell (drawn ~70–140 px on screen)

// linear → sRGB (render targets stay linear; the look uses no tone mapping)
const LUT = new Uint8ClampedArray(256);
for (let i = 0; i < 256; i++) {
  const l = i / 255;
  LUT[i] = Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * Math.pow(l, 1 / 2.4) - 0.055));
}

export class Portraits {
  private renderer: THREE.WebGLRenderer;
  private looks: Looks;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(24, 1, 0.05, 20);
  private rt = new THREE.WebGLRenderTarget(S * 4, S);
  private px = new Uint8Array(S * 4 * S * 4);
  private canvas = document.createElement('canvas');
  private url = '';

  constructor(renderer: THREE.WebGLRenderer, looks: Looks, fog: THREE.Fog | null) {
    this.renderer = renderer;
    this.looks = looks;
    this.scene.fog = fog; // same shader variants as the game's people (no compile when a ride starts)
    this.scene.add(new THREE.HemisphereLight(0xdce6ff, 0x9a8ad4, 1.45));
    const sun = new THREE.DirectionalLight(0xffe7c6, 2.7);
    sun.position.set(-1.2, 2, 2.5);
    this.scene.add(sun);
    this.canvas.width = S * 4;
    this.canvas.height = S;
  }

  /** Draw `rc`'s four faces; resolves to the strip's URL (the previous one is released). */
  make(rc: Recipe): Promise<string> {
    const p = buildPerson(rc, 0);
    this.looks.dress(p.root);
    this.scene.add(p.root);
    p.root.updateMatrixWorld(true);
    // frame the head: a bit of shoulder below, the hat (if any) inside the top
    const head = p.head.getWorldPosition(new THREE.Vector3());
    const top = Math.max(head.y + HEAD_R * 1.05, p.headTop + 0.03);
    const bottom = head.y - HEAD_R * 1.55;
    const cy = (top + bottom) / 2, half = (top - bottom) / 2;
    const dist = half / Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
    const yaw = 0.22; // a slight three-quarter turn reads better than flat front
    this.cam.position.set(head.x + Math.sin(yaw) * dist, cy + half * 0.15, head.z + Math.cos(yaw) * dist);
    this.cam.lookAt(head.x, cy, head.z);

    const r = this.renderer;
    const prevRt = r.getRenderTarget();
    const prevClear = r.getClearColor(new THREE.Color());
    const prevAlpha = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    EXPRS.forEach((e, i) => {
      setFace(p, FACE[e][0], FACE[e][1]);
      this.rt.viewport.set(i * S, 0, S, S);
      this.rt.scissor.set(i * S, 0, S, S);
      this.rt.scissorTest = true;
      r.setRenderTarget(this.rt);
      r.render(this.scene, this.cam);
    });
    r.readRenderTargetPixels(this.rt, 0, 0, S * 4, S, this.px);
    r.setRenderTarget(prevRt);
    r.setClearColor(prevClear, prevAlpha);
    this.scene.remove(p.root);
    disposePerson(p);

    // flip rows, encode to sRGB
    const W = S * 4, img = new ImageData(W, S), d = img.data, src = this.px;
    for (let y = 0; y < S; y++) {
      const a = (S - 1 - y) * W * 4, b = y * W * 4;
      for (let x = 0; x < W * 4; x += 4) {
        d[b + x] = LUT[src[a + x]];
        d[b + x + 1] = LUT[src[a + x + 1]];
        d[b + x + 2] = LUT[src[a + x + 2]];
        d[b + x + 3] = src[a + x + 3];
      }
    }
    this.canvas.getContext('2d')!.putImageData(img, 0, 0);
    return new Promise((res) =>
      this.canvas.toBlob((blob) => {
        if (this.url) URL.revokeObjectURL(this.url);
        this.url = blob ? URL.createObjectURL(blob) : '';
        res(this.url);
      }),
    );
  }
}
