import {
  POUCH_MAX,
  acceptsItem,
  canStack,
  cloneStack,
  compareOrder,
  defOf,
  itemIndex,
  itemOrder,
  stackLimit,
  type Container,
  type ContainerId,
  type ContainerOwner,
  type Containers,
  type ItemDef,
  type ItemId,
  type ItemStack,
  type SlotRef,
} from './items';
import type { HudSpec } from './layout';

/*
 * Reine Behälter-Funktionen (Abschnitt 2.6). Nichts wird verändert, jede Funktion gibt neue Behälter zurück;
 * geänderte Behälter zählen `rev` um eins hoch.
 */

/** Ablehnungsgründe (Abschnitt 2.5); `busy` (H4): zu viele Umschläge eines Absenders (`WorldMessageBudget`). */
export type IntentRefusal = 'unknown' | 'forbidden' | 'empty' | 'full' | 'missing' | 'stale' | 'kept' | 'filter' | 'busy';

export type Refused = { ok: false; reason: IntentRefusal };

export interface ContainerDef {
  id: ContainerId;
  label: string;
  form: 'grid' | 'pouch';
  size: number;
  accepts?: readonly string[];
  authority: 'local' | 'host';
}

/** Leerer Behälter aus der Spezifikation. */
export function createContainer(def: ContainerDef, owner: ContainerOwner): Container {
  const size = def.form === 'grid' ? Math.max(0, Math.trunc(def.size)) : 0;
  return {
    id: def.id,
    form: def.form,
    slots: Array.from({ length: size }, () => null),
    ...(def.accepts && def.accepts.length > 0 ? { accepts: [...def.accepts] } : {}),
    owner,
    authority: def.authority,
    rev: 0,
  };
}

function listOf(containers: readonly Container[] | Containers): readonly Container[] {
  return Array.isArray(containers) ? containers : Object.values(containers);
}

/** Summe einer Art über alle Behälter (alle Zustände). */
export function countOf(containers: readonly Container[] | Containers, item: ItemId): number {
  let sum = 0;
  for (const c of listOf(containers)) for (const s of c.slots) if (s && s.item === item) sum += s.count;
  return sum;
}

/** Wie viele Stück dieser Art (mit diesem Zustand) noch hineinpassen. */
export function freeSpaceFor(container: Container, defs: readonly ItemDef[], item: ItemId, state?: ItemStack['state']): number {
  const def = defOf(defs, item);
  if (!acceptsItem(container, def)) return 0;
  const limit = stackLimit(container, def);
  const probe = { item, state };
  if (container.form === 'pouch') {
    const have = container.slots.find((s) => s && canStack(s, probe));
    return POUCH_MAX - (have ? have.count : 0);
  }
  let free = 0;
  for (const s of container.slots) {
    if (!s) free += limit;
    else if (canStack(s, probe)) free += Math.max(0, limit - s.count);
  }
  return free;
}

/** Arbeitskopie: Behälter werden erst beim ersten Ändern kopiert. */
class Draft {
  private readonly copies = new Map<ContainerId, Container>();
  constructor(private readonly base: Containers) {}

  get(id: ContainerId): Container | undefined {
    return this.copies.get(id) ?? this.base[id];
  }

  edit(id: ContainerId): Container {
    let c = this.copies.get(id);
    if (!c) {
      const orig = this.base[id];
      if (!orig) throw new Error(`Unbekannter Behälter ${id}`);
      c = { ...orig, slots: orig.slots.map((s) => (s ? cloneStack(s) : null)), rev: orig.rev + 1 };
      this.copies.set(id, c);
    }
    return c;
  }

  changed(): boolean {
    return this.copies.size > 0;
  }

  result(): Containers {
    if (this.copies.size === 0) return this.base;
    const out: Record<ContainerId, Container> = { ...this.base };
    for (const [id, c] of this.copies) out[id] = c;
    return out;
  }
}

function sortPouch(c: Container, defs: readonly ItemDef[]): void {
  const stacks = c.slots.filter((s): s is ItemStack => s !== null && s.count > 0);
  stacks.sort((a, b) => compareOrder(itemOrder(defs, a), itemOrder(defs, b)));
  c.slots = stacks;
}

/** Legt bis zu `count` Stück in einen Behälter; Durchgang 1 füllt angebrochene Stapel, Durchgang 2 leere Plätze. Gibt die gelegte Menge zurück. */
function putInto(draft: Draft, id: ContainerId, defs: readonly ItemDef[], stack: ItemStack, count: number, pass: 1 | 2): number {
  const view = draft.get(id);
  if (!view || count <= 0) return 0;
  const def = defOf(defs, stack.item);
  if (!acceptsItem(view, def)) return 0;
  const limit = stackLimit(view, def);
  if (view.form === 'pouch') {
    const at = view.slots.findIndex((s) => s && canStack(s, stack));
    if (pass === 1 && at < 0) return 0;
    const have = at >= 0 ? view.slots[at]!.count : 0;
    const n = Math.min(count, POUCH_MAX - have);
    if (n <= 0) return 0;
    const c = draft.edit(id);
    if (at >= 0) c.slots[at] = { ...c.slots[at]!, count: have + n };
    else {
      c.slots.push(cloneStack(stack, n));
      sortPouch(c, defs);
    }
    return n;
  }
  let left = count;
  for (let i = 0; i < view.slots.length && left > 0; i += 1) {
    const s = draft.get(id)!.slots[i];
    if (pass === 1 && s && canStack(s, stack) && s.count < limit) {
      const n = Math.min(left, limit - s.count);
      const c = draft.edit(id);
      c.slots[i] = { ...c.slots[i]!, count: s.count + n };
      left -= n;
    } else if (pass === 2 && !s) {
      const n = Math.min(left, limit);
      draft.edit(id).slots[i] = cloneStack(stack, n);
      left -= n;
    }
  }
  return count - left;
}

function addInto(draft: Draft, ids: readonly ContainerId[], defs: readonly ItemDef[], stack: ItemStack, count: number): number {
  let left = count;
  for (const pass of [1, 2] as const) {
    for (const id of ids) {
      if (left <= 0) break;
      left -= putInto(draft, id, defs, stack, left, pass);
    }
  }
  return count - left;
}

export interface AddResult {
  containers: Container[];
  /** Was nicht hineinpasste. */
  rest: ItemStack[];
}

/**
 * Füllt zuerst angebrochene Stapel derselben Art (kleinster Index zuerst, Behälter in der gegebenen Reihenfolge),
 * dann leere Plätze; gibt den Rest zurück. Mit `all: true` ändert sich nichts, wenn ein Rest bliebe.
 */
export function addStacks(containers: readonly Container[], defs: readonly ItemDef[], stacks: readonly ItemStack[], options: { all?: boolean } = {}): AddResult {
  const base: Record<ContainerId, Container> = {};
  for (const c of containers) base[c.id] = c;
  const draft = new Draft(base);
  const ids = containers.map((c) => c.id);
  const rest: ItemStack[] = [];
  for (const stack of stacks) {
    if (!(stack.count > 0)) continue;
    const put = addInto(draft, ids, defs, stack, stack.count);
    if (put < stack.count) rest.push(cloneStack(stack, stack.count - put));
  }
  if (options.all && rest.length > 0) return { containers: [...containers], rest: stacks.filter((s) => s.count > 0).map((s) => cloneStack(s)) };
  const out = draft.result();
  return { containers: ids.map((id) => out[id]!), rest };
}

function takeFrom(draft: Draft, ids: readonly ContainerId[], item: ItemId, count: number, state?: ItemStack['state']): boolean {
  let have = 0;
  for (const id of ids) for (const s of draft.get(id)?.slots ?? []) if (s && s.item === item && (state === undefined || canStack(s, { item, state }))) have += s.count;
  if (have < count) return false;
  let left = count;
  for (const id of ids) {
    const view = draft.get(id);
    if (!view) continue;
    for (let i = view.slots.length - 1; i >= 0 && left > 0; i -= 1) {
      const s = draft.get(id)!.slots[i];
      if (!s || s.item !== item || (state !== undefined && !canStack(s, { item, state }))) continue;
      const n = Math.min(left, s.count);
      const c = draft.edit(id);
      if (n === s.count) {
        if (c.form === 'pouch') c.slots.splice(i, 1);
        else c.slots[i] = null;
      } else c.slots[i] = { ...s, count: s.count - n };
      left -= n;
    }
  }
  return true;
}

/**
 * Nimmt `count` Stück einer Art (Behälter in der gegebenen Reihenfolge, je Behälter vom letzten Platz zuerst, damit die
 * Leiste vorn stabil bleibt); `null`, wenn zu wenig da ist. Ohne `state` zählt jeder Zustand.
 */
export function removeItems(containers: readonly Container[], item: ItemId, count: number, state?: ItemStack['state']): Container[] | null {
  if (!Number.isInteger(count) || count < 0) return null;
  const base: Record<ContainerId, Container> = {};
  for (const c of containers) base[c.id] = c;
  const draft = new Draft(base);
  if (!takeFrom(draft, containers.map((c) => c.id), item, count, state)) return null;
  const out = draft.result();
  return containers.map((c) => out[c.id]!);
}

/** Hälfte zum Teilen (aufgerundet). */
export function half(n: number): number {
  return Math.ceil(n / 2);
}

/** Teilt einen Stapel in zwei; `count` zwischen 1 und `stack.count − 1`, sonst `null`. */
export function splitStack(stack: ItemStack, count: number): [ItemStack, ItemStack] | null {
  if (!Number.isInteger(count) || count < 1 || count >= stack.count) return null;
  return [cloneStack(stack, stack.count - count), cloneStack(stack, count)];
}

/** Verschmilzt `b` in `a` bis `maxStack`: `[verschmolzen, rest]`; `null` bei fremder Art oder anderem Zustand. */
export function mergeStacks(a: ItemStack, b: ItemStack, maxStack: number): [ItemStack, ItemStack | null] | null {
  if (!canStack(a, b)) return null;
  const total = a.count + b.count;
  const merged = Math.min(total, Math.max(a.count, maxStack));
  return [cloneStack(a, merged), total > merged ? cloneStack(b, total - merged) : null];
}

export type MoveOutcome = { ok: true; containers: Containers; moved: number; item: ItemId } | Refused;

function ownerKey(c: Container): string {
  return c.owner.kind === 'world' ? 'world' : `${c.owner.kind}:${c.owner.id}`;
}

function slotAt(c: Container | undefined, index: number): ItemStack | null | undefined {
  if (!c || !Number.isInteger(index) || index < 0 || index >= c.slots.length) return undefined;
  return c.slots[index];
}

function validCount(count: number | undefined, max: number): number | null {
  if (count === undefined) return max;
  return Number.isInteger(count) && count >= 1 && count <= max ? count : null;
}

/**
 * Verschiebt einen Stapel (ganz oder `count` Stück). Ziel leer: ablegen. Gleiche Art und gleicher Zustand: verschmelzen bis
 * `maxStack`, der Rest bleibt. Andere Art und ganzer Stapel: tauschen. Andere Art und Teilmenge: abgelehnt (`full`).
 * In einen Zählbeutel wird nach Art gelegt (der Index zählt dort nicht). Filter `accepts` und `keep` gelten.
 */
export function moveStack(containers: Containers, defs: readonly ItemDef[], from: SlotRef, to: SlotRef, count?: number): MoveOutcome {
  const src = containers[from.container];
  const dst = containers[to.container];
  if (!src || !dst) return { ok: false, reason: 'unknown' };
  const stack = slotAt(src, from.index);
  if (stack === undefined || stack === null) return { ok: false, reason: 'empty' };
  const n0 = validCount(count, stack.count);
  if (n0 === null) return { ok: false, reason: 'missing' };
  const def = defOf(defs, stack.item);
  if (def?.keep && ownerKey(src) !== ownerKey(dst)) return { ok: false, reason: 'kept' };
  if (!acceptsItem(dst, def)) return { ok: false, reason: 'filter' };
  const draft = new Draft(containers);

  if (dst.form === 'pouch') {
    if (src.id === dst.id) return { ok: true, containers, moved: 0, item: stack.item };
    const fits = Math.min(n0, freeSpaceFor(dst, defs, stack.item, stack.state));
    if (fits <= 0) return { ok: false, reason: 'full' };
    takeSlot(draft, from, fits);
    addInto(draft, [dst.id], defs, stack, fits);
    return { ok: true, containers: draft.result(), moved: fits, item: stack.item };
  }

  const target = slotAt(dst, to.index);
  if (target === undefined) return { ok: false, reason: 'unknown' };
  if (src.id === dst.id && from.index === to.index) return { ok: true, containers, moved: 0, item: stack.item };
  const limit = stackLimit(dst, def);

  if (target === null) {
    const n = Math.min(n0, limit);
    takeSlot(draft, from, n);
    draft.edit(dst.id).slots[to.index] = cloneStack(stack, n);
    return { ok: true, containers: draft.result(), moved: n, item: stack.item };
  }
  if (canStack(target, stack)) {
    const n = Math.min(n0, limit - target.count);
    if (n <= 0) return { ok: false, reason: 'full' };
    takeSlot(draft, from, n);
    const c = draft.edit(dst.id);
    c.slots[to.index] = { ...c.slots[to.index]!, count: target.count + n };
    return { ok: true, containers: draft.result(), moved: n, item: stack.item };
  }
  // Andere Art: nur der ganze Stapel tauscht.
  if (n0 !== stack.count || stack.count > limit) return { ok: false, reason: 'full' };
  const otherDef = defOf(defs, target.item);
  if (otherDef?.keep && ownerKey(src) !== ownerKey(dst)) return { ok: false, reason: 'kept' };
  if (!acceptsItem(src, otherDef)) return { ok: false, reason: 'filter' };
  if (src.form === 'pouch') {
    if (freeSpaceFor(src, defs, target.item, target.state) < target.count) return { ok: false, reason: 'full' };
    takeSlot(draft, from, stack.count);
    draft.edit(dst.id).slots[to.index] = cloneStack(stack);
    addInto(draft, [src.id], defs, target, target.count);
  } else {
    if (target.count > stackLimit(src, otherDef)) return { ok: false, reason: 'full' };
    draft.edit(src.id).slots[from.index] = cloneStack(target);
    draft.edit(dst.id).slots[to.index] = cloneStack(stack);
  }
  return { ok: true, containers: draft.result(), moved: stack.count, item: stack.item };
}

function takeSlot(draft: Draft, ref: SlotRef, n: number): void {
  const c = draft.edit(ref.container);
  const s = c.slots[ref.index]!;
  if (n >= s.count) {
    if (c.form === 'pouch') c.slots.splice(ref.index, 1);
    else c.slots[ref.index] = null;
  } else c.slots[ref.index] = { ...s, count: s.count - n };
}

/** Ziele für Schnellverschieben aus einem Behälter: erste passende Regel in `spec.transfer` (`'*'` gilt für alle). */
export function transferTargets(spec: Pick<HudSpec, 'transfer'>, from: ContainerId): ContainerId[] | null {
  const rule = spec.transfer.find((r) => r.from === from) ?? spec.transfer.find((r) => r.from === '*');
  return rule ? rule.to.filter((id) => id !== from) : null;
}

/**
 * Schnellverschieben nach `spec.transfer`: die Ziele der ersten passenden Regel der Reihe nach, je Ziel wie `addStacks`.
 * Passt nicht alles, bleibt der Rest liegen. Ohne Regel: abgelehnt (`forbidden`); passt gar nichts: `full`.
 */
export function quickTransfer(containers: Containers, defs: readonly ItemDef[], spec: Pick<HudSpec, 'transfer'>, from: SlotRef, count?: number): MoveOutcome {
  const src = containers[from.container];
  if (!src) return { ok: false, reason: 'unknown' };
  const stack = slotAt(src, from.index);
  if (stack === undefined || stack === null) return { ok: false, reason: 'empty' };
  const n0 = validCount(count, stack.count);
  if (n0 === null) return { ok: false, reason: 'missing' };
  const targets = transferTargets(spec, src.id);
  if (!targets || targets.length === 0) return { ok: false, reason: 'forbidden' };
  const def = defOf(defs, stack.item);
  const allowed = targets.filter((id) => containers[id] && !(def?.keep && ownerKey(containers[id]!) !== ownerKey(src)));
  if (allowed.length === 0) return { ok: false, reason: targets.some((id) => containers[id]) ? 'kept' : 'unknown' };
  const draft = new Draft(containers);
  takeSlot(draft, from, n0);
  const moved = addInto(draft, allowed, defs, stack, n0);
  if (moved <= 0) return { ok: false, reason: allowed.some((id) => acceptsItem(containers[id]!, def)) ? 'full' : 'filter' };
  if (moved < n0) {
    // Rest zurück an den alten Platz (dort war er eben noch, passt also).
    const c = draft.edit(src.id);
    const rest = n0 - moved;
    if (c.form === 'pouch') addInto(draft, [src.id], defs, stack, rest);
    else {
      const cur = c.slots[from.index];
      c.slots[from.index] = cur ? { ...cur, count: cur.count + rest } : cloneStack(stack, rest);
    }
  }
  return { ok: true, containers: draft.result(), moved, item: stack.item };
}

/** Verschmilzt gleiche Stapel und ordnet nach Kategorie, dann nach Reihenfolge in `spec.items`. `pouch` ist immer sortiert. */
export function sortContainer(container: Container, defs: readonly ItemDef[], spec: Pick<HudSpec, 'categories'>): Container {
  const catOrder = new Map(spec.categories.map((c, i) => [c.id, i]));
  const index = itemIndex(defs);
  const totals: ItemStack[] = [];
  for (const s of container.slots) {
    if (!s) continue;
    const same = totals.find((t) => canStack(t, s));
    if (same) same.count += s.count;
    else totals.push(cloneStack(s));
  }
  const key = (s: ItemStack): [number, number, string, string] => {
    const o = itemOrder(defs, s);
    const cat = index.get(s.item)?.def.category;
    return [cat !== undefined ? (catOrder.get(cat) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER, o[0], o[1], o[2]];
  };
  totals.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka[0] !== kb[0]) return ka[0] - kb[0];
    return compareOrder([ka[1], ka[2], ka[3]], [kb[1], kb[2], kb[3]]);
  });
  let slots: (ItemStack | null)[];
  if (container.form === 'pouch') slots = totals;
  else {
    slots = [];
    for (const t of totals) {
      const limit = stackLimit(container, index.get(t.item)?.def);
      for (let left = t.count; left > 0; left -= limit) slots.push(cloneStack(t, Math.min(left, limit)));
    }
    while (slots.length < container.slots.length) slots.push(null);
  }
  if (JSON.stringify(slots) === JSON.stringify(container.slots)) return container;
  return { ...container, slots, rev: container.rev + 1 };
}

// ---------------------------------------------------------------------------
// Brücke zum Zählbeutel von Klötzchenland (`Beutel` = Art → Anzahl)

/** Zählbeutel aus einer Tabelle Art → Anzahl (Anzahlen ≤ 0 fallen weg, über `POUCH_MAX` wird gekappt). */
export function beutelToContainer(beutel: Readonly<Partial<Record<ItemId, number>>>, defs: readonly ItemDef[], options: { id?: ContainerId; owner?: ContainerOwner } = {}): Container {
  const c: Container = {
    id: options.id ?? 'beutel',
    form: 'pouch',
    slots: [],
    owner: options.owner ?? { kind: 'player', id: 'ich' },
    authority: 'local',
    rev: 0,
  };
  for (const [item, raw] of Object.entries(beutel)) {
    const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.min(POUCH_MAX, Math.trunc(raw)) : 0;
    if (n > 0) c.slots.push({ item, count: n });
  }
  sortPouch(c, defs);
  return c;
}

/**
 * Tabelle Art → Anzahl aus einem Behälter. Arten aus `keep` bleiben mit 0 stehen, wenn nichts mehr da ist
 * (so sieht der Beutel nach dem Verbrauch aus wie vorher: `{ holz: 0 }`).
 */
export function containerToBeutel(container: Container, keep?: Readonly<Partial<Record<ItemId, number>>>): Partial<Record<ItemId, number>> {
  const out: Partial<Record<ItemId, number>> = {};
  if (keep) for (const k of Object.keys(keep)) out[k] = 0;
  for (const s of container.slots) if (s) out[s.item] = (out[s.item] ?? 0) + s.count;
  return out;
}
