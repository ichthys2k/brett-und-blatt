import { GUILD_BY_CATEGORY, GUILD_BY_GAME, type GuildId } from '@brett-und-blatt/brezelbach';
import { CATEGORIES } from './rubriken';

/*
 * Patenspiele der Zünfte (#834): Welche Zunft feiert einen Zunfttag, wenn dieses Spiel gespielt wurde?
 * Sonderfälle nach Spiel (Bibel-Quiz → Kloster, Narrenhof und Drachenspiel → Hof), sonst nach Rubrik der Startseite;
 * Spiele ohne Rubrik gelten wie in der Bibliothek als Familie & Gesellschaft (Wirtsleute).
 */

const CATEGORY_OF = new Map<string, string>(CATEGORIES.flatMap((cat) => cat.gameIds.map((id) => [id, cat.id] as const)));

export function guildForGame(gameId: string): GuildId {
  return GUILD_BY_GAME[gameId] ?? GUILD_BY_CATEGORY[CATEGORY_OF.get(gameId) ?? 'family'] ?? 'innkeeper';
}
