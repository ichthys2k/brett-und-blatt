/* Wo welcher Stapel im Beutel liegt. Das merkt sich jedes Gerät selbst; wie viel man hat, steht allein im Beutel. */
import { DIG_ITEMS } from '@brett-und-blatt/graben';
import { parseSlots, reconcileSlots, type SlotLayout, type SlotPrefer } from '@brett-und-blatt/hud/light';
import { inventoryWritable } from '@brett-und-blatt/hud/store';
import { useEffect, useMemo, useRef, useState } from 'react';

/** Zwei Reihen zu neun; mehr entstehen nur, wenn sonst etwas nicht hineinpasste. */
const BAG_SLOTS = 18;
const PLAETZE_KEY = 'brett-und-blatt:mutschelbach:plaetze';

function loadPlaetze(): SlotLayout {
  try {
    return parseSlots(window.localStorage.getItem(PLAETZE_KEY), DIG_ITEMS) ?? [];
  } catch {
    return [];
  }
}

function savePlaetze(slots: SlotLayout): void {
  // Ein Gast zeichnet nichts auf (#558).
  if (!inventoryWritable()) return;
  try {
    window.localStorage.setItem(PLAETZE_KEY, JSON.stringify(slots));
  } catch {
    // Speicher gesperrt: Die Aufteilung gilt, bis das Fenster zugeht.
  }
}

/** Die Plätze zum Beutel: bei jedem neuen Bestand abgeglichen. `counts` darf nur wechseln, wenn sich der Bestand ändert. */
export function usePlaetze(counts: Readonly<Record<string, number>>) {
  const [arrangement, setArrangement] = useState(loadPlaetze);
  const preferRef = useRef<SlotPrefer>({});
  const countsRef = useRef(counts);
  const layout = useMemo(() => reconcileSlots(arrangement, counts, DIG_ITEMS, preferRef.current, BAG_SLOTS), [arrangement, counts]);
  useEffect(() => {
    // Der Wunsch gilt, bis sich der Bestand wirklich geändert hat (in der Gruppe erst mit der gemeinsamen Reihe).
    if (countsRef.current !== counts) preferRef.current = {};
    countsRef.current = counts;
    if (JSON.stringify(layout) === JSON.stringify(arrangement)) return;
    setArrangement(layout);
    savePlaetze(layout);
  }, [layout, arrangement, counts]);
  return {
    layout,
    bar: false,
    selected: -1,
    onChange: (next: SlotLayout) => {
      setArrangement(next);
      savePlaetze(next);
    },
    onPrefer: (prefer: SlotPrefer) => {
      preferRef.current = prefer;
    },
  };
}
