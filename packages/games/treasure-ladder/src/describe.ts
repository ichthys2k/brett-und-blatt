/** Zugtexte (#335): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser. */
import { LIFELINE_NAMES, formatTaler, prizeBefore, type LadderMove, type LadderState } from './rules';

export const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function describeMove(view: LadderState, move: LadderMove): string {
  switch (move.type) {
    case 'answer':
      return `${OPTION_LETTERS[move.option] ?? '?'}: ${view.question.options[move.option] ?? `Antwort ${move.option + 1}`}`;
    case 'typed':
      return `Antwort „${move.text}“ tippen`;
    case 'lifeline':
      return `Joker ${LIFELINE_NAMES[move.lifeline]}`;
    case 'quit':
      return `Aussteigen mit ${formatTaler(prizeBefore(view.stage))} Talern`;
    case 'next':
      return 'Weiter';
  }
}
