/**
 * Tischbeschreibung (Tisch-Baukasten S7, #1024): Frage auf dem Schild, Zahlenfeld für die Schätzung; „Auflösen“ und
 * „Weiter“ als Knöpfe. Die richtige Antwort steht nie in der Sicht.
 */
import { entryTable, signImageLines, type TableSpec } from '@brett-und-blatt/engine';
import { gameModule, type EstimateMove, type EstimateState } from './rules';

type View = ReturnType<typeof gameModule.playerView>;

export function table(view: View, moves: readonly EstimateMove[], seat: number | null): TableSpec {
  const question = view.questions[view.round];
  return entryTable<EstimateMove>({
    moves,
    answerType: 'answer',
    field: 'answer',
    placeholder: 0,
    entry: question ? { mode: 'number', prompt: question.text, min: question.min, max: question.max, unit: question.unit } : null,
    sign: question ? [question.text, ...signImageLines(question.image), `${question.min} bis ${question.max} ${question.unit}`] : [],
    image: question?.image,
    label: (m) => (m.type === 'close' ? 'Auflösen' : 'Weiter'),
    seats: view.seats,
    me: seat,
  });
}
export type { EstimateState };
