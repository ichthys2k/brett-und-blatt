import { isTextImage } from '../anki/learnItems';
/**
 * Quiz-Hülle am Tisch (#974): Der Tisch eines Quiz-Spiels ist der Tisch des Grundspiels, darüber die Frage als Schild; die
 * Antworten sind Knöpfe. Solange eine Frage offen ist, gibt es keine Spielzüge, danach gelten die Handlungen des Grundspiels
 * (ihre Zugnummern zeigen auf die gehüllten Züge `{ type: 'play', move }`). Die Lösung steht nur im Spielstand, nie in der Sicht.
 */
import type { QuizMove, QuizView } from '../quiz-hull';
import { moveButtons } from './buttons';
import { typedEntry } from './entry';
import type { TableOf, TableSpec } from './types';

export function quizTable<V, M>(inner: TableOf<V, M>): TableOf<QuizView<V>, QuizMove<M>> {
  return (view, moves, seat) => {
    const plays = moves.flatMap((m, i) => (m.type === 'play' ? [{ move: m.move, index: i }] : []));
    const spec = inner(view.inner, plays.map((p) => p.move), seat);
    // Freie Wahl (set) gilt für den gehüllten Zug: Pfad `move.<Feld>` im Zug `{ type: 'play', move }`.
  const actions = spec.actions.map((a) => ({ ...a, move: plays[a.move]!.index, ...(a.set ? { set: { ...a.set, field: `move.${a.set.field}` } } : {}) }));
    const zones = [...spec.zones];
    const question = seat === null ? null : (view.quiz.current?.[seat] ?? null);
    let all = actions;
    // Außer der Reihe gibt es am Tisch nichts zu antworten: dann auch kein Schild.
    const asking = question !== null && moves.some((m) => m.type === 'quizAnswer' || m.type === 'quizTyped');
    if (question && asking) {
      zones.push({ kind: 'sign', id: 'quiz-frage', lines: [question.question, ...(question.image ? [isTextImage(question.image) ? question.image : '(Bild)'] : [])], at: [0, -0.38] });
      const answers = moveButtons(moves, (m) => `${String.fromCharCode(65 + (m.type === 'quizAnswer' ? m.option : 0))}: ${m.type === 'quizAnswer' ? (question.options[m.option] ?? '') : ''}`, { skip: (m) => m.type !== 'quizAnswer', id: 'quiz-antwort' });
      if (answers.zone) zones.push(answers.zone);
      // Getippt (#1129): Eingabefeld statt Antwortknöpfen; der Zug steckt in `move.text`.
      const typed = typedEntry(moves, 'quizTyped', question.question || 'Antwort');
      if (typed.zone) zones.push(typed.zone);
      all = [...actions, ...answers.actions, ...typed.actions];
    }
    return { ...spec, zones, actions: all, ...(asking ? { hint: 'Erst die Frage beantworten' } : {}) } satisfies TableSpec;
  };
}
