/** Zugtexte (#335, #358): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser und die VR-App. */
import type { DuckRallyMove, DuckRallyState } from './rules';

export function describeMove(view: DuckRallyState, move: DuckRallyMove): string {
  if (move.type === 'quizBot') return 'Bot antwortet';
  if (move.type === 'typed') return `Antwort „${move.text}“ tippen`;
  if (move.type !== 'answer') return 'Strömung';
  // Eigener Stoff: Antwort Nr. n der Auswahl (der Text der Antwort würde nichts verraten, steht aber nicht in `moves`).
  if (view.own !== undefined) return `Antwort ${move.value + 1} wählen`;
  return move.den !== undefined && move.den !== 1 ? `Antwort ${move.value}/${move.den}` : `Antwort ${move.value}`;
}
