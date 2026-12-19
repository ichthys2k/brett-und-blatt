/*
 * Zustandsbalken am Platz der Leiste (G4 #1969), leichter Teil: Abnutzung von Werkzeugen. Der Balken ist in Stufen
 * geteilt (nie nur Farbe): volle Stufen heißen „noch gut“, jede Abnutzung nimmt eine Stufe weg, dazu steht das Wort der
 * Stufe im Vorleser-Text. Ohne React und DOM (Leitplanke 10). Die Welt entscheidet, was abgenutzt ist und ob etwas
 * dadurch schwächer wird; Klötzchenland nutzt es nur als Anzeige (nichts zerbricht, die Werkbank macht kostenlos wie neu).
 */

export interface SlotMeter {
  /** Art des Balkens (`wear` = Abnutzung); bestimmt nur das Aussehen. */
  kind: 'wear';
  /** Anzahl der Stufen im Balken. */
  segments: number;
  /** Davon gefüllt: volle Stufen = wie neu. */
  filled: number;
  /** Wort der Stufe („gebraucht“) für Vorleser und Hinweis. */
  label: string;
}

/** Balken aus einer Abnutzungsstufe (0 = wie neu) und den Worten der Stufen; ungültige Stufen werden begrenzt. */
export function wearMeter(stage: number, labels: readonly string[]): SlotMeter {
  const segments = Math.max(1, labels.length);
  const at = Math.max(0, Math.min(segments - 1, Math.trunc(Number.isFinite(stage) ? stage : 0)));
  return { kind: 'wear', segments, filled: segments - at, label: labels[at] ?? '' };
}

/** Vorleser-Zusatz zum Platz: „, gebraucht“; ohne Balken leer. */
export function meterSpeech(meter: SlotMeter | null | undefined): string {
  return meter && meter.label ? `, ${meter.label}` : '';
}
