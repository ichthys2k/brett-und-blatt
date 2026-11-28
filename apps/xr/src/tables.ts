/**
 * Spiele im Tisch-Baukasten (S1, #964): Spiel-id → Tischbeschreibung (`src/tisch.ts` des Spiels,
 * nur aus Sicht und erlaubten Zügen). Spiele ohne Eintrag behalten ihr handgebautes Brett bzw. die
 * Spieltafel; mit S3/S4 ziehen die übrigen um.
 */
import type { TableOf, TableSpec } from '@brett-und-blatt/engine';
import type { GameMessage } from '@brett-und-blatt/online';
import { table as blackPeter } from '@brett-und-blatt/game-black-peter/tisch';
import { table as elevens } from '@brett-und-blatt/game-elevens/tisch';
import { table as fourInARow } from '@brett-und-blatt/game-four-in-a-row/tisch';
import { table as mauMau } from '@brett-und-blatt/game-mau-mau/tisch';
import { table as mill } from '@brett-und-blatt/game-mill/tisch';
import { table as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe/tisch';

/** Brettspiele: gezeichnet vom Baukasten (`BaukastenTable`). */
export const TABLES: Record<string, TableOf> = {
  'tic-tac-toe': ticTacToe as TableOf,
  'four-in-a-row': fourInARow as TableOf,
  mill: mill as TableOf,
};

/**
 * Kartenspiele mit Tischbeschreibung (S4a): Die Karten kommen aus `tisch.ts`, gezeichnet wird weiter vom
 * Kartentisch der VR-App (Fächer an der Hand, Flüge, Greifen), bis er in `tisch3d` umzieht (S4b).
 */
export const CARD_TABLES: Record<string, TableOf> = {
  'mau-mau': mauMau as TableOf,
  'black-peter': blackPeter as TableOf,
  elevens: elevens as TableOf,
};

export const hasTable = (gameId: string | null | undefined): boolean => gameId != null && gameId in TABLES;

/** Tisch zur Partie, oder `null`, wenn das Spiel (noch) nicht im Baukasten ist. */
export function tableFor(game: GameMessage): TableSpec | null {
  const of = TABLES[game.gameId] ?? CARD_TABLES[game.gameId];
  return of ? of(game.view, game.legalMoves, game.yourSeat) : null;
}
