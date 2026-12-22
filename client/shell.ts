/** Мост к приложению (electron/preload.cjs). В браузере и в приложениях до 0.4.0 его нет. */
interface Shell {
  mac: boolean; full: boolean; saved: Record<string, string>;
  save(key: string, value: string): void;
  fullscreen(on: boolean): void;
  onFullscreen(fn: (on: boolean) => void): void;
}
export const shell = (window as unknown as { shell?: Shell }).shell;

/** Настройки хранит приложение. Копия в браузере нужна, когда приложения нет, и для переезда со старых версий. */
export const load = (key: 'settings' | 'name') => shell?.saved[key] ?? localStorage.getItem(key);
export function store(key: 'settings' | 'name', value: string) {
  shell?.save(key, value);
  try { localStorage.setItem(key, value); } catch { /* Хранилище страницы переполнено или закрыто: играть это не мешает. */ }
}

if (shell) {
  const root = document.documentElement;
  root.classList.add('app', shell.mac ? 'mac' : 'win');
  const full = (on: boolean) => root.classList.toggle('full', on);
  full(shell.full);
  shell.onFullscreen(full);
  // Старые настройки переезжают в файл при первом запуске.
  for (const key of ['settings', 'name'] as const) { const old = localStorage.getItem(key); if (old !== null && shell.saved[key] === undefined) shell.save(key, old); }
}
