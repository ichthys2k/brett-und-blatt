/*
 * Testschalter Schachgarten: Welche Ansicht das 3D-Schachbrett zeigt. Nur im Speicher der laufenden Seite (nach einem
 * Neuladen gilt wieder die Zuordnung). Gesetzt von der Einrichtung (`#/neu/chess?schauplatz=…`), ohne Importe.
 */
export type SchachAnsicht = 'tisch' | 'miniatur';

let gewaehlt: SchachAnsicht | null = null;
const hoerer = new Set<() => void>();

export function setzeSchachAnsicht(wert: string | null | undefined): void {
  const neu = wert === 'tisch' || wert === 'miniatur' ? wert : null;
  if (neu === gewaehlt) return;
  gewaehlt = neu;
  for (const h of hoerer) h();
}

export const schachAnsicht = (): SchachAnsicht | null => gewaehlt;

export function beiSchachAnsicht(h: () => void): () => void {
  hoerer.add(h);
  return () => void hoerer.delete(h);
}
