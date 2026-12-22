import * as THREE from 'three';

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; grow: number; gravity: number }
const POOL = 400, MARKS = 900;

/** Искры, дым и следы шин. Всё в трёх вызовах отрисовки. */
export function createEffects(scene: THREE.Scene) {
  const matrix = new THREE.Matrix4(), color = new THREE.Color(), position = new THREE.Vector3(), scale = new THREE.Vector3(), turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const pool = (count: number, geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, hidden);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, next: 0 };
  };
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const marks = pool(MARKS, flat, new THREE.MeshBasicMaterial({ color: 0x1c1410, transparent: true, opacity: 0.4, depthWrite: false }));
  const kinds = {
    spark: { ...pool(POOL, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()), bits: new Map<number, Bit>() },
    smoke: { ...pool(POOL, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.55, depthWrite: false })), bits: new Map<number, Bit>() },
  };
  const spread = (v: number) => (Math.random() - 0.5) * 2 * v;

  function emit(kind: keyof typeof kinds, x: number, y: number, z: number, tint: number, options: { speed: number; rise: number; life: number; size: number; grow?: number; gravity?: number }) {
    const k = kinds[kind], i = k.next;
    k.next = (i + 1) % POOL;
    k.mesh.setColorAt(i, color.setHex(tint));
    if (k.mesh.instanceColor) k.mesh.instanceColor.needsUpdate = true;
    k.bits.set(i, { x, y, z, vx: spread(options.speed), vy: options.rise * (0.6 + Math.random() * 0.8), vz: spread(options.speed), age: 0, life: options.life * (0.7 + Math.random() * 0.6), size: options.size, grow: options.grow ?? 0, gravity: options.gravity ?? 0 });
  }

  return {
    sparks(x: number, y: number, z: number, count = 3) {
      for (let i = 0; i < count; i++) emit('spark', x + spread(0.5), y, z + spread(0.5), Math.random() < 0.5 ? 0xffe27a : 0xff9b2f, { speed: 2.6, rise: 4.5, life: 0.5, size: 0.14, gravity: 12 });
    },
    smoke(x: number, z: number, tint: number, size = 0.3) {
      emit('smoke', x, 0.25, z, tint, { speed: 0.7, rise: 1, life: 0.75, size, grow: 1.1 });
    },
    /** Дымок над ремонтом: поднимается высоко, поэтому заметен издалека. */
    steam(x: number, z: number) { emit('smoke', x, 1.6, z, 0xf4efe2, { speed: 0.4, rise: 2.6, life: 1.1, size: 0.22, grow: 0.5 }); },
    mark(x: number, z: number, angle: number, length: number) {
      matrix.compose(position.set(x, 0.045, z), turn.setFromAxisAngle(up, angle), scale.set(0.26, 1, length));
      marks.mesh.setMatrixAt(marks.next, matrix);
      marks.mesh.instanceMatrix.needsUpdate = true;
      // Самые старые следы стираются новыми.
      marks.next = (marks.next + 1) % MARKS;
    },
    clear() {
      for (const { mesh } of [marks, kinds.spark, kinds.smoke]) {
        for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, hidden);
        mesh.instanceMatrix.needsUpdate = true;
      }
      kinds.spark.bits.clear();
      kinds.smoke.bits.clear();
    },
    update(dt: number) {
      for (const { mesh, bits } of [kinds.spark, kinds.smoke]) {
        if (!bits.size) continue;
        for (const [i, b] of bits) {
          b.age += dt;
          if (b.age >= b.life) { mesh.setMatrixAt(i, hidden); bits.delete(i); continue; }
          b.vy -= b.gravity * dt;
          b.x += b.vx * dt; b.y = Math.max(0.05, b.y + b.vy * dt); b.z += b.vz * dt;
          const t = b.age / b.life, size = (b.size + b.grow * b.age) * (1 - t * t);
          mesh.setMatrixAt(i, matrix.compose(position.set(b.x, b.y, b.z), turn.identity(), scale.setScalar(size)));
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
