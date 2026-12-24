/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import { CATEGORY_LABELS, type KniffelMove, type KniffelView } from './rules';

export function describeMove(view: KniffelView, move: KniffelMove): string {
  switch (move.type) {
    case 'charge':
      return { leicht: 'Leichte Aufgabe', knifflig: 'Knifflige Aufgabe', zeichnen: 'Zeichenaufgabe' }[move.level] + ' (+1 Wurf)';
    case 'chargeAnswer':
      return `Antwort ${move.option + 1}: ${view.charge?.seats[view.turn]?.current?.options[move.option] ?? ''}`;
    case 'chargeTyped':
    case 'chargeBot':
      return 'Antwort abgeben';
    case 'roll':
      return 'Würfeln';
    case 'hold':
      return `Würfel ${move.index + 1} halten`;
    case 'unhold':
      return `Würfel ${move.index + 1} freigeben`;
    case 'toggleHold':
      return `Würfel ${move.index + 1} halten oder freigeben`;
    case 'score':
      return `${CATEGORY_LABELS[move.category]} eintragen`;
  }
}
