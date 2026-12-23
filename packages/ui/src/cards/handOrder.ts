/*
 * Reihenfolge der eigenen Handkarten (Eins!, Mau-Mau, Stichspiele u. a.): nur Anzeige, der Spielstand bleibt
 * unberührt. Reine Funktionen ohne React; die Sortierungen bringt jedes Spiel selbst mit.
 */

/** Sortierungen eines Spiels: die übliche (`auto`), nach Farbe oder nach Zahl. */
export type AutoHandSort = 'auto' | 'color' | 'number';

/** Wie die eigene Hand angezeigt wird: eine Sortierung des Spiels oder die selbst gewählte Reihenfolge. */
export type HandSort = AutoHandSort | 'manual';

export const HAND_SORTS: readonly HandSort[] = ['color', 'number', 'manual'];

export const HAND_SORT_LABELS: Record<HandSort, string> = { auto: 'Üblich', color: 'Farbe', number: 'Zahl', manual: 'Eigene' };

/** Gemerkte Wahl dieses Geräts; ohne Speicher oder mit unbekanntem Wert die erste Sortierung des Spiels. */
export function readHandSort<M extends HandSort = 'color' | 'number' | 'manual'>(storageKey: string, modes: readonly M[] = HAND_SORTS as readonly M[]): M {
  try {
    const raw = window.localStorage.getItem(storageKey);
    return modes.find((mode) => mode === raw) ?? modes[0]!;
  } catch {
    return modes[0]!;
  }
}

export function writeHandSort(storageKey: string, mode: HandSort): void {
  try {
    window.localStorage.setItem(storageKey, mode);
  } catch {
    /* ohne Speicher gilt die Wahl nur für diese Sitzung */
  }
}

/** Eine Handkarte: ihre Kennung selbst (Text oder Zahl) oder ein Objekt mit `id`. */
export type HandItem = string | number | { readonly id: string };

export const handItemId = (item: HandItem): string => (typeof item === 'object' ? item.id : String(item));

/**
 * Eigene Reihenfolge anwenden: Karten aus `order` stehen an ihrer Stelle, neu gezogene kommen hinten dazu,
 * abgelegte fallen weg. Das Ergebnis enthält immer genau die Karten aus `hand`.
 */
export function applyManualOrder<T extends HandItem>(hand: readonly T[], order: readonly string[]): T[] {
  const byId = new Map(hand.map((card) => [handItemId(card), card]));
  const kept = order.flatMap((id) => {
    const card = byId.get(id);
    return card === undefined ? [] : [card];
  });
  const known = new Set(order);
  return [...kept, ...hand.filter((card) => !known.has(handItemId(card)))];
}

/** Zieht die Karte `moving` vor die Karte `before` (oder ans Ende, wenn `before` fehlt). */
export function moveBefore(ids: readonly string[], moving: string, before: string | null): string[] {
  const rest = ids.filter((id) => id !== moving);
  const at = before === null ? -1 : rest.indexOf(before);
  if (at === -1) return [...rest, moving];
  return [...rest.slice(0, at), moving, ...rest.slice(at)];
}

/** Setzt die Karte `moving` auf den Platz der Karte `target`; so sind auch die beiden Enden erreichbar. */
export function moveTo(ids: readonly string[], moving: string, target: string): string[] {
  const at = ids.indexOf(target);
  if (at === -1 || !ids.includes(moving)) return [...ids];
  const rest = ids.filter((id) => id !== moving);
  return [...rest.slice(0, at), moving, ...rest.slice(at)];
}

/**
 * Umstellen ohne Ziehen (Controller, Tastatur, Antippen): Die erste Karte wird gewählt, die zweite nennt den
 * neuen Platz. Dieselbe Karte noch einmal hebt die Wahl auf. `order` ist `null`, solange sich nichts ändert.
 */
export function arrangeTap(ids: readonly string[], picked: string | null, tapped: string): { picked: string | null; order: string[] | null } {
  if (picked === null || !ids.includes(picked)) return { picked: tapped, order: null };
  if (picked === tapped) return { picked: null, order: null };
  return { picked: null, order: moveTo(ids, picked, tapped) };
}
