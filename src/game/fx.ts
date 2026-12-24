// Skid marks (the comic puffs, stars and speed lines live in comic.ts).
import * as THREE from 'three';

/** Skid marks as a ring buffer of flat quads. */
export class Skids {
  private geo: THREE.BufferGeometry;
  private posAttr: THREE.BufferAttribute;
  private alphaAttr: THREE.BufferAttribute;
  private max: number;
  private next = 0;
  private last: (THREE.Vector3 | null)[] = [];

  constructor(scene: THREE.Scene, max = 1200) {
    this.max = max;
    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(max * 6 * 3), 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.alphaAttr = new THREE.BufferAttribute(new Float32Array(max * 6), 1);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('alpha', this.alphaAttr);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      // (just over the asphalt, which is draped 0.12 m over the ground: at +0.02 the marks hid under it)
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -6,
      vertexShader: `attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(0.30,0.23,0.20, vA * 0.55); }`,
    });
    const mesh = new THREE.Mesh(this.geo, m);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  /** Add a mark for wheel `id` at point p, or break the trail if p is null. */
  mark(id: number, p: THREE.Vector3 | null, side: THREE.Vector3, strength: number): void {
    const prev = this.last[id];
    if (!p) {
      this.last[id] = null;
      return;
    }
    if (prev && prev.distanceToSquared(p) > 0.09) {
      const w = 0.17;
      const a = [prev.x + side.x * w, prev.y, prev.z + side.z * w];
      const b = [prev.x - side.x * w, prev.y, prev.z - side.z * w];
      const c = [p.x + side.x * w, p.y, p.z + side.z * w];
      const d = [p.x - side.x * w, p.y, p.z - side.z * w];
      const i = this.next;
      this.next = (this.next + 1) % this.max;
      const arr = this.posAttr.array as Float32Array;
      arr.set([...a, ...b, ...c, ...b, ...d, ...c], i * 18);
      (this.alphaAttr.array as Float32Array).fill(strength, i * 6, i * 6 + 6);
      this.posAttr.needsUpdate = true;
      this.alphaAttr.needsUpdate = true;
      this.last[id] = p.clone();
    } else if (!prev) {
      this.last[id] = p.clone();
    }
  }
}
