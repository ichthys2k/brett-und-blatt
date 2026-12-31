/*
 * Der Vorrat eines Bauplatzes für die Anzeige im Baumodus (#2577): was beim Bauen bezahlt werden kann (Baulager, Beutel, Lager;
 * dieselben Regeln wie `shared/cost.ts`) und was der Boden noch hergibt. Liest nur. Rein, ohne React, three und DOM.
 */
import { BUILDING, RECIPES, WARE, defaultRecipe, type Site, type WareId } from '@brett-und-blatt/fabrik';
import { FAR_SOURCES, type Hill } from './hill';
import { nearby, stocked, stored, unloadable, type Price, type Purse } from './shared/cost';

/** Ein Vorkommen. `amount` ist `null`, wo der ganze Boden daraus ist. */
export interface Ground {
  ware: WareId;
  amount: number | null;
  /** Wächst wieder nach. */
  grows: boolean;
}

export interface Supply {
  /** Ohne Beutel kostet Bauen nichts. */
  free: boolean;
  /** Öffentliche Stadt: Baulager und Lager zählen nur mit dem eigenen Teil. */
  own: boolean;
  yard: Price;
  /** Baumaterial im Beutel; es wird beim Bauen mit verbraucht. */
  bag: Price;
  /** Anzahl der Lager und was darin liegt. */
  stores: number;
  stored: Price;
  /** Baulager und Lager der Plätze ringsum (`shared/cost.ts`, `around`). */
  near: Price;
  ground: readonly Ground[];
  /** Die Quelle oder das offene Wasser auf dem Platz; `null`, wenn es keines gibt. */
  water: 'spring' | 'open' | null;
}

export function supplyOf(hill: Hill, purse: Purse | null, near: readonly Site[] = []): Supply {
  const { site } = hill;
  const store = stored(site, purse ?? undefined);
  const ground = new Map<WareId, Ground>();
  for (const type of [BUILDING.quarry, ...FAR_SOURCES]) {
    if (!hill.offers(type) || hill.needs(type) !== null) continue;
    const ware = RECIPES[defaultRecipe(type)]!.outputs[0]![0];
    ground.set(ware, { ware, amount: null, grows: false });
  }
  for (const d of [...site.deposits.values()].sort((a, b) => a.id - b.id)) {
    // Erde auf der Halde ist Abraum, kein Vorkommen.
    if (d.ware === WARE.soil) continue;
    const old = ground.get(d.ware);
    if (old?.amount === null) continue;
    ground.set(d.ware, { ware: d.ware, amount: (old?.amount ?? 0) + d.amount, grows: (old?.grows ?? false) || d.grow > 0 });
  }
  return {
    free: purse === null,
    own: purse?.stock !== undefined,
    yard: stocked(site, purse),
    bag: purse ? unloadable(purse) : [],
    stores: store.stores,
    stored: store.goods,
    near: purse ? nearby(near, purse) : [],
    ground: [...ground.values()],
    water: hill.water.length === 0 ? null : hill.intake === null ? 'open' : 'spring',
  };
}

/** Was fürs Bauen zusammen da ist: Baulager, Beutel und Lager. */
export function usable({ yard, bag, stored: inStores, near }: Supply): Price {
  const sum = new Map<WareId, number>();
  for (const [ware, n] of [...yard, ...bag, ...inStores, ...near]) sum.set(ware, (sum.get(ware) ?? 0) + n);
  return [...sum].sort(([a], [b]) => a - b);
}
