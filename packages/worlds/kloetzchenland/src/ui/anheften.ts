import type { ItemDef, ItemId, RecipeDef } from '@brett-und-blatt/hud/light';

/* Angeheftetes Rezept (Plan „Inventar und Crafting“, Etappe 3): nur auf dem Gerät, kein Spielstand. */

const KEY = 'brett-und-blatt:kloetzchenland:anheften';

export function readPin(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function writePin(id: string | null): void {
  try {
    if (id) window.localStorage.setItem(KEY, id);
    else window.localStorage.removeItem(KEY);
  } catch {
    // gesperrt – gilt bis zum Neuladen
  }
}

/** „Glas: noch 2 Sand“ bzw. „Glas: alles da“. */
export function pinText(recipe: RecipeDef, items: readonly ItemDef[], have: (item: ItemId) => number): string {
  const missing = recipe.needs
    .map((n) => ({ item: n.item, lack: n.count - have(n.item) }))
    .filter((n) => n.lack > 0)
    .map((n) => {
      const def = items.find((i) => i.id === n.item);
      return `${n.lack} ${n.lack === 1 ? (def?.name ?? n.item) : (def?.plural ?? def?.name ?? n.item)}`;
    });
  return missing.length > 0 ? `${recipe.name}: noch ${missing.join(' und ')}` : `${recipe.name}: alles da`;
}
