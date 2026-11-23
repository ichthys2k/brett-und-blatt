/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import type { DuckRallyMove, DuckRallyState } from './rules';

export function describeMove(_view: DuckRallyState, move: DuckRallyMove): string {
  if (move.type !== 'answer') return 'Strömung';
  return move.den !== undefined && move.den !== 1 ? `Antwort ${move.value}/${move.den}` : `Antwort ${move.value}`;
}
