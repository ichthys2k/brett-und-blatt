import { isBundled, MAX_TILES, PLACE_LETTERS, PLACE_NAMES, placeValueOf, type PlaceValueTask } from '@brett-und-blatt/engine';

/*
 * Stellenwert-Material (#1778): der Zustand der Tafel ohne Oberfläche. `counts[0]` sind die Einer, `counts[1]` die Zehner usw.
 * Alle Schritte geben einen neuen Zustand zurück (oder denselben, wenn der Schritt nicht geht).
 */

export type PlaceCounts = readonly number[];

/** Plättchen in der Spalte `i` dazulegen (höchstens `MAX_TILES`). */
export function addTile(counts: PlaceCounts, i: number): PlaceCounts {
  if (i < 0 || i >= counts.length || counts[i]! >= MAX_TILES) return counts;
  return counts.map((c, k) => (k === i ? c + 1 : c));
}

/** Plättchen aus der Spalte `i` wegnehmen. */
export function removeTile(counts: PlaceCounts, i: number): PlaceCounts {
  if (i < 0 || i >= counts.length || counts[i]! <= 0) return counts;
  return counts.map((c, k) => (k === i ? c - 1 : c));
}

/** Kann man in Spalte `i` bündeln (10 oder mehr, und links gibt es Platz für das neue Plättchen)? */
export function canBundle(counts: PlaceCounts, i: number): boolean {
  return i >= 0 && i < counts.length - 1 && counts[i]! >= 10 && counts[i + 1]! < MAX_TILES;
}

/** 10 Plättchen der Spalte `i` gegen 1 Plättchen der Spalte links davon tauschen. */
export function bundle(counts: PlaceCounts, i: number): PlaceCounts {
  if (!canBundle(counts, i)) return counts;
  return counts.map((c, k) => (k === i ? c - 10 : k === i + 1 ? c + 1 : c));
}

/** Kann man in Spalte `i` entbündeln (mindestens 1 Plättchen, und rechts ist Platz für 10 neue)? */
export function canUnbundle(counts: PlaceCounts, i: number): boolean {
  return i >= 1 && i < counts.length && counts[i]! >= 1 && counts[i - 1]! + 10 <= MAX_TILES;
}

/** 1 Plättchen der Spalte `i` gegen 10 Plättchen der Spalte rechts davon tauschen. */
export function unbundle(counts: PlaceCounts, i: number): PlaceCounts {
  if (!canUnbundle(counts, i)) return counts;
  return counts.map((c, k) => (k === i ? c - 1 : k === i - 1 ? c + 10 : c));
}

/** Die erste Spalte (von rechts), in der noch zu bündeln ist, oder −1. */
export function firstBundlable(counts: PlaceCounts): number {
  return counts.findIndex((_, i) => i < counts.length - 1 && counts[i]! >= 10);
}

/** Darf die Antwort abgegeben werden? Etwas liegt auf der Tafel, und es ist fertig gebündelt (höchstens 9 je Spalte). */
export const canSubmit = (counts: PlaceCounts): boolean => placeValueOf(counts) > 0 && isBundled(counts);

/** Was abgegeben wird: die dargestellte Zahl. */
export const submitText = (counts: PlaceCounts): string => String(placeValueOf(counts));

/** Name einer Spalte, z. B. „Zehner“ (Einzahl für Plättchen: „Zehner“ bleibt gleich, Einer auch). */
export const placeName = (i: number): string => PLACE_NAMES[i] ?? '';
export const placeLetter = (i: number): string => PLACE_LETTERS[i] ?? '';

/** Der Hinweis unter der Tafel. */
export function placeMessage(task: PlaceValueTask, counts: PlaceCounts): string {
  const open = firstBundlable(counts);
  if (open >= 0) return `In der Spalte ${placeLetter(open)} liegen ${counts[open]} ${placeName(open)}. Bündle 10 davon zu einem ${placeName(open + 1)}-Plättchen.`;
  const top = counts.findIndex((c, i) => i === counts.length - 1 && c >= 10);
  if (top >= 0) return `Mehr als 9 ${placeName(top)} passen nicht in die Tafel. Nimm welche weg.`;
  if (placeValueOf(counts) === 0) return task.mode === 'legen' ? 'Lege die Zahl: Mit „+“ kommt ein Plättchen in die Spalte, mit „−“ geht eins weg.' : 'Bündle die Plättchen.';
  return task.mode === 'buendeln' ? `Fertig gebündelt: ${placeValueOf(counts)}. Gib deine Antwort ab.` : `Gelegt ist die Zahl ${placeValueOf(counts)}. Stimmt das? Dann gib sie ab.`;
}

/** Sprechtext für eine Spalte (Bildschirmleser). */
export const columnLabel = (i: number, count: number): string => `${placeName(i)}: ${count} Plättchen`;
