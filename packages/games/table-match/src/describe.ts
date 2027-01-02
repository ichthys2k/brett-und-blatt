import { describeHelperMove, isHelperMove } from '@brett-und-blatt/helfer';
import type { TableMatchMove, TableMatchState } from './rules';

/** Kurzer Text je Zug (#335), nur aus der Sicht. */
export function describeMove(view: TableMatchState, move: TableMatchMove): string {
  if (isHelperMove(move)) return describeHelperMove(view.helpers, move);
  if (move.type === 'agree') return 'Zustimmen';
  if (move.type === 'reject') return 'Vorschlag ablehnen';
  if (move.type === 'give') return view.active.filter(Boolean).length > 2 ? 'Sieg verschenken und ausscheiden' : 'Sieg verschenken';
  if (move.outcome === 'draw') return 'Unentschieden';
  if (move.outcome === 'coin') return 'Münze werfen';
  return `Platz ${move.outcome + 1} hat gewonnen`;
}
