import { KLOETZCHEN_ITEMS, KLOETZCHEN_RECIPES, type ItemKey } from './hud';

/*
 * Erinnerungen und Baupläne (#1802): Wer einen Naturfund schon einmal eingesammelt hat, bekommt dafür ein Rezept geschenkt.
 * Freigeschaltet wird nur aus dem Zähler `gesammelt` des Kreislauf-Stands (kein neues gespeichertes Feld, nichts geht verloren).
 * Betroffen sind allein die hier genannten Rezepte; alle übrigen bleiben ohne Bedingung.
 */

export interface Bauplan {
  /** Rezept aus `KLOETZCHEN_RECIPES`. */
  recipe: string;
  /** Fund, der den Bauplan schenkt. */
  find: ItemKey;
}

export const BAUPLAENE: readonly Bauplan[] = [
  { recipe: 'schnee-schaben', find: 'eis' },
  { recipe: 'komposterde', find: 'gluehpilz' },
  { recipe: 'kaktus-ziehen', find: 'kaktus' },
];

type Finds = Readonly<Partial<Record<string, number>>>;

const unlockedBy = (gesammelt: Finds, plan: Bauplan): boolean => (gesammelt[plan.find] ?? 0) > 0;

export const bauplanOf = (recipeId: string): Bauplan | null => BAUPLAENE.find((p) => p.recipe === recipeId) ?? null;

/** Rezepte ohne Bauplan sind immer frei. */
export function recipeUnlocked(gesammelt: Finds, recipeId: string): boolean {
  const plan = bauplanOf(recipeId);
  return !plan || unlockedBy(gesammelt, plan);
}

export const bauplanName = (plan: Bauplan): string => KLOETZCHEN_RECIPES.find((r) => r.id === plan.recipe)?.name ?? plan.recipe;

export const bauplanFindName = (plan: Bauplan): string => KLOETZCHEN_ITEMS.find((i) => i.id === plan.find)?.name ?? plan.find;

/** Sperrgrund fürs Rezeptbuch (ohne Schlusspunkt, den setzt die Anzeige); `null`, wenn das Rezept frei ist. */
export function bauplanReason(gesammelt: Finds, recipeId: string): string | null {
  const plan = bauplanOf(recipeId);
  return !plan || unlockedBy(gesammelt, plan) ? null : `Bauplan fehlt noch: Finde einmal ${bauplanFindName(plan)}`;
}

/** Baupläne, die zwischen zwei Ständen des Zählers neu freigeschaltet wurden. */
export function neueBauplaene(before: Finds, after: Finds): Bauplan[] {
  return BAUPLAENE.filter((p) => !unlockedBy(before, p) && unlockedBy(after, p));
}
