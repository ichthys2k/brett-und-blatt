/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import type { FruitBellMove, FruitBellView } from './rules';

export function describeMove(_view: FruitBellView, move: FruitBellMove): string {
  if (move.type === 'count') return 'Startzähler';
  return move.type === 'ring' ? 'Glocke läuten' : 'Karte aufdecken';
}
