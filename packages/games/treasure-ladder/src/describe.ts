/** Zugtexte (#335): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser. */
import { isDeciding } from './group';
import { isGroup, type LadderView } from './module';
import { LIFELINE_NAMES, formatTaler, prizeBefore, type LadderMove } from './rules';

export const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function describeMove(view: LadderView, move: LadderMove): string {
  switch (move.type) {
    case 'answer':
      // Beim Tippen im Team: der Vorschlag selbst, die Antworten der Frage stehen nicht in der Sicht.
      if (move.said !== undefined) return `${ballotPrefix(view)}${move.said}`;
      return `${ballotPrefix(view)}${OPTION_LETTERS[move.option] ?? '?'}: ${view.question.options[move.option] ?? `Antwort ${move.option + 1}`}`;
    case 'quizBot':
      return 'Bot antwortet';
    case 'typed':
      return `Antwort „${move.text}“ tippen`;
    case 'lifeline':
      return `${ballotPrefix(view)}Joker ${LIFELINE_NAMES[move.lifeline]}`;
    case 'quit':
      return `${ballotPrefix(view)}Aussteigen mit ${formatTaler(prizeBefore(view.stage))} Talern`;
    case 'pass':
      return 'Enthalten (kein Vorschlag)';
    case 'next':
      return 'Weiter';
  }
}

/** Im Team schlägt man nur vor, außer man loggt als Sprecher selbst ein. */
function ballotPrefix(view: LadderView): string {
  if (!isGroup(view)) return '';
  const lane = view.lanes.find((entry) => view.viewer !== null && entry.seats.includes(view.viewer));
  if (!lane || lane.seats.length < 2) return '';
  return isDeciding(view, view.viewer) ? 'Einloggen: ' : 'Vorschlag: ';
}
