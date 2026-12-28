/**
 * Der Beutel: was die Figur bei sich trägt. Stoffe zählen in Einheiten (25 = 1 Ware), damit beim Graben auch der Rest unter
 * einer Ware erhalten bleibt; Waren zählen in Stück nach der Nummer des Fabrikkatalogs. Wie viel hineinpasst, entscheidet, wer führt.
 */
import { WARES, type WareId } from '@brett-und-blatt/fabrik';
import { isMaterial, type LooseLayer, type MaterialId } from '@brett-und-blatt/gelaende';

/** Nummer → Menge, aufsteigend nach Nummer und ohne Nullen. */
export type Tally = readonly (readonly [id: number, amount: number])[];

export interface Bag {
  readonly materials: Tally;
  readonly wares: Tally;
}

export const EMPTY_BAG: Bag = { materials: [], wares: [] };

export const amountOf = (tally: Tally, id: number): number => tally.find(([n]) => n === id)?.[1] ?? 0;

export function change(tally: Tally, id: number, by: number): Tally {
  const amount = amountOf(tally, id) + by;
  if (!Number.isSafeInteger(by) || !Number.isSafeInteger(amount) || amount < 0) throw new Error('Ungültige Menge im Beutel');
  const rest = tally.filter(([n]) => n !== id);
  return amount === 0 ? rest : [...rest, [id, amount] as const].sort(([a], [b]) => a - b);
}

/** Zählt Mengen dazu, etwa die Ausbeute eines Stichs. */
export const addTally = (tally: Tally, more: readonly LooseLayer[]): Tally => more.reduce((sum, [id, amount]) => change(sum, id, amount), tally);

/** Legt hinein, was `DigSite.apply` beim Graben zurückgibt. */
export const putDug = (bag: Bag, dug: readonly LooseLayer[]): Bag => ({ ...bag, materials: addTally(bag.materials, dug) });

/** Ändert einen Stoff um `units` Einheiten; mehr herausnehmen, als da ist, geht nicht. */
export function changeMaterial(bag: Bag, material: MaterialId, units: number): Bag {
  if (!isMaterial(material)) throw new Error(`Unbekannter Stoff ${material}`);
  return { ...bag, materials: change(bag.materials, material, units) };
}

export function changeWare(bag: Bag, ware: WareId, n: number): Bag {
  if (!WARES[ware]) throw new Error(`Unbekannte Ware ${ware}`);
  return { ...bag, wares: change(bag.wares, ware, n) };
}

/** Prüft nur die Form; welche Nummern gelten, weiß der Aufrufer. */
export function tally(v: unknown): v is Tally {
  return Array.isArray(v) && v.every((row: unknown, n) => Array.isArray(row) && row.length === 2 && row.every(Number.isSafeInteger)
    && row[0] >= 0 && row[1] >= 1 && (n === 0 || (v as Tally)[n - 1]![0] < row[0]));
}

/** `unknown`: heil, aber mit einer Nummer, die erst eine neuere App kennt. */
export function checkBag(v: unknown): 'ok' | 'unknown' | 'broken' {
  if (typeof v !== 'object' || v === null) return 'broken';
  const { materials, wares } = v as Partial<Bag>;
  if (!tally(materials) || !tally(wares)) return 'broken';
  return materials.every(([id]) => isMaterial(id)) && wares.every(([id]) => WARES[id]) ? 'ok' : 'unknown';
}
