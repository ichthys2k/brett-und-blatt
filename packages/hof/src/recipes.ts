import type { PlantId } from './plants';
import { cook, stock, type HofState } from './state';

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
  { id: 'honigkorn-kuchen', name: 'Honigkornkuchen', plant: 'honigweizen', amount: 3, building: 'pretzel-shop', percent: 8, text: 'Süßer Kuchen vom Honigkorn: Brezelstuben backen 8 % mehr.' },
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

/** Reicht die Ernte für das Rezept? */
export const canCook = (state: HofState, id: string): boolean => {
  const r = recipeById(id);
  return !!r && !isCooked(state, id) && stock(state)[r.plant] >= r.amount;
};

/** Die dauerhaften Prozent je Gebäudeart aus allen gekochten Rezepten (Summe). */
export function hofBoosts(state: HofState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of RECIPES) if (isCooked(state, r.id)) out[r.building] = (out[r.building] ?? 0) + r.percent;
  return out;
}

/** Kocht ein Rezept nach Kennung (Ernte verbrauchen, dauerhaft merken). */
export function cookRecipe(state: HofState, deviceId: string, id: string): HofState {
  const r = recipeById(id);
  return r ? cook(state, deviceId, id, r) : state;
}

// ---------------------------------------------------------------- Marken für die Stempel in Brezelbach

/** Marken des Hofs, aus denen Brezelbach Stempel macht; die Reihenfolge ist die Bit-Nummer. */
export const HOF_MARKS: readonly string[] = ['ernte', 'grundpflanzen', 'kreuzungen', 'album', 'koch', 'meisterkoch'];
