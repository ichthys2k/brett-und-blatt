/*
 * „Partien aus der Brille holen“ (Belohnungen in VR, Weg A): Gegenrichtung zum Pass-Weg. Die Web-App legt den Vorgang an
 * (Rolle „empfängt“), die VR-App tritt bei und schickt ihre Liste verschlüsselt. Gebucht wird erst nach „Übernehmen“,
 * und zwar nur über die Wege einer am Bildschirm gespielten Online-Partie (`rowsFor`/`saveRows`, `creditBrezelbach`).
 * Album, Lernfortschritt und Ranglisten bleiben außen vor.
 */
import { sanitizeVrGamesPayload, VR_GAMES_DEVICE, type VrGame } from '@brett-und-blatt/online/vr-games';
import { creditBrezelbach } from './brezelbachReward';
import { openPairingPayload, startPairing, type PairingSession } from './pairing';
import { loadBook } from './chronikStore';
import { claimRecording, countsAsGame, hasRecorded, rowsFor, saveRows } from './passRecorder';
import { passBook } from './passes';
import { findGame } from './registry';
import { isVrBooked, loadVrBooked, mergeVrBooked, saveVrBooked } from './vrBooked';
import { currentVrLink } from './vrLink';

export interface VrGameOffer {
  game: VrGame;
  /** Schon gebucht (übernommen, am Bildschirm verbucht oder im Partiebuch): wird nicht noch einmal gebucht. */
  booked: boolean;
}

export const startVrGames = (): Promise<PairingSession> => startPairing('receive', VR_GAMES_DEVICE);

const alreadyBooked = (sessionId: string): boolean => isVrBooked(sessionId) || hasRecorded(sessionId) || loadBook().recent.some((g) => g.id === sessionId);

/** Prüft den Inhalt; wirft mit einem Satz für die Oberfläche, wenn er nicht zum aktiven Pass gehört. */
export function reviewVrGames(value: unknown, now = Date.now()): VrGameOffer[] {
  if (passBook.activeIsGuest()) throw new Error('Gäste sammeln nichts. Wechsle zuerst zu deinem Pass.');
  const payload = sanitizeVrGamesPayload(value, now);
  if (!payload) throw new Error('Die Liste aus der Brille ließ sich nicht lesen.');
  if (payload.link !== currentVrLink()) throw new Error('Diese Partien gehören nicht zu diesem Pass auf diesem Gerät. Wechsle zu dem Pass, den du mit der Brille verbunden hast.');
  return payload.games.filter((game) => findGame(game.gameId)).map((game) => ({ game, booked: alreadyBooked(game.sessionId) }));
}

export const openVrGames = async (session: PairingSession, envelope: string): Promise<VrGameOffer[]> => reviewVrGames(await openPairingPayload(session, envelope));

/**
 * Bucht die noch offenen Partien in den aktiven Pass. `link` ist die Nummer beim Ansehen: Wurde inzwischen der Pass
 * gewechselt, geschieht nichts. Ergebnis: wie viele Partien gebucht wurden.
 */
export function bookVrGames(offers: readonly VrGameOffer[], link: string | null, now = Date.now()): number {
  if (passBook.activeIsGuest() || !link || link !== currentVrLink()) return 0;
  let count = 0;
  for (const { game } of [...offers].sort((a, b) => a.game.endedAt - b.game.endedAt)) {
    if (alreadyBooked(game.sessionId)) continue;
    const info = findGame(game.gameId);
    if (!info || !countsAsGame(game.result, game.roundsDone)) continue;
    const rows = rowsFor({
      gameId: game.gameId,
      sessionId: game.sessionId,
      result: game.result,
      seats: game.seats,
      endedAt: game.endedAt,
      durationMs: game.durationMs,
      resigned: game.resigned ? [game.seat] : [],
      ...(info.ratedAfter ? { ratedAfter: info.ratedAfter } : {}),
      online: { yourSeat: game.seat, tournament: game.tournament === true },
    });
    // Ohne Platzierung: Ranglisten zählen nur am Bildschirm gespielte Partien.
    for (const row of rows) delete row.game.place;
    saveRows(rows, game.seats);
    // Backzeit zählt zur Tagesration von heute (Zeitpunkt der Übernahme).
    try {
      creditBrezelbach(rows, game.seats, now);
    } catch {
      // Brezelbach ist eine Zugabe.
    }
    claimRecording(game.sessionId);
    saveVrBooked(mergeVrBooked(loadVrBooked(), [{ id: game.sessionId, at: now }]));
    count++;
  }
  return count;
}
