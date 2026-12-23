import type { OpenRoomListing } from '@brett-und-blatt/online';
import type { ThreeDGame } from './dreiD';
// Reine Datei ohne Abhängigkeiten: die Web-App führt die Welten nicht als Paket.
import { PORTALE } from '../../../../packages/worlds/dorf/src/karte';
import { TISCH_WECHSEL_MS } from '../../../../packages/worlds/dorf/src/tische';

/*
 * Portale im Dorf (D3 #1897), reine Logik ohne Oberfläche. Die Ziele kommen aus `threeDGames()` (veröffentlichte
 * Welten, Rumpelpfad, Bewegungslabor); weil es mehr Ziele als Torbögen gibt, wechseln sie wie die Tische täglich
 * (UTC) reihum, auf allen Geräten gleich und ohne Server.
 */

/**
 * Jugendschutz (Leitplanke 1, `docs/jugendschutz.md`): Nur diese Ziele dürfen Portale im öffentlichen Dorf tragen.
 * Geprüft am 18.12.2026: kein Freitext und keine Sprache für Fremde (öffentliche Räume ohne Sprachchat, nur
 * Fantasienamen, Reaktionen als feste Bausteine). Eine neue Welt kommt erst nach derselben Prüfung hinzu.
 */
export const PORTAL_ZIELE_GEPRUEFT: readonly string[] = ['gipfelhuepfer', 'sammelfieber', 'rumpelpfad', 'bewegungslabor', 'brezelbach-3d', 'kloetzchenland'];

/** Das Dorf selbst ist nie sein eigenes Ziel. */
export function portalZiele(games: readonly ThreeDGame[]): ThreeDGame[] {
  return games.filter((g) => g.id !== 'dorf' && PORTAL_ZIELE_GEPRUEFT.includes(g.id));
}

export function portalSlot(now: number): number {
  return Math.floor(now / TISCH_WECHSEL_MS);
}

/**
 * Die Ziele der Torbögen in einem Zeitabschnitt, in der Reihenfolge von `PORTALE`. Mit höchstens so vielen Zielen wie
 * Bögen zeigt jeder Bogen ein festes Ziel; sonst wandert ein Fenster täglich um `Bögen` Ziele weiter, ohne Doppelung.
 */
export function portalZuordnung<T>(ziele: readonly T[], slot: number, plaetze: number = PORTALE.length): readonly T[] {
  if (ziele.length === 0) return [];
  if (ziele.length <= plaetze) return ziele.slice(0, plaetze);
  const n = ziele.length;
  return Array.from({ length: plaetze }, (_, i) => ziele[(((slot * plaetze + i) % n) + n) % n]!);
}

/** Wie viele Leute gerade an offenen Tischen dieses Ziels sind (Kennung `hub`). `null`, wenn die Liste fehlt. */
export function portalSpielende(rooms: readonly OpenRoomListing[] | null, id: string): number | null {
  if (!rooms) return null;
  return rooms.filter((r) => r.hub === id).reduce((sum, r) => sum + r.filledSeats, 0);
}

/** Zeile fürs Schild: Art, Spielerzahl und, wenn bekannt, wie viele gerade an offenen Tischen sind. */
export function portalText(game: Pick<ThreeDGame, 'id' | 'meta' | 'online'>, rooms: readonly OpenRoomListing[] | null): string {
  const n = game.online ? portalSpielende(rooms, game.id) : null;
  if (n === null || n === 0) return game.meta;
  return `${game.meta} · ${n === 1 ? 'eine Person' : `${n} Personen`} an offenen Tischen`;
}
