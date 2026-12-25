/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import { describeLeadMove, isLeadMove } from '@brett-und-blatt/engine';
import type { BibleQuizMove, BibleQuizState } from './rules';

export function describeMove(view: BibleQuizState, move: BibleQuizMove): string {
  if (isLeadMove(move)) return describeLeadMove(move);
  if (move.type === 'next') return 'Weiter';
  if (move.type === 'typed') return `Antwort „${move.text}“ tippen`;
  if (move.type === 'quizBot') return 'Bot antwortet';
  if (move.optionIndex < 0) return 'Keine Antwort';
  const text = view.currentQuestion?.shuffledOptions?.[move.optionIndex];
  return `${String.fromCharCode(65 + move.optionIndex)}: ${text ?? `Antwort ${move.optionIndex + 1}`}`;
}
