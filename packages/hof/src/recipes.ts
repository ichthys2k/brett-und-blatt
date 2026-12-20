import type { PlantId } from './plants';
import { spendProduct, productStock, type ProductId } from './stations';
import { stock, spendStock, withLedger, type HofState } from './state';

/*
 * Zutaten (H4, Plan `docs/spiele/brezelbach-hof.md` Abschnitt 5): Aus der Ernte wird ein Rezept; jedes Rezept lässt eine
 * Gebäudeart in Brezelbach **dauerhaft** mehr backen. Einmal gekocht, bleibt es (nichts verfällt). Die Ernte wird dabei verbraucht.
 * Die Obergrenze je Gebäudeart legt Brezelbach fest (`HOF_BOOST_CAP`), damit der Hof Brezelbach nur ergänzt.
 */

export interface Recipe {
  id: string;
  name: string;
  /** Welche Ernte, wie viel. */
  plant: PlantId;
  amount: number;
  /** Welche Gebäudeart in Brezelbach (Kennung aus `packages/brezelbach`). */
  building: string;
  /** Dauerhaft so viel Prozent mehr. */
  percent: number;
  text: string;
}

export const RECIPES: readonly Recipe[] = [
  { id: 'mehlsack', name: 'Mehlsack', plant: 'weizen', amount: 6, building: 'mill', percent: 5, text: 'Frisches Mehl: Mühlen am Bach backen 5 % mehr.' },
  { id: 'honigbrot', name: 'Honigbrot', plant: 'honig', amount: 6, building: 'beehive', percent: 5, text: 'Süße Brotzeit für die Imker: Bienenhäuser backen 5 % mehr.' },
  { id: 'salzsud', name: 'Salzsud', plant: 'salz', amount: 4, building: 'saltworks', percent: 5, text: 'Kräftige Sole: Salzsiedereien backen 5 % mehr.' },
  { id: 'apfelmus', name: 'Apfelmus', plant: 'aepfel', amount: 4, building: 'monastery', percent: 5, text: 'Klostermus für die Brüder: Klöster backen 5 % mehr.' },
  { id: 'kuerbissuppe', name: 'Kürbissuppe', plant: 'kuerbis', amount: 3, building: 'market-stall', percent: 5, text: 'Wärmende Suppe am Stand: Marktstände backen 5 % mehr.' },
  { id: 'honigkorn-kuchen', name: 'Honigkornkuchen', plant: 'honigweizen', amount: 3, building: 'pretzel-shop', percent: 8, text: 'Süßer Kuchen vom Honigkorn: Mutschelstuben backen 8 % mehr.' },
  { id: 'salzaehren-brot', name: 'Salzährenbrot', plant: 'salzweizen', amount: 3, building: 'oven', percent: 8, text: 'Würziges Brot: Backöfen backen 8 % mehr.' },
  { id: 'apfelaehren-fladen', name: 'Apfelährenfladen', plant: 'apfelweizen', amount: 3, building: 'dough-bowl', percent: 8, text: 'Süße Fladen: Teigschüsseln backen 8 % mehr.' },
  { id: 'kuerbiskorn-eintopf', name: 'Kürbiskorneintopf', plant: 'kuerbisweizen', amount: 3, building: 'tavern', percent: 8, text: 'Herzhafter Eintopf: Tavernen backen 8 % mehr.' },
  { id: 'salzbluete-tee', name: 'Salzblütentee', plant: 'honigsalz', amount: 3, building: 'bridge', percent: 8, text: 'Tee für die Brückenwärter: Brücken backen 8 % mehr.' },
  { id: 'honigapfel-gelee', name: 'Honigapfelgelee', plant: 'honigapfel', amount: 3, building: 'fair', percent: 8, text: 'Gelee für den Jahrmarkt: Jahrmärkte backen 8 % mehr.' },
  { id: 'honigkuerbis-pastete', name: 'Honigkürbispastete', plant: 'honigkuerbis', amount: 3, building: 'castle-kitchen', percent: 8, text: 'Pastete für die Burgküche: Burgküchen backen 8 % mehr.' },
  { id: 'salzapfel-relish', name: 'Salzapfelrelish', plant: 'salzapfel', amount: 3, building: 'dragon-oven', percent: 8, text: 'Scharfe Würze für den Drachen: Drachenöfen backen 8 % mehr.' },
  { id: 'salzkuerbis-brot', name: 'Salzkürbisbrot', plant: 'salzkuerbis', amount: 3, building: 'royal-bakery', percent: 8, text: 'Festbrot für den Hof: Hofbäckereien backen 8 % mehr.' },
  { id: 'herbstfrucht-kompott', name: 'Herbstfruchtkompott', plant: 'apfelkuerbis', amount: 3, building: 'tavern', percent: 8, text: 'Kompott für die Wirtsstube: Tavernen backen weitere 8 % mehr.' },
];

const BY_ID = new Map(RECIPES.map((r) => [r.id, r]));
export const recipeById = (id: unknown): Recipe | undefined => BY_ID.get(id as string);

/** Ist das Rezept schon gekocht (auf irgendeinem Gerät)? */
export function isCooked(state: HofState, id: string): boolean {
  return Object.values(state.devices).some((l) => (l.cooked?.[id] ?? 0) > 0);
}

/** Wie viel ein Produkt beim Kochen einer Pflanze ersetzt (0 = gar nichts). Mehl und Honig ersetzen je 3 der eigenen Pflanze, ein Ei eine beliebige. */
export function substitutes(product: ProductId, plant: PlantId): number {
  if (product === 'mehl') return plant === 'weizen' ? 3 : 0;
  if (product === 'honig') return plant === 'honig' ? 3 : 0;
  return 1;
}

/** Was für das Rezept zusammenkommt: Ernte der Pflanze plus Produkte, die sie ersetzen. */
function coverage(state: HofState, plant: PlantId): number {
  const products = productStock(state);
  return stock(state)[plant] + (['mehl', 'honig', 'eier'] as const).reduce((sum, p) => sum + products[p] * substitutes(p, plant), 0);
}

/** Wie viel für ein Rezept zusammenkommt (Ernte plus ersetzende Produkte). */
export const recipeCoverage = (state: HofState, id: string): number => {
  const r = recipeById(id);
  return r ? coverage(state, r.plant) : 0;
};

/** Reicht die Ernte (auch mit Mehl, Honig und Eiern) für das Rezept? */
export const canCook = (state: HofState, id: string): boolean => {
  const r = recipeById(id);
  return !!r && !isCooked(state, id) && coverage(state, r.plant) >= r.amount;
};

/** Die dauerhaften Prozent je Gebäudeart aus allen gekochten Rezepten (Summe). */
export function hofBoosts(state: HofState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of RECIPES) if (isCooked(state, r.id)) out[r.building] = (out[r.building] ?? 0) + r.percent;
  return out;
}

/**
 * Kocht ein Rezept nach Kennung: erst die Ernte der Pflanze, was fehlt, deckt Mehl oder Honig (wenn es passt), zuletzt Eier.
 * Ein Produkt, das mehr ersetzt als nötig, verfällt nicht ganz: Es wird nur gebraucht, solange noch etwas fehlt.
 */
export function cookRecipe(state: HofState, deviceId: string, id: string): HofState {
  const r = recipeById(id);
  if (!r || !canCook(state, id)) return state;
  let s = state;
  let missing = r.amount;
  const fromStock = Math.min(stock(s)[r.plant], missing);
  if (fromStock > 0) s = spendStock(s, deviceId, r.plant, fromStock);
  missing -= fromStock;
  for (const product of ['mehl', 'honig', 'eier'] as const) {
    const each = substitutes(product, r.plant);
    while (missing > 0 && each > 0 && productStock(s)[product] > 0) {
      s = spendProduct(s, deviceId, product, 1);
      missing -= each;
    }
  }
  if (missing > 0) return state;
  const { next, ledger } = withLedger(s, deviceId);
  ledger.cooked = { ...(ledger.cooked ?? {}), [id]: 1 };
  return next;
}

// ---------------------------------------------------------------- Marken für die Stempel in Brezelbach

/** Marken des Hofs, aus denen Brezelbach Stempel macht; die Reihenfolge ist die Bit-Nummer. */
export const HOF_MARKS: readonly string[] = ['ernte', 'grundpflanzen', 'kreuzungen', 'album', 'koch', 'meisterkoch'];
