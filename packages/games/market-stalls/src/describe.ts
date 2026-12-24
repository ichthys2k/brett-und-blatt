/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import type { MarketStallsMove, MarketStallsState } from './rules';

export function describeMove(view: MarketStallsState, move: MarketStallsMove): string {
  if (move.type === 'take') return `Karte ${move.card} nehmen`;
  if (move.type === 'choose') return `Karte ${move.card} wählen`;
  if (view.variant !== 'pro') return `An Stand ${move.stand + 1} legen`;
  return `${move.end === 'front' ? 'Vorn' : 'Hinten'} an Stand ${move.stand + 1} legen`;
}
