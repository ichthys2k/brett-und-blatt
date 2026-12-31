/*
 * Baumodus in der offenen Welt (#2577, D4): Die Werkzeuge stehen im DOM, Kamera und Zeiger in der Zeichenfläche der Welt. Darüber
 * reicht die Bedienung weiter, was die Bühne braucht. Rein, ohne three und DOM.
 */
import type { AimReport } from './FigurZeiger';
import type { BuildStage } from './HillBuild';

export interface WorldStageSlot {
  stage: BuildStage;
  /** Fläche über der Welt, die Finger und Maus annimmt. */
  surface: HTMLElement;
  /** Gesetzt, solange die Figur selbst baut: Die Kamera bleibt die der Welt. */
  onAim?: ((report: AimReport) => void) | undefined;
}

export function createBuildSlot() {
  let value: WorldStageSlot | null = null;
  const listeners = new Set<() => void>();
  return {
    get: (): WorldStageSlot | null => value,
    set(next: WorldStageSlot | null): void {
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export type BuildSlot = ReturnType<typeof createBuildSlot>;
