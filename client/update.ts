/** Метка сборки. Её вписывает scripts/pack.mjs в игру и в сервер одновременно. */
const own = import.meta.env.DEV ? '' : process.env.BUILD;

/** Если на сервере уже другая сборка, перезагружает страницу и возвращает true. */
export async function update(server: string): Promise<boolean> {
  if (!own || server !== location.origin) return false;
  const fresh = await fetch(`${server}/version`, { cache: 'no-store', signal: AbortSignal.timeout(5000) }).then((r) => r.ok ? r.text() : '', () => '');
  // Вторая попытка с той же меткой значит, что перезагрузка не помогла: крутиться по кругу нельзя.
  if (!fresh || fresh === own || sessionStorage.getItem('updated') === fresh) return false;
  sessionStorage.setItem('updated', fresh);
  location.reload();
  return true;
}
/** Страница только что обновилась сама: заставку повторять незачем. */
export const justUpdated = !!own && sessionStorage.getItem('updated') === own && sessionStorage.getItem('seen') !== own;
if (justUpdated) sessionStorage.setItem('seen', own!);
