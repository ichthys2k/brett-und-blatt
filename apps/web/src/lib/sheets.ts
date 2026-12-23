import { dailyOptions, dailySeed, resolveOptions, sheetKey, sheetOptions, SHEET_SEED_PATTERN, timePresetsOf, type Options, type SessionConfig } from '@brett-und-blatt/engine';
import { startGame } from './activeGame';
import type { LoadedGame } from './registry';
import { paths } from './router';
import { toSeatConfigs } from './setupDraft';
import type { SeatDraft } from './setupDraftCore';
import { ensureStartProfile } from './startProfile';
import { storage } from './storage';

/*
 * Feste Blätter starten und teilen (#2369): Tagesaufgabe und geteilte Startwerte. Die Regeln stehen in der Engine (`daily.ts`).
 * Gespeicherte Einstellungen werden dabei nicht überschrieben.
 */

/** Besetzung der Tagesaufgabe und geteilter Blätter: du, dazu Computer (mittel). */
function sheetSeats(game: LoadedGame): SeatDraft[] {
  return Array.from({ length: game.info.daily!.seats }, (_, i) => ({ kind: i === 0 ? 'human' : 'bot', name: '', level: 'medium' }));
}

/** Darstellung (`GameDaily.ignore`) kommt aus den eigenen Einstellungen, alles andere aus dem Blatt. */
function ownLook(game: LoadedGame): Options {
  const saved = storage.loadSetup<{ options?: Options }>(game.info.id)?.options ?? {};
  return Object.fromEntries((game.info.daily?.ignore ?? []).flatMap((id) => (saved[id] === undefined ? [] : [[id, saved[id]]])));
}

function sheetConfig(game: LoadedGame, options: Options, seed: string): SessionConfig {
  const resolved = resolveOptions(game.module, { ...ownLook(game), ...sheetOptions(game.module, options) });
  return {
    gameId: game.info.id,
    seats: toSeatConfigs(sheetSeats(game), game.info.id, game.module),
    options: resolved,
    seed,
    time: timePresetsOf(game.module, resolved).relaxed,
    sheet: true,
  };
}

/** Startet ein festes Blatt mit diesem Startwert. false, wenn der Startwert ungültig oder das Spiel nicht geeignet ist. */
export async function startSheet(game: LoadedGame, options: Options, seed: string): Promise<boolean> {
  if (!game.info.daily || !SHEET_SEED_PATTERN.test(seed)) return false;
  ensureStartProfile();
  await startGame(sheetConfig(game, options, seed));
  return true;
}

/** Die heutige Tagesaufgabe zu den gewählten Einstellungen: Optionen, Startwert und Schlüssel der Bestwerte. */
export function dailyTask(game: LoadedGame, options: Options, date: string): { options: Options; seed: string; key: string | null } {
  const sheet = dailyOptions(game.module, options);
  const seed = dailySeed(date, game.module, sheet);
  return { options: sheet, seed, key: sheetKey(game.module, sheetConfig(game, sheet, seed)) };
}

/** Link, der dasselbe Blatt öffnet. */
export function sheetLink(gameId: string, module: LoadedGame['module'], options: Options, seed: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${paths.setup(gameId, { ...sheetOptions(module, options), startwert: seed, autostart: '1' })}`;
}
