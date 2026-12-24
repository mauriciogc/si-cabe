// Contact shadows: a soft dark patch on the ground under the van, the traffic and props, so they sit on the ground
// (the sun's shadow alone is offset to one side and leaves them looking pasted on). Cheap: one textured quad each.
import * as THREE from 'three';

let tex: THREE.Texture | null = null;
/** A rounded-rectangle blur (dark centre, fading to nothing at the edge). */
export function contactTexture(): THREE.Texture {
  if (tex) return tex;
  // (a DataTexture, not a canvas: the traffic runs headless in node too, scripts/traffic-check.ts)
  const N = 64, data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      // superellipse distance: squarish in the middle, soft all round
      const u = Math.abs((i + 0.5) / N - 0.5) * 2, v = Math.abs((j + 0.5) / N - 0.5) * 2;
      const d = Math.pow(Math.pow(u, 4) + Math.pow(v, 4), 0.25);
      const a = Math.max(0, Math.min(1, (1 - d) / 0.55));
      const k = (j * N + i) * 4;
      (data[k] = 42), (data[k + 1] = 34), (data[k + 2] = 80); // a violet dark, like the shade
      data[k + 3] = Math.round(255 * a * a * (3 - 2 * a));
    }
  tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function contactMaterial(opacity = 0.55): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: contactTexture(), transparent: true, opacity, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8,
  });
}

/** A flat quad lying on y = 0 (w across x, d along z). */
export const contactGeometry = (w: number, d: number) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
