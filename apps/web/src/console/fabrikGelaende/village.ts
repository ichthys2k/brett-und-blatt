/*
 * Die Siedlung neben der Fabrik, wie sie in der Welt steht (#2577, D6): je Bauplatz die Häuser mit ihrer Stelle. Regeln in
 * `settlement.ts`; hier kommt nur dazu, was die Stadt schon belegt. Ohne three und React, damit Körper und Aufträge es auch lesen.
 */
import { LOT, Village, hasSettlement, settlementOf, type HouseKind, type Lot, type Settlement } from '@brett-und-blatt/fabrik-gelaende/settlement';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';

export interface VillageView {
  settlement: Settlement;
  /** Der Dorfplatz; `null`, wenn der Bauplatz voll ist. */
  square: Lot | null;
  houses: readonly { kind: HouseKind; lot: Lot }[];
}

const villages = new WeakMap<Hill, Village>();

/** Auf selbst angelegten Plätzen stehen womöglich noch Stadthäuser, und Straßen führen darüber. Hang und Talplatz sind frei. */
function villageOf(hill: Hill): Village {
  let village = villages.get(hill);
  if (!village) {
    const { kollision, relief } = holeSpielWelt();
    const half = LOT / 2;
    village = new Village(hill, hill.area.plot && ((x, z) =>
      kollision.blocked(x, z, half + 0.4) || [[0, 0], [half, half], [-half, half], [half, -half], [-half, -half]].some(([dx, dz]) => relief.boden?.(x + dx!, z + dz!) === 'weg')));
    villages.set(hill, village);
  }
  return village;
}

/** Was von der Siedlung dieses Platzes zu sehen ist; `null`, solange es keine gibt. */
export function villageAt(hill: Hill): VillageView | null {
  if (!hasSettlement(hill)) return null;
  const settlement = settlementOf(hill.site.delivered);
  const [square = null, ...lots] = villageOf(hill).lots(settlement.houses.length + 1);
  return { settlement, square, houses: lots.map((lot, i) => ({ kind: settlement.houses[i]!, lot })) };
}

/** Steht auf diesem Feld ein Haus der Siedlung oder ihr Dorfplatz? */
export function onVillage(hill: Hill, cell: number): boolean {
  const view = villageAt(hill);
  if (!view) return false;
  const [x, y] = [cell % hill.area.side, Math.floor(cell / hill.area.side)];
  return [view.square, ...view.houses.map((h) => h.lot)].some((lot) => lot && x >= lot.x && y >= lot.y && x < lot.x + LOT && y < lot.y + LOT);
}

/** Ändert sich, sobald irgendwo ein Haus der Siedlungen dazukommt. */
export const villagesKey = (works: Works): string => works.hills.map((hill) => (hasSettlement(hill) ? settlementOf(hill.site.delivered).houses.length + 1 : 0)).join();
