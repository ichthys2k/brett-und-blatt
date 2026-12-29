/**
 * Gefaltetes Haus: eine Kette von Werkstätten als ein einziges Gebäude mit fester Leistung. Hier stehen Bauplan, Rezept und
 * Rechenregeln; wie eine Kette dazu wird, steht in `folding.ts`.
 *
 * Das Haus arbeitet sein Rezept in Schritten ab. Jeder Schritt nimmt am Anfang seinen Anteil der Zutaten (aufgerundet) und
 * gibt am Ende seinen Anteil der Produkte (abgerundet). So kommen die Waren gleichmäßig über die Dauer heraus, und nie
 * mehr, als hineinging. Fehlt eine Zutat oder ist für ein Produkt kein Platz, wartet das ganze Haus.
 */
import { BUILDING, BUILDINGS, RECIPES, WARES, WORKSHOP_LOAD } from './catalog';
import type { PlacedBuilding } from './commands';
import type { BuildingNode } from './site';
import type { LaneItem } from './topology';
import type { Amount, BuildingType, Recipe, Tick } from './types';

/** So viel darf in ein Haus: Werkstätten, Zutaten, Produkte. */
export const FOLD_WORKSHOPS = 40;
export const FOLD_INPUTS = 4;
export const FOLD_OUTPUTS = 2;

/** Innerer Bau samt Rezept, reines JSON. Felder und Spuren zählen ab der Ecke der Fläche `width` × `height`. */
export interface Fold {
  width: number;
  height: number;
  /** Lage des Hauses auf dieser Fläche. */
  dx: number;
  dy: number;
  belts: [lane: number, value: number][];
  /** Mit `state`, solange Waren darin ruhen. */
  buildings: PlacedBuilding[];
  /** Waren, die beim Falten auf den Bahnen lagen. Sie ruhen, bis das Haus wieder aufgeht. */
  items?: LaneItem[];
  inputs: Amount[];
  outputs: Amount[];
  ticks: number;
  /** Im Innern liefen Werkstätten mit Wasserkraft. Ohne Rad oder Welle daneben braucht das Haus doppelt so lange. */
  driven?: true;
}

export const foldRecipe = (fold: Fold): Recipe =>
  ({ id: -1, building: BUILDING.folded, inputs: fold.inputs, outputs: fold.outputs, ticks: fold.ticks });

// ---------------------------------------------------------------- Rechenregeln

/** Kürzester Schritt in Takten. */
const MIN_STEP = 10;

/** Zahl der Schritte: je Stück des häufigeren Produkts einer. */
export const foldSteps = (r: Recipe): number =>
  Math.max(1, Math.min(Math.max(...r.outputs.map(([, n]) => n)), Math.floor(r.ticks / MIN_STEP)));

/** So viel der Zutat `i` braucht die Werkstatt, um anzufangen. */
export function needOf(b: BuildingNode, i: number): number {
  const n = b.recipe!.inputs[i]![1];
  if (!b.fold) return n;
  const steps = foldSteps(b.recipe!);
  return Math.ceil(((b.step + 1) * n) / steps) - Math.ceil((b.step * n) / steps);
}

/** So viel vom Produkt `i` ist danach fertig. */
export function yieldOf(b: BuildingNode, i: number): number {
  const n = b.recipe!.outputs[i]![1];
  // Abraum fällt erst beim vierten Arbeitsgang an.
  if (b.recipe!.spoil && i === 1) return b.step === b.recipe!.spoil - 1 ? n : 0;
  if (!b.fold) return n;
  const steps = foldSteps(b.recipe!);
  return Math.floor(((b.step + 1) * n) / steps) - Math.floor((b.step * n) / steps);
}

export function durationOf(b: BuildingNode): number {
  const { ticks, herd } = b.recipe!;
  // Farmen sind Quellen und bekommen nie Kraft.
  if (herd) return Math.ceil(ticks / b.herd);
  if (!b.fold) return b.powered ? withPower(b, ticks) : ticks;
  const steps = foldSteps(b.recipe!);
  const time = Math.floor(((b.step + 1) * ticks) / steps) - Math.floor((b.step * ticks) / steps);
  if (!b.fold.driven) return time;
  return b.powered ? withPower(b, 2 * time) : 2 * time;
}

/**
 * Dauer mit Antrieb; `slow` ist sie ohne. Reicht die Kraft des Netzes, dauert alles halb so lange. Sonst bekommt jeder den
 * gleichen Anteil und wird um diesen Anteil schneller, ein großes Gerät dagegen um den fehlenden Teil langsamer.
 */
function withPower({ net, type }: BuildingNode, slow: Tick): Tick {
  if (!net || net.free || net.supply >= net.demand) return slow / 2;
  return Math.ceil((slow * net.demand) / (type.heavy ? 2 * net.supply : net.supply + net.demand));
}

/** Kraftbedarf in Punkten. Ein gefaltetes Haus braucht so viel wie die Werkstätten darin. */
export function loadOf({ type, recipe, fold }: Pick<BuildingNode, 'type' | 'recipe' | 'fold'>): number {
  if (fold) return fold.driven ? fold.buildings.reduce((n, b) => n + loadOf({ type: BUILDINGS[b.type]!, recipe: RECIPES[b.recipe] ?? null, fold: null }), 0) : 0;
  return type.load ?? (recipe && recipe.inputs.length > 0 ? WORKSHOP_LOAD : 0);
}

const roomFor = (n: number, steps: number): number => 2 * Math.ceil(n / steps) + 2;
/** So viel der Zutat passt hinein. */
export const inputLimit = (b: BuildingNode, i: number): number =>
  (b.fold ? roomFor(b.recipe!.inputs[i]![1], foldSteps(b.recipe!)) : 2 * b.recipe!.inputs[i]![1]);
/** So viel vom Produkt passt hinein. */
export const outputLimit = (b: BuildingNode, i: number): number =>
  (b.fold ? roomFor(b.recipe!.outputs[i]![1], foldSteps(b.recipe!)) : 2 * b.recipe!.outputs[i]![1]);

// ---------------------------------------------------------------- Preis und ruhende Waren

/** Baupreis: Ein gefaltetes Haus ist so viel wert wie die Werkstätten darin. */
export const costOf = (type: BuildingType, fold?: Fold | null): readonly Amount[] =>
  (fold ? fold.buildings.flatMap((b) => BUILDINGS[b.type]!.cost) : type.cost);

/** Waren, die im Innern ruhen. Halbfertiges zählt als seine Zutaten. */
export function restingGoods(fold: Fold): Amount[] {
  const goods: Amount[] = (fold.items ?? []).map((item) => [item.ware, 1]);
  for (const { state, recipe } of fold.buildings) {
    if (!state) continue;
    goods.push(...state.input, ...state.output);
    if (state.remaining > 0) goods.push(...(RECIPES[recipe]?.inputs ?? []));
  }
  return goods;
}

const empty = new WeakMap<Fold, Fold>();
/** Dasselbe Haus ohne ruhende Waren, etwa für eine Kopie. */
export function emptyFold(fold: Fold): Fold {
  let bare = empty.get(fold);
  if (!bare) {
    const { items: _, ...rest } = fold;
    bare = { ...rest, buildings: fold.buildings.map(({ state: _state, ...b }) => b) };
    empty.set(fold, bare);
  }
  return bare;
}

// ---------------------------------------------------------------- Prüfen

const isCount = (n: unknown, most = 2 ** 31): boolean => Number.isInteger(n) && (n as number) >= 0 && (n as number) < most;
const validAmounts = (list: readonly Amount[], most: number): boolean =>
  Array.isArray(list) && list.length >= 1 && list.length <= most && new Set(list.map(([ware]) => ware)).size === list.length
  && list.every(([ware, n]) => WARES[ware] !== undefined && isCount(n) && n >= 1);

const checked = new WeakSet<Fold>();
/** Hält der gespeicherte Bauplan die Grenzen ein? */
export function validFold(fold: Fold | undefined | null): fold is Fold {
  if (!fold) return false;
  if (checked.has(fold)) return true;
  const { width, height, dx, dy, belts, buildings, items = [], inputs, outputs, ticks } = fold;
  const cells = width * height;
  const ok = isCount(width, 257) && isCount(height, 257) && isCount(dx, width - 1) && isCount(dy, height - 1)
    && Array.isArray(belts) && belts.every(([lane, value]) => isCount(lane, cells * 2) && isCount(value, 9) && value > 0)
    && Array.isArray(buildings) && buildings.every((b) => isFoldable(BUILDINGS[b.type], b.recipe) && isCount(b.id) && b.fold === undefined
      && isCount(b.at, cells) && (b.at % width) + BUILDINGS[b.type]!.width <= width && Math.floor(b.at / width) + BUILDINGS[b.type]!.height <= height)
    && buildings.filter((b) => BUILDINGS[b.type]!.kind === 'machine').length <= FOLD_WORKSHOPS
    && Array.isArray(items) && items.every((item) => isCount(item.lane, cells * 2) && WARES[item.ware] !== undefined && isCount(item.offset))
    && validAmounts(inputs, FOLD_INPUTS) && validAmounts(outputs, FOLD_OUTPUTS) && isCount(ticks) && ticks >= MIN_STEP;
  if (ok) checked.add(fold);
  return ok;
}

/** Was in ein Haus darf: Werkstätten, Weichen und Lager. Quellen, Ziel und Werkhof bleiben draußen. */
function isFoldable(type: BuildingType | undefined, recipe: number): boolean {
  if (!type || type.id === BUILDING.folded || type.heavy) return false;
  if (type.kind === 'machine') return RECIPES[recipe]?.building === type.id && RECIPES[recipe]!.inputs.length > 0;
  // Halteplätze bedienen ihre Umgebung, die endet nicht am Rahmen.
  return recipe === -1 && !type.reach && (type.kind === 'router' || type.kind === 'sorter' || type.kind === 'store');
}
