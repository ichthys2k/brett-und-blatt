/**
 * Spiele im Tisch-Baukasten (S1, #964): Spiel-id → Tischbeschreibung (`src/tisch.ts` des Spiels,
 * nur aus Sicht und erlaubten Zügen). Spiele ohne Eintrag behalten ihr handgebautes Brett bzw. die
 * Spieltafel; mit S3/S4 ziehen die übrigen um.
 */
import type { TableOf, TableSpec } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { table as fourInARow } from '@brett-und-blatt/game-four-in-a-row/tisch';
import { table as mill } from '@brett-und-blatt/game-mill/tisch';
import { table as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe/tisch';

export const TABLES: Record<string, TableOf> = {
  'tic-tac-toe': ticTacToe as TableOf,
  'four-in-a-row': fourInARow as TableOf,
  mill: mill as TableOf,
};

export const hasTable = (gameId: string | null | undefined): boolean => gameId != null && gameId in TABLES;

/** Tisch zur Partie, oder `null`, wenn das Spiel (noch) nicht im Baukasten ist. */
export function tableFor(game: GameMessage): TableSpec | null {
  const of = TABLES[game.gameId];
  return of ? of(game.view, game.legalMoves, game.yourSeat) : null;
}
