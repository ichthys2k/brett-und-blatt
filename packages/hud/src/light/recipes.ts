import { addStacks, countOf, removeItems, type Refused } from './containers';
import { defOf, type Container, type ContainerId, type Containers, type ItemDef, type ItemId } from './items';

/* Rezepte und Herstellen (Abschnitt 2.4 und 2.6). Warteschlange und Stationen folgen in H4. */

export interface RecipeDef {
  id: string;
  name: string;
  needs: readonly { item: ItemId; count: number }[];
  makes: readonly { item: ItemId; count: number }[];
  /** 0/fehlt = sofort; sonst Warteschlange (H4). */
  seconds?: number;
  /** Tag eines Behälters/Bauwerks, an dem es geht. */
  station?: string;
}

/** Höchstzahl gleichzeitiger Herstellungen eines Rezepts. */
export const MAX_CRAFT_TIMES = 999;

function pick(containers: Containers, ids: readonly ContainerId[]): Container[] | null {
  const out: Container[] = [];
  for (const id of ids) {
    const c = containers[id];
    if (!c) return null;
    if (!out.includes(c)) out.push(c);
  }
  return out;
}

function validTimes(times: number): boolean {
  return Number.isInteger(times) && times >= 1 && times <= MAX_CRAFT_TIMES;
}

/** Genug Zutaten in den genannten Behältern und (bei `station`) eine passende Station in `stations`. */
export function canCraft(containers: Containers, from: readonly ContainerId[], recipe: RecipeDef, times = 1, stations: readonly string[] = []): boolean {
  if (!validTimes(times)) return false;
  if (recipe.station && !stations.includes(recipe.station)) return false;
  const list = pick(containers, from);
  if (!list) return false;
  return recipe.needs.every((n) => countOf(list, n.item) >= n.count * times);
}

export type CraftOutcome = { ok: true; containers: Containers } | Refused;

/** Alles oder nichts: nimmt die Zutaten, legt das Ergebnis ab; passt es nicht, `full` und nichts ändert sich. */
export function craft(
  containers: Containers,
  defs: readonly ItemDef[],
  recipe: RecipeDef,
  times: number,
  from: readonly ContainerId[],
  to: ContainerId,
  stations: readonly string[] = [],
): CraftOutcome {
  if (!validTimes(times)) return { ok: false, reason: 'missing' };
  if (recipe.station && !stations.includes(recipe.station)) return { ok: false, reason: 'forbidden' };
  const list = pick(containers, from);
  if (!list || !containers[to]) return { ok: false, reason: 'unknown' };
  if (recipe.needs.some((n) => defOf(defs, n.item)?.keep)) return { ok: false, reason: 'kept' };
  if (!recipe.needs.every((n) => countOf(list, n.item) >= n.count * times)) return { ok: false, reason: 'missing' };
  let work: Record<ContainerId, Container> = { ...containers };
  for (const need of recipe.needs) {
    const ids = list.map((c) => c.id);
    const next = removeItems(ids.map((id) => work[id]!), need.item, need.count * times);
    if (!next) return { ok: false, reason: 'missing' };
    for (const c of next) work[c.id] = c;
  }
  const added = addStacks(
    [work[to]!],
    defs,
    recipe.makes.map((m) => ({ item: m.item, count: m.count * times })),
    { all: true },
  );
  if (added.rest.length > 0) return { ok: false, reason: 'full' };
  work = { ...work, [to]: added.containers[0]! };
  return { ok: true, containers: work };
}
