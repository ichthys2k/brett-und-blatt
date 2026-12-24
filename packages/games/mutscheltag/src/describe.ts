/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import { LUISLE_TARGETS, type MutschelMove, type MutschelView } from './rules';

export function describeMove(view: MutschelView, move: MutschelMove): string {
  switch (move.type) {
    case 'charge':
      return { leicht: 'Leichte Aufgabe', knifflig: 'Knifflige Aufgabe', zeichnen: 'Zeichenaufgabe' }[move.level] + ' (+1 Wurf)';
    case 'chargeAnswer':
      return `Antwort ${move.option + 1}: ${view.charge?.seats[view.turn]?.current?.options[move.option] ?? ''}`;
    case 'chargeTyped':
    case 'chargeBot':
      return 'Antwort abgeben';
    case 'blow':
      return 'Den dritten Würfel vom Becher blasen';
    case 'stop':
      return 'Die Würfel so lassen';
    case 'toggleHold':
      return `Würfel ${move.index + 1} ${view.held[move.index] ? 'wieder freigeben' : 'liegen lassen'}`;
    case 'roll':
      switch (view.variant) {
        case 'luisle':
          return `Würfeln – Ziel ${LUISLE_TARGETS[view.progress[view.turn] ?? 0]}`;
        case 'watchman':
          return 'Zwei Würfel unter den Becher würfeln';
        case 'duck':
          return view.tries > 1 ? `Würfeln (Wurf ${view.throws + 1} von ${view.tries})` : 'Würfeln';
        case 'pasch':
          return view.chain ? 'Würfeln' : `Würfeln (Wurf ${view.throws + 1} von 3)`;
        case 'house':
          return view.throws === 0 ? 'Würfeln' : 'Die übrigen Würfel nochmal werfen';
      }
  }
}
