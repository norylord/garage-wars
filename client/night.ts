import * as THREE from 'three';
import type { Beam } from './sky.ts';

/** Круг света: x, z, радиус. */
export interface Glow { x: number; z: number; r: number }
const LAMPS = 24, BEAMS = 8;

/** Темнота: закрывает всё, что не освещено фарами, фонарями или сервисами. Один прямоугольник на весь экран. */
export function createNight(scene: THREE.Scene) {
  const lamps = Array.from({ length: LAMPS }, () => new THREE.Vector3()), beams = Array.from({ length: BEAMS }, () => new THREE.Vector4());
  const uniforms = { dark: { value: 0 }, far: { value: 1 }, eye: { value: new THREE.Vector3() }, back: { value: new THREE.Matrix4() }, lamps: { value: lamps }, lampCount: { value: 0 }, beams: { value: beams }, beamCount: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `uniform mat4 back; varying vec4 spot;
      void main() { gl_Position = vec4(position.xy, 0., 1.); spot = back * vec4(position.xy, 1., 1.); }`,
    fragmentShader: `uniform float dark, far; uniform vec3 eye, lamps[${LAMPS}]; uniform vec4 beams[${BEAMS}]; uniform int lampCount, beamCount; varying vec4 spot;
      void main() {
        // Куда смотрит пиксель на высоте колен.
        vec3 ray = spot.xyz / spot.w - eye;
        vec2 at = eye.xz + ray.xz * ((0.6 - eye.y) / min(ray.y, -0.001));
        float light = 0.;
        for (int i = 0; i < ${LAMPS}; i++) { if (i >= lampCount) break; light = max(light, 1. - smoothstep(lamps[i].z * .55, lamps[i].z, distance(at, lamps[i].xy))); }
        for (int i = 0; i < ${BEAMS}; i++) {
          if (i >= beamCount) break;
          vec2 d = at - beams[i].xy; float l = length(d), c = dot(d, beams[i].zw) / max(l, .001);
          light = max(light, max(smoothstep(.86, .95, c) * (1. - smoothstep(far * .6, far, l)), 1. - smoothstep(1.6, 3.4, l)));
        }
        gl_FragColor = vec4(.012, .022, .05, dark * .87 * (1. - light));
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  quad.renderOrder = 5;
  quad.visible = false;
  scene.add(quad);
  // Камера двигается после расчёта, поэтому берём её прямо перед отрисовкой.
  quad.onBeforeRender = (_r, _s, camera) => {
    uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld);
    uniforms.back.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  };
  return {
    update(dark: number, far: number, focus: { x: number; z: number }, glows: Glow[], cars: Beam[]) {
      quad.visible = dark > 0;
      if (!quad.visible) return;
      uniforms.dark.value = dark;
      uniforms.far.value = far;
      const near = (p: { x: number; z: number }) => Math.hypot(p.x - focus.x, p.z - focus.z);
      const seen = glows.filter((g) => near(g) < 45).sort((a, b) => near(a) - near(b)).slice(0, LAMPS);
      seen.forEach((g, i) => lamps[i]!.set(g.x, g.z, g.r));
      uniforms.lampCount.value = seen.length;
      cars.slice(0, BEAMS).forEach((b, i) => beams[i]!.set(b.x, b.z, Math.sin(b.angle), Math.cos(b.angle)));
      uniforms.beamCount.value = Math.min(BEAMS, cars.length);
    },
    hide() { quad.visible = false; },
  };
}
