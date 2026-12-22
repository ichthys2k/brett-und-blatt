/** Was der Zuschauertisch in der Stadt zeigt (reine Rechnung): den Tisch selbst oder ein Schild mit dem Stand. */
import type { TableOf, TableSpec } from '@brett-und-blatt/engine';

/** Zonen, die allein noch kein Bild vom Spiel geben (Quiz, Wortspiele). */
const TEXT_ONLY = new Set(['sign', 'buttons', 'entry', 'meter']);

/** Tisch aus der Zuschauersicht; `null`, wenn er sich nicht bauen lässt. */
export function spectatorSpec(table: TableOf, view: unknown): TableSpec | null {
  try {
    return table(view, [], null);
  } catch (error) {
    console.warn('Zuschauertisch: Tischbeschreibung fehlgeschlagen', error);
    return null;
  }
}

export const showsBoard = (spec: TableSpec | null): spec is TableSpec => !!spec && spec.zones.some((z) => !TEXT_ONLY.has(z.kind));

export interface SignState {
  names: readonly string[];
  turn: readonly number[];
  finished: boolean;
}

/** Zeilen des Schilds: Spielname, Text des Tisches (Runde, Frage, Punkte), wer am Zug ist. */
export function signLines(gameName: string, spec: TableSpec | null, { names, turn, finished }: SignState): string[] {
  const fromSpec = spec ? [...spec.zones.flatMap((z) => (z.kind === 'sign' ? z.lines : [])), spec.hint ?? ''] : [];
  const acting = turn.map((s) => names[s]).filter((n): n is string => !!n);
  const status = finished
    ? 'Partie beendet'
    : acting.length === 0
      ? ''
      : acting.length > 3
        ? `${acting.length} sind am Zug`
        : `${acting.join(' und ')} ${acting.length > 1 ? 'sind' : 'ist'} am Zug`;
  return [gameName, ...[...new Set(fromSpec.map((l) => l.trim()))].filter((l) => l !== '').slice(0, 4), status].filter((l) => l !== '');
}
