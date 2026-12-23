import { useEffect, useState } from 'react';

/*
 * Geführte erste Runde: kurze Hinweise im Planungsbildschirm, nur beim ersten Mal auf diesem Gerät. Sie halten nichts
 * an (auch keine Uhr) und lassen sich jederzeit überspringen. Die Anleitung holt sie zurück.
 */

export interface GuideStep {
  /** Teil des Bildschirms, der hervorgehoben wird. */
  mark: 'shop' | 'board' | 'bonds' | 'ready' | 'money';
  title: string;
  text: string;
}

export const GUIDE_STEPS: readonly GuideStep[] = [
  { mark: 'shop', title: 'Kaufen', text: 'Unten liegt dein Laden. Wähle eine Figur, um sie für Mutscheln zu kaufen. Drei gleiche werden zu einer stärkeren mit 2 Sternen.' },
  { mark: 'board', title: 'Aufstellen', text: 'Wähle eine Figur auf der Bank und dann ein Feld. Deine Stufe sagt, wie viele aufs Feld dürfen. Die obere Reihe steht vorn.' },
  { mark: 'bonds', title: 'Bündnisse', text: 'Jede Figur hat eine Spielart und eine Zunft. Stehen 2 oder 4 verschiedene einer Gruppe auf dem Feld, hilft dir ihr Bündnis.' },
  { mark: 'ready', title: 'Wettstreit und Mut', text: 'Nach „Fertig“ werfen die Figuren von allein mit Schneebällen. Wer verliert, büßt Mut ein. Bei 0 Mut scheidest du aus.' },
  { mark: 'money', title: 'Mutscheln und Zinsen', text: 'Jede Runde gibt es Mutscheln, für je 10 gesparte 1 Zinsen dazu. Diese Tipps findest du wieder unter „Anleitung“.' },
];

const KEY = 'brett-und-blatt:tafelrunde-einstieg';
const RESTART = 'tr-guide-restart';

/** Nächster Schritt (Index); ab `GUIDE_STEPS.length` ist die Führung vorbei. Ohne Speicher gilt sie nur bis zum Neuladen. */
let fallback = 0;
export function readGuideStep(): number {
  try {
    const n = Number(window.localStorage.getItem(KEY) ?? 0);
    return Number.isInteger(n) && n >= 0 ? n : 0;
  } catch {
    return fallback;
  }
}
function writeGuideStep(step: number): void {
  fallback = step;
  try {
    window.localStorage.setItem(KEY, String(step));
  } catch {
    // Privater Modus: die Führung läuft dann nur im Speicher.
  }
}

export function restartGuide(): void {
  writeGuideStep(0);
  window.dispatchEvent(new Event(RESTART));
}

export function useGuide(): { step: GuideStep | null; index: number; next: () => void; skip: () => void } {
  const [index, setIndex] = useState(readGuideStep);
  useEffect(() => {
    const again = () => setIndex(0);
    window.addEventListener(RESTART, again);
    return () => window.removeEventListener(RESTART, again);
  }, []);
  const go = (to: number) => {
    writeGuideStep(to);
    setIndex(to);
  };
  return { step: GUIDE_STEPS[index] ?? null, index, next: () => go(index + 1), skip: () => go(GUIDE_STEPS.length) };
}
