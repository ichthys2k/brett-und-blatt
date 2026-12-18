import { roundToStep, type NumberLineTask } from '@brett-und-blatt/engine';

/*
 * Zahlenstrahl (#1778): Hilfen ohne Oberfläche. Der Marker steht immer auf einer Rasterstelle (`from + k · raster`).
 */

/** Setzt den Marker um `delta` Rasterschritte weiter (negativ: nach links), begrenzt auf den Strahl. */
export function moveMarker(task: NumberLineTask, value: number, deltaSteps: number, unit: number = task.raster): number {
  const next = value + deltaSteps * unit;
  return snapTo(task, next);
}

/** Die nächste Rasterstelle zu einer Zahl, begrenzt auf den Strahl. */
export function snapTo(task: NumberLineTask, value: number): number {
  const k = Math.round((value - task.from) / task.raster);
  return Math.min(task.to, Math.max(task.from, task.from + k * task.raster));
}

/** Anteil (0 bis 1) einer Zahl auf dem Strahl. */
export const fraction = (task: NumberLineTask, value: number): number => (value - task.from) / (task.to - task.from);

/** Die beschrifteten Marken von links nach rechts. */
export function marks(task: NumberLineTask): number[] {
  const out: number[] = [];
  for (let v = task.from; v <= task.to; v += task.step) out.push(v);
  return out;
}

/** Bei vielen Marken wird nur jede zweite, dritte … beschriftet: höchstens etwa 8 Zahlen auf dem Strahl (Platz auf dem Handy). */
export const labelEvery = (task: NumberLineTask): number => Math.max(1, Math.ceil((task.to - task.from) / task.step / 8));

/** Die Stelle auf dem Strahl zu einem Anteil der Breite (Tippen und Ziehen). */
export const valueAt = (task: NumberLineTask, fractionOfWidth: number): number => snapTo(task, task.from + Math.min(1, Math.max(0, fractionOfWidth)) * (task.to - task.from));

/** Ist der Marker schon bei der richtigen Marke (nur zum Runden)? Für Hinweise. */
export const isNearestMark = (task: NumberLineTask, value: number): boolean => value === roundToStep(task.number, task.step);

/** Der Hinweis unter dem Strahl. */
export function lineMessage(task: NumberLineTask, value: number, moved: boolean): string {
  if (task.mode === 'runden') {
    return moved ? `Der Marker steht bei ${value}. Ist das die nächste Marke zu ${task.number}? Dann gib die Antwort ab.` : `Ziehe den Marker zu der Marke, die ${task.number} am nächsten liegt.`;
  }
  return moved ? `Der Marker steht bei ${value}. Passt das? Dann gib die Antwort ab.` : 'Setze den Marker an die richtige Stelle: ziehen, auf den Strahl tippen oder die Pfeile nutzen.';
}
