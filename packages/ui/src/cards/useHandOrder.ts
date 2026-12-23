import { useEffect, useState } from 'react';
import { applyManualOrder, arrangeTap, handItemId, moveBefore, readHandSort, writeHandSort, type HandItem, type HandSort } from './handOrder';

export interface UseHandOrderOptions<T extends HandItem> {
  /** Speicherschlüssel der gewählten Sortierung (je Spiel, je Gerät). */
  storageKey: string;
  /** Hand des Platzes, der gerade zusieht – nie die eines anderen. */
  hand: readonly T[];
  /** Dieser Platz; die eigene Reihenfolge wird je Platz gemerkt (Hot-Seat). */
  seat: number | null;
  /** Sortierung des Spiels nach Farbe oder Zahl. */
  sortBy: (hand: readonly T[], mode: 'color' | 'number') => T[];
}

/** Sortierung und eigene Reihenfolge der Handkarten; die Knöpfe dazu liefert `HandSortBar`. */
export function useHandOrder<T extends HandItem>({ storageKey, hand, seat, sortBy }: UseHandOrderOptions<T>) {
  const [sort, setSort] = useState<HandSort>(() => readHandSort(storageKey));
  const [orders, setOrders] = useState<Record<number, string[]>>({});
  const [arrange, setArrange] = useState<{ seat: number; picked: string | null } | null>(null);
  /** Zuletzt umgestellte Karte, damit das Spiel ihr den Fokus zurückgeben kann. */
  const [moved, setMoved] = useState<{ id: string } | null>(null);

  const sorted = sort === 'manual' ? applyManualOrder(hand, (seat !== null && orders[seat]) || []) : sortBy(hand, sort);
  const ids = sorted.map(handItemId);
  const arranging = sort === 'manual' && seat !== null && arrange?.seat === seat;
  const picked = arranging && arrange.picked !== null && ids.includes(arrange.picked) ? arrange.picked : null;

  // Nach dem Weiterreichen des Geräts beginnt niemand mitten im Umstellen.
  useEffect(() => {
    setArrange(null);
    setMoved(null);
  }, [seat]);

  const setOrder = (order: string[]) => {
    if (seat !== null) setOrders((all) => ({ ...all, [seat]: order }));
  };

  return {
    sort,
    hand: sorted,
    arranging,
    picked,
    moved,
    choose(mode: HandSort) {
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
    tap(id: string) {
      if (!arranging || seat === null) return;
      const next = arrangeTap(ids, picked, id);
      setArrange({ seat, picked: next.picked });
      if (next.order) {
        setOrder(next.order);
        setMoved({ id: picked! });
      }
    },
  };
}
