import { useEffect, useState, type RefObject } from 'react';
import { applyManualOrder, arrangeTap, handItemId, HAND_SORTS, moveBefore, readHandSort, writeHandSort, type AutoHandSort, type HandItem } from './handOrder';

export interface UseHandOrderOptions<T extends HandItem, M extends AutoHandSort> {
  /** Speicherschlüssel der gewählten Sortierung (je Spiel, je Gerät). */
  storageKey: string;
  /** Hand des Platzes, der gerade zusieht – nie die eines anderen. */
  hand: readonly T[];
  /** Dieser Platz; die eigene Reihenfolge wird je Platz gemerkt (Hot-Seat). */
  seat: number | null;
  /** Sortierungen des Spiels, die erste gilt ohne eigene Wahl; „Eigene“ kommt immer dazu. */
  modes?: readonly M[];
  /** Die Sortierungen des Spiels. */
  sortBy: (hand: readonly T[], mode: M) => T[];
  /** Neue Runde (neu gegeben): Die eigene Reihenfolge beginnt von vorn. */
  round?: number | string;
}

/** Sortierung und eigene Reihenfolge der Handkarten; die Knöpfe dazu liefert `HandSortBar`. */
export function useHandOrder<T extends HandItem, M extends AutoHandSort = 'color' | 'number'>({ storageKey, hand, seat, modes, sortBy, round = 0 }: UseHandOrderOptions<T, M>) {
  const all: readonly (M | 'manual')[] = modes ? [...modes, 'manual'] : (HAND_SORTS as readonly (M | 'manual')[]);
  const [sort, setSort] = useState<M | 'manual'>(() => readHandSort(storageKey, all));
  const [orders, setOrders] = useState<Record<string, string[]>>({});
  const [arrange, setArrange] = useState<{ seat: number; picked: string | null } | null>(null);
  /** Zuletzt umgestellte Karte, damit das Spiel ihr den Fokus zurückgeben kann. */
  const [moved, setMoved] = useState<{ id: string } | null>(null);

  const key = `${seat}:${round}`;
  // Ohne eigene Reihenfolge (neue Runde, erstes Laden) steht die Hand wie in der ersten Sortierung.
  const sorted = sort === 'manual' ? applyManualOrder(sortBy(hand, all[0] as M), (seat !== null && orders[key]) || []) : sortBy(hand, sort);
  const ids = sorted.map(handItemId);
  const arranging = sort === 'manual' && seat !== null && arrange?.seat === seat;
  const picked = arranging && arrange.picked !== null && ids.includes(arrange.picked) ? arrange.picked : null;

  // Nach dem Weiterreichen des Geräts beginnt niemand mitten im Umstellen.
  useEffect(() => {
    setArrange(null);
    setMoved(null);
  }, [seat]);

  const setOrder = (order: string[]) => {
    if (seat !== null) setOrders((old) => ({ ...old, [key]: order }));
  };

  return {
    sort,
    modes: all,
    hand: sorted,
    arranging,
    picked,
    moved,
    choose(mode: M | 'manual') {
      // Beim Wechsel zu „Eigene“ bleibt die Hand zunächst, wie sie gerade aussieht.
      if (mode === 'manual' && sort !== 'manual') setOrder(ids);
      if (mode !== 'manual') setArrange(null);
      setSort(mode);
      writeHandSort(storageKey, mode);
    },
    /** Ziehen: die Karte `moving` vor die Karte `before` legen. */
    drag(moving: string, before: string) {
      setOrder(moveBefore(ids, moving, before === moving ? null : before));
    },
    toggleArranging() {
      setArrange(arranging || seat === null ? null : { seat, picked: null });
    },
    /** Antippen (oder A am Controller) einer Karte während des Umstellens. */
    tap(card: string | number) {
      if (!arranging || seat === null) return;
      const next = arrangeTap(ids, picked, String(card));
      setArrange({ seat, picked: next.picked });
      if (next.order) {
        setOrder(next.order);
        setMoved({ id: picked! });
      }
    },
  };
}

/** Nach dem Umstellen bleibt der Fokus (Controller, Tastatur) auf der verschobenen Karte (`data-hand-id`). */
export function useMovedFocus(moved: { id: string } | null, container: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!moved) return;
    const el = [...(container.current?.querySelectorAll<HTMLElement>('[data-hand-id]') ?? [])].find((card) => card.dataset.handId === moved.id);
    (el?.matches('button') ? el : el?.querySelector<HTMLElement>('button'))?.focus();
  }, [moved, container]);
}

/** Ansage einer Karte, während umgestellt wird; sonst `undefined`. */
export function arrangeLabel(order: { arranging: boolean; picked: string | null }, card: string | number, name: string): string | undefined {
  if (!order.arranging) return undefined;
  if (order.picked === null) return `${name} – zum Verschieben wählen`;
  return order.picked === String(card) ? `${name} – gewählt` : `Gewählte Karte an den Platz von ${name} legen`;
}
