/**
 * Die selbst gewählte Kulisse am 3D-Tisch, je Spiel und Gerät. `null` heißt: wie für das Spiel vorgesehen. Die frühere
 * Wahl für alle Spiele gilt weiter als Ausgangswert für jedes Spiel, das noch keine eigene hat.
 */
import { useSyncExternalStore } from 'react';

/** Frühere Wahl für alle Spiele; wird nur noch gelesen. */
const KEY_ALLE = 'brett-und-blatt:kulisse-wahl';
/** Je Spiel: Kennung der Kulisse, `''` für „wie vorgesehen“. */
const KEY = 'brett-und-blatt:kulisse-wahl-spiele';
const hoerer = new Set<() => void>();
/** Gilt, wenn der Browser nicht speichern kann. */
const fluechtig = new Map<string, string>();

export function kulisseFuer(spiel: string): string | null {
  let eigene = fluechtig.get(spiel);
  try {
    if (eigene === undefined) {
      const alle: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      const wert = (alle as Record<string, unknown> | null)?.[spiel];
      if (typeof wert === 'string') eigene = wert;
    }
    return (eigene ?? localStorage.getItem(KEY_ALLE)) || null;
  } catch {
    return eigene || null;
  }
}

export function setzeKulisse(spiel: string, id: string | null): void {
  try {
    const roh: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    localStorage.setItem(KEY, JSON.stringify({ ...(typeof roh === 'object' ? roh : {}), [spiel]: id ?? '' }));
    fluechtig.delete(spiel);
  } catch {
    // Gilt dann nur, bis die Seite neu geladen wird.
    fluechtig.set(spiel, id ?? '');
  }
  hoerer.forEach((f) => f());
}

export function useKulisseWahl(spiel: string): string | null {
  return useSyncExternalStore(
    (f) => {
      hoerer.add(f);
      return () => hoerer.delete(f);
    },
    () => kulisseFuer(spiel),
  );
}
