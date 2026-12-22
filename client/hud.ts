import type { Room } from '@colyseus/sdk';
import type { Car, GameState, Player } from '../server/state.ts';
import { GADGETS, GAME, GOODS, JOBS, MARKET, PAGES, atDump, atMachine, atShop, inYard, isBlind, priceOf } from '../shared/game.ts';
import { mapFor } from '../shared/map.ts';
import { CONFIG } from '../shared/config.ts';
import { GARAGE_COLORS } from './assets/index.ts';
import { icon, type IconName } from './icons.ts';
import { settings } from './settings.ts';
import { cityHud } from './city-hud.ts';
import { total } from './city-view.ts';
import { clearShow, confetti, countdown } from './show.ts';

const $ = (id: string) => document.getElementById(id)!;
export const cssColor = (slot: number) => `#${(GARAGE_COLORS[slot] ?? 0xffffff).toString(16).padStart(6, '0')}`;
const clock = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
function node<K extends keyof HTMLElementTagNameMap>(tag: K, value = '', cls = '') {
  const el = document.createElement(tag);
  if (value) el.textContent = value;
  if (cls) el.className = cls;
  return el;
}
function text(el: Element, value: string) {
  if (el.textContent !== value) el.textContent = value;
}
function hide(el: HTMLElement, hidden: boolean) {
  if (el.hidden !== hidden) el.hidden = hidden;
}
function color(el: HTMLElement, slot: number) {
  const paint = cssColor(slot);
  if (el.style.getPropertyValue('--service') !== paint) el.style.setProperty('--service', paint);
}
document.querySelectorAll<HTMLElement>('[data-icon]').forEach(el => el.replaceWith(icon(el.dataset.icon as IconName)));

let counter = '';
const GADGET_ICONS: Record<string, IconName> = { puddle: 'canister', rats: 'rats', lock: 'lock', trap: 'trap', spray: 'spray', cracker: 'cracker', glue: 'glue', skunk: 'skunk', pick: 'pick', box: 'box' };
const GOOD_ICONS: Record<string, IconName> = { bays: 'garage', vault: 'safe' };
const card = (i: number, picture: IconName, name: string, price: string) => {
  const tag = node('div', '', 'price');
  tag.append(node('kbd', String(i + 1)), icon(picture), node('strong', name), node('b', price));
  return tag;
};
const prices = PAGES.map((page) => page.goods.map((id, i) => {
  const item = GOODS[id]!;
  return card(i, item.id === 'part' ? JOBS[item.job]!.part : item.id === 'tool' ? JOBS[item.job]!.tool : GOOD_ICONS[item.id] ?? item.id as IconName, item.name, '$' + item.price);
}));
const black = MARKET.map((item, i) => card(i, GADGET_ICONS[item.kind]!, item.name, '$' + item.price));
let page = 0;
const tabs = PAGES.map(({ name }, i) => {
  const tab = node('button', name);
  tab.addEventListener('click', () => { tab.blur(); page = i; counter = ''; });
  return tab;
});
$('tabs').append(node('kbd', 'Q'), ...tabs);
export function turnPage() { page = (page + 1) % PAGES.length; counter = ''; }
/** Номер товара под цифрой. На свалке и рынке цифра и есть номер. */
export const goodAt = (digit: number): number | undefined => !counter ? undefined : counter.startsWith('shop') ? PAGES[page]!.goods[digit] : digit;
const gadgets = GADGETS.map((item, i) => card(i, GADGET_ICONS[item.kind]!, item.name, 'даром'));

export function toast({ text: message, good }: { text: string; good: boolean }) {
  const el = node('li', message, good ? 'good' : 'bad');
  el.prepend(icon(good ? 'star' : 'alarm'));
  $('toasts').append(el);
  while ($('toasts').children.length > 4) $('toasts').firstElementChild?.remove();
  setTimeout(() => el.classList.add('gone'), 3250);
  setTimeout(() => el.remove(), 3500);
}

// Keep each player's plate and each work ticket mounted across ticks and reordering.
function reconcile<T>(list: HTMLElement, values: T[], key: (value: T) => string,
  render: (row: HTMLLIElement, value: T, index: number) => void) {
  const old = new Map(Array.from(list.children, el => [(el as HTMLElement).dataset.id, el as HTMLLIElement]));
  values.forEach((value, i) => {
    const id = key(value);
    const row = old.get(id) ?? node('li');
    old.delete(id);
    if (row.dataset.id !== id) row.dataset.id = id;
    render(row, value, i);
    if (row !== list.children[i]) list.insertBefore(row, list.children[i] ?? null);
  });
  old.forEach(el => el.remove());
}

/** Число подпрыгивает, когда меняется: вверх, если выросло, и вздрагивает, если упало. */
function bump(el: Element, value: string) {
  const old = el.textContent ?? '';
  if (old === value) return;
  text(el, value);
  if (!old || !settings.motion) return;
  const up = parseInt(value.replace('$', '')) > parseInt(old.replace('$', ''));
  el.animate(up ? [{ color: '#2fae74', transform: 'translateY(-5px) scale(1.35)' }, { transform: 'none' }]
    : [{ color: '#e0452c', transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' });
}

function scoreRow(row: HTMLLIElement, p: Player, money: number, own: boolean, wanted: boolean, rank: number) {
  if (!row.firstChild) {
    row.append(node('b', '', 'rank'), node('strong', '', 'player'), icon('money', 'Деньги'),
      node('b'), icon('star', 'Репутация'), node('b'));
  }
  color(row, p.slot);
  row.classList.toggle('own', own);
  text(row.children[0]!, String(rank));
  text(row.children[1]!, p.name);
  row.classList.toggle('wanted', wanted);
  bump(row.children[3]!, '$' + money);
  bump(row.children[5]!, String(p.rating));
}

function orderRow(row: HTMLLIElement, c: Car) {
  const job = JOBS[c.job]!;
  if (row.dataset.tool !== job.tool) {
    row.dataset.tool = job.tool;
    row.replaceChildren(icon(job.tool, job.toolName), node('strong', job.name), icon('star', 'Крутая деталь'),
      node('small'), node('b'), node('i'));
  }
  const seconds = Math.ceil(c.patience);
  row.children[2]!.classList.toggle('absent', !c.premium);
  text(row.children[3]!, !c.parked ? 'Едет' : c.place === 'queue' ? 'В очереди' : 'В боксе');
  text(row.children[4]!, seconds + ' с');
  row.classList.toggle('low', c.patience < 15);
  const fill = String(Math.min(1, Math.max(0, seconds / GAME.patience)));
  if (row.style.getPropertyValue('--fill') !== fill) row.style.setProperty('--fill', fill);
}

let panelKey = '', heldKey = '', seated: string[] = [];
/** Тройка лучших: второй, первый, третий. */
function podium(cards: { slot: number; name: string; number: string }[]) {
  hide($('podium'), cards.length < 2);
  $('podium').replaceChildren(...[1, 0, 2].flatMap((i) => {
    const c = cards[i];
    if (!c) return [];
    const step = node('div', '', `step place-${Number(c.number)}`), face = node('i'), block = node('b', String(Number(c.number)));
    color(step, c.slot);
    step.append(face, node('span', c.name), block);
    return [step];
  }));
}
function panel(state: GameState, sessionId: string) {
  const lobby = state.phase === 'lobby', host = state.host === sessionId;
  const results = [...state.results];
  const seats = Array.from({ length: CONFIG.maxPlayers }, (_, slot) => {
    const entry = [...state.players].find(([, p]) => p.slot === slot);
    return { slot, name: entry?.[1].name ?? '', free: !entry,
      tag: entry?.[0] === state.host ? 'Хозяин' : entry?.[0] === sessionId ? 'Вы' : entry?.[1].bot ? 'Бот' : '', title: '', leading: false,
      number: String(slot + 1).padStart(2, '0') };
  });
  const cards = lobby ? seats : results.map(r => ({
    slot: r.slot, name: r.name, free: false, tag: '$' + r.money, title: r.title, leading: r.money === results[0]?.money,
    number: String(results.findIndex(q => q.money === r.money) + 1).padStart(2, '0'),
  }));
  const key = JSON.stringify([lobby, cards, host, state.length]);
  if (panelKey === key) return;
  panelKey = key;
  $('panel').classList.toggle('wide', cards.length > 4);
  const winners = cards.filter(c => c.leading);
  text($('panel-title'), lobby ? 'Стартовая решётка' : winners.length > 1 ? 'Ничья!' : 'Итоги заезда');
  text($('roster-title'), lobby ? 'Состав сервисов' : 'Финишный протокол');
  text($('count'), lobby ? `${state.players.size} / ${CONFIG.maxPlayers}` : '');
  podium(lobby ? [] : cards);
  // Анимация нужна только тем, кто вошёл сейчас, а не всему списку.
  const known = seated;
  seated = cards.map((c) => lobby && !c.free ? c.slot + c.name : '');
  $('panel-list').replaceChildren(...cards.map((c, i) => {
    const row = node('li', '', (c.free ? 'free' : c.leading ? 'winner' : '') + (seated[i] && !known.includes(seated[i]!) ? ' arrived' : ''));
    color(row, c.slot);
    row.append(node('b', c.number, 'plate-no'), node('strong', c.free ? 'Свободное место' : c.name),
      node('span', c.tag, 'role'));
    if (c.title) row.children[1]!.append(node('small', c.title));
    if (c.leading) row.children[1]!.prepend(icon('star', 'Первое место'));
    return row;
  }));
  hide($('start'), !host);
  hide($('bots'), !host || !lobby);
  // Настройки комнаты видят все, меняет хозяин.
  [...$('lengths').children].forEach((b, i) => {
    b.setAttribute('aria-pressed', String(GAME.lengths[i]! * 60 === state.length));
    (b as HTMLButtonElement).disabled = !host;
  });
  text($('start'), lobby ? 'Начать раунд' : 'Ещё раз');
  text($('panel-note'), lobby ? host ? 'Стартуй один или пригласи друзей по коду комнаты.' : 'Раунд начнёт хозяин комнаты.'
    : host ? '' : 'Следующий раунд начнёт хозяин комнаты.');
}

/** Строка под таймером: где лимузин и что с ним делать. */
function limoBanner({ limo, timeLeft, players, size }: GameState, me: Player | undefined) {
  const live = limo.phase === 'live', soon = !live && limo.timer <= GAME.limo.warn && timeLeft > limo.timer;
  hide($('limo'), !live && !soon);
  if (!me || (!live && !soon)) return;
  const owner = [...players.values()].find((p) => inYard(limo, mapFor(size), p.slot));
  const tower = [...players.values()].find((p) => p.slot === limo.tow);
  $('limo').classList.toggle('mine', live && (tower === me || (!tower && owner === me)));
  text($('limo-text'), soon ? `Лимузин через ${Math.ceil(limo.timer)} с`
    : tower === me ? 'Тащи лимузин к своему сервису'
    : tower ? `${tower.name} тащит лимузин`
    : owner === me ? 'Лимузин у тебя: выйди и почини'
    : owner ? `Лимузин у сервиса: ${owner.name}`
    : 'Подцепи лимузин машиной');
  text($('limo-pay'), '$' + limo.pay);
}

const REELS: IconName[] = ['wrench', 'wheel', 'limo'];
const slider = $('stake') as HTMLInputElement;
Object.assign(slider, { min: GAME.casino.min, max: GAME.casino.max, step: GAME.casino.step });
$('odds').replaceChildren(...GAME.casino.prizes.map(({ times }, i) => {
  const el = node('span');
  el.append(icon(REELS[i]!), `×${times}`, node('b'));
  return el;
}));
let reelsKey = '', shownSpin = '';
/** Барабаны, ставка и выигрыши. Возвращает true, если игрок стоит у автомата. */
function casino(state: GameState, me: Player | undefined): boolean {
  const index = me && !me.driving ? atMachine(me, mapFor(state.size)) : -1, machine = state.machines[index];
  // Ставку с сервера берём, только когда панель открывается: дальше ею управляет ползунок.
  if (me && machine && $('casino').hidden) { slider.value = String(me.stake); shownSpin = `${index}:${machine.spins}`; }
  hide($('casino'), !machine);
  if (!me || !machine) return false;
  const spinning = me.act === 'spin', spin = `${index}:${machine.spins}`, own = machine.by === me.slot && machine.spins > 0;
  if (spin !== shownSpin) {
    shownSpin = spin;
    if (own && machine.reels === '222') confetti(['#ffcd53', '#ff6cb4', '#fff3d4']);
  }
  const reels = spinning ? [7, 5, 3].map((n) => Math.floor(performance.now() / 90 * n) % 3).join('') : machine.reels;
  if (reelsKey !== reels) {
    reelsKey = reels;
    [...reels].forEach((face, i) => $('reels').children[i]!.replaceChildren(icon(REELS[Number(face)]!)));
  }
  $('casino').classList.toggle('spinning', spinning);
  $('casino').classList.toggle('won', !spinning && own && machine.win > 0);
  const stake = Number(slider.value), { min, max, prizes } = GAME.casino;
  slider.style.setProperty('--fill', `${(stake - min) / (max - min) * 100}%`);
  text($('stake-value'), '$' + stake);
  prizes.forEach(({ times }, i) => text($('odds').children[i]!.lastElementChild!, '$' + stake * times));
  text($('spin-result'), spinning ? 'Крутится…' : !own ? 'Испытай удачу' : machine.win ? `+$${machine.win}` : 'Мимо');
  return true;
}

export function updateHud(room: Room<any, GameState>) {
  const { state, sessionId } = room;
  if (!state?.players) return;
  const hud = $('hud'), playing = state.phase === 'playing';
  if (hud.dataset.phase !== state.phase) {
    // Отсчёт только в начале раунда: вернувшемуся посреди него он не нужен.
    if (playing && state.length - state.timeLeft < 2) countdown();
    else if (state.phase === 'results') confetti([0, 1, 2, 3].map(cssColor).concat('#ffcd53'));
    else clearShow();
    hud.dataset.phase = state.phase;
  }
  hide($('panel'), playing);
  const me = state.players.get(sessionId);
  if (!playing) { panel(state, sessionId); return; }
  cityHud(room, me);
  text($('time'), clock(state.timeLeft));
  $('timer').classList.toggle('low', state.timeLeft <= 30);
  const ranked = [...state.players].sort(([, a], [, b]) => total(state, b) - total(state, a) || a.slot - b.slot);
  reconcile($('score'), ranked, ([id]) => id, (row, [id, p]) =>
    scoreRow(row, p, total(state, p), id === sessionId, p.slot === state.leader, ranked.findIndex(([, q]) => total(state, q) === total(state, p)) + 1));
  const orders = [...state.cars.values()].filter(c => c.owner === me?.slot && c.place !== 'leaving')
    .sort((a, b) => a.place.localeCompare(b.place) || a.spot - b.spot);
  reconcile($('orders'), orders, c => c.id, orderRow);

  const garage = state.garages.get(String(me?.slot)), closed = Math.ceil(garage?.closed ?? 0);
  const blind = !!me && isBlind(me);
  hud.classList.toggle('blind', blind);
  // Под капотом о табличке сообщает только камера.
  hide($('closed'), closed <= 0 || (blind && garage?.camera !== 1));
  const patrol = Math.ceil(garage?.patrol ?? 0);
  hide($('patrol'), patrol <= 0);
  text($('patrol-time'), patrol + ' с');
  text($('closed-time'), closed + ' с');
  const alarm = (garage?.alarm ?? 0) > 0;
  hud.classList.toggle('alarmed', alarm);
  hide($('alarm'), !alarm);

  const ride = state.rides.get(String(me?.slot)), driving = !!me?.driving && !!ride;
  hide($('speed'), !driving);
  hide($('help'), driving);
  if (driving) {
    text($('kmh'), String(Math.round(Math.hypot(ride.speed, ride.slip) * 6)));
    $('speed').classList.toggle('drift', ride.slip > 2.5 || ride.boost);
    hide($('nitro'), ride.nitro < 0);
    $('nitro').style.setProperty('--fill', String(Math.max(0, ride.nitro)));
    hide($('weapon'), !ride.weapon);
    if (ride.weapon) $('weapon').style.setProperty('--fill', String(1 - ride.reload / GAME.weapons.reload[ride.weapon as 'paint']));
  }

  const held = [...state.items.values()].find(i => i.place === 'held' && i.holder === sessionId);
  const job = held && JOBS[held.job];
  const key = job ? held.kind + held.job + held.level : 'empty';
  if (heldKey !== key) {
    heldKey = key;
    const hand = $('hands');
    hand.replaceChildren(node('small', 'В руках'));
    if (job) {
      const tool = held.kind === 'tool', camera = held.kind === 'camera', gadget = [...GADGETS, ...MARKET].find((g) => g.kind === held.kind);
      hand.append(icon(gadget ? GADGET_ICONS[gadget.kind]! : camera ? 'camera' : tool ? job.tool : job.part), node('b', gadget ? gadget.name : camera ? 'камера' : tool ? job.toolName + (held.level > 1 ? ` ур. ${held.level}` : '') : job.partName), node('kbd', 'G'));
    } else hand.append(node('b', 'Пусто'));
  }
  const { market } = state, bargain = !!me && !me.driving && market.open && Math.hypot(me.x - market.x, me.z - market.z) <= GAME.market.reach;
  const place = casino(state, me) || !me ? '' : bargain ? 'market' : !held && !me.driving && atDump(me, mapFor(state.size)) ? 'dump' : atShop(me, mapFor(state.size)) ? 'shop' : '';
  hide($('shop'), !place);
  const stall = place === 'shop' ? 'shop' + page : place;
  if (!place) counter = '';
  else if (counter !== stall) {
    counter = stall;
    const cards = place === 'dump' ? gadgets : place === 'market' ? black : prices[page]!;
    text($('shop-title'), place === 'dump' ? 'Свалка: бери одно' : place === 'market' ? 'Чёрный рынок' : 'Магазин');
    hide($('tabs'), place !== 'shop');
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === page)));
    $('prices').replaceChildren(...cards);
    $('prices').style.setProperty('--cards', String(cards.length > 6 ? 4 : cards.length));
  }
  if (me && place === 'market') black.forEach((tag, i) => tag.classList.toggle('costly', me.money + me.bank < MARKET[i]!.price));
  if (me && place === 'shop') prices[page]!.forEach((tag, i) => {
    const index = PAGES[page]!.goods[i]!, { id, job } = GOODS[index]!, has = garage as unknown as Record<string, unknown>, car = ride as unknown as Record<string, unknown>;
    // Улучшается лучший из своих инструментов, пока есть куда.
    const level = id === 'tool' ? Math.max(0, ...[...state.items.values()].filter((t) => t.kind === 'tool' && t.job === job && t.owner === me.slot).map((t) => t.level)) : 1;
    const owned = id === 'tool' ? level >= GAME.tools.max : id === 'nitro' ? (ride?.nitro ?? -1) >= 0 : id === 'camera' ? !!garage?.camera
      : id === 'bays' || id === 'queue' ? (garage?.[id] ?? 0) > GAME.garage[id] : ride?.weapon === id || car?.[id] === true || has?.[id] === true;
    const price = priceOf(index, state.length, Math.max(1, level));
    tag.classList.toggle('costly', owned || me.money + me.bank < price);
    text(tag.lastElementChild!, owned ? 'есть' : '$' + price);
  });
  limoBanner(state, me);
}
