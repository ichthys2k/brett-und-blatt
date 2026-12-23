/*
 * „Mit anderen spielen“ (Spielseite): Welcher offene Tisch passt? Reine Logik auf der Liste offener Runden.
 */
import type { OpenRoomListing } from '@brett-und-blatt/online';

/**
 * Passender öffentlicher Tisch für ein Spiel: genau dieses Spiel (die Quiz-Fassung ist ein anderes), freier Platz,
 * läuft nicht, Standard-Einstellung (kein Lernstoff, keine Sonderregeln). Klassen- und private Tische stehen gar nicht
 * in der Liste. Bevorzugt wird der vollste Tisch, dann der jüngste.
 */
export function fittingRoom(rooms: readonly OpenRoomListing[], gameId: string): OpenRoomListing | null {
  const fits = rooms.filter(
    (room) => room.gameId === gameId && !room.tournament && !room.hub && !room.running && !room.custom && !room.cardCatalogChecksum && room.filledSeats < room.totalSeats,
  );
  return fits.sort((a, b) => b.filledSeats - a.filledSeats || b.updatedAt - a.updatedAt)[0] ?? null;
}
