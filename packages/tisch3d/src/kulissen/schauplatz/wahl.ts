/*
 * Testschalter Spiel-Schauplätze: welche Miniaturwelt das 3D-Spiel gerade zeigt. Nur im Speicher der laufenden Seite
 * (nach einem Neuladen gilt wieder die Zuordnung). Gesetzt von der Einrichtung (`#/neu/<id>?schauplatz=miniatur`),
 * ohne Laufzeit-Importe.
 */
import type { ComponentType } from 'react';
import type { BackdropCamera, BackdropProps } from '../types';

export interface SchauplatzWahl {
  gameId: string;
  Component: ComponentType<BackdropProps>;
  /** Blick am Tisch-Baukasten. */
  camera: BackdropCamera;
}

let gewaehlt: SchauplatzWahl | null = null;
const hoerer = new Set<() => void>();

export function setzeSchauplatz(wahl: SchauplatzWahl | null): void {
  if (wahl === gewaehlt) return;
  gewaehlt = wahl;
  for (const h of hoerer) h();
}

export const schauplatzFuer = (gameId: string): SchauplatzWahl | null => (gewaehlt?.gameId === gameId ? gewaehlt : null);

export function beiSchauplatz(h: () => void): () => void {
  hoerer.add(h);
  return () => void hoerer.delete(h);
}
