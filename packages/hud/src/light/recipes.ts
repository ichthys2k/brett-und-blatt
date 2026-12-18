import { addStacks, countOf, removeItems, type Refused } from './containers';
import { defOf, type Container, type ContainerId, type Containers, type ItemDef, type ItemId, type ItemStack } from './items';

/*
 * Rezepte und Herstellen (Abschnitt 2.4 und 2.6). Seit H4 (#1807): Stationen (`RecipeDef.station`, Tags in Reichweite)
 * und die Warteschlange für Rezepte mit `seconds` (`enqueueCraft`, `stepCraftQueue`, `runCraftQueue`, `cancelCraft`).
 */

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

/** Längste erlaubte Herstellungszeit eines Rezepts (Sekunden; kein Warten über Minuten, Leitplanke 4). */
export const MAX_RECIPE_SECONDS = 120;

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

/** Nimmt die Zutaten (alles oder nichts) und prüft Station und Ziel; legt noch nichts ab. */
export function takeIngredients(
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
  const work: Record<ContainerId, Container> = { ...containers };
  for (const need of recipe.needs) {
    const ids = list.map((c) => c.id);
    const next = removeItems(ids.map((id) => work[id]!), need.item, need.count * times);
    if (!next) return { ok: false, reason: 'missing' };
    for (const c of next) work[c.id] = c;
  }
  return { ok: true, containers: work };
}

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
  const taken = takeIngredients(containers, defs, recipe, times, from, to, stations);
  if (!taken.ok) return taken;
  const work = taken.containers;
  const added = addStacks(
    [work[to]!],
    defs,
    recipe.makes.map((m) => ({ item: m.item, count: m.count * times })),
    { all: true },
  );
  if (added.rest.length > 0) return { ok: false, reason: 'full' };
  return { ok: true, containers: { ...work, [to]: added.containers[0]! } };
}

/** Herstellungszeit eines Rezepts in Sekunden (0 = sofort). */
export function recipeSeconds(recipe: Pick<RecipeDef, 'seconds'>): number {
  const s = recipe.seconds;
  return typeof s === 'number' && Number.isFinite(s) && s > 0 ? s : 0;
}

/** Ein Auftrag der Warteschlange: Zutaten sind schon genommen, das Ergebnis kommt nach `left` Sekunden. */
export interface CraftJob {
  /** Fortlaufende Nummer je Warteschlange (für `cancelCraft`). */
  id: number;
  recipe: string;
  times: number;
  /** Behälter, aus denen die Zutaten kamen; dorthin gehen sie beim Abbrechen zurück. */
  from: readonly ContainerId[];
  /** Behälter für das Ergebnis. */
  to: ContainerId;
  /** Gesamtdauer und Restzeit in Sekunden. */
  total: number;
  left: number;
  /** Absender (Mehrspieler): nur er darf abbrechen. */
  by?: string;
}

/** Warteschlange einer Werkbank bzw. eines Spielers (reines JSON). */
export interface CraftQueue {
  jobs: readonly CraftJob[];
  next: number;
}

/** Höchstzahl der Aufträge in einer Warteschlange. */
export const MAX_CRAFT_JOBS = 8;

export function createCraftQueue(): CraftQueue {
  return { jobs: [], next: 1 };
}

/** Hängt einen Auftrag an; `null`, wenn die Warteschlange voll ist. Die Zutaten nimmt `applyIntent` (Typ `craft`). */
export function enqueueCraft(
  queue: CraftQueue,
  recipe: RecipeDef,
  times: number,
  from: readonly ContainerId[],
  to: ContainerId,
  by?: string,
): { queue: CraftQueue; job: CraftJob } | null {
  if (queue.jobs.length >= MAX_CRAFT_JOBS || !validTimes(times)) return null;
  const total = recipeSeconds(recipe) * times;
  const job: CraftJob = { id: queue.next, recipe: recipe.id, times, from: [...from], to, total, left: total, ...(by !== undefined ? { by } : {}) };
  return { queue: { jobs: [...queue.jobs, job], next: queue.next + 1 }, job };
}

/** Ergebnis eines fertigen Auftrags als `grant` (stellt die Weltlogik, nie ein Client über das Netz). */
export function craftGrant(job: CraftJob, recipe: RecipeDef): { type: 'grant'; to: readonly ContainerId[]; stacks: readonly ItemStack[]; reason: string } {
  return { type: 'grant', to: [job.to], stacks: recipe.makes.map((m) => ({ item: m.item, count: m.count * job.times })), reason: `craft:${job.id}` };
}

/** Zutaten eines Auftrags als `grant` zurück in die Herkunft (Abbrechen). */
export function craftRefund(job: CraftJob, recipe: RecipeDef): { type: 'grant'; to: readonly ContainerId[]; stacks: readonly ItemStack[]; reason: string } {
  return { type: 'grant', to: job.from, stacks: recipe.needs.map((n) => ({ item: n.item, count: n.count * job.times })), reason: `cancel:${job.id}` };
}

export interface CraftStep {
  queue: CraftQueue;
  /** Fertige Aufträge in Reihenfolge, je mit dem `grant` für ihr Ergebnis. */
  done: { job: CraftJob; grant: ReturnType<typeof craftGrant> }[];
}

/**
 * Zählt Sekunden herunter: Es läuft immer nur der vorderste Auftrag (wie an einer Werkbank), übrige Zeit geht an den
 * nächsten. Fertige Aufträge verlassen die Schlange und erzeugen ein `grant`. Wer das `grant` nicht anwenden kann, muss den
 * Auftrag zurücklegen – das erledigt `runCraftQueue` (nichts geht verloren).
 */
export function stepCraftQueue(queue: CraftQueue, dt: number, recipes: readonly RecipeDef[] = []): CraftStep {
  let rest = Number.isFinite(dt) && dt > 0 ? dt : 0;
  const jobs = [...queue.jobs];
  const done: CraftStep['done'] = [];
  while (jobs.length > 0) {
    const head = jobs[0]!;
    if (head.left > rest) {
      if (rest > 0) jobs[0] = { ...head, left: Math.max(0, head.left - rest) };
      break;
    }
    rest -= head.left;
    jobs.shift();
    const recipe = recipes.find((r) => r.id === head.recipe);
    const finished = { ...head, left: 0 };
    if (recipe) done.push({ job: finished, grant: craftGrant(finished, recipe) });
  }
  if (done.length === 0 && jobs.length === queue.jobs.length && jobs[0] === queue.jobs[0]) return { queue, done };
  return { queue: { jobs, next: queue.next }, done };
}

/** Hebt einen Auftrag aus der Schlange (ohne Zutaten zurückzugeben); `null`, wenn es ihn nicht gibt. */
export function removeCraftJob(queue: CraftQueue, job: number): { queue: CraftQueue; job: CraftJob } | null {
  const found = queue.jobs.find((j) => j.id === job);
  if (!found) return null;
  return { queue: { jobs: queue.jobs.filter((j) => j !== found), next: queue.next }, job: found };
}

/** Schätzt die Restzeit bis zum Ende eines Auftrags (alle davor laufen zuerst). */
export function craftEta(queue: CraftQueue, job: number): number | null {
  let sum = 0;
  for (const j of queue.jobs) {
    sum += j.left;
    if (j.id === job) return sum;
  }
  return null;
}
