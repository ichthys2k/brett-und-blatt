/*
 * Was Bauen im Gelände kostet und woher es kommt (#2577). Bezahlt wird der Reihe nach aus dem Baulager des Platzes, dem Beutel der
 * bauenden Person und den Lagern auf dem Platz, danach aus Baulager und Lagern der Plätze in der Nachbarschaft (`around`). Das Baulager ist der Bestand, den der Rechenkern je Ort ohnehin führt und sichert:
 * Dorthin legt man seinen Beutel ab, und dorthin geht beim Abreißen und Zurücknehmen der volle Preis. Nur ganze Zahlen und feste
 * Reihenfolgen, damit in der Gruppe jedes Gerät dasselbe abbucht. Rein, ohne React, three und DOM.
 */
import { STUFEN, type Stufe, type StufeNr } from '../fuhren';
import { FAR_SOURCES } from '../hill';
import { BUILDING, BUILDINGS, TERRAIN_COSTS, WARES, changeStock, isHandover, putInStore, storeRoom, takeFromStore, takeOutStore, type Site, type WareId } from '@brett-und-blatt/fabrik';

/** Der Beutel einer Person. `key` ist der Schlüssel der Ware. */
export interface Purse {
  count(key: string): number;
  /** Nimmt höchstens `n` heraus und sagt, wie viele es waren. */
  take(key: string, n: number): number;
  /** Legt höchstens `n` hinein, so viel Platz ist, und sagt, wie viele es waren. Ohne Angabe kann man nichts herausnehmen. */
  give?(key: string, n: number): number;
  /** Öffentliche Stadt: Aus welchen Lagern darf diese Person nehmen? Ohne Angabe aus allen. */
  mine?(site: Site, store: number): boolean;
  /** Öffentliche Stadt, nur fürs Anzeigen: der eigene Teil des Baulagers. Beim Rechnen liegt er schon im Bestand (`shares.ts`). */
  stock?(site: Site): readonly number[];
}
/** Solange der Beutel noch lädt. */
export const NO_PURSE: Purse = { count: () => 0, take: () => 0 };

/** Häuser je Art und Bahnfelder: was ein Zug gebaut oder weggenommen hat. Bahnen sind kostenlos. */
export interface Bill {
  houses: readonly (readonly [type: number, n: number])[];
  belts: number;
}
export type Price = readonly (readonly [ware: WareId, n: number])[];

/**
 * Startwerte, wo der Techbaum (`techbaum.ts`) noch nicht passt: Steinmetz und Stapelplatz kommen beim Bauen vor dem ersten Brett,
 * und Ziegel, Balken und Zahnräder lassen sich im Gelände noch nirgends herstellen.
 */
const HILL_PRICES: Readonly<Record<number, Readonly<Record<string, number>>>> = {
  [BUILDING['stack-yard']]: { wood: 10 },
  [BUILDING.stonemason]: { wood: 10, limestone: 10 },
  [BUILDING.crusher]: { board: 20, ashlar: 10 },
  [BUILDING['undershot-wheel']]: { wood: 10, board: 10 },
  [BUILDING['trading-post']]: { wood: 20 },
  // Was aus dem Kupfer eine Glocke macht (D8).
  [BUILDING['charcoal-pile']]: { wood: 10 },
  [BUILDING['copper-works']]: { board: 20, ashlar: 20 },
  [BUILDING.foundry]: { board: 30, ashlar: 30 },
  // Wasserwege (T5).
  [BUILDING.landing]: { board: 20 },
  // Was aus Harz, Bambus und Kautschuk Flugblätter, Gerüste und Riemen macht (D8).
  [BUILDING['rag-collector']]: { wood: 20 },
  [BUILDING['flax-field']]: { wood: 20 },
  [BUILDING.pasture]: { wood: 20 },
  [BUILDING['paper-mill']]: { board: 20, ashlar: 10 },
  [BUILDING['print-shop']]: { board: 20, ashlar: 10 },
  [BUILDING.retort]: { ashlar: 30 },
  [BUILDING['ink-kitchen']]: { board: 10, ashlar: 20 },
  [BUILDING.ropery]: { board: 20 },
  [BUILDING['scaffold-works']]: { board: 30, ashlar: 10 },
  [BUILDING['spinning-room']]: { board: 20 },
  [BUILDING.loom]: { board: 20 },
  [BUILDING['belt-maker']]: { board: 30, ashlar: 20 },
  // Quellen auf selbst angelegten Plätzen: Was man bis dorthin tragen kann, ohne Waren, die es im Gelände noch nicht gibt.
  ...Object.fromEntries(FAR_SOURCES.map((type) => [type, { wood: 20 }])),
};
const wareOf = (key: string): WareId => WARES.find((w) => w.key === key)!.id;

export function priceOf(type: number): Price {
  const b = BUILDINGS[type]!;
  const own = HILL_PRICES[type] ?? (TERRAIN_COSTS as Readonly<Record<string, Readonly<Record<string, number>>>>)[b.key];
  return own ? Object.entries(own).map(([key, n]) => [wareOf(key), n] as const) : b.cost;
}

/** Was es kostet, ein Lasttier auf diese Stufe aufzuwerten. */
export function upgradePrice(stufe: StufeNr): Price {
  const { preis = {} }: Stufe = STUFEN[stufe];
  return Object.entries(preis).map(([key, n]) => [wareOf(key), n] as const);
}

function sum(bill: Bill): Price {
  const total = new Map<WareId, number>();
  for (const [type, n] of bill.houses) for (const [ware, each] of priceOf(type)) total.set(ware, (total.get(ware) ?? 0) + each * n);
  return [...total].sort(([a], [b]) => a - b);
}

/** Was auf einem Band über den Rand wartet, gehört zu keinem Vorrat. */
const storesOf = (site: Site, purse: Purse) => [...site.buildings.values()].filter((b) => b.type.kind === 'store' && !isHandover(b.type) && (purse.mine?.(site, b.id) ?? true)).sort((a, b) => a.id - b.id);

const stockOf = (site: Site, purse: Purse | null): readonly number[] => purse?.stock?.(site) ?? site.stock;

/** Aus Baulagern und Lagern so vieler Meter rund um einen Platz wird mitbezahlt. */
export const NEAR_M = 128;

interface Spot {
  area: { corner: { x: number; z: number } };
  site: Site;
}

/**
 * Die anderen Plätze in der Nachbarschaft, die nächsten zuerst, bei gleichem Abstand die kleinere Kennung. Abstand in ganzen
 * Metern ohne Wurzel (der größere Abstand der Kachelecken), damit jedes Gerät dieselbe Reihe bildet.
 */
export function around(works: { hills: readonly Spot[] }, here: Spot['area']): Site[] {
  const far = ({ area }: Spot): number => Math.max(Math.abs(area.corner.x - here.corner.x), Math.abs(area.corner.z - here.corner.z));
  return works.hills
    .filter((spot) => far(spot) > 0 && far(spot) <= NEAR_M)
    .sort((a, b) => far(a) - far(b) || a.site.id - b.site.id)
    .map((spot) => spot.site);
}

/** Was in Baulager und Lagern dieses Platzes für `purse` liegt. */
const there = (site: Site, purse: Purse, ware: WareId): number =>
  Math.max(0, stockOf(site, purse)[ware]!) + storesOf(site, purse).reduce((n, b) => n + b.input[ware]!, 0);

/** Was in den Lagern auf dem Platz liegt, aus denen `purse` nehmen darf, je Ware zusammengezählt. */
export function stored(site: Site, purse: Purse = NO_PURSE): { stores: number; goods: Price } {
  const stores = storesOf(site, purse);
  const goods = WARES.map((w) => [w.id, stores.reduce((n, b) => n + b.input[w.id]!, 0)] as const).filter(([, n]) => n > 0);
  return { stores: stores.length, goods };
}

/** So viel ist auf diesem Platz für `purse` da, mit `near` samt den Plätzen ringsum. */
export const available = (site: Site, purse: Purse, ware: WareId, near: readonly Site[] = []): number =>
  near.reduce((n, other) => n + there(other, purse, ware), purse.count(WARES[ware]!.key) + there(site, purse, ware));

/** Was die Plätze ringsum hergeben, je Ware zusammengezählt. */
export const nearby = (near: readonly Site[], purse: Purse = NO_PURSE): Price =>
  WARES.map((w) => [w.id, near.reduce((n, site) => n + there(site, purse, w.id), 0)] as const).filter(([, n]) => n > 0);

export const list = (parts: readonly string[]): string => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} und ${parts.at(-1)!}` : parts.join(''));
export const goodsText = (price: Price): string => list(price.map(([ware, n]) => `${n} ${WARES[ware]!.name}`));

/** Was für die Rechnung noch fehlt, in Worten; `null` = alles da. */
export const lacking = (site: Site, purse: Purse, bill: Bill, near: readonly Site[] = []): string | null => lackingGoods(site, purse, sum(bill), near);

export function lackingGoods(site: Site, purse: Purse, price: Price, near: readonly Site[] = []): string | null {
  const open = price.map(([ware, n]) => [ware, n - available(site, purse, ware, near)] as const).filter(([, n]) => n > 0);
  return open.length === 0 ? null : `Es ${open.length === 1 && open[0]![1] === 1 ? 'fehlt' : 'fehlen'} noch ${goodsText(open)}.`;
}

/** Bucht ab. Nur, wenn nach `lacking` nichts fehlt. */
export const charge = (site: Site, purse: Purse, bill: Bill, near: readonly Site[] = []): void => pay(site, purse, sum(bill), near);

/** Wie `charge`, nur nach `lackingGoods`. */
export function pay(site: Site, purse: Purse, price: Price, near: readonly Site[] = []): void {
  for (const [ware, n] of price) {
    let open = n - fromYard(site, ware, n);
    if (open > 0) open -= purse.take(WARES[ware]!.key, open);
    open -= fromStores(site, ware, open, purse);
    for (const other of near) {
      if (open <= 0) break;
      open -= fromYard(other, ware, open);
      open -= fromStores(other, ware, open, purse);
    }
  }
}

/** Nimmt höchstens `n` aus dem Baulager und sagt, wie viele es waren. */
function fromYard(site: Site, ware: WareId, n: number): number {
  const taken = Math.min(n, Math.max(0, site.stock[ware]!));
  if (taken > 0) changeStock(site, ware, -taken);
  return taken;
}

/** Nimmt höchstens `n` aus den Lagern, aus denen `purse` nehmen darf, und sagt, wie viele es waren. */
function fromStores(site: Site, ware: WareId, n: number, purse: Purse): number {
  let open = n;
  for (const store of storesOf(site, purse)) if (open > 0) open -= takeFromStore(site, store.id, ware, open);
  return n - open;
}

/** Nimmt höchstens `n` einer Ware aus dem Baulager und den Lagern des Platzes, aus denen `purse` nehmen darf. */
export function withdraw(site: Site, ware: WareId, n: number, purse: Purse = NO_PURSE): void {
  fromStores(site, ware, n - fromYard(site, ware, n), purse);
}

/** Legt den vollen Preis ins Baulager. */
export function refund(site: Site, bill: Bill): void {
  for (const [ware, n] of sum(bill)) changeStock(site, ware, n);
}

/** Alles, was irgendein Haus kostet. */
const USEFUL: readonly WareId[] = [...new Set(BUILDINGS.flatMap((b) => priceOf(b.id).map(([ware]) => ware)))].sort((a, b) => a - b);

/** Was vom Beutel im Baulager landen würde. */
export const unloadable = (purse: Purse): Price => USEFUL.map((ware) => [ware, purse.count(WARES[ware]!.key)] as const).filter(([, n]) => n > 0);

/** Legt das Baumaterial aus dem Beutel ins Baulager; `null` oder warum nichts daraus wurde. */
export function unload(site: Site, purse: Purse): string | null {
  const goods = unloadable(purse);
  if (goods.length === 0) return 'In deinem Beutel ist kein Baumaterial.';
  for (const [ware, n] of goods) changeStock(site, ware, purse.take(WARES[ware]!.key, n));
  return null;
}

/** Baulager (`id` 0) oder Lagerhaus, das eine Person von Hand füllt oder leert. */
export interface Stow {
  id: number;
  ware: WareId;
  n: number;
}

const NOT_HERE = 'Dieses Lager gibt es nicht mehr.';

/** Umräumen vom Beutel ins Lager: bewegt, was da ist und passt. `null` oder warum gar nichts ging. Zählt nirgends als geliefert. */
export function stow(site: Site, purse: Purse, { id, ware, n }: Stow): string | null {
  const { key, name } = WARES[ware]!;
  const store = id === 0 ? null : site.buildings.get(id);
  if (id !== 0 && (store?.type.kind !== 'store' || isHandover(store.type))) return NOT_HERE;
  if (store && store.filter >= 0 && store.filter !== ware) return `In dieses Lager kommt nur ${WARES[store.filter]!.name}.`;
  const room = id === 0 ? n : storeRoom(site, id, ware);
  if (room <= 0) return 'Dieses Lager ist voll.';
  const taken = purse.take(key, Math.min(n, room));
  if (taken <= 0) return `In deinem Beutel ist kein ${name}.`;
  if (id === 0) changeStock(site, ware, taken);
  else putInStore(site, id, ware, taken);
  return null;
}

/** Umräumen aus einem Lagerhaus in den Beutel. Aus dem Baulager geht nichts heraus (nur durch Bauen). */
export function fetchGoods(site: Site, purse: Purse, { id, ware, n }: Stow): string | null {
  const store = site.buildings.get(id);
  if (store?.type.kind !== 'store' || isHandover(store.type)) return NOT_HERE;
  const have = Math.min(n, store.input[ware] ?? 0);
  if (have <= 0) return `Davon ist hier nichts mehr.`;
  const given = purse.give?.(WARES[ware]!.key, have) ?? 0;
  if (given <= 0) return 'Dein Beutel ist voll.';
  takeOutStore(site, id, ware, given);
  return null;
}

/** Was für `purse` im Baulager liegt. */
export const stocked = (site: Site, purse: Purse | null = null): Price => stockOf(site, purse).map((n, ware) => [ware, n] as const).filter(([, n]) => n > 0);
