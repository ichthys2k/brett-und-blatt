/*
 * Häuser mit mehreren Rezepten (#2577, D8): Was die Druckerei druckt und welche Ware der Handelsposten liefert, wählt man beim
 * Bauen. Der Posten bietet nur an, wovon schon eine Probe da ist.
 */
import { BUILDING, RECIPES, WARES, defaultRecipe } from '@brett-und-blatt/fabrik';
import { KnsChoiceRow } from '@brett-und-blatt/ui';
import { tradeRecipe } from '@brett-und-blatt/fabrik-gelaende/trade';

/** Die Rezepte zur Wahl; bei nur einem gibt es nichts zu fragen. */
export function recipeChoices(type: number, samples: readonly number[]): readonly number[] {
  if (type === BUILDING['trading-post']) return samples.map((ware) => tradeRecipe(ware));
  if (type !== BUILDING['print-shop']) return [];
  return [defaultRecipe(type), ...RECIPES.filter((r) => r.building === type && r.id !== defaultRecipe(type)).map((r) => r.id)];
}

const label = (id: number): string => {
  const { inputs, outputs } = RECIPES[id]!;
  const list = (side: typeof inputs): string => side.map(([ware, n]) => `${n} ${WARES[ware]!.name}`).join(' und ');
  return `${list(inputs)} wird zu ${list(outputs)}`;
};

export function RecipeRow({ choices, value, onChange }: { choices: readonly number[]; value: number; onChange: (recipe: number) => void }) {
  return (
    <KnsChoiceRow
      label="Macht" mode="dialog" className="hfa-zeile" value={String(value)} onChange={(v) => onChange(Number(v))}
      choices={choices.map((id) => ({ value: String(id), label: label(id) }))}
    />
  );
}
