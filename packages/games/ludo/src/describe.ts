/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import type { LudoMove, LudoView } from './rules';

export function describeMove(view: LudoView, move: LudoMove): string {
  switch (move.type) {
    case 'charge':
      return { leicht: 'Leichte Aufgabe', knifflig: 'Knifflige Aufgabe', zeichnen: 'Zeichenaufgabe' }[move.level] + ' (+1 Wurf)';
    case 'chargeAnswer':
      return `Antwort ${move.option + 1}: ${view.charge?.seats[view.turn]?.current?.options[move.option] ?? ''}`;
    case 'chargeTyped':
    case 'chargeBot':
      return 'Antwort abgeben';
  }
  if (move.type === 'roll') return 'Würfeln';
  if (move.type === 'pass') return 'Weiter';
  const piece = view.pieces[view.turn]?.[move.pieceIndex];
  const where = piece?.area === 'home' ? 'aus dem Haus' : piece?.area === 'goal' ? 'im Ziel' : `auf Feld ${(piece?.index ?? 0) + 1}`;
  return `Figur ${move.pieceIndex + 1} ${where} ziehen${view.dice ? ` (${view.dice})` : ''}`;
}
