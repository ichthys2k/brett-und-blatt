/**
 * Tischbeschreibung (Tisch-Baukasten S7, #1024): Die Aufgabe der eigenen Ente auf dem Schild; die Antwort kommt über
 * das Zahlenfeld, bei Fragen aus eigenem Stoff und Primzahl-Aufgaben als Knöpfe mit den Auswahlzahlen. Bruchaufgaben (Zähler und Nenner) haben ein
 * eigenes Feld (`fraction`). Die Lösung steht nie in der Sicht.
 */
import { signImageLines, typedEntry, type TableAction, type TableSpec, type Zone, tableQuestion } from '@brett-und-blatt/engine';
import type { DuckRallyMove, DuckRallyState } from './rules';

export function table(view: DuckRallyState, moves: readonly DuckRallyMove[], seat: number | null): TableSpec {
  const racer = seat === null ? undefined : view.racers[seat];
  const problem = racer?.currentProblem ?? null;
  const zones: Zone[] = [];
  const actions: TableAction[] = [];
  const answer = moves.findIndex((m) => m.type === 'answer');
  if (problem) zones.push({ kind: 'sign', id: 'aufgabe', lines: [problem.prompt, ...signImageLines(problem.image)], at: [0, -0.12] });
  const typed = seat === null ? { zone: null, actions: [] } : typedEntry(moves, 'typed', problem?.prompt ?? 'Antwort');
  if (problem && typed.zone) {
    zones.push(typed.zone);
    actions.push(...typed.actions);
  }
  if (problem && answer >= 0) {
    if (problem.choices) {
      // Eigener Lernstoff (#1139): Auswahl statt Zahl – die Antworten als Knöpfe, gesetzt wird der Index.
      zones.push({ kind: 'buttons', id: 'optionen', buttons: problem.choices.map((label) => ({ label })) });
      problem.choices.forEach((_, i) => actions.push({ kind: 'choose', path: [{ zone: 'optionen', at: i }], move: answer, set: { field: 'value', value: i } }));
    } else if (problem.options) {
      zones.push({ kind: 'buttons', id: 'optionen', buttons: problem.options.map((n) => ({ label: String(n) })) });
      problem.options.forEach((n, i) => actions.push({ kind: 'choose', path: [{ zone: 'optionen', at: i }], move: answer, set: { field: 'value', value: n } }));
    } else if (problem.kind === 'fraction') {
      // Bruchaufgabe: „5/12“ oder eine ganze Zahl; die Eingabe liefert Zähler und Nenner, `*` mischt sie in den Zug.
      zones.push({ kind: 'entry', id: 'eingabe', mode: 'fraction', prompt: `${problem.prompt} (gekürzt, z. B. 5/12)` });
      actions.push({ kind: 'enter', path: [{ zone: 'eingabe', at: 0 }], move: answer, set: { field: '*', value: { value: 0 } } });
    } else {
      zones.push({ kind: 'entry', id: 'eingabe', mode: 'number', prompt: problem.prompt });
      actions.push({ kind: 'enter', path: [{ zone: 'eingabe', at: 0 }], move: answer, set: { field: 'value', value: 0 } });
    }
  }
  return { zones, objects: [], actions, ...(problem ? tableQuestion(problem.prompt, problem, moves, 'typed') : {}), secretMoves: true, seating: { count: view.seats, me: seat } };
}
