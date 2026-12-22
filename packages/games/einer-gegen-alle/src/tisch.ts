/**
 * Tischbeschreibung (Tisch-Baukasten): die Frage auf dem Schild, jede Antwort und jeder Joker ein Knopf; die Klasse antwortet
 * verdeckt. Die Lösung steht nie in der Sicht, die Knöpfe nennen nur die Antworten.
 */
import { moveButtons, signImageLines, type TableSpec, type Zone } from '@brett-und-blatt/engine';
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
    }
  };
  const { zone, actions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, label);
  if (zone) zones.push(zone);
  return { zones, objects: [], actions, hint: view.phase === 'class' ? `${answered} von ${size} haben geantwortet` : undefined };
}
