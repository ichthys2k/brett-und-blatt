import type { GuildId } from './buildings';

/*
 * Zunfttage (#834, Plan Abschnitt 4): Eine Partie eines Patenspiels lässt die Gebäude der Zunft eine Weile doppelt
 * backen. Gespeichert wird je Gerät und Zunft nur das Ende (ms), beim Abgleich gilt das spätere – es geht nichts
 * verloren und nichts wird doppelt gezählt.
 */

/** Ein Zunfttag dauert so lange … */
export const GUILD_DAY_MS = 30 * 60 * 1000;
/** Mit dem Privileg „Langer Zunfttag“ (#882). */
export const GUILD_DAY_LONG_MS = 45 * 60 * 1000;
/** … weitere Partien verlängern ihn, aber höchstens bis so weit in die Zukunft. */
export const GUILD_DAY_MAX_AHEAD_MS = 2 * 60 * 60 * 1000;
/** So viel mehr backen die Gebäude der Zunft. */
export const GUILD_DAY_FACTOR = 2;

/** Neues Ende eines Zunfttags, wenn jetzt eine Partie dazukommt. Rein. */
export function extendGuildDay(currentUntil: number, now: number, durationMs: number = GUILD_DAY_MS, maxAheadMs: number = GUILD_DAY_MAX_AHEAD_MS): number {
  return Math.min(Math.max(now, currentUntil) + durationMs, now + maxAheadMs);
}

/** Welche Zunft fördert welches Spiel? Sonderfälle nach Spiel, sonst nach Rubrik (Plan, Abschnitt 4). */
export const GUILD_BY_GAME: Readonly<Record<string, GuildId>> = {
  'bible-quiz': 'monastery',
  'color-sorter': 'court',
  drachenspiel: 'court',
  /** Lernrunden (#845): kein Spiel, aber Kloster. */
  lernen: 'monastery',
};

export const GUILD_BY_CATEGORY: Readonly<Record<string, GuildId>> = {
  board: 'miller',
  math: 'merchant',
  cards: 'innkeeper',
  family: 'innkeeper',
};
