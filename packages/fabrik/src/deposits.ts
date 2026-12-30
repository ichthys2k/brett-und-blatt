/**
 * Vorkommen: begrenzte oder nachwachsende Mengen einer Ware auf Feldern des Orts. Welche Waren ein Ort nur aus Vorkommen hergibt,
 * sagt `SiteSpec.mined`; ohne diese Angabe sind Quellen unbegrenzt wie bisher.
 *
 * Eine Quelle zählt zu dem Vorkommen ihrer Ware, das unter ihr liegt oder an einer Kante an sie grenzt; bei mehreren gilt das mit
 * der kleinsten Kennung. Am Anfang ihrer Arbeit nimmt sie sich, was sie danach abgibt. Reicht es nicht, steht sie.
 *
 * Nachwachsen folgt dem Takt: In jedem Takt, der durch `grow` teilbar ist, kommt vor allem anderen eine Ware dazu, bis `limit`.
 * Gerechnet wird das erst, wenn jemand nachsieht (`amountAt`), ein Wald kostet also keine Rechenzeit.
 *
 * Restader: Ein Vorkommen, das nicht nachwächst, gibt mit `rest` auch leer noch ganz langsam weiter. In jedem Takt, der durch
 * `rest` teilbar ist, kommt vor allem anderen eine Ware dazu, aber nur, wenn nichts mehr da ist.
 *
 * Halden (D6): Ein Vorkommen der Ware Erde ohne Nachwachsen ist eine Halde. Eine Kippe schüttet Erde von der Bahn darauf, bis
 * `limit` erreicht ist, ein Erdlader nimmt sie wieder herunter, bis nichts mehr da ist; die Zuordnung ist dieselbe wie beim Abbauen und gilt an jedem Ort.
 *
 * Die Mengen liefert die Geländeschicht (`putDeposit`, `changeDeposit`); was Gebäude abgebaut haben, liest sie an `mined` ab.
 */
import { WARE, WARES } from './catalog';
import { schedule, wake } from './site';
import type { BuildingNode, Site } from './site';
import { TICKS_PER_SECOND } from './types';
import type { BuildingKind, CellKey, Tick, WareId } from './types';

/** Vorkommen, wie es von außen kommt. */
export interface DepositSpec {
  id: number;
  ware: WareId;
  cells: readonly CellKey[];
  /** Waren, die noch da sind, höchstens `limit`. */
  amount: number;
  limit: number;
  /** Alle so viele Takte wächst eine Ware nach, in ganzen Sekunden (durch 20 teilbar). 0 = nie. */
  grow: Tick;
  /** Restader: Ist es leer, kommt alle so viele Takte eine Ware, in ganzen Sekunden. Ohne Angabe oder 0 = nie. Nur mit `grow` 0. */
  rest?: Tick;
}

export interface Deposit extends DepositSpec {
  rest: Tick;
  /** So viele Waren haben Gebäude insgesamt abgebaut. Sinkt nur, wenn jemand ein Gebäude mitten in der Arbeit abreißt. */
  mined: number;
  area: ReadonlySet<CellKey>;
  /** Bis zu diesem Takt ist das Nachwachsen in `amount` enthalten. */
  at: Tick;
  /** Tiefster und höchster Stand seit der letzten Marke von `catchup.ts`. */
  low: number;
  high: number;
}

/** `[Kennung, Ware, Menge, Grenze, Nachwachsen, abgebaut, Felder, Restader]`. Ohne Restader fehlt der letzte Eintrag. */
export type DepositRow = [id: number, ware: number, amount: number, limit: number, grow: number, mined: number, cells: readonly number[], rest?: number];

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 2 ** 31;

const validDeposit = (site: Pick<Site, 'width' | 'height'>, d: DepositSpec): boolean =>
  isCount(d.id) && d.id > 0 && WARES[d.ware] !== undefined && isCount(d.limit) && isCount(d.amount) && d.amount <= d.limit
  && isCount(d.grow) && d.grow % TICKS_PER_SECOND === 0
  && (d.rest === undefined || (isCount(d.rest) && d.rest % TICKS_PER_SECOND === 0 && (d.rest === 0 || d.grow === 0)))
  && Array.isArray(d.cells) && d.cells.length > 0 && d.cells.every((cell) => isCount(cell) && cell < site.width * site.height);

/** So oft ist etwas nachgewachsen, vom Takt nach `from` bis einschließlich `to`. */
export const growthBetween = (grow: Tick, from: Tick, to: Tick): number => (grow ? Math.floor(to / grow) - Math.floor(from / grow) : 0);

/** Menge zu diesem Takt, ohne etwas zu ändern. */
export const amountAt = (d: Deposit, tick: Tick): number =>
  d.rest && d.amount === 0 && growthBetween(d.rest, d.at, tick) > 0 ? Math.min(d.limit, 1) : Math.min(d.limit, d.amount + growthBetween(d.grow, d.at, tick));

/** Der Takt, in dem von selbst wieder genug für einen Arbeitsgang da sein kann, sonst 0. */
const refill = (d: Deposit, n: number): Tick => (d.grow && d.limit >= n ? d.grow : d.rest && n <= Math.min(d.limit, 1) ? d.rest : 0);

/** Schreibt das Nachwachsen bis zum Takt des Orts fest. */
export function settleDeposit(site: Site, d: Deposit): void {
  d.amount = amountAt(d, site.tick);
  d.at = site.tick;
  if (d.amount > d.high) d.high = d.amount;
}

function change(site: Site, d: Deposit, by: number): void {
  settleDeposit(site, d);
  d.amount = Math.min(d.limit, d.amount + by);
  if (d.amount < d.low) d.low = d.amount;
}

// ---------------------------------------------------------------- Gebäude und ihr Vorkommen

/** Waren je Arbeitsgang. Jede Quelle hat genau ein Produkt. */
export const bite = (b: BuildingNode): number => b.recipe!.outputs[0]![1];

/** Liegt das Vorkommen unter dem Gebäude oder an einer seiner Kanten? */
function touches(site: Site, d: Deposit, b: BuildingNode): boolean {
  const [x0, y0] = [b.at % site.width, Math.floor(b.at / site.width)];
  const { width, height } = b.type;
  for (let y = -1; y <= height; y++) {
    for (let x = -1; x <= width; x++) {
      if ((x < 0 || x === width) && (y < 0 || y === height)) continue;
      const [cx, cy] = [x0 + x, y0 + y];
      if (cx >= 0 && cy >= 0 && cx < site.width && cy < site.height && d.area.has(cy * site.width + cx)) return true;
    }
  }
  return false;
}

/** Halde: Erde, die nur durch Schütten mehr und nur durch Aufladen weniger wird. */
export const isHeap = (ware: number, grow: number, rest = 0): boolean => ware === WARE.soil && grow === 0 && rest === 0;

/** Von allen passenden Vorkommen am Gebäude das mit der kleinsten Kennung. */
function lowest(site: Site, b: BuildingNode, fits: (d: Deposit) => boolean): Deposit | null {
  let found: Deposit | null = null;
  for (const d of site.deposits.values()) if (fits(d) && (!found || d.id < found.id) && touches(site, d, b)) found = d;
  return found;
}

/** Schüttet oder lädt an einer Halde. */
const atHeap = (b: BuildingNode): boolean => b.type.kind === 'tip' || b.type.kind === 'scoop';

/** Sucht das Vorkommen einer Quelle oder die Halde von Kippe und Erdlader neu. */
export function linkDeposit(site: Site, b: BuildingNode): void {
  const { mined } = site.spec;
  b.mines = mined !== undefined && b.recipe !== null && b.recipe.inputs.length === 0 && mined.includes(b.recipe.outputs[0]![0]);
  if (atHeap(b)) b.deposit = lowest(site, b, (d) => isHeap(d.ware, d.grow, d.rest));
  else b.deposit = b.mines ? lowest(site, b, (d) => d.ware === b.recipe!.outputs[0]![0]) : null;
}

/** Nimmt einer Quelle die Ware für den nächsten Arbeitsgang aus dem Vorkommen. Ohne Vorkommen im Spiel gelingt es immer. */
export function dig(site: Site, b: BuildingNode): boolean {
  if (!b.mines) return true;
  const d = b.deposit;
  if (!d) return false;
  const n = bite(b);
  settleDeposit(site, d);
  if (d.amount < n) {
    const every = refill(d, n);
    if (every) schedule(site, b, (Math.floor(site.tick / every) + 1) * every);
    return false;
  }
  change(site, d, -n);
  d.mined += n;
  return true;
}

/** Schüttet eine Ware auf die Halde. `false`, wenn sie voll ist oder keine da ist. */
export function pile(site: Site, b: BuildingNode): boolean {
  const d = b.deposit;
  if (!d) return false;
  settleDeposit(site, d);
  if (d.amount >= d.limit) return false;
  d.amount++;
  if (d.amount > d.high) d.high = d.amount;
  // Auf der leeren Halde liegt wieder etwas: Das weckt die Erdlader.
  if (d.amount === 1) wakeLinked(site, d, 'scoop');
  return true;
}

/** Lädt eine Ware von der Halde. `false`, wenn sie leer ist oder keine da ist. */
export function unpile(site: Site, b: BuildingNode): boolean {
  const d = b.deposit;
  if (!d) return false;
  settleDeposit(site, d);
  if (d.amount <= 0) return false;
  const full = d.amount >= d.limit;
  change(site, d, -1);
  // Auf der vollen Halde ist wieder Platz: Das weckt die Kippen.
  if (full) wakeLinked(site, d, 'tip');
  return true;
}

/** Warum eine Kippe nichts annimmt: `missing` keine Halde daneben, `full` voll. `null`, wenn sie kann. */
export function tipTrouble(site: Site, b: BuildingNode): 'missing' | 'full' | null {
  if (b.type.kind !== 'tip') return null;
  const d = b.deposit;
  return !d ? 'missing' : amountAt(d, site.tick) >= d.limit ? 'full' : null;
}

/** Legt zurück, was eine Quelle für die abgebrochene Arbeit genommen hat. */
export function putBack(site: Site, b: BuildingNode): void {
  const d = b.deposit;
  if (!d) return;
  change(site, d, bite(b));
  d.mined -= bite(b);
  wakeLinked(site, d);
}

/** Weckt, wer an diesem Vorkommen schöpft oder darauf schüttet, mit `kind` nur Gebäude dieser Art. */
function wakeLinked(site: Site, d: Deposit, kind?: BuildingKind): void {
  for (const b of site.buildings.values()) if (b.deposit === d && (!kind || b.type.kind === kind)) wake(site, b);
}

/**
 * Warum eine Quelle nicht abbaut: `missing` kein Vorkommen ihrer Ware daneben, `empty` leer, `regrowing` leer, aber es wächst nach,
 * `rest` leer bis auf den Restader, sie wartet auf sein nächstes Stück. `null`, wenn es daran nicht liegt.
 */
export function depositTrouble(site: Site, b: BuildingNode): 'missing' | 'empty' | 'regrowing' | 'rest' | null {
  if (!b.mines || b.busyUntil >= 0) return null;
  const d = b.deposit;
  if (!d) return 'missing';
  if (amountAt(d, site.tick) >= bite(b)) return null;
  const every = refill(d, bite(b));
  return every === 0 ? 'empty' : every === d.grow ? 'regrowing' : 'rest';
}

// ---------------------------------------------------------------- Schnittstelle zum Gelände: Eingriffe zwischen zwei Takten

/** Legt ein Vorkommen an oder ersetzt es; `mined` zählt dabei weiter. `false`, wenn die Angaben nicht passen. */
export function putDeposit(site: Site, spec: DepositSpec, mined = site.deposits.get(spec.id)?.mined ?? 0): boolean {
  if (!validDeposit(site, spec) || !isCount(mined)) return false;
  const { id, ware, amount, limit, grow, rest = 0 } = spec;
  const cells = [...spec.cells];
  const old = site.deposits.get(id);
  const d: Deposit = { id, ware, cells, amount, limit, grow, rest, mined, area: new Set(cells), at: site.tick, low: amount, high: amount };
  site.deposits.set(id, d);
  for (const b of site.buildings.values()) {
    if (!(b.mines || atHeap(b)) || !((old && b.deposit === old) || touches(site, d, b))) continue;
    linkDeposit(site, b);
    wake(site, b);
  }
  return true;
}

export function removeDeposit(site: Site, id: number): boolean {
  const old = site.deposits.get(id);
  if (!old) return false;
  site.deposits.delete(id);
  for (const b of site.buildings.values()) {
    if (b.deposit !== old) continue;
    linkDeposit(site, b);
    wake(site, b);
  }
  return true;
}

/** Ändert die Menge, etwa weil jemand von Hand gräbt oder Erde nachrutscht. Bleibt zwischen 0 und `limit`; gibt die wirkliche Änderung. */
export function changeDeposit(site: Site, id: number, by: number): number {
  const d = site.deposits.get(id);
  if (!d || !Number.isInteger(by)) return 0;
  settleDeposit(site, d);
  const before = d.amount;
  change(site, d, Math.max(-before, by));
  // Mehr weckt die Quellen, weniger die Kippen auf einer vollen Halde.
  if (d.amount !== before) wakeLinked(site, d);
  return d.amount - before;
}

export const depositRows = (site: Site): DepositRow[] => [...site.deposits.values()].sort((a, b) => a.id - b.id)
  .map((d) => {
    const row: DepositRow = [d.id, d.ware, amountAt(d, site.tick), d.limit, d.grow, d.mined, d.cells];
    if (d.rest) row.push(d.rest);
    return row;
  });
