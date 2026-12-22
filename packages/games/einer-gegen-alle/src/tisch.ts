/**
 * Tischbeschreibung (Tisch-Baukasten): die Frage auf dem Schild, jede Antwort und jeder Joker ein Knopf; die Klasse antwortet
 * verdeckt. Die Lösung steht nie in der Sicht, die Knöpfe nennen nur die Antworten.
 */
import { moveButtons, signImageLines, typedEntry, type TableSpec, type Zone, tableQuestion } from '@brett-und-blatt/engine';
import { challengerOf, classSize, type ClassMove, type ClassState } from './rules';

export function table(view: ClassState, moves: readonly ClassMove[], seat: number | null): TableSpec {
  const q = view.questions[view.round];
  const size = classSize(view);
  const answered = view.answered.filter((done, s) => done && s !== challengerOf(view)).length;
  const lines = [q?.text ?? 'Frage', ...signImageLines(q?.image), `Runde ${view.round + 1} von ${view.questions.length} · Klasse ${view.classScore} : ${view.challengerScore} Herausforderer`];
  const zones: Zone[] = [{ kind: 'sign', id: 'frage', lines, at: [0, -0.3] }];
  const label = (m: ClassMove) => {
    switch (m.type) {
      case 'answer':
        return `${'ABCD'[m.option]}: ${q?.options[m.option] ?? `Antwort ${m.option + 1}`}`;
      case 'joker':
        return m.kind === 'ask' ? 'Joker: Klasse fragen' : 'Joker: 50:50';
      case 'next':
        return 'Weiter';
      case 'close':
        return 'Zeit beenden';
      default:
        return '';
    }
  };
  const typed = seat === null ? { zone: null, actions: [] } : typedEntry(moves, 'typed', q?.text ?? 'Antwort');
  const buttons = seat === null ? { zone: null, actions: [] } : moveButtons(moves, label, { skip: (m) => m.type === 'typed' || m.type === 'quizBot' });
  if (typed.zone) zones.push(typed.zone);
  if (buttons.zone) zones.push(buttons.zone);
  const actions = [...typed.actions, ...buttons.actions];
  return { zones, objects: [], actions, ...tableQuestion(q?.text ?? '', q, seat === null ? [] : moves, 'typed'), hint: view.phase === 'class' ? `${answered} von ${size} haben geantwortet` : undefined };
}
