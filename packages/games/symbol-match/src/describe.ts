/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import { symbolText } from './deck';
import { learnText } from './rules';
import type { SymbolMatchMove, SymbolMatchView } from './rules';

export function describeMove(view: SymbolMatchView, move: SymbolMatchMove): string {
  if (move.type === 'timeout') return 'Zeit abgelaufen';
  if (move.type === 'count') return 'Startzähler';
  if (move.symbol < 0) return `Karte auf Platz ${move.target + 1} – Symbol selbst wählen`;
  const own = learnText(view.learn, view.options.order, move.symbol, move.center);
  if (view.learn) return `${own ?? 'Symbol'} auf Platz ${move.target + 1}`;
  return `${symbolText(view.options.symbols, move.symbol, move.center)} auf Platz ${move.target + 1}`;
}
