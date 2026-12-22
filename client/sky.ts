import * as THREE from 'three';
import { toWorld, type FixtureRect } from '../shared/map.ts';
import type { MapDef } from '../shared/map-types.ts';

export interface Weather { dark: number; rain: number; fog: number }
export interface Beam { x: number; z: number; angle: number }

const mix = THREE.MathUtils.lerp;
const palette = {
  sun: new THREE.Color(0xffe2b0), sunset: new THREE.Color(0xffa05d), moon: new THREE.Color(0x9cbcff),
  sky: new THREE.Color(0xdcecff), dusk: new THREE.Color(0xffcfb3), night: new THREE.Color(0xa6c0ef),
  earth: new THREE.Color(0x6f8a4a), shade: new THREE.Color(0x49577b), cloud: new THREE.Color(0xb7d3e2),
  grass: new THREE.Color(0x5f8f5a), horizon: new THREE.Color(0x273753), mist: new THREE.Color(0xafc3c0),
};

// Alpha profiles share the standard Three.js material and instancing path.
function lightMaterial(beam: boolean, color: number) {
  const size = 64, pixels = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + .5) / size * 2 - 1, v = (y + .5) / size;
    const distance = beam ? Math.abs(u) / (.15 + .85 * v) : Math.hypot(u, v * 2 - 1);
    const edge = Math.max(0, 1 - distance);
    pixels[(y * size + x) * 4 + 3] = 255 * edge * edge *
      (beam ? (1 - v) ** .8 * Math.min(1, v * 40) : 1);
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshBasicMaterial({ color, map, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false });
}

// Linear scene fog measures camera-space Z. Across the screen that depth stays
// constant, so a thin bank of mist supplies the lateral falloff around the car.
function createMist() {
  const geometry = new THREE.RingGeometry(1, 2, 64, 4).rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 4).fill(1);
  const radii = [3, 7, 12, 16, 200];
  const opacity = [0, .13, .72, .98, 1];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i), length = Math.hypot(x, z);
    const ring = Math.round((length - 1) * 4);
    position.setXYZ(i, x / length * radii[ring]!, 0, z / length * radii[ring]!);
    colors[i * 4 + 3] = opacity[ring]!;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, fog: false,
  }));
  mesh.renderOrder = 4;
  return mesh;
}

function createRain() {
  const count = 768, span = 48;
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  // Each streak becomes a short pair of splash rays at its own impact point.
  const positions = new THREE.BufferAttribute(new Float32Array(count * 12), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry().setAttribute('position', positions);
  const material = new THREE.LineBasicMaterial({ color: 0xc3deef, transparent: true, depthWrite: false });
  const drops = new THREE.LineSegments(geometry, material);
  drops.frustumCulled = false;
  let time = 0;
  return { drops, update(amount: number, focus: THREE.Vector3, dt: number) {
    drops.visible = amount > 0;
    if (!drops.visible) return;
    time += dt;
    const active = Math.ceil(count * amount);
    material.opacity = .18 + .24 * amount;
    for (let i = 0; i < active; i++) {
      const sx = seeds[i * 3]!, sz = seeds[i * 3 + 1]!, seed = seeds[i * 3 + 2]!;
      const cycle = time * (1.1 + .35 * sx) + seed;
      const phase = cycle % 1, lap = Math.floor(cycle);
      const x = focus.x + THREE.MathUtils.euclideanModulo(sx * span + lap * 7.3 - focus.x, span) - span / 2;
      const z = focus.z + THREE.MathUtils.euclideanModulo(sz * span + lap * 9.7 - focus.z, span) - span / 2;
      const j = i * 4;
      if (phase < .84) {
        const h = (.84 - phase) * 11;
        positions.setXYZ(j, x - h * .15, h + .07, z);
        positions.setXYZ(j + 1, x - (h + .48) * .15, h + .55, z);
        positions.setXYZ(j + 2, x, 0, z);
        positions.setXYZ(j + 3, x, 0, z);
      } else {
        const t = (phase - .84) / .16, r = .04 + .14 * t, h = .07 + .45 * t * (1 - t);
        positions.setXYZ(j, x - r * .5, .06, z);
        positions.setXYZ(j + 1, x - r, h, z);
        positions.setXYZ(j + 2, x + r * .5, .06, z);
        positions.setXYZ(j + 3, x + r, h, z);
      }
    }
    geometry.setDrawRange(0, active * 4);
    positions.needsUpdate = true;
  } };
}

export function createSky(scene: THREE.Scene, sun: THREE.DirectionalLight, sky: THREE.HemisphereLight) {
  const group = new THREE.Group(), stamp = new THREE.Object3D();
  const fog = new THREE.Fog(palette.grass, 400, 500);
  const background = palette.grass.clone();
  let previousFog = scene.fog, previousBackground = scene.background;
  const flat = new THREE.PlaneGeometry(1, 1);
  const glow = lightMaterial(false, 0xffba59);
  let lamps: THREE.InstancedMesh | undefined;
  const headlight = lightMaterial(true, 0xffe6aa);
  // UV y increases towards the wide end (+Z).
  const footprint = new THREE.PlaneGeometry(11, 18).rotateX(Math.PI / 2).translate(0, 0, 10.85);
  headlight.side = THREE.DoubleSide;
  const cones = new THREE.InstancedMesh(footprint, headlight, 8);
  cones.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cones.frustumCulled = false;
  const spot = new THREE.SpotLight(0xffe9ba, 170, 26, .46, .6, 1.5);
  // Low open cone, seen edge-on as well as from above. Fade its wide end.
  const shell = new THREE.ConeGeometry(1, 1, 20, 1, true);
  const shellColors = new Float32Array(shell.attributes.position!.count * 4).fill(1);
  for (let i = 0; i < shell.attributes.position!.count; i++)
    shellColors[i * 4 + 3] = shell.attributes.position!.getY(i) + .5;
  shell.setAttribute('color', new THREE.BufferAttribute(shellColors, 4));
  shell.translate(0, -.5, 0).rotateX(-Math.PI / 2).scale(2.4, .45, 8);
  const shaft = new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ color: 0xffe7b6, vertexColors: true,
    transparent: true, opacity: .14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const mist = createMist(), rain = createRain();
  group.add(cones, spot, spot.target, shaft, mist, rain.drops);
  group.visible = false;
  scene.add(group);

  function setMap(map: MapDef) {
    if (lamps) { group.remove(lamps); lamps.dispose(); }
    const sites = (map.colliders as FixtureRect[]).filter(r => r.fixture === 'lantern' || r.fixture === 'fire');
    lamps = new THREE.InstancedMesh(flat, glow, sites.length * 2);
    for (const [i, site] of sites.entries()) {
      const fire = site.fixture === 'fire';
      const { x, z } = toWorld(site, fire ? 0 : -.52 * (site.side ?? 1), 0);
      stamp.position.set(x, .065, z);
      stamp.rotation.set(-Math.PI / 2, 0, 0);
      stamp.scale.setScalar(fire ? 5 : 6.4);
      stamp.updateMatrix();
      lamps.setMatrixAt(2 * i, stamp.matrix);
      stamp.position.y = fire ? .46 : 2.73;
      stamp.rotation.x = -.9; // Faces the elevated camera to the south.
      stamp.scale.setScalar(fire ? 1.9 : 1.45);
      stamp.updateMatrix();
      lamps.setMatrixAt(2 * i + 1, stamp.matrix);
    }
    lamps.renderOrder = 6; // Огонёк виден и сквозь темноту.
    group.add(lamps);
  }

  function placeBeam(i: number, b: Beam) {
    stamp.position.set(b.x, .08, b.z);
    stamp.rotation.set(0, b.angle, 0);
    stamp.scale.setScalar(1);
    stamp.updateMatrix();
    cones.setMatrixAt(i, stamp.matrix);
  }

  function update({ dark, rain: wet, fog: haze }: Weather, focus: THREE.Vector3, camera: THREE.Vector3,
    beams: Beam[], own: Beam | null, dt: number) {
    if (!group.visible) {
      previousFog = scene.fog;
      previousBackground = scene.background;
      scene.background = background;
      scene.fog = fog;
      group.visible = true;
    }
    const dusk = Math.min(dark * 2, 1), night = Math.max(0, dark * 2 - 1);
    sun.color.copy(palette.sun).lerp(palette.sunset, dusk).lerp(palette.moon, night).lerp(palette.cloud, wet * .36);
    sun.intensity = mix(2.5, 1.25, dark) * (1 - .3 * wet);
    sky.color.copy(palette.sky).lerp(palette.dusk, dusk).lerp(palette.night, night).lerp(palette.cloud, wet * .2);
    sky.groundColor.copy(palette.earth).lerp(palette.shade, dark);
    sky.intensity = mix(1.15, .95, dark);
    background.copy(palette.grass).lerp(palette.horizon, dark).lerp(palette.mist, (1 - .87 * dark) * (.5 * haze + .1 * wet));
    fog.color.copy(background);
    const depth = focus.distanceTo(camera), range = Math.hypot(camera.x - focus.x, camera.z - focus.z) / Math.max(1, depth);
    const clear = (1 - haze) ** 3;
    fog.near = mix(depth + 1, 400, clear);
    fog.far = mix(depth + Math.max(4, 12 * range), 500, clear);
    mist.visible = haze > 0;
    if (mist.visible) {
      // Project the rings partway up the sightline so their apparent radii on the ground stay in metres.
      mist.position.lerpVectors(focus, camera, .32);
      mist.scale.setScalar(.68);
      mist.material.color.copy(background);
      mist.material.opacity = haze * haze;
    }
    if (lamps) lamps.visible = dark > 0;
    glow.opacity = dark * .82;
    cones.count = Math.min(7, beams.length);
    for (let i = 0; i < cones.count; i++) placeBeam(i, beams[i]!);
    spot.visible = shaft.visible = !!own;
    if (own) {
      placeBeam(cones.count++, own);
      const dx = Math.sin(own.angle), dz = Math.cos(own.angle);
      spot.position.set(own.x + 1.85 * dx, .74, own.z + 1.85 * dz);
      spot.target.position.set(own.x + 9 * dx, .1, own.z + 9 * dz);
      shaft.position.copy(spot.position);
      shaft.rotation.y = own.angle;
    }
    cones.visible = cones.count > 0;
    cones.instanceMatrix.needsUpdate = cones.visible;
    headlight.opacity = .1 + .22 * dark;
    rain.update(wet, focus, dt);
  }
  function hide() {
    if (!group.visible) return;
    group.visible = false;
    if (scene.fog === fog) scene.fog = previousFog;
    if (scene.background === background) scene.background = previousBackground;
  }
  return { setMap, update, hide };
}
