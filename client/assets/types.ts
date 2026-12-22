import type { Group, Vector3 } from 'three';

export interface CharacterPose { speed: number; stunned: boolean; pushing: boolean }

export interface CharacterModel {
  /** Начало координат между ступнями. При rotation.y = 0 персонаж смотрит в +Z. */
  root: Group;
  /** Точка, к которой крепится предмет в руках. */
  hand: Group;
  animate(pose: CharacterPose, dt: number): void;
}

export type CarKind = 'sedan' | 'pickup' | 'hatchback' | 'police';
export type ToolKind = 'wrench' | 'jack' | 'scanner';
export type ItemKind = 'oil' | 'rats' | 'lock' | 'bell' | 'trap';

export interface WorldModel {
  root: Group;
  /** Каждый кадр: прозрачное окно в кронах между камерой и игроком. */
  setFocus(player: Vector3, camera: Vector3): void;
}
