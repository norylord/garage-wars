import * as THREE from 'three';
import type { GameState, Ride } from '../server/state.ts';
import { RIDE } from '../shared/ride.ts';
import { GARAGE_COLORS, createNitro, createRide } from './assets/index.ts';
import type { RideModel } from './assets/ride.ts';
import type { createEffects } from './effects.ts';

interface View { model: RideModel; nitro: THREE.Group; home: THREE.Vector3[]; nuts: THREE.Group; last: THREE.Vector3; tracks: (THREE.Vector3 | null)[]; roll: number; lean: number; off: number }
const nut = new THREE.CylinderGeometry(0.09, 0.09, 0.07, 6), brass = new THREE.MeshLambertMaterial({ color: 0xffd257 });

/** Личные машины: плавное движение, руль, крен, отлетающее колесо, дым и следы. */
export function createRides(scene: THREE.Scene, effects: ReturnType<typeof createEffects>) {
  const views = new Map<string, View>();
  const world = new THREE.Vector3();

  function add(ride: Ride): View {
    const model = createRide(GARAGE_COLORS[ride.slot] ?? 0xffffff), nuts = new THREE.Group();
    // Единственная улика: открученные гайки лежат у колеса.
    for (const [x, z] of [[1.15, 1.2], [1.35, 0.95], [1.2, 0.7]] as const) {
      const mesh = new THREE.Mesh(nut, brass);
      mesh.position.set(x, 0.06, z);
      nuts.add(mesh);
    }
    model.root.add(nuts);
    const nitro = createNitro();
    nitro.position.set(0, 0.95, -1.35);
    model.body.add(nitro);
    model.root.position.set(ride.x, 0, ride.z);
    model.root.rotation.y = ride.angle;
    for (const wheel of model.wheels) wheel.rotation.order = 'YXZ';
    scene.add(model.root);
    return { model, nitro, home: model.wheels.map((w) => w.position.clone()), nuts, last: model.root.position.clone(), tracks: [null, null], roll: 0, lean: 0, off: 0 };
  }
  const drop = (id: string, view: View) => {
    view.model.root.removeFromParent();
    view.model.root.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    views.delete(id);
  };

  return {
    root: (slot: number) => views.get(String(slot))?.model.root,
    body: (slot: number) => views.get(String(slot))?.model.body,
    clear() { for (const [id, view] of views) drop(id, view); },
    sync(state: GameState, steerOf: (driver: string) => number, dt: number) {
      for (const [id, view] of views) if (!state.rides.has(id)) drop(id, view);
      state.rides.forEach((ride, id) => {
        let view = views.get(id);
        if (!view) views.set(id, view = add(ride));
        const { model, home, nuts, last } = view, { root, body, wheels } = model, k = 1 - Math.exp(-20 * dt);
        root.position.x += (ride.x - root.position.x) * k;
        root.position.z += (ride.z - root.position.z) * k;
        const turn = Math.atan2(Math.sin(ride.angle - root.rotation.y), Math.cos(ride.angle - root.rotation.y));
        root.rotation.y += turn * k;

        const steer = steerOf(ride.driver), speed = Math.abs(ride.speed);
        // Открученное колесо сначала бьёт: внимательный водитель успеет остановиться.
        const wobble = ride.loose && speed > 4 ? Math.sin(performance.now() / 28) * 0.16 : 0;
        view.roll += ride.speed * dt / 0.36;
        view.lean += ((ride.driver ? steer * Math.min(1, speed / 9) * 0.09 : 0) - view.lean) * (1 - Math.exp(-8 * dt));
        view.off += ((ride.broken ? 1 : 0) - view.off) * (1 - Math.exp(-5 * dt));
        body.rotation.set(view.off * 0.1, 0, view.lean - view.off * 0.13 + wobble * 0.25);
        wheels.forEach((wheel, i) => {
          wheel.rotation.set(view!.roll, i < 2 ? -steer * 0.4 : 0, i === 0 ? wobble : ride.flat > 0 ? Math.sin(performance.now() / 40 + i) * 0.12 : 0);
          wheel.position.copy(home[i]!);
        });
        const lost = wheels[0]!, o = view.off;
        if (o > 0.01) {
          lost.position.add(world.set(1.5 * o, Math.sin(o * Math.PI) * 1.6 - 0.2 * o, 1.1 * o));
          lost.rotation.set(0, 0, Math.PI / 2 * o);
        }
        view.nitro.visible = ride.nitro >= 0;
        if (ride.boost) for (const s of [-0.25, 0.25]) { world.set(s, 0, -2.1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, root.rotation.y).add(root.position); effects.smoke(world.x, world.z, Math.random() < 0.5 ? 0x53b7ff : 0xffb33f, 0.28); }
        nuts.visible = ride.loose && !ride.driver;

        const moved = Math.hypot(root.position.x - last.x, root.position.z - last.z);
        const drifting = ride.slip > 2.5 || (ride.broken && speed > 1);
        if (moved > 0.12) {
          for (const i of [2, 3]) {
            const from = view.tracks[i - 2];
            world.copy(home[i]!).applyAxisAngle(THREE.Object3D.DEFAULT_UP, root.rotation.y).add(root.position);
            // Отрезок между прошлым и новым местом колеса, поэтому след сплошной и в развороте.
            if (drifting && from) effects.mark((world.x + from.x) / 2, (world.z + from.z) / 2, Math.atan2(world.x - from.x, world.z - from.z), Math.hypot(world.x - from.x, world.z - from.z));
            view.tracks[i - 2] = drifting ? world.clone() : null;
            if (!drifting) continue;
            if (Math.random() < 0.5) effects.smoke(world.x, world.z, 0xe9e2d0);
          }
          if (ride.broken) { world.copy(home[0]!).applyAxisAngle(THREE.Object3D.DEFAULT_UP, root.rotation.y).add(root.position); effects.sparks(world.x, 0.2, world.z, 3); }
          else if (!drifting && speed > RIDE.max * 0.6 && Math.random() < 0.2) effects.smoke(root.position.x, root.position.z, 0xb08a5e, 0.2);
          last.copy(root.position);
        }
      });
    },
  };
}
