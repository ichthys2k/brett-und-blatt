/**
 * Tischbeschreibung (Tisch-Baukasten S7, #1024): Titel und Ereignisse auf dem Schild; die Reihenfolge wählt man in der
 * Eingabe (vom frühesten zum spätesten antippen). „Auflösen“ und „Weiter“ als Knöpfe. Im Zeitband (#1360) stehen Karte,
 * offene Hinweise und das Band auf dem Schild, jede Lücke ist ein Knopf.
 */
import { entryTable, moveButtons, signImageLines, type TableSpec, tableQuestion } from '@brett-und-blatt/engine';
import { gapLabel } from './band';
import { gameModule, isBand, type TimelineMove } from './rules';

type View = ReturnType<typeof gameModule.playerView>;

export function table(view: View, moves: readonly TimelineMove[], seat: number | null): TableSpec {
  const question = view.questions[view.round];
  if (question && isBand(question)) {
    const band = question.band;
    const sign = [
      `Neue Karte: ${question.items[0]}${view.phase !== 'answer' && question.years?.[0] ? ` (${question.years[0]})` : ''}`,
      ...signImageLines(question.images?.[0]),
      ...(question.hints ?? []).filter((h): h is string => h !== null),
      `Band: ${band.map((c) => `${c.name} (${c.year})`).join(' · ')}`,
    ];
    const buttons =
      seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => (m.type === 'answer' ? `Einordnen ${gapLabel(band, m.answer[0]!)}` : m.type === 'close' ? 'Auflösen' : 'Weiter'));
    return {
      zones: [{ kind: 'sign', id: 'frage', lines: sign, at: [0, -0.12] }, ...(buttons.zone ? [buttons.zone] : [])],
      objects: [],
      actions: buttons.actions,
      ...tableQuestion(sign[0]!, { image: question.images?.[0] }),
      secretMoves: true,
      seating: { count: view.seats, me: seat },
    };
  }
  return entryTable<TimelineMove>({
    moves,
    answerType: 'answer',
    field: 'answer',
    placeholder: [],
    entry: question ? { mode: 'order', prompt: `${question.title}: vom frühesten zum spätesten antippen`, items: question.items } : null,
    sign: question ? [question.title, ...signImageLines(question.images?.find(Boolean))] : [],
    image: question?.images?.find(Boolean) ?? undefined,
    label: (m) => (m.type === 'close' ? 'Auflösen' : 'Weiter'),
    seats: view.seats,
    me: seat,
  });
}
