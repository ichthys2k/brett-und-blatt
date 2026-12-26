/*
 * Serie (#560): wie viele Runden fertig sind. Eigenes Modul, damit auch die VR-App es ohne die Oberfläche nutzt (sie meldet
 * den Wert mit der Partie an die Web-App). Die Quiz-Fassung steckt die Skat-Sicht unter `inner`.
 */
export function seriesRoundsDone(view: unknown): number {
  const v = ((view as { inner?: unknown } | null)?.inner ?? view) as { phase: string; totalGames: number; gameNumber: number };
  const finished = v.phase === 'roundOver' || v.phase === 'passedOut' ? 1 : 0;
  return Math.max(0, Math.min(v.totalGames, v.gameNumber - 1 + finished));
}
