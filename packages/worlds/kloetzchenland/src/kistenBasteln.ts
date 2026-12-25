import { BLOCK_KISTE } from '@brett-und-blatt/welt3d/light';
import { parseKistenKey, type KisteSlots } from './kisten';
import { craft, RECIPES, type Beutel, type ItemKey, type KreislaufState } from './kreislauf';
import { STATION_RADIUS } from './werkzeug';

/*
 * Basteln mit Zutaten aus den eigenen Kisten (Plan „Inventar und Crafting“, Etappe 4). Reine Rechnung ohne React und DOM.
 * Welche Kisten zählen, entscheidet die Bühne: immer die eigene Kiste, Kisten als Blöcke in der Nähe nur allein (im Raum
 * gehören sie allen). Der Beutel wird zuerst verbraucht; nur was dort fehlt, kommt aus den Kisten, in der gegebenen
 * Reihenfolge. Alles oder nichts: Geht das Basteln nicht, bleibt alles, wie es war. Gespeicherte Formate ändern sich nicht.
 */

export interface ChestSource {
  /** `eigene` oder der Ort „x,y,z“ einer Kiste als Block. */
  key: string;
  slots: KisteSlots;
}

export const EIGENE_SOURCE = 'eigene';

/** Kisten-Orte in Reichweite, an denen wirklich eine Kiste steht; die nächste zuerst. */
export function chestsAround(getBlock: (x: number, y: number, z: number) => number, pos: readonly [number, number, number], keys: readonly string[]): string[] {
  const [cx, cy, cz] = [Math.floor(pos[0]), Math.floor(pos[1]), Math.floor(pos[2])];
  return keys
    .flatMap((key) => {
      const p = parseKistenKey(key);
      if (!p) return [];
      const d = (p[0] - cx) ** 2 + (p[1] - cy) ** 2 + (p[2] - cz) ** 2;
      return d <= STATION_RADIUS * STATION_RADIUS && getBlock(p[0], p[1], p[2]) === BLOCK_KISTE ? [{ key, d }] : [];
    })
    .sort((a, b) => a.d - b.d || a.key.localeCompare(b.key))
    .map((x) => x.key);
}

/** Vorrat je Art über alle Kisten. */
export function chestStock(sources: readonly ChestSource[]): Beutel {
  const out: Beutel = {};
  for (const source of sources) for (const s of source.slots) if (s) out[s.item as ItemKey] = (out[s.item as ItemKey] ?? 0) + s.count;
  return out;
}

/** Beutel und Kisten zusammen (für „habe / brauche“). */
export function withStock(beutel: Beutel, stock: Beutel): Beutel {
  const out: Beutel = { ...beutel };
  for (const [item, n] of Object.entries(stock) as [ItemKey, number][]) out[item] = (out[item] ?? 0) + n;
  return out;
}

export interface ChestCraft {
  state: KreislaufState;
  /** Nur die Kisten, aus denen etwas genommen wurde, mit neuem Inhalt. */
  changed: ChestSource[];
}

/** Wie `craft`; was dem Beutel fehlt, kommt aus den Kisten. `null`: nichts geht, nichts ändert sich. */
export function craftWithChests(state: KreislaufState, sources: readonly ChestSource[], recipeId: string, stations: readonly string[] = [], times = 1): ChestCraft | null {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe || !Number.isInteger(times) || times < 1) return null;
  const work = sources.map((s) => ({ key: s.key, slots: s.slots.map((slot) => (slot ? { ...slot } : null)), touched: false }));
  const borrowed: Beutel = {};
  for (const [item, n] of Object.entries(recipe.needs) as [ItemKey, number][]) {
    let short = n * times - (state.beutel[item] ?? 0);
    for (const chest of work) {
      // Vom letzten Platz zuerst, wie beim Verbrauch aus dem Beutel.
      for (let i = chest.slots.length - 1; i >= 0 && short > 0; i -= 1) {
        const slot = chest.slots[i];
        if (!slot || slot.item !== item) continue;
        const take = Math.min(short, slot.count);
        chest.slots[i] = take === slot.count ? null : { item: slot.item, count: slot.count - take };
        chest.touched = true;
        borrowed[item] = (borrowed[item] ?? 0) + take;
        short -= take;
      }
    }
    if (short > 0) return null;
  }
  const next = craft({ ...state, beutel: withStock(state.beutel, borrowed) }, recipeId, stations, times);
  if (!next) return null;
  return {
    state: next,
    changed: work.filter((c) => c.touched).map((c) => ({ key: c.key, slots: c.slots })),
  };
}
