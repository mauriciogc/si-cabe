// The sky (2026-12-20, stage 3 phase 3: it was one flat colour): a dome that runs from the fog's colour at the
// horizon (so the fogged land melts into it) to a deeper blue overhead, and a ring of soft cartoon clouds far out,
// drifting. Both follow the camera, so they read as infinitely far. No fog, no shadows, no ink.
import * as THREE from 'three';

const TOP = new THREE.Color(0x4ea9ec);
const DOME_R = 1250;

export function buildSky(scene: THREE.Scene): (dt: number, cam: THREE.Vector3) => void {
  const uniforms = { top: { value: TOP.clone() }, horizon: { value: new THREE.Color(0xc4e8f7) } };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(DOME_R, 32, 16),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader:
        'uniform vec3 top; uniform vec3 horizon; varying vec3 vDir;' +
        'void main(){ float h = clamp(vDir.y, 0., 1.); vec3 c = mix(horizon, top, smoothstep(0.02, 0.6, h)); gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}',
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  dome.userData.noLooks = true;
  scene.add(dome);

  // clouds: a few lumpy blobs each (low-poly spheres, flat bottoms), lit by hand: cream on top, lilac below
  const clouds = new THREE.Group();
  let sd = 909;
  const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const parts: THREE.BufferGeometry[] = [];
  const lit = new THREE.Color(0xfffcf4), shade = new THREE.Color(0xd9dcf2);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + r() * 0.2, R = 820 + r() * 260, y = 150 + r() * 130, s = 22 + r() * 26;
    const cx = Math.cos(a) * R, cz = Math.sin(a) * R;
    const n = 4 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      const rad = s * (0.55 + r() * 0.6);
      const g = new THREE.IcosahedronGeometry(rad, 1);
      // squash the bottom flat
      const p = g.attributes.position;
      for (let v = 0; v < p.count; v++) if (p.getY(v) < -rad * 0.15) p.setY(v, -rad * 0.15 - (p.getY(v) + rad * 0.15) * 0.15);
      const along = (k - n / 2) * s * 0.75;
      g.scale(1.25, 0.8, 1).translate(cx + -Math.sin(a) * along, y + r() * s * 0.3 + (k % 2) * s * 0.2, cz + Math.cos(a) * along);
      const nz = g.toNonIndexed();
      nz.computeVertexNormals();
      const nn = nz.attributes.normal, col = new Float32Array(nn.count * 3), c = new THREE.Color();
      for (let v = 0; v < nn.count; v++) {
        // three soft steps like the rest of the world
        const t = nn.getY(v) > 0.35 ? 1 : nn.getY(v) > -0.2 ? 0.6 : 0;
        c.copy(shade).lerp(lit, t).toArray(col, v * 3);
      }
      nz.setAttribute('color', new THREE.BufferAttribute(col, 3));
      nz.deleteAttribute('uv');
      parts.push(nz);
    }
  }
  const mesh = new THREE.Mesh(
    (mergeClouds(parts)),
    new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false }),
  );
  mesh.renderOrder = -9;
  mesh.frustumCulled = false;
  mesh.userData.noLooks = true;
  clouds.add(mesh);
  scene.add(clouds);

  return (dt, cam) => {
    const fog = scene.fog as THREE.Fog | null;
    if (fog?.isFog) uniforms.horizon.value.copy(fog.color);
    dome.position.copy(cam);
    clouds.position.set(cam.x, cam.y * 0.3, cam.z);
    clouds.rotation.y += dt * 0.004;
  };
}

function mergeClouds(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const total = list.reduce((n, g) => n + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    col.set(g.attributes.color.array as Float32Array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
