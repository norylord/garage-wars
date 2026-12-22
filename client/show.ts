import { settings } from './settings.ts';

const layer = document.createElement('div');
layer.id = 'show';
layer.setAttribute('aria-hidden', 'true');
document.body.append(layer);

/** 3-2-1 в начале раунда. Управление уже работает, это только вид. */
export function countdown() {
  layer.replaceChildren();
  if (!settings.motion) return;
  ['3', '2', '1', 'Чини!'].forEach((text, i) => {
    const el = document.createElement('b');
    el.textContent = text;
    el.style.animationDelay = `${i * 0.6}s`;
    el.addEventListener('animationend', () => el.remove());
    layer.append(el);
  });
}

export function confetti(colors: string[]) {
  layer.replaceChildren();
  if (!settings.motion) return;
  for (let i = 0; i < 90; i++) {
    const el = document.createElement('i'), rnd = Math.random;
    el.style.cssText = `left:${rnd() * 100}%;background:${colors[i % colors.length]};animation-delay:${rnd() * 1.6}s;animation-duration:${2.4 + rnd() * 2}s;--sway:${(rnd() - 0.5) * 240}px;--spin:${rnd() * 1400 - 700}deg`;
    el.addEventListener('animationend', () => el.remove());
    layer.append(el);
  }
}
export const clearShow = () => layer.replaceChildren();
