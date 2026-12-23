/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import { describeLeadMove, isLeadMove } from '@brett-und-blatt/engine';
import type { TowerMove, TowerState } from './rules';

const STAGE_NAMES = { 1: 'Stufe 1 (Feldstein)', 2: 'Stufe 2 (Ziegel)', 3: 'Stufe 3 (Marmor)' } as const;

export function describeMove(view: TowerState, move: TowerMove): string {
  if (isLeadMove(move)) return describeLeadMove(move);
  switch (move.type) {
    case 'pick':
      return `${STAGE_NAMES[move.stage]} wählen`;
    case 'answer': {
      // Die eigene Frage steht in der Sicht; der Antworttext verrät nichts, was nicht ohnehin zu sehen ist.
      const me = view.climbers.find((c) => c.question !== null);
      const text = me?.question?.choices[move.index];
      // `describeMoves` macht Formeln selbst lesbar.
      return text ? `Antwort ${String.fromCharCode(65 + move.index)}: ${text}` : `Antwort ${String.fromCharCode(65 + move.index)}`;
    }
    case 'typed':
      return `Antwort „${move.text}“ tippen`;
    case 'quizBot':
      return 'Bot antwortet';
    case 'pause':
      return 'Wasser 30 Sekunden anhalten';
    case 'surge':
      return 'Wasser anheben';
    default:
      return 'Takt';
  }
}
