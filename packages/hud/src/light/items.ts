/*
 * Gegenstände und Behälter (HUD-Vorhaben #1802, H0 #1803; Spezifikation docs/spiele/hud-inventar.md, Abschnitt 2.2).
 * Reines JSON, keine Klassen: speicherbar, vergleichbar, über `WorldModule.snapshot` verschickbar.
 */

export type ItemId = string;
export type ContainerId = string;
export type ActionId = string;

/** Kennungen von Gegenständen, Aktionen, Leisten, Modi und Rezepten. */
export const ID_PATTERN = /^[a-z0-9-]{1,40}$/;
/** Behälter dürfen Orte und Besitzer tragen, z. B. `truhe:12,4,-3` oder `korb:m1`. */
export const CONTAINER_ID_PATTERN = /^[a-z0-9][a-z0-9:,.-]{0,59}$/;
/** Stapelgröße, wenn `ItemDef.maxStack` fehlt oder ungültig ist. */
export const DEFAULT_MAX_STACK = 99;
/** Höchstzahl je Art im Zählbeutel (`pouch`). */
export const POUCH_MAX = 9999;

export type HudIcon =
  | { kind: 'swatch'; color: string }
  | { kind: 'glyph'; name: string }
  /** Farbiges Mini-Icon aus `@brett-und-blatt/ui/farbig` (#1910), z. B. `holz`, `befehl-bauen`. */
  | { kind: 'item'; name: string }
  /** `mask`: Bild nur als Form, gefüllt mit der Textfarbe des Umfelds (Strichsymbole passen sich dem hellen und dunklen Aussehen an). */
  /** `color`: Ersatzfarbe für Flächen ohne Bild (VR-Tafeln, Reaktionsrad). */
  /** `turn`: Bilder einer vollen Drehung, erst bei Bedarf gezeichnet (Vorschau im Rezeptbuch). */
  | { kind: 'image'; src: string; mask?: boolean; color?: string; turn?: () => readonly string[]; symbol?: string };

export interface ItemDef {
  id: ItemId;
  /** Einzahl, deutsch: 'Planke'. */
  name: string;
  /** 'Planken'; sonst `name`. */
  plural?: string;
  /** Ein Satz für die Großansicht. */
  text?: string;
  /** Reiter im Behälterfenster (`HudSpec.categories`). */
  category: string;
  icon: HudIcon;
  /** Rahmenfarbe des Platzes, z. B. die Materialstufe eines Werkzeugs. */
  accent?: string;
  /** 1 = nicht stapelbar; Standard 99. */
  maxStack: number;
  /** Für Platzfilter und Schnellverschieben, z. B. 'block', 'werkzeug'. */
  tags?: readonly string[];
  /** Aktion, wenn der Gegenstand in der Leiste gewählt und benutzt wird. */
  use?: ActionId;
  /** Darf weder weggelegt noch verbraucht werden (Auftragsgegenstand). */
  keep?: boolean;
}

export interface ItemStack {
  item: ItemId;
  /** 1..maxStack (im Zählbeutel bis `POUCH_MAX`). */
  count: number;
  /** Nur wenn eine Welt Zustände braucht (Farbe, Füllstand). Stapel verschmelzen nur bei gleichem `state`. */
  state?: Readonly<Record<string, string | number>>;
}

export type ContainerOwner = { kind: 'player'; id: string } | { kind: 'team'; id: string } | { kind: 'world' };

export interface Container {
  id: ContainerId;
  /** 'grid' = feste Plätze; 'pouch' = Zählbeutel: wird nie voll (bis `POUCH_MAX` je Art), sortiert sich selbst. */
  form: 'grid' | 'pouch';
  /** Länge fest bei 'grid'; beim Zählbeutel je Art höchstens ein Stapel, ohne Lücken. */
  slots: (ItemStack | null)[];
  /** Nur Gegenstände mit einem dieser Tags. */
  accepts?: readonly string[];
  owner: ContainerOwner;
  /** Wer über Änderungen entscheidet (Abschnitt 2.5). */
  authority: 'local' | 'host';
  /** Zählt jede Änderung; Grundlage für den Abgleich. */
  rev: number;
}

export interface SlotRef {
  container: ContainerId;
  index: number;
}

/** Alle Behälter einer Welt oder eines Spielers, nach Kennung. */
export type Containers = Readonly<Record<ContainerId, Container>>;

const indexCache = new WeakMap<readonly ItemDef[], ReadonlyMap<ItemId, { def: ItemDef; order: number }>>();

/** Nachschlagetabelle der Gegenstände (zwischengespeichert je Liste). */
export function itemIndex(defs: readonly ItemDef[]): ReadonlyMap<ItemId, { def: ItemDef; order: number }> {
  let map = indexCache.get(defs);
  if (!map) {
    const fresh = new Map<ItemId, { def: ItemDef; order: number }>();
    defs.forEach((def, order) => {
      if (!fresh.has(def.id)) fresh.set(def.id, { def, order });
    });
    map = fresh;
    indexCache.set(defs, map);
  }
  return map;
}

export function defOf(defs: readonly ItemDef[], item: ItemId): ItemDef | undefined {
  return itemIndex(defs).get(item)?.def;
}

function stateKey(state: ItemStack['state']): string {
  if (!state) return '';
  const keys = Object.keys(state).sort();
  if (keys.length === 0) return '';
  return JSON.stringify(keys.map((k) => [k, state[k]]));
}

/** Gleicher Zustand (fehlend und leer gelten als gleich). */
export function sameItemState(a: ItemStack['state'], b: ItemStack['state']): boolean {
  return stateKey(a) === stateKey(b);
}

/** Zwei Stapel dürfen verschmelzen: gleiche Art und gleicher Zustand. */
export function canStack(a: Pick<ItemStack, 'item' | 'state'>, b: Pick<ItemStack, 'item' | 'state'>): boolean {
  return a.item === b.item && sameItemState(a.state, b.state);
}

/** Größter Stapel einer Art in diesem Behälter. */
export function stackLimit(container: Pick<Container, 'form'>, def: ItemDef | undefined): number {
  if (container.form === 'pouch') return POUCH_MAX;
  const max = def?.maxStack;
  return typeof max === 'number' && Number.isInteger(max) && max >= 1 ? max : DEFAULT_MAX_STACK;
}

/** Lässt der Filter des Behälters diese Art zu? */
export function acceptsItem(container: Pick<Container, 'accepts'>, def: ItemDef | undefined): boolean {
  if (!container.accepts || container.accepts.length === 0) return true;
  const tags = def?.tags ?? [];
  return container.accepts.some((tag) => tags.includes(tag));
}

/** Kopie eines Stapels (ohne leeren Zustand). */
export function cloneStack(stack: ItemStack, count = stack.count): ItemStack {
  return stack.state && Object.keys(stack.state).length > 0 ? { item: stack.item, count, state: { ...stack.state } } : { item: stack.item, count };
}

/** Ordnungsschlüssel für Sortieren und Zählbeutel: Reihenfolge in `defs`, dann Kennung, dann Zustand. */
export function itemOrder(defs: readonly ItemDef[], stack: Pick<ItemStack, 'item' | 'state'>): [number, string, string] {
  const entry = itemIndex(defs).get(stack.item);
  return [entry ? entry.order : Number.MAX_SAFE_INTEGER, stack.item, stateKey(stack.state)];
}

export function compareOrder(a: [number, string, string], b: [number, string, string]): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
  if (a[2] !== b[2]) return a[2] < b[2] ? -1 : 1;
  return 0;
}
