/** Die selbst gewählte Kulisse am 3D-Tisch, je Gerät; `null` heißt: wie für das Spiel vorgesehen. */
import { useSyncExternalStore } from 'react';

const KEY = 'brett-und-blatt:kulisse-wahl';
const hoerer = new Set<() => void>();
let wahl: string | null | undefined;

function lies(): string | null {
  if (wahl !== undefined) return wahl;
  try {
    wahl = localStorage.getItem(KEY);
  } catch {
    wahl = null;
  }
  return wahl;
}

export function setzeKulisse(id: string | null): void {
  wahl = id;
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    /* gilt dann nur, bis die Seite neu geladen wird */
  }
  hoerer.forEach((f) => f());
}

export function useKulisseWahl(): string | null {
  return useSyncExternalStore((f) => {
    hoerer.add(f);
    return () => hoerer.delete(f);
  }, lies);
}
