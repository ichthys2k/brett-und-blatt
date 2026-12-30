/*
 * Handel mit den Fernländern (#2577, D8): Wer eine Probe der Ware selbst mitgebracht hat, kann sie sich vom Handelsposten liefern
 * lassen, gegen eine Mutschel je Stück. Die Proben gehören zur Fabrik (`works.samples`) und stehen in ihrem Stand. Rein.
 */
import { BUILDING, RECIPES, TRADE, WARE, WARES, type WareId } from '@brett-und-blatt/fabrik';
import { BAMBUS_GEBIET, LAGEN, REGEN_GEBIET, rectWelt, regenwaldTiefe } from '@brett-und-blatt/world-mutschelbach/geo';

const REGEN_WELT = rectWelt(LAGEN.regen, REGEN_GEBIET);
const BAMBUS_WELT = rectWelt(LAGEN.bambus, BAMBUS_GEBIET);

/** Waren, die es nur über den Handel gibt. */
export const FAR_WARES: readonly WareId[] = TRADE.wares.map((key) => WARE[key]);

/** Was ein Rezept des Handelspostens liefert; `null` bei allen anderen Häusern. */
export function tradeWare(recipe: number): WareId | null {
  const r = RECIPES[recipe];
  return r && r.building === BUILDING['trading-post'] ? r.outputs[0]![0] : null;
}

/** Das Rezept des Postens für diese Ware. */
export const tradeRecipe = (ware: WareId): number => RECIPES.findIndex((r) => !r.retired && tradeWare(r.id) === ware);

export const needsSample = (ware: WareId): string => `Für den Handel brauchst du erst eine Probe: ${WARES[ware]!.name}. Hol sie dir selbst im Fernland.`;

export const NO_SAMPLE = 'Ein Handelsposten liefert erst, wenn du eine Probe aus einem Fernland mitgebracht hast.';

/** Gespeicherte Proben; Unlesbares fällt weg. */
export function readSamples(text: string | null | undefined): WareId[] {
  try {
    const list = JSON.parse(text ?? '[]') as unknown;
    return Array.isArray(list) ? FAR_WARES.filter((ware) => list.includes(ware)) : [];
  } catch {
    return [];
  }
}

/** Welche Proben man an dieser Stelle der Welt findet: in den Bambusbergen Kupfererz und Bambus, im Regenwald Harz und Kautschuk. */
export function samplesAt(x: number, z: number): readonly WareId[] {
  const { x0, z0, x1, z1 } = BAMBUS_WELT;
  if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return [WARE['copper-ore'], WARE.bamboo];
  const regen = REGEN_WELT;
  return x >= regen.x0 && x <= regen.x1 && z >= regen.z0 && z <= regen.z1 && regenwaldTiefe(x, z) > 0 ? [WARE.resin, WARE.rubber] : [];
}
