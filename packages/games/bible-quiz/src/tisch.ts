/**
 * Tischbeschreibung (Tisch-Baukasten S6, #969): die Frage (Bild und Antworten) auf dem Schild, die Antworten als Knöpfe
 * mit Buchstaben; nach der Antwort „Weiter“. Die richtige Antwort steht in der Sicht nur nach der Auflösung.
 */
import { signImageLines, tableQuestion } from '@brett-und-blatt/engine';
import { moveButtons, typedEntry, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { BibleQuizMove, BibleQuizState } from './rules';

export function table(view: BibleQuizState, moves: readonly BibleQuizMove[], seat: number | null): TableSpec {
  const q = view.currentQuestion;
  const zones: Zone[] = [{ kind: 'sign', id: 'frage', lines: [`${q?.emojis ?? ''} ${q?.prompt ?? ''}`.trim() || 'Frage', ...signImageLines(q?.image), `Frage ${view.currentRound} von ${view.totalRounds}`], at: [0, -0.3] }];
  const typed = seat === null ? { zone: null, actions: [] } : typedEntry(moves, 'typed', q?.prompt ?? 'Antwort');
  const buttons = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m), { skip: (m) => m.type === 'typed' || m.type === 'quizBot' });
  if (typed.zone) zones.push(typed.zone);
  if (buttons.zone) zones.push(buttons.zone);
  const actions = [...typed.actions, ...buttons.actions];
  return { zones, objects: [], actions, ...tableQuestion(q?.prompt ?? '', q, moves, 'typed'), hint: `Frage ${view.currentRound} von ${view.totalRounds}` };
}
