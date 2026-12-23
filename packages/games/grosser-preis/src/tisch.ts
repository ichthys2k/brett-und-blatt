/**
 * Tischbeschreibung (Tisch-Baukasten): Die offene Frage oder der Punktestand auf dem Schild, jede Handlung der Leitung ein Knopf.
 * Die Lösung erscheint erst nach dem Aufdecken auf dem Schild.
 */
import { moveButtons, signImageLines, tableQuestion, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { actionInfo } from './actions';
import { currentQuestion, describeMove, openCell, orderPartsOf, survivors, teamName, type PrizeMove, type PrizeState } from './rules';

export function table(view: PrizeState, moves: readonly PrizeMove[], _seat: number | null): TableSpec {
  const cell = openCell(view);
  const scores = view.scores.map((score, team) => `${teamName(team)} ${score}`).join(' · ');
  const q = currentQuestion(view);
  // Reihenfolge-Fragen: die gemischten Teile gehören zur Frage.
  const parts = q && view.phase !== 'solution' ? orderPartsOf(q) : null;
  const mixed = [...(parts ? [parts.join(' · ')] : []), ...(q?.media ? ['Bild/Ton dazu: in der flachen Ansicht am Gerät der Leitung'] : [])];
  const lines = view.royale
    ? [
        'Battle Royale',
        ...(q ? [`Frage ${view.royale.number} von ${view.royale.total}`, q.question, ...mixed, ...signImageLines(q.image)] : []),
        ...(view.phase === 'solution' && q ? [`Lösung: ${q.answer}`] : []),
        `Noch im Spiel: ${survivors(view).length}`,
      ]
    : !cell
      ? ['Der große Preis', `${teamName(view.turn)} ist an der Reihe`, scores]
      : [
          `${view.categories[view.open!.column]!.name} · ${cell.value} Punkte`,
          ...(q
            ? [q.question, ...mixed, ...signImageLines(q.image)]
            : cell.action !== undefined
              ? [actionInfo(cell.action).title, actionInfo(cell.action).text, 'Uhr und Begriffe: in der flachen Ansicht', ...(cell.tasks ? [cell.tasks[view.activity!.level]![view.activity!.task]!.prompt] : []), view.scores.map((_, t) => `${teamName(t)}: ${view.activity!.tally[t]} Striche`).join(' · ')]
              : ['Joker!']),
          ...(view.phase === 'solution' && q ? [`Lösung: ${q.answer}`] : []),
          scores,
        ];
  const zones: Zone[] = [{ kind: 'sign', id: 'frage', lines, at: [0, -0.3] }];
  // Freie Eingaben und die Auswertung einzelner Antworten laufen nur über die eigene Oberfläche.
  const buttons = moveButtons(moves, (m) => describeMove(view, m), { skip: (m) => ['text', 'skip', 'mark', 'release', 'clock', 'timeUp', 'time', 'task'].includes(m.type) });
  if (buttons.zone) zones.push(buttons.zone);
  return { zones, objects: [], actions: buttons.actions, ...tableQuestion(q?.question ?? '', q) };
}
