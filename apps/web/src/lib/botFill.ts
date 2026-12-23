/* „Mit Computern auffüllen und starten“ in der Lobby: nur vorhandene Nachrichten (`setSeat`, dann `start`). */
import type { ClientMessage, LobbySeat } from '@brett-und-blatt/online';

/**
 * Nur die Raumleitung, nur bei freien Plätzen und Spielen mit Computergegnern. Wer im Raum noch ohne Platz ist, soll
 * keinen Computer vorgesetzt bekommen: dann erst „Alle verteilen“.
 */
export function canFillWithBots(
  isHost: boolean,
  info: { hostSeat?: boolean } | undefined,
  bots: number,
  lobby: { openSeats: number; unseatedConnected: number; humansMissing: number },
): boolean {
  return isHost && info !== undefined && !info.hostSeat && bots > 0 && lobby.openSeats > 0 && lobby.unseatedConnected === 0 && lobby.humansMissing <= 0;
}

/** Jeden freien Platz mit einem Computer (mittel) besetzen und die Partie starten. */
export function fillWithBotsAndStart(seats: readonly LobbySeat[], send: (message: ClientMessage) => void): void {
  seats.forEach((seat, index) => {
    if (seat.kind === 'human' && seat.memberId === null) send({ type: 'setSeat', index, seat: { bot: 'medium' } });
  });
  send({ type: 'start' });
}
