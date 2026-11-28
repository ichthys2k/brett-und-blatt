import { FEST_GUILDS, bornOf, festWindow, festYear, type BirthdayContext, type BrezelbachState } from '@brett-und-blatt/brezelbach';
import { guildForGame } from './brezelbachGuilds';
import type { Book } from './partiebuch';
import { games } from './registry';

/*
 * Wünsche zum Dorfgeburtstag aus dem Partiebuch (#958): Der Ausrufer nennt das Spiel, das du vor der Geburtstagswoche am
 * längsten nicht gespielt hast, und eine Zunft, die du noch nie besucht hast. Alles deterministisch aus den Daten des Passes,
 * ohne Zufall; gerechnet wird nur mit dem, was vor der Woche war, damit der Wunsch während der Woche stehen bleibt.
 */

/** Wie viele verschiedene Spiele vor der Woche gespielt sein müssen, damit ein „ältestes Spiel“ zählt. */
export const OLDEST_NEEDS_GAMES = 3;

/** Der Kontext der Wünsche zu `now`; leer außerhalb der Woche und bei zu wenig Spielhistorie. */
export function birthdayContext(state: BrezelbachState, book: Book, now: number): BirthdayContext {
  const born = bornOf(state);
  const year = festYear('geburtstag', new Date(now), born);
  if (year === null) return {};
  const weekStart = festWindow('geburtstag', year, born).start.getTime();
  const known = new Set(games.map((g) => g.id));
  // Wann ein Spiel zuletzt vor der Woche gespielt wurde: aus den letzten Partien, sonst (ältere) aus dem ersten Stempel.
  const last = new Map<string, number>();
  for (const g of book.recent) if (g.endedAt < weekStart && known.has(g.gameId)) last.set(g.gameId, Math.max(last.get(g.gameId) ?? 0, g.endedAt));
  for (const [key, at] of Object.entries(book.stamps)) {
    const [gameId, kind] = key.split('/');
    if (kind === 'first' && gameId && at < weekStart && known.has(gameId) && !last.has(gameId)) last.set(gameId, at);
  }
  const ctx: BirthdayContext = {};
  if (last.size >= OLDEST_NEEDS_GAMES) {
    // Das Spiel mit der ältesten letzten Partie; bei Gleichstand das mit der kleineren Kennung (gleich auf allen Geräten).
    const oldest = [...last].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))[0]!;
    ctx.oldestGame = oldest[0];
  }
  if (last.size > 0) {
    const visited = new Set([...last.keys()].map((id) => guildForGame(id)));
    const fresh = FEST_GUILDS.find((g) => !visited.has(g));
    if (fresh) ctx.newGuild = fresh;
  }
  return ctx;
}
