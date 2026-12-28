/** Wie viel in den Beutel passt. Stoffe zählen in Einheiten, eine Ware belegt so viel wie 1 m³ Erde. */
import { UNITS_PER_WARE, type MaterialId } from '@brett-und-blatt/gelaende';
import { amountOf, type Bag, type Tally } from '@brett-und-blatt/werkort';
import type { Choice } from './work';

/** Startwert, mit Kindern nicht erprobt. Karren und Bahn tragen später mehr. */
export const BAG_WARES = 20;
export const BAG_UNITS = BAG_WARES * UNITS_PER_WARE;

const total = (tally: Tally): number => tally.reduce((sum, [, n]) => sum + n, 0);

export const carriedUnits = (bag: Bag): number => total(bag.materials) + total(bag.wares) * UNITS_PER_WARE;
/** Nie negativ, auch wenn ein alter Stand mehr trägt, als heute hineinpasst. */
export const freeUnits = (bag: Bag): number => Math.max(0, BAG_UNITS - carriedUnits(bag));

/** Was man als Nächstes ausschüttet: die Wahl bleibt, solange davon etwas da ist, sonst gilt der zuletzt gegrabene Stoff. */
export const nextChoice = (bag: Bag, chosen: Choice | null, dug: MaterialId): MaterialId =>
  typeof chosen === 'number' && amountOf(bag.materials, chosen) > 0 ? chosen : dug;
