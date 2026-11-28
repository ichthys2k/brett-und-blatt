/**
 * Flackern von Feuer und Kerzen (T1, #908) als reine Rechnung: Summe einiger Sinuswellen mit
 * unharmonischen Frequenzen. Wirkt unruhig wie echtes Feuer, ist aber ohne Zufall und überall gleich.
 * Ergebnis um 1 herum (etwa 0,75 … 1,2), zum Malnehmen mit der Grundhelligkeit.
 */
export function fireFlicker(t: number): number {
  return 1 + Math.sin(t * 3.1) * 0.08 + Math.sin(t * 7.3 + 1.3) * 0.06 + Math.sin(t * 13.7 + 0.4) * 0.04 + Math.sin(t * 1.3) * 0.05;
}

/** Ruhigeres Kerzenflackern; `phase` verschiebt jede Kerze für sich. */
export function candleFlicker(t: number, phase: number): number {
  return 0.85 + Math.sin(t * 7 + phase) * 0.08 + Math.sin((t * 7 + phase) * 2.7) * 0.05;
}
