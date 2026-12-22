import * as THREE from 'three';
import type { GameState } from '../server/state.ts';
import { GAME, inYard, rackSpot } from '../shared/game.ts';
import type { MapDef } from '../shared/map-types.ts';
import { CONFIG } from '../shared/config.ts';
import { TOW, onAxis } from '../shared/ride.ts';
import { createNails, createLimo, createPuddle, createRackLock, createRats, createTrap } from './assets/index.ts';

const dispose = (root: THREE.Object3D) => {
  root.removeFromParent();
  root.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
};
const glow = (opacity: number) => new THREE.MeshBasicMaterial({ color: 0xffcf3f, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

/** Лимузин с лучом и тросом, лужи, капканы, крысы и замки. */
export function createEventView(scene: THREE.Scene, first: MapDef) {
  let map = first;
  const hazards = new Map<string, { root: THREE.Object3D; animate?: (time: number) => void }>();
  const limo = createLimo(), beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 26, 12, 1, true), glow(0.2));
  const rope = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1), new THREE.MeshLambertMaterial({ color: 0xf2ead8 }));
  // Рамка вокруг своего сервиса показывает, докуда тащить.
  const side = GAME.limo.yard, shape = new THREE.Shape(), { w, d } = map.garages[0].floor;
  const box = (path: THREE.Path, hw: number, hd: number) => { path.moveTo(-hw, -hd); path.lineTo(hw, -hd); path.lineTo(hw, hd); path.lineTo(-hw, hd); path.closePath(); };
  box(shape, w / 2 + side, d / 2 + side);
  const hole = new THREE.Path();
  box(hole, w / 2 + side - 0.5, d / 2 + side - 0.5);
  shape.holes.push(hole);
  const yard = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), glow(0.75));
  yard.position.y = 0.07;
  beam.position.y = 13;
  const root = new THREE.Group();
  root.add(limo, beam);
  const locks = Array.from({ length: CONFIG.maxPlayers }, () => { const lock = createRackLock(); scene.add(lock); return lock; });
  const arrange = () => map.garages.forEach(({ floor }, slot) => {
    const lock = locks[slot]!, at = rackSpot(map, slot, 1);
    lock.position.set(at.x, 1.15, at.z);
    lock.rotation.y = floor.turn;
  });
  arrange();
  scene.add(root, rope, yard);
  const hide = () => { for (const o of [root, rope, yard, ...locks]) o.visible = false; };
  hide();

  return {
    limo: root,
    setMap(next: MapDef) { map = next; arrange(); },
    clear() { for (const h of hazards.values()) dispose(h.root); hazards.clear(); hide(); },
    sync(state: GameState, me: { slot: number; x: number; z: number }, rideRoot: (slot: number) => THREE.Object3D | undefined, dt: number) {
      const now = performance.now() / 1000;
      for (const [id, h] of hazards) if (!state.hazards.has(id)) { dispose(h.root); hazards.delete(id); }
      state.hazards.forEach((h, id) => {
        let view = hazards.get(id);
        if (!view) {
          view = h.kind === 'rats' ? createRats() : { root: h.kind === 'trap' ? createTrap() : h.kind === 'nails' ? createNails() : createPuddle() };
          view.root.position.set(h.x, 0, h.z);
          scene.add(view.root);
          hazards.set(id, view);
        }
        view.animate?.(now);
        // Лужа высыхает на глазах, чужой капкан заметен только вблизи.
        if (h.kind === 'puddle') view.root.scale.setScalar(0.7 + 0.3 * h.uses / GAME.puddle.uses);
        if (h.kind === 'trap') view.root.visible = h.slot === me.slot || Math.hypot(h.x - me.x, h.z - me.z) < GAME.trap.sight;
      });
      locks.forEach((lock, slot) => { lock.visible = !!state.garages.get(String(slot))?.lock; });

      const l = state.limo, live = l.phase === 'live' && state.phase === 'playing';
      if (live && !root.visible) { root.position.set(l.x, 0, l.z); root.rotation.y = l.angle; }
      root.visible = live;
      yard.visible = live && !inYard(l, map, me.slot);
      const { floor } = map.garages[me.slot]!;
      yard.position.x = floor.x;
      yard.position.z = floor.z;
      yard.rotation.y = floor.turn;
      const k = 1 - Math.exp(-20 * dt), turn = l.angle - root.rotation.y;
      root.position.x += (l.x - root.position.x) * k;
      root.position.z += (l.z - root.position.z) * k;
      root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      beam.scale.x = beam.scale.z = 1 + Math.sin(now * 3) * 0.12;
      const car = live && l.tow >= 0 ? rideRoot(l.tow) : undefined;
      rope.visible = !!car;
      if (!car) return;
      const a = onAxis({ x: car.position.x, z: car.position.z, angle: car.rotation.y }, -TOW.rear), b = onAxis({ x: root.position.x, z: root.position.z, angle: root.rotation.y }, TOW.nose * l.end);
      rope.position.set((a.x + b.x) / 2, 0.5, (a.z + b.z) / 2);
      rope.rotation.y = Math.atan2(a.x - b.x, a.z - b.z);
      rope.scale.z = Math.max(0.1, Math.hypot(a.x - b.x, a.z - b.z));
    },
  };
}
