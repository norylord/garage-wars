import * as THREE from 'three';
import type { Car, GameState, Player } from '../server/state.ts';
import { CONFIG } from '../shared/config.ts';
import { GAME, darkness, sightNow, wealth } from '../shared/game.ts';
import { raceGates } from '../shared/map.ts';
import type { MapDef } from '../shared/map-types.ts';
import { GARAGE_COLORS, createArmor, createBox, createGarageExtras, createGate, createHandcuffs, createMarket, createSkunkCloud, createToolStars, createWeapon } from './assets/index.ts';
import type { createEffects } from './effects.ts';
import type { createRides } from './rides.ts';
import { createSky, type Beam } from './sky.ts';
import { createNight, type Glow } from './night.ts';

const dispose = (root: THREE.Object3D) => {
  root.removeFromParent();
  root.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
};
const shade = new THREE.MeshBasicMaterial({ color: 0x05080f, transparent: true, opacity: 0.62, depthWrite: false });
const blot = new THREE.CircleGeometry(0.5, 9).rotateX(-Math.PI / 2), INKS = [0xff4fa3, 0x4fe0ff, 0xb6ff3f, 0xffc93f].map((color) => new THREE.MeshBasicMaterial({ color }));

/** Деньги в сейфе и банке считаются вместе с карманом: это итоговый счёт. */
export const total = (state: GameState, p: Player) => wealth(p, state.garages.get(String(p.slot)));

/** Кляксы на крыше раскрашенной машины. */
export function createGraffiti(): THREE.Group {
  const root = new THREE.Group();
  for (const [x, y, z, size, ink] of [[0.2, 1.62, -0.2, 0.9, 0], [-0.4, 1.63, -0.7, 0.6, 1], [0.3, 1.12, 1.25, 0.8, 2], [-0.35, 1.13, 1.4, 0.6, 3], [0, 1.64, 0.2, 0.45, 3]] as const) {
    const mesh = new THREE.Mesh(blot, INKS[ink]);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(size);
    root.add(mesh);
  }
  return root;
}

/** Всё новое на карте: прокачка сервисов и машин, гонка, рынок, скунсы, коробки, наручники, день и ночь. */
export function createCityView(scene: THREE.Scene, first: MapDef, sun: THREE.DirectionalLight, hemisphere: THREE.HemisphereLight, effects: ReturnType<typeof createEffects>, rides: ReturnType<typeof createRides>) {
  let map = first, dark = 0, rain = 0, fog = 0;
  const sky = createSky(scene, sun, hemisphere), night = createNight(scene);
  const homes = Array.from({ length: CONFIG.maxPlayers }, (_, slot) => {
    const extras = createGarageExtras(GARAGE_COLORS[slot] ?? 0xffffff), cloud = createSkunkCloud(), night = new THREE.Mesh(new THREE.PlaneGeometry(16, 10).rotateX(-Math.PI / 2), shade);
    night.position.y = 0.16;
    const root = new THREE.Group();
    root.add(extras.root, cloud.root, night);
    root.visible = false;
    scene.add(root);
    return { extras, cloud, night, root };
  });
  const gates = Array.from({ length: CONFIG.maxPlayers * 2 }, () => { const gate = createGate(); gate.root.visible = false; scene.add(gate.root); return gate; });
  const market = createMarket();
  market.visible = false;
  scene.add(market);
  const worn = new Map<string, { box: THREE.Group; cuffs: THREE.Group }>();
  const gear = new Map<number, { key: string; root: THREE.Group }>(), shots = new Map<number, number>();
  const stars = new Map<string, { level: number; root: THREE.Group }>();

  function setMap(next: MapDef) {
    map = next;
    sky.setMap(map);
    homes.forEach(({ root, extras }, slot) => {
      const home = map.garages[slot];
      if (home) { extras.face(Math.cos(home.floor.turn ?? 0) < -0.3); root.position.set(home.floor.x, 0, home.floor.z); root.rotation.y = home.floor.turn; }
    });
    const sites = raceGates(map);
    gates.forEach(({ root }, i) => { const g = sites[i]; if (g) { root.position.set(g.x, 0, g.z); root.rotation.y = g.angle; } });
  }
  setMap(first);

  return {
    setMap,
    /** Дневной свет для снимка карты. */
    noon(focus: THREE.Vector3, camera: THREE.Vector3) { sky.update({ dark: 0, rain: 0, fog: 0 }, focus, camera, [], null, 0); night.hide(); },
    get dark() { return dark; },
    clear() {
      sky.hide();
      night.hide();
      for (const h of homes) h.root.visible = false;
      for (const g of gates) g.root.visible = false;
      market.visible = false;
      for (const w of worn.values()) { dispose(w.box); dispose(w.cuffs); }
      worn.clear();
      for (const g of gear.values()) dispose(g.root);
      gear.clear();
      shots.clear();
      for (const s of stars.values()) dispose(s.root);
      stars.clear();
      dark = rain = fog = 0;
    },
    /** Коробка на голове и наручники. Возвращает true, если игрок в коробке. */
    wear(id: string, p: Player, boxed: boolean, body: THREE.Object3D) {
      let w = worn.get(id);
      if (!w) {
        if (!boxed && p.arrest === 0) return;
        worn.set(id, w = { box: createBox(), cuffs: createHandcuffs() });
      }
      if (w.box.parent !== body) body.add(w.box, w.cuffs);
      w.box.visible = boxed;
      w.cuffs.visible = p.arrest > 0;
    },
    /** Звёздочки прокачанного инструмента. */
    level(id: string, level: number, root: THREE.Object3D) {
      const old = stars.get(id);
      if (old?.level === level || (!old && level < 2)) return;
      if (old) dispose(old.root);
      const next = createToolStars(level);
      stars.set(id, { level, root: next });
      root.add(next);
    },
    forget(id: string) { stars.delete(id); },
    /** Чужая петарда под капотом чуть искрит: внимательный заметит. */
    fuse(car: Car, x: number, z: number, dt: number) { if (car.bomb >= 0 && Math.random() < dt * 1.6) effects.sparks(x + Math.sin(car.angle) * 1.4, 1.1, z + Math.cos(car.angle) * 1.4, 1); },
    sync(state: GameState, me: Player, focus: THREE.Vector3, camera: THREE.Vector3, dt: number) {
      const time = performance.now() / 1000, playing = state.phase === 'playing', ease = 1 - Math.exp(-1.2 * dt);
      dark = playing ? darkness(state.length - state.timeLeft) : 0;
      rain += ((playing && state.weather === 'rain' ? 1 : 0) - rain) * ease;
      fog += ((playing && state.weather === 'fog' ? 1 : 0) - fog) * ease;
      if (rain < 0.01 && state.weather !== 'rain') rain = 0;
      if (fog < 0.01 && state.weather !== 'fog') fog = 0;
      const beams: Beam[] = [];
      let own: Beam | null = null;
      if (dark > 0.25 || fog > 0.4) for (const r of state.rides.values()) {
        const root = r.driver && rides.root(r.slot);
        if (!root) continue;
        const beam = { x: root.position.x, z: root.position.z, angle: root.rotation.y };
        if (r.slot === me.slot) own = beam; else beams.push(beam);
      }
      sky.update({ dark, rain, fog }, focus, camera, beams, own, dt);
      // Светят: сам игрок чуть-чуть, фонари, сервисы со светом, рынок, магазин и ближайшие ворота гонки.
      const glows: Glow[] = [{ x: focus.x, z: focus.z, r: sightNow(state) + 1 }, { x: map.shop.building.x, z: map.shop.building.z + 2, r: 9 }];
      for (const l of map.lights) glows.push({ x: l.x, z: l.z, r: GAME.day.lamp + 1 });
      map.garages.forEach((g, slot) => { if (!(state.garages.get(String(slot))?.dark! > 0)) glows.push({ x: g.floor.x, z: g.floor.z, r: 11 }); });
      if (state.market.open) glows.push({ x: state.market.x, z: state.market.z, r: 5 });
      if (state.race.phase !== 'wait') raceGates(map).forEach((g, i) => { if (me.gate < 0 || i === me.gate) glows.push({ x: g.x, z: g.z, r: 5 }); });
      night.update(dark, GAME.day.beam + 1, focus, glows, own ? [own, ...beams] : beams);

      homes.forEach((h, slot) => {
        const g = playing ? state.garages.get(String(slot)) : undefined;
        h.root.visible = !!g;
        if (!g) return;
        h.extras.set({ bays: g.bays, queue: g.queue, sign: g.sign, siren: g.siren, generator: g.generator, safe: g.vault ? 1 : 0, dark: g.dark > 0 }, time);
        h.night.visible = g.dark > 0;
        h.cloud.root.visible = g.skunk > 0;
        if (g.skunk > 0) h.cloud.animate(time);
      });

      const racing = playing && state.race.phase !== 'wait', count = map.size * 2;
      // Пока круг не начат, годятся любые ворота, поэтому горят все.
      const open = state.race.phase === 'soon' || me.gate < 0;
      gates.forEach((g, i) => {
        g.root.visible = racing && i < count && !me.finish;
        if (g.root.visible) g.set(open || i === me.gate ? 'next' : 'idle');
      });
      market.visible = playing && state.market.open;
      if (market.visible) market.position.set(state.market.x, 0, state.market.z);

      for (const r of state.rides.values()) {
        const body = rides.body(r.slot), key = `${r.weapon}${r.armor}`, old = gear.get(r.slot);
        if (!body) continue;
        if (old?.key !== key || old.root.parent !== body) {
          if (old) dispose(old.root);
          const root = new THREE.Group();
          if (r.weapon) root.add(createWeapon(r.weapon as 'paint'));
          if (r.armor) root.add(createArmor());
          body.add(root);
          gear.set(r.slot, { key, root });
        }
        const fired = shots.get(r.slot) ?? r.shots;
        shots.set(r.slot, r.shots);
        if (r.shots > fired && r.weapon !== 'nails') {
          const tint = r.weapon === 'paint' ? 0xff4fa3 : 0x6fc8ff;
          for (let d = 2; d < 12; d += 0.8) effects.smoke(r.x + Math.sin(r.angle) * d, r.z + Math.cos(r.angle) * d, tint, 0.2 + d * 0.03);
        }
        if (r.flat > 0 && Math.abs(r.speed) > 1 && Math.random() < dt * 20) effects.sparks(r.x, 0.2, r.z, 1);
      }
    },
  };
}
