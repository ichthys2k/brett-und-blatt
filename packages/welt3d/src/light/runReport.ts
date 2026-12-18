/*
 * Läufe nach außen melden (#1824, M6): Welten mit Zeitnahme (Gipfelhüpfer, Brezel-Lieferlauf) sagen der Web-App, wann ein
 * Lauf beginnt und wie er endet. Die Web-App entscheidet, ob die Zeit an die Klassen-Bestenliste geht (Schalter
 * `speedrun-liste`, Klassenmitgliedschaft); die Welt kennt weder Klasse noch Server. Nur Einzelläufe melden (nicht im Raum).
 */

/** Ein gültig beendeter Lauf (alle Checkpoints erreicht, Zeitnahme gültig) mit Aufzeichnung der Eingaben. */
export interface WorldRunFinish {
  /** Kennung der Strecke, wie der Server sie kennt (`SPEEDRUN_LEVELS`). */
  level: string;
  ms: number;
  respawns: number;
  /** Aufzeichnung der Eingaben (Format `physik3d/run`). */
  replay: string;
  /** Checkpoint-Kennungen des Laufs in Streckenreihenfolge. */
  checkpoints: readonly string[];
}

/** Gemeinsame optionale Hänge der Welt-Oberfläche für die Klassen-Bestenliste. */
export interface WorldRunHooks {
  /** Die Uhr eines Laufs beginnt (erste Eingabe oder Verlassen des Starts). */
  onRunStart?: (level: string) => void;
  onRunFinish?: (run: WorldRunFinish) => void;
}
