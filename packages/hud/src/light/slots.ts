import { moveStack } from './containers';
import { compareOrder, defOf, itemOrder, stackLimit, type Container, type ContainerId, type ItemDef, type ItemId, type ItemStack } from './items';

/*
 * Echte Plätze mit Stapeln über einem Zählbeutel (wie Minecraft und Hytale). Der Bestand bleibt die Zahl je Art (Zählbeutel bzw.
 * Inventarbuch, dort wird nichts umgestellt); die Plätze sagen nur, **wo** die Stücke liegen, und werden mit jedem neuen Bestand
 * abgeglichen. Geht die Aufteilung verloren, fehlt nichts. Die ersten `HOTBAR_SIZE` Plätze sind die Leiste, danach der Beutel.
 */

export type SlotLayout = readonly (ItemStack | null)[];

export const HOTBAR_SIZE = 9;
/** Leiste plus drei Reihen Beutel; mehr Reihen entstehen nur, wenn sonst etwas nicht hineinpasste. */
export const SLOT_COUNT = 36;

const limitOf = (defs: readonly ItemDef[], item: ItemId) => stackLimit({ form: 'grid' }, defOf(defs, item));

/** Die Aufteilung als Behälter mit festen Plätzen. */
export function slotContainer(id: ContainerId, layout: SlotLayout): Container {
  return { id, form: 'grid', slots: [...layout], owner: { kind: 'player', id: 'ich' }, authority: 'local', rev: 0 };
}

/** Auf mindestens `size` Plätze und ganze Reihen bringen; leere Reihen am Ende darüber hinaus fallen weg. */
function sized(slots: (ItemStack | null)[], size = SLOT_COUNT): (ItemStack | null)[] {
  let last = slots.length - 1;
  while (last >= 0 && !slots[last]) last -= 1;
  const length = Math.max(size, Math.ceil((last + 1) / HOTBAR_SIZE) * HOTBAR_SIZE);
  return Array.from({ length }, (_, i) => slots[i] ?? null);
}

export interface SlotPrefer {
  /** Von diesem Platz zuerst nehmen (der gewählte bzw. der angefasste). */
  take?: number | null;
  /** Neues zuerst hierhin (das Ziel eines Verschiebens). */
  put?: number | null;
  /** Ist der Platz `take` danach leer, rückt ein Stapel derselben Art nach (Hytale „Leiste auffüllen“). */
  refill?: boolean;
}

/**
 * Gleicht die Plätze mit dem Bestand ab. Zu viel: zuerst vom Platz `take`, sonst von hinten. Neu: erst auf `put`, dann
 * angebrochene Stapel, dann freie Plätze, jeweils von vorn (die Leiste zuerst, wie beim Aufsammeln in Minecraft). `size` ist
 * die Zahl der Plätze, die es mindestens gibt.
 */
export function reconcileSlots(layout: SlotLayout, counts: Readonly<Partial<Record<ItemId, number>>>, defs: readonly ItemDef[], prefer: SlotPrefer = {}, size = SLOT_COUNT): (ItemStack | null)[] {
  const slots: (ItemStack | null)[] = layout.map((s) => (s && s.count > 0 ? { ...s, count: Math.min(s.count, limitOf(defs, s.item)) } : null));
  const have = new Map<ItemId, number>();
  for (const s of slots) if (s) have.set(s.item, (have.get(s.item) ?? 0) + s.count);
  const items = [...new Set([...have.keys(), ...Object.keys(counts)])].sort((a, b) => compareOrder(itemOrder(defs, { item: a }), itemOrder(defs, { item: b })));
  const takeFrom = prefer.take ?? -1;
  // Erst wegnehmen, damit frei gewordene Plätze für Neues da sind.
  for (const item of items) {
    let over = (have.get(item) ?? 0) - Math.max(0, Math.trunc(counts[item] ?? 0));
    const order = [takeFrom, ...slots.map((_, i) => slots.length - 1 - i)];
    for (const i of order) {
      const s = slots[i];
      if (over <= 0) break;
      if (!s || s.item !== item) continue;
      const n = Math.min(over, s.count);
      slots[i] = n === s.count ? null : { ...s, count: s.count - n };
      over -= n;
      if (i === takeFrom && !slots[i] && prefer.refill) {
        const next = slots.findIndex((o) => o?.item === item);
        if (next >= 0) {
          slots[i] = slots[next]!;
          slots[next] = null;
        }
      }
    }
  }
  for (const item of items) {
    let missing = Math.max(0, Math.trunc(counts[item] ?? 0)) - (have.get(item) ?? 0);
    const limit = limitOf(defs, item);
    const put = prefer.put ?? -1;
    const fill = (i: number) => {
      const s = slots[i] ?? null;
      if (missing <= 0 || (s && s.item !== item)) return;
      const n = Math.min(missing, limit - (s?.count ?? 0));
      if (n <= 0) return;
      slots[i] = { item, count: (s?.count ?? 0) + n };
      missing -= n;
    };
    if (put >= 0 && missing > 0) {
      while (slots.length <= put) slots.push(null);
      fill(put);
    }
    slots.forEach((s, i) => s && fill(i));
    slots.forEach((s, i) => !s && fill(i));
    while (missing > 0) {
      slots.push(null);
      fill(slots.length - 1);
    }
  }
  return sized(slots, size);
}

/** Verschieben innerhalb der Plätze: ablegen, verschmelzen, teilen oder tauschen; `null`, wenn es nicht geht. */
export function moveSlot(layout: SlotLayout, defs: readonly ItemDef[], from: number, to: number, count?: number): (ItemStack | null)[] | null {
  const id = 'plaetze';
  const result = moveStack({ [id]: slotContainer(id, layout) }, defs, { container: id, index: from }, { container: id, index: to }, count);
  return result.ok ? result.containers[id]!.slots : null;
}

/** Umschalt-Klick: aus dem Beutel in die Leiste bzw. umgekehrt, erst zu gleichen Stapeln, dann auf freie Plätze. */
export function shiftSlot(layout: SlotLayout, defs: readonly ItemDef[], from: number): (ItemStack | null)[] {
  let slots = [...layout];
  const item = slots[from]?.item;
  if (!item) return slots;
  const inBar = from < HOTBAR_SIZE;
  const targets = slots.map((_, i) => i).filter((i) => i < HOTBAR_SIZE !== inBar);
  for (const i of [...targets.filter((i) => slots[i]?.item === item), ...targets.filter((i) => !slots[i])]) {
    if (!slots[from]) break;
    slots = moveSlot(slots, defs, from, i) ?? slots;
  }
  return slots;
}

/** Doppelklick: gleiche Stapel auf diesen Platz sammeln, bis er voll ist. */
export function collectSlot(layout: SlotLayout, defs: readonly ItemDef[], at: number): (ItemStack | null)[] {
  let slots = [...layout];
  const item = slots[at]?.item;
  if (!item) return slots;
  const limit = limitOf(defs, item);
  // Angebrochene Stapel zuerst, kleinste zuerst.
  const others = slots.map((s, i) => ({ s, i })).filter(({ s, i }) => i !== at && s?.item === item && s.count < limit).sort((a, b) => a.s!.count - b.s!.count);
  for (const { i } of others) {
    if (slots[at]!.count >= limit) break;
    slots = moveSlot(slots, defs, i, at) ?? slots;
  }
  return slots;
}

/** Legt den ersten Stapel dieser Art auf den Platz (VR-Beutel, Auswahl eines Gegenstands). */
export function bringToSlot(layout: SlotLayout, defs: readonly ItemDef[], item: ItemId, to: number): (ItemStack | null)[] {
  const from = layout.findIndex((s) => s?.item === item);
  return from < 0 || from === to ? [...layout] : (moveSlot(layout, defs, from, to) ?? [...layout]);
}

/**
 * Erste Aufteilung aus der bisherigen Leistenbelegung: Was auf einem Leistenplatz lag (und da ist), liegt dort, alles Übrige
 * im Beutel; die übrigen Leistenplätze bleiben frei.
 */
export function initialSlots(leiste: readonly (ItemId | null)[], counts: Readonly<Partial<Record<ItemId, number>>>, defs: readonly ItemDef[]): (ItemStack | null)[] {
  const bar: (ItemStack | null)[] = Array.from({ length: HOTBAR_SIZE }, (_, i) => {
    const item = leiste[i];
    const n = item ? Math.min(Math.trunc(counts[item] ?? 0), limitOf(defs, item)) : 0;
    return item && n > 0 ? { item, count: n } : null;
  });
  const rest: Partial<Record<ItemId, number>> = { ...counts };
  for (const s of bar) if (s) rest[s.item] = (rest[s.item] ?? 0) - s.count;
  return sized([...bar, ...reconcileSlots([], rest, defs)]);
}

/** Liest eine gespeicherte Aufteilung; Unbrauchbares ergibt `null`. */
export function parseSlots(raw: string | null, defs: readonly ItemDef[]): (ItemStack | null)[] | null {
  try {
    const list = raw ? (JSON.parse(raw) as unknown) : null;
    if (!Array.isArray(list) || list.length > 2000) return null;
    return list.map((s: unknown) => {
      const o = s as Partial<ItemStack> | null;
      return o && typeof o.item === 'string' && defOf(defs, o.item) && Number.isInteger(o.count) && o.count! > 0 ? { item: o.item, count: o.count! } : null;
    });
  } catch {
    return null;
  }
}
