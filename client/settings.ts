import { load, store } from './shell.ts';

export type Quality = 'high' | 'medium' | 'low';
export interface Settings { volume: number; muted: boolean; quality: Quality; motion: boolean }

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fallback: Settings = { volume: 0.8, muted: false, quality: 'high', motion: !calm };

function read(): Settings {
  try {
    const s = JSON.parse(load('settings') ?? '{}');
    return {
      volume: typeof s.volume === 'number' && s.volume >= 0 && s.volume <= 1 ? s.volume : fallback.volume,
      muted: typeof s.muted === 'boolean' ? s.muted : !!localStorage.getItem('muted'),
      quality: ['high', 'medium', 'low'].includes(s.quality) ? s.quality : fallback.quality,
      motion: typeof s.motion === 'boolean' ? s.motion : fallback.motion,
    };
  } catch { return fallback; }
}

export const settings = read();
const listeners: ((s: Settings) => void)[] = [];
/** Вызывает fn сразу и после каждой перемены. */
export function onSettings(fn: (s: Settings) => void) { listeners.push(fn); fn(settings); }
export function change(patch: Partial<Settings>) {
  Object.assign(settings, patch);
  store('settings', JSON.stringify(settings));
  for (const fn of listeners) fn(settings);
}
