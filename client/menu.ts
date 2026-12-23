import { createGuide } from './guide.ts';
import { shell } from './shell.ts';
import { justUpdated } from './update.ts';
import { onSettings, change, settings, type Quality } from './settings.ts';

type Screen = 'home' | 'play' | 'settings' | 'help' | 'pause';
interface Stage { play(intro: boolean, sign?: () => void, done?: () => void): void; skip(): void }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const menu = $('menu'), root = document.documentElement;
const screens = [...menu.querySelectorAll<HTMLElement>('[data-screen]')];

/** Экраны меню, пауза, настройки и заставка. leave выходит из комнаты, freeze отпускает клавиши персонажа. */
export function createMenu(stage: Stage, { leave, freeze }: { leave: () => void; freeze: () => void }) {
  const turn = createGuide($('topics'), $('slide'), $('slide-count'), $('slide-prev'), $('slide-next'));
  let screen: Screen = 'home', inRoom = false, intro = false, keyboard = false;

  function show(next: Screen) {
    const back = next === 'home' || next === 'pause';
    screen = next;
    for (const s of screens) s.hidden = s.dataset.screen !== next;
    menu.classList.toggle('back', back);
    menu.classList.toggle('reading', next === 'help');
    const first = next === 'play' ? $('name') : menu.querySelector<HTMLElement>(`[data-screen="${next}"] button`);
    if (keyboard || next === 'play') first?.focus();
  }
  function endIntro() {
    if (!intro) return;
    intro = false;
    stage.skip();
    root.classList.remove('intro', 'sign');
  }
  const home = () => inRoom ? 'pause' : 'home';
  function close() {
    menu.hidden = true;
    (document.activeElement as HTMLElement | null)?.blur();
  }

  const actions: Record<string, () => void> = {
    play: () => show('play'), settings: () => show('settings'), help: () => show('help'), back: () => show(home()),
    resume: close, leave, exit: () => window.close(),
  };
  menu.addEventListener('click', (e) => {
    const go = (e.target as Element).closest<HTMLElement>('[data-go]')?.dataset.go;
    if (go) actions[go]?.();
  });

  addEventListener('pointerdown', () => { keyboard = false; endIntro(); }, true);
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (intro) {
      // Клавиша, которой пропустили заставку, не должна сразу нажать кнопку меню.
      e.preventDefault();
      e.stopImmediatePropagation();
      keyboard = true;
      endIntro();
      return;
    }
    if (e.code === 'Escape' && !e.repeat) {
      if (menu.hidden) { if (inRoom) { freeze(); menu.hidden = false; keyboard = true; show('pause'); } }
      else if (screen === 'pause') close();
      else if (screen !== 'home') { keyboard = true; show(home()); }
      return;
    }
    const side = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0;
    if (!menu.hidden && screen === 'help' && side) { turn(side); e.preventDefault(); return; }
    const step = e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0;
    if (menu.hidden || !step) return;
    keyboard = true;
    const list = [...menu.querySelectorAll<HTMLElement>('[data-screen]:not([hidden]) :is(button,input)')].filter((el) => el.offsetParent);
    const now = list.indexOf(document.activeElement as HTMLElement);
    list[now < 0 ? 0 : (now + step + list.length) % list.length]?.focus();
    e.preventDefault();
  }, true);

  // Настройки.
  const volume = $<HTMLInputElement>('volume'), sound = $('sound'), motion = $('motion'), full = $('fullscreen');
  const quality = [...menu.querySelectorAll<HTMLElement>('[data-quality]')];
  volume.addEventListener('input', () => change({ volume: volume.valueAsNumber / 100, muted: false }));
  sound.addEventListener('click', () => change({ muted: !settings.muted }));
  motion.addEventListener('click', () => change({ motion: !settings.motion }));
  for (const b of quality) b.addEventListener('click', () => change({ quality: b.dataset.quality as Quality }));
  full.addEventListener('click', async () => {
    if (shell) return shell.fullscreen(full.getAttribute('aria-pressed') !== 'true');
    try {
      if (document.fullscreenElement) return void await document.exitFullscreen();
      await root.requestFullscreen();
      // Без этого Esc закрывает полный экран, а не открывает паузу.
      await (navigator as { keyboard?: { lock?(keys: string[]): Promise<void> } }).keyboard?.lock?.(['Escape']);
    } catch (e) { console.warn('Полный экран недоступен:', e); }
  });
  const press = (el: HTMLElement, on: boolean) => el.setAttribute('aria-pressed', String(on));
  document.addEventListener('fullscreenchange', () => { if (!shell) press(full, !!document.fullscreenElement); });
  if (shell) { press(full, shell.full); shell.onFullscreen((on) => press(full, on)); }
  onSettings((s) => {
    volume.value = String(Math.round(s.volume * 100));
    volume.style.setProperty('--fill', `${s.muted ? 0 : volume.value}%`);
    $('volume-value').textContent = s.muted ? 'выкл' : `${volume.value}%`;
    press(sound, !s.muted);
    press(motion, s.motion);
    for (const b of quality) press(b, b.dataset.quality === s.quality);
    root.classList.toggle('still', !s.motion);
  });
  // В браузере вкладку закрывает сам игрок.
  $('exit').hidden = !navigator.userAgent.includes('Electron');

  show(justUpdated ? 'play' : 'home');
  if (settings.motion && !justUpdated) {
    intro = true;
    root.classList.add('intro');
    stage.play(true, () => { if (intro) root.classList.add('sign'); }, () => { intro = false; root.classList.remove('intro', 'sign'); });
  } else {
    root.classList.remove('intro');
    stage.play(false);
  }

  return {
    /** Меню закрывает игру: клавиши персонажу не идут. */
    get open() { return !menu.hidden; },
    enter() { endIntro(); inRoom = true; menu.classList.add('ingame'); close(); },
    exit(failed: boolean) { inRoom = false; menu.classList.remove('ingame'); menu.hidden = false; show(failed ? 'play' : 'home'); },
  };
}
