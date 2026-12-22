/* Ausrüstung aus der Bude: zehn Stücke, manche als bessere Fassung eines anderen. Bezahlt wird mit Keksen. */

export interface ItemStats {
  dry?: number;
  regen?: number;
  guard?: number;
  arm?: number;
  /** Wurftempo in Prozent. */
  rate?: number;
  craft?: number;
  puste?: number;
  pusteRegen?: number;
  /** Fähigkeiten so viel Prozent schneller wieder bereit. */
  haste?: number;
  speed?: number;
  sight?: number;
  /** Kekse je Sekunde. */
  cookies?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  /** Voller Preis; wer die Vorstufe trägt, zahlt nur die Differenz. */
  price: number;
  from?: string;
  text: string;
  stats: ItemStats;
}

export const ITEMS: readonly ItemDef[] = [
  { id: 'muetze', name: 'Bommelmütze', price: 300, text: '+110 Trockenheit, +8 Schutz', stats: { dry: 110, guard: 8 } },
  { id: 'pudelmuetze', name: 'Dicke Pudelmütze', price: 800, from: 'muetze', text: '+260 Trockenheit, +22 Schutz', stats: { dry: 260, guard: 22 } },
  { id: 'handschuhe', name: 'Dicke Handschuhe', price: 300, text: '+11 Wurfkraft', stats: { arm: 11 } },
  { id: 'wurfarm', name: 'Goldener Wurfarm', price: 850, from: 'handschuhe', text: '+28 Wurfkraft, wirft 18 % schneller', stats: { arm: 28, rate: 18 } },
  { id: 'schal', name: 'Wollschal', price: 350, text: '+90 Trockenheit, trocknet 4 je Sekunde', stats: { dry: 90, regen: 4 } },
  { id: 'schuhe', name: 'Rutschschuhe', price: 300, text: '+0,35 m/s Lauftempo', stats: { speed: 0.35 } },
  { id: 'schlitten', name: 'Schlitten', price: 750, from: 'schuhe', text: '+0,7 m/s Lauftempo, +100 Trockenheit', stats: { speed: 0.7, dry: 100 } },
  { id: 'thermos', name: 'Thermoskanne', price: 350, text: '+35 Puste, +1,2 Puste je Sekunde, +14 Geschick', stats: { puste: 35, pusteRegen: 1.2, craft: 14 } },
  { id: 'kessel', name: 'Punschkessel', price: 950, from: 'thermos', text: '+60 Puste, +2,2 je Sekunde, +48 Geschick, Fähigkeiten 10 % früher bereit', stats: { puste: 60, pusteRegen: 2.2, craft: 48, haste: 10 } },
  { id: 'laterne', name: 'Laterne', price: 300, text: '3 m weitere Sicht, +10 Geschick', stats: { sight: 3, craft: 10 } },
  { id: 'keksdose', name: 'Keksdose', price: 350, text: '+50 Trockenheit, 1 Keks je Sekunde extra', stats: { dry: 50, cookies: 1 } },
];

export const ITEM_SLOTS = 6;
export const itemIndex = (id: string): number => ITEMS.findIndex((i) => i.id === id);
export const itemOf = (index: number): ItemDef | undefined => ITEMS[index];
/** Beim Zurückgeben gibt es 60 % der Kekse. */
export const SELL_SHARE = 0.6;

/** Preis mit der besten Vorstufe im Beutel; `slot` ist der Platz der Vorstufe oder −1. */
export function priceFor(items: readonly number[], index: number): { price: number; slot: number } {
  const def = ITEMS[index];
  if (!def) return { price: Infinity, slot: -1 };
  const slot = def.from ? items.indexOf(itemIndex(def.from)) : -1;
  return { price: def.price - (slot >= 0 ? ITEMS[itemIndex(def.from!)]!.price : 0), slot };
}
