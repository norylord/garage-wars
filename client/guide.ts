import { CONFIG } from '../shared/config.ts';
import { GAME, GOODS, JOBS, MARKET, SIGHT } from '../shared/game.ts';
import { RIDE } from '../shared/ride.ts';
import { icon, type IconName } from './icons.ts';

/** В тексте [E] рисуется клавишей, *слово* выделяется. */
type Line = readonly [picture: IconName, text: string];
interface Slide { icon: IconName; title: string; lead: string; /** Цепочка картинок: что за чем делать. */ flow?: readonly Line[]; lines: readonly Line[]; tip?: string }

const { prank, gadget, limo, heist, casino, race, vip, day, rating, patrol, weapons, tools } = GAME;
const [oil, wheel, engine] = JOBS;
const cost = (id: string) => `$${[...GOODS.map((g) => ({ key: g.id as string, price: g.price as number })), ...MARKET.map((g) => ({ key: g.kind as string, price: g.price as number }))].find((g) => g.key === id)!.price}`;
const pct = (share: number) => `${Math.round(share * 100)}%`;
const num = (n: number) => String(n).replace('.', ',');

const SLIDES: readonly Slide[] = [
  {
    icon: 'crown', title: 'Цель игры', lead: 'У каждого свой автосервис. Побеждает тот, у кого в конце раунда больше денег.',
    flow: [['wrench', 'Чини машины'], ['money', 'Копи деньги'], ['rats', 'Мешай другим'], ['crown', 'Будь первым']],
    lines: [
      ['cash', 'В зачёт идёт всё: *карман + сейф + банк*. Потраченное в магазине не считается.'],
      ['garage', 'Твой сервис, механик и машина одного цвета. Свою строку в зачёте слева видно по светлому фону.'],
      ['clock', `Последние *${GAME.rush.last / 60} минуты* за работу, задания и призы платят *×${GAME.rush.times}*.`],
      ['alarm', 'За подлянки не штрафуют. Но пока ты вредишь, твои машины стоят.'],
    ],
    tip: 'Первый раунд? Чини машины и смотри на подсказки с клавишами: они висят над всем, с чем можно что-то сделать.',
  },
  {
    icon: 'gear', title: 'Управление', lead: 'Почти всё делается двумя клавишами. Если у подсказки есть полоска, клавишу нужно держать.',
    lines: [
      ['wrench', '[WASD] ходить. [E] взять, чинить, украсть, сесть в машину. [F] сломать, проверить, забрать из сейфа.'],
      ['box', 'В руках помещается *один предмет*. [G] бросить его. Инструмент на место вернёт [E] у своей стойки.'],
      ['target', '[Пробел] или [ЛКМ] толкнуть соперника.'],
      ['limo', 'За рулём: [W] [S] газ и тормоз, [A] [D] руль, [Пробел] ручник, [Shift] нитро, [R] или [ЛКМ] выстрел, [E] выйти.'],
      ['money', 'У магазина, свалки и рынка: [1]–[8] взять товар. [Q] листает страницы магазина.'],
      ['clock', '[Esc] меню, раунд при этом идёт дальше. [M] звук.'],
    ],
  },
  {
    icon: 'wrench', title: 'Ремонт', lead: 'Клиенты приезжают сами и встают в бокс. Над машиной и в списке слева снизу видно, какой нужен инструмент.',
    flow: [['wrench', 'Возьми инструмент'], ['garage', 'Подойди к машине'], ['gear', 'Держи E'], ['cash', 'Получи деньги']],
    lines: [
      ['wrench', `*${oil.name}*: ${oil.toolName}, ${oil.seconds} с, $${oil.pay}.`],
      ['jack', `*${wheel.name}*: ${wheel.toolName}, ${wheel.seconds} с, $${wheel.pay}.`],
      ['scanner', `*${engine.name}*: ${engine.toolName}, ${engine.seconds} с, $${engine.pay}.`],
      ['clock', `Клиент ждёт около ${GAME.patience} с. Пока чинишь, время стоит. Не дождался: −${rating.lost} к репутации.`],
      ['alarm', 'Под капотом *не видно соперников*. Отпусти [E] и оглядись: прогресс ремонта сохранится.'],
      ['gear', 'Чем больше заработал, тем чаще у машины находится вторая поломка. Платят за каждую.'],
    ],
  },
  {
    icon: 'star', title: 'Репутация и детали', lead: 'Клиенты чаще едут туда, где выше репутация и короче очередь. Репутация: число со звездой в зачёте.',
    flow: [['oil', 'Купи деталь'], ['garage', 'Поставь на машину'], ['wrench', 'Почини'], ['star', `+${rating.premium} репутации`]],
    lines: [
      ['wrench', `Обычный ремонт: *+${rating.repair}*. Обычные детали бесплатные, ходить за ними не надо.`],
      ['oil', `Крутая деталь: *+${rating.premium}*. Масло $${oil.price}, колесо $${wheel.price}, мотор $${engine.price}. Ставь её *до начала* ремонта.`],
      ['star', `На старте ${rating.start}, максимум ${rating.max}. Всё, что выше ${rating.start}, тает: −1 каждые ${rating.decayEvery} с.`],
      ['queue', `Каждая машина в очереди отпугивает новых клиентов, как −${GAME.queuePenalty} к репутации.`],
    ],
    tip: 'Крутая деталь не увеличивает оплату. Она приводит следующих клиентов.',
  },
  {
    icon: 'safe', title: 'Где хранить деньги', lead: 'Заработок падает в карман, а оттуда его легко потерять.',
    lines: [
      ['cash', `*Карман.* Упал, и ${pct(GAME.purse.drop)} высыпается на землю. Подберёт первый, кто наступит.`],
      ['safe', '*Сейф* в твоём сервисе. Бесплатно: [E] положить, [F] забрать. Но соперник может его вскрыть.'],
      ['bank', `*Банкомат* на площади у магазина. Украсть нельзя, но комиссия ${pct(GAME.bank.fee)}. Забрать наличными нельзя.`],
      ['market', 'Магазин и чёрный рынок берут деньги из кармана, а потом из банка. *Деньги в сейфе не тратятся*, сначала забери их.'],
      ['slot', 'Казино принимает только наличные.'],
    ],
  },
  {
    icon: 'motor', title: 'Магазин и прокачка', lead: 'Магазин в центре карты. Подойди к нему, листай страницы [Q], покупай цифрами.',
    lines: [
      ['wrench', `*Инструмент*: до ${tools.max} уровня, каждый чинит на ${pct(tools.boost)} быстрее. Прокачанный могут украсть.`],
      ['garage', `*Сервис*: третий бокс ${cost('bays')}, место в очереди ${cost('queue')}, вывеска ${cost('sign')} (больше клиентов).`],
      ['generator', `*Защита сервиса*: генератор ${cost('generator')} (свет не вырубить), крепкий сейф ${cost('vault')}, сирена ${cost('siren')} (патруль приезжает раньше), камера ${cost('camera')}.`],
      ['nitro', `*Машина*: нитро ${cost('nitro')}, мотор ${cost('motor')}, шины ${cost('tires')} (быстрее по траве, гвозди не страшны), броня ${cost('armor')}, усиленные болты ${cost('bolts')}.`],
      ['magnet', `*Оружие на машину*, одно на выбор: краска ${cost('paint')}, магнит ${cost('magnet')}, гвозди ${cost('nails')}.`],
    ],
    tip: `Цены для раунда на ${GAME.roundSeconds / 60} минут. В долгом раунде прокачка дороже.`,
  },
  {
    icon: 'alarm', title: 'Подлянки', lead: 'Приди в чужой сервис с пустыми руками и держи клавишу. Если хозяин толкнёт, всё сорвётся.',
    lines: [
      ['scanner', `*Кража* [E] ${prank.steal} с. Инструмент твой. Второй такой же на своей стойке ускоряет ремонт на ${pct(GAME.spareBoost - 1)}.`],
      ['jack', `*Поломка* [F] ${prank.break} с. Хозяин будет чинить инструмент ${prank.fix} с.`],
      ['queue', `*Переманить клиента* [E] ${prank.poach} с у чужой машины, которую ещё не начали чинить. Нужно место в своей очереди.`],
      ['lock', `*Табличка «Закрыто»* [E] ${prank.close} с у входа. Клиенты не едут до ${prank.closedFor} с.`],
      ['bulb', `*Щиток* [E] ${GAME.blackout.hold} с на наружной стене. ${GAME.blackout.lasts} с без света, ремонт вдвое медленнее.`],
      ['phone', `*Телефон* на площади [E] ${GAME.phone.hold} с. К самому богатому сопернику едет лжеклиент: он не заплатит.`],
      ['bolt', `*Болты* [F] ${RIDE.loosen} с у чужой машины. На скорости отвалится колесо.`],
    ],
    tip: 'Ключ украсть и сломать нельзя: заработать на масле можно всегда.',
  },
  {
    icon: 'canister', title: 'Свалка', lead: 'Кучи хлама рядом с магазином. Всё бесплатно: [1]–[7], по одному предмету в руки.',
    lines: [
      ['canister', `*Масло* [E]. Кто наступит, упадёт на ${GAME.puddle.stun} с, и ты тоже. Из машины льётся на [F].`],
      ['rats', '*Крысы* [E] в чужом сервисе. Клиенты едут туда реже, пока их не прогонят.'],
      ['trap', `*Капкан* [E]. Чужак упадёт на ${GAME.trap.stun} с и выронит предмет. Тебя не трогает.`],
      ['lock', `*Замок* [E] у своей стойки. Следующая кража или поломка на ${GAME.lock.delay} с дольше.`],
      ['spray', '*Баллончик* [E] у чужой машины. За неё заплатят половину и не дадут репутации.'],
      ['cracker', '*Петарда* [E] у машины в чужом боксе. Рванёт, когда хозяин начнёт чинить, и ремонт пойдёт с нуля.'],
      ['glue', `*Клей* [E] у чужого инструмента. Отдирать его ${GAME.glue.tear} с.`],
    ],
    tip: `Украли инструмент? Замену бесплатно находят здесь же: держи [E] ${num(prank.replace)} с с пустыми руками.`,
  },
  {
    icon: 'armor', title: 'Как защищаться', lead: 'У каждой подлянки есть ответ. Чинить последствия нужно с пустыми руками, если не сказано иное.',
    lines: [
      ['target', `*Толчок* [Пробел]. Сбивает с ног на ${CONFIG.push.stun} с, выбивает предмет и часть денег. Потом ${CONFIG.push.immunity} с повторно не сбить.`],
      ['wrench', `*Сломали инструмент*: [E] у стойки, ${prank.fix} с. *Приклеили*: отдери на [E].`],
      ['rats', `*Крысы*: [E], ${gadget.chase} с. *Лужа* [E], ${gadget.clean} с. *Капкан* [E], ${gadget.disarm} с.`],
      ['bulb', `*Нет света*: [E] у щитка снаружи, ${GAME.blackout.fix} с. *Закрыто*: [E] у таблички, ${prank.open} с.`],
      ['cracker', `*Петарда или лжеклиент*: [F] у машины в боксе, ${num(GAME.cracker.inspect)} с. *Краска*: тоже [F], ${GAME.spray.wash} с.`],
      ['camera', `*Камера* ${cost('camera')}: поставь на [E] у задней стены. Предупредит, даже когда ты под капотом.`],
      ['police', `*Патруль* приезжает сам после ${patrol.pranks} подлянок за ${patrol.window} с и ${patrol.duty} с никого не пускает к тебе.`],
    ],
  },
  {
    icon: 'nitro', title: 'Своя машина', lead: 'Стоит у твоего сервиса. Почти втрое быстрее бега, но едущую машину видно всем.',
    lines: [
      ['limo', '[E] сесть и выйти. По траве медленнее, в сервис заехать нельзя. Предмет в руках остаётся с тобой.'],
      ['target', 'На скорости сбивает пеших. Сильный таран выбивает предмет у другого водителя, если нет брони.'],
      ['bolt', `[F] у своей машины проверяет болты, ${num(RIDE.check)} с. Отвалилось колесо: [E], ${RIDE.rebolt} с.`],
      ['nitro', `Нитро [Shift]: рывок на ${num(RIDE.nitro.tank)} с, бак наполняется ${RIDE.nitro.refill} с.`],
      ['paint', `*Краска* залепит сопернику экран на ${weapons.paint} с.`],
      ['magnet', '*Магнит* вырвет предмет из рук соперника впереди.'],
      ['nails', `*Гвозди* сыплются сзади: вдвое медленнее на ${weapons.nailed} с. Хорошие шины не пробить.`],
    ],
  },
  {
    icon: 'limo', title: 'Золотой лимузин', lead: `Несколько раз за раунд у магазина глохнет лимузин. Это самый большой заказ: от $${limo.pay[0]} до $${limo.pay.at(-1)}.`,
    flow: [['nitro', 'Подъедь на машине'], ['magnet', 'Держи E: подцепи'], ['garage', 'Дотащи до рамки'], ['wrench', 'Выйди и чини']],
    lines: [
      ['clock', `Предупредят за ${limo.warn} с. Стрелка у края экрана покажет, где он.`],
      ['garage', 'Тащи в *жёлтую рамку у своего сервиса*. Выйди на [E] и встань рядом с лимузином.'],
      ['wrench', `Держи [E] ${limo.repair} с. Инструмент не нужен.`],
      ['star', `Каждый следующий дороже. Плюс +${limo.rating} к репутации.`],
      ['alarm', `Чужой лимузин можно отбить: протарань тягач или отцепи трос пешком, [E] ${num(limo.unhook)} с.`],
      ['gear', 'Прогресс ремонта остаётся на лимузине: угнать можно и почти готовый.'],
    ],
  },
  {
    icon: 'pick', title: 'Взлом сейфа', lead: `Если в чужом сейфе хотя бы $${heist.min}, его можно вскрыть. Руки должны быть пустые или с отмычками.`,
    flow: [['safe', 'Держи E у сейфа'], ['target', 'Жми E в зелёной зоне'], ['cash', 'Копи добычу'], ['flag', 'Вовремя отойди']],
    lines: [
      ['target', `*${heist.share.length} ступеней.* Стрелка проходит шкалу один раз за ступень. Дальше зона уже, а стрелка быстрее.`],
      ['cash', `Первая ступень даёт ${pct(heist.share[0])} сейфа, последняя ${pct(heist.share.at(-1)!)}. Пройдёшь все, заберёшь всё.`],
      ['flag', '*Просто отойди от сейфа*, чтобы унести набранное.'],
      ['cuffs', `Промахнулся или не нажал: добыча вернётся, а тебя повяжут на ${heist.arrest} с.`],
      ['lock', `После взлома сейф ${heist.guard} с не вскрыть. Отмычки расширяют зону, крепкий сейф сужает.`],
    ],
  },
  {
    icon: 'slot', title: 'Казино', lead: 'Два автомата у боковых стен магазина.',
    flow: [['cash', `Ставка $${casino.min}–${casino.max}`], ['slot', 'Держи E'], ['crown', `До ×${casino.prizes.at(-1)!.times}`]],
    lines: [
      ['wrench', `Три ключа: *×${casino.prizes[0].times}*, шанс ${pct(casino.prizes[0].chance)}.`],
      ['wheel', `Три колеса: *×${casino.prizes[1].times}*, шанс ${pct(casino.prizes[1].chance)}.`],
      ['limo', `Три лимузина: *×${casino.prizes[2].times}*, шанс ${pct(casino.prizes[2].chance)}.`],
      ['money', `Остальные ${pct(1 - casino.prizes.reduce((sum, p) => sum + p.chance, 0))} ставок проигрывают.`],
      ['alarm', 'Пока крутишь, соперников не видно, как при ремонте.'],
      ['gear', `Подкрути автомат: [F] ${casino.rig} с с пустыми руками. Следующая чужая ставка проиграет и достанется тебе.`],
    ],
    tip: 'Автомат изредка дымит? Его подкрутили.',
  },
  {
    icon: 'flag', title: 'Гонка, VIP и задания', lead: 'Город сам подбрасывает способы заработать.',
    lines: [
      ['flag', `*Гонка.* За ${race.warn} с до старта садись в машину. Начни с любых ворот, дальше по стрелкам. Призы $${race.prizes.join(', $')}.`],
      ['vip', `*VIP* ждёт на площади. Кто первым удержит [E] ${num(vip.hold)} с, к тому он и поедет. Платит *×${vip.times}*. Нужно место в очереди.`],
      ['contract', `*Тайное задание* видно слева под зачётом, на него ${GAME.contract.limit} с. Соперники о нём не знают.`],
      ['crown', `*Награда за лидера.* Если кто-то оторвался на $${GAME.bounty.lead}, у него появится метка $${GAME.bounty.pay}: столько платят за каждую подлянку ему.`],
    ],
  },
  {
    icon: 'moon', title: 'Ночь, погода и рынок', lead: 'День сменяется ночью несколько раз за раунд. Значок рядом с таймером показывает, что сейчас.',
    lines: [
      ['target', `Пешего соперника видно только ближе ${SIGHT} м, ночью ближе ${Math.round(SIGHT * day.sight)} м. Под фонарём и в свете фар его видно дальше.`],
      ['cash', `Ночью ремонт дороже на ${pct(day.pay - 1)}.`],
      ['rain', '*Дождь*: машины скользят. *Туман*: видно хуже.'],
      ['market', '*Чёрный рынок* открывается ночью в лесу, каждый раз на случайной поляне.'],
      ['skunk', `*Скунс* ${cost('skunk')}: [E] в чужом сервисе. Очередь разбежится, ${GAME.skunk.lasts} с никто не приедет.`],
      ['pick', `*Отмычки* ${cost('pick')}: сейф вскрывать легче.`],
      ['box', `*Коробка* ${cost('box')}: пока несёшь её, соперники видят просто коробку.`],
    ],
  },
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...children: (Node | string)[]) {
  const made = document.createElement(tag);
  if (cls) made.className = cls;
  made.append(...children);
  return made;
}
const rich = (text: string) => text.split(/(\[[^\]]+\]|\*[^*]+\*)/).filter(Boolean).map((part) =>
  part[0] === '[' ? el('kbd', '', part.slice(1, -1)) : part[0] === '*' ? el('b', '', part.slice(1, -1)) : part);

/** Слайды «Как играть»: оглавление, слайд и листание. Возвращает функцию, которая листает на step. */
export function createGuide(topics: HTMLElement, slide: HTMLElement, count: HTMLElement, prev: HTMLButtonElement, next: HTMLButtonElement) {
  let now = 0;
  const tabs = SLIDES.map((s, i) => {
    const tab = el('button', '', icon(s.icon), el('span', '', s.title));
    tab.title = s.title;
    tab.addEventListener('click', () => show(i));
    return tab;
  });
  topics.append(...tabs);
  function show(i: number) {
    now = Math.max(0, Math.min(SLIDES.length - 1, i));
    const s = SLIDES[now]!;
    tabs.forEach((tab, at) => { if (at === now) tab.setAttribute('aria-current', 'true'); else tab.removeAttribute('aria-current'); });
    tabs[now]!.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const page = el('div', 'page', el('h2', '', s.title), el('p', 'lead', ...rich(s.lead)));
    if (s.flow) page.append(el('ol', 'flow', ...s.flow.map(([picture, text]) => el('li', '', icon(picture), el('span', '', text)))));
    page.append(el('ul', 'facts', ...s.lines.map(([picture, text]) => el('li', '', icon(picture), el('span', '', ...rich(text))))));
    if (s.tip) page.append(el('p', 'tip', ...rich(s.tip)));
    slide.replaceChildren(page);
    slide.scrollTop = 0;
    count.textContent = `${now + 1} из ${SLIDES.length}`;
    prev.disabled = now === 0;
    next.disabled = now === SLIDES.length - 1;
  }
  prev.addEventListener('click', () => show(now - 1));
  next.addEventListener('click', () => show(now + 1));
  show(0);
  return (step: number) => show(now + step);
}
