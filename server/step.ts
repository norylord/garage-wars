import type { MapDef } from '../shared/map-types.ts';
import { push, separate, stepBody, type Motion } from '../shared/sim.ts';
import type { Round } from './round.ts';
import type { Player } from './state.ts';

/** Один тик мира: движение, правила, столкновения. Одинаков для комнаты и для прогона баланса на ботах. */
export class Sim {
  readonly motions = new Map<string, Motion>();
  private readonly round: Round;
  constructor(round: Round) { this.round = round; }

  /** Кто за рулём, того нельзя толкнуть и он ни в кого не упирается. */
  private walkers(): [Player, Motion][] {
    return [...this.motions].flatMap(([id, motion]) => {
      const player = this.round.player(id);
      return player && !player.driving ? [[player, motion] as [Player, Motion]] : [];
    });
  }
  private solid(): MapDef {
    const { map } = this.round;
    return { ...map, colliders: [...map.colliders, ...this.round.obstacles()] };
  }

  push(id: string) {
    const self = this.round.player(id), motion = this.motions.get(id);
    if (!self || !motion || self.driving || self.heist >= 0) return;
    const hit = new Set(push(self, motion, this.walkers(), this.solid()));
    this.round.state.players.forEach((p, other) => {
      if (!hit.has(p)) return;
      this.round.hit(other);
      this.round.did(self, 'knock');
    });
  }

  tick(dt: number) {
    const bodies = this.walkers(), map = this.solid();
    for (const [player, motion] of bodies) stepBody(player, motion, map, dt);
    this.round.hazards();
    separate(bodies.map(([player]) => player), map);
    this.round.moveRides(dt, (id) => this.motions.get(id)?.input ?? { x: 0, z: 0 }, map);
    this.round.tick(dt);
  }
}
