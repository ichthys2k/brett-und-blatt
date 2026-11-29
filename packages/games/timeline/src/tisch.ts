/**
 * Tischbeschreibung (Tisch-Baukasten S7, #1024): Titel und Ereignisse auf dem Schild; die Reihenfolge wählt man in der
 * Eingabe (vom frühesten zum spätesten antippen). „Auflösen“ und „Weiter“ als Knöpfe.
 */
import { entryTable, type TableSpec } from '@brett-und-blatt/engine';
import { gameModule, type TimelineMove } from './rules';

type View = ReturnType<typeof gameModule.playerView>;

export function table(view: View, moves: readonly TimelineMove[], seat: number | null): TableSpec {
  const question = view.questions[view.round];
  return entryTable<TimelineMove>({
    moves,
    answerType: 'answer',
    field: 'answer',
    placeholder: [],
    entry: question ? { mode: 'order', prompt: `${question.title}: vom frühesten zum spätesten antippen`, items: question.items } : null,
    sign: question ? [question.title] : [],
    label: (m) => (m.type === 'close' ? 'Auflösen' : 'Weiter'),
    seats: view.seats,
    me: seat,
  });
}
