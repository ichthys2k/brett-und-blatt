/** Was die Oberfläche anbietet – allein aus den erlaubten Zügen abgeleitet, keine eigenen Regeln. */
import type { SkatDeclaration, SkatGameType, SkatMove } from '../rules.js';

export type SkatAnnouncement = 'plain' | 'schneider' | 'schwarz' | 'ouvert';

export interface DeclareChoice {
  id: SkatAnnouncement;
  move: Extract<SkatMove, { type: 'declare' }>;
}

const GAME_ORDER: SkatGameType[] = ['grand', 'C', 'S', 'H', 'D', 'null'];

/** Höchste angesagte Stufe: Ouvert schließt beim Farbspiel und Grand Schwarz ein, Schwarz schließt Schneider ein. */
export function announcementOf(d: SkatDeclaration): SkatAnnouncement {
  if (d.ouvert) return 'ouvert';
  if (d.schwarz) return 'schwarz';
  if (d.schneider) return 'schneider';
  return 'plain';
}

/** Die Spielarten, die angesagt werden dürfen. */
export function declarableGames(moves: readonly SkatMove[]): SkatGameType[] {
  return GAME_ORDER.filter((g) => moves.some((m) => m.type === 'declare' && m.declaration.gameType === g));
}

/** Die erlaubten Ansagen zu einer Spielart, die schlichte zuerst. */
export function declareChoices(moves: readonly SkatMove[], gameType: SkatGameType): DeclareChoice[] {
  return moves.flatMap((m) => (m.type === 'declare' && m.declaration.gameType === gameType ? [{ id: announcementOf(m.declaration), move: m }] : []));
}

/** Die Reizwerte, die gesagt werden dürfen (aufsteigend). */
export function bidValues(moves: readonly SkatMove[]): number[] {
  return moves.flatMap((m) => (m.type === 'bid' ? [m.value] : []));
}
