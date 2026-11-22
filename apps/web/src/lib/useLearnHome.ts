import { useEffect, useState } from 'react';
import { listPacks, type PackSummary } from './ankiStore';
import { OWN } from './collectionSource';
import { dueInfo, useLearner } from './learner';

/** Ein Takt pro Minute, damit fällige Lernkarten und der Tageswechsel nachziehen. */
export function useMinuteClock(): [number, () => void] {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return [now, () => setNow(Date.now())];
}

export type DueCounts = { new: number; learning: number; review: number };
export const dueTotal = (c: DueCounts): number => c.new + c.learning + c.review;

/**
 * Lernquellen für die Übersicht (#649): die eigenen Notizen und die importierten Anki-Pakete mit den heute fälligen
 * Karten. `packs` ist `null`, solange die Liste lädt.
 */
export function useLearnHome() {
  const own = useLearner(OWN);
  const [now] = useMinuteClock();
  const [packs, setPacks] = useState<PackSummary[] | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let cancelled = false;
    listPacks().then(
      (list) => !cancelled && setPacks(list),
      () => !cancelled && setPacks([]),
    );
    return () => {
      cancelled = true;
    };
  }, [version]);
  const ownDue = own.status === 'ready' ? dueInfo(own, now) : null;
  return { own, ownDue, packs, reload: () => setVersion((v) => v + 1) };
}
