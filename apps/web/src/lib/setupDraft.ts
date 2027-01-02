import { isSeriesRounds, newRoundSeries } from '@brett-und-blatt/engine';
import { randomSeed, resolveOptions, timePresetsOf, BOT_LEVELS, type SeatConfig } from '@brett-und-blatt/engine';
import { figureName } from '@brett-und-blatt/ui';
import { t } from '../i18n';
import { startGame } from './activeGame';
import { botName } from './botPortraits';
import { passBook } from './passes';
import { ensureStartProfile } from './startProfile';
import type { LoadedGame } from './registry';
import { storage } from './storage';
import { TIME_PRESETS, defaultDraft, figureBotsOf, ownSeatIndex, pickFigureBots, selectableBotsOf, withoutHidden, type SeatDraft, type SetupDraft } from './setupDraftCore';

/*
 * Partie-Vorbereitung mit Speicher (#607, K2b): gemerkte Einstellungen lesen, Plätze in die Form der
 * Spielleitung bringen, Partie starten. Herausgelöst aus `screens/Setup.tsx`.
 */

/** Gespeicherte Einstellungen nur übernehmen, wenn sie zum aktuellen Spiel passen. URL-Parameter überschreiben gezielt einzelne Optionen. */
export function restoreDraft(game: LoadedGame, params?: Record<string, string>): SetupDraft {
  const saved = storage.loadSetup<SetupDraft>(game.info.id);
  const fallback = defaultDraft(game);
  const mergedOptions = resolveOptions(game.module, { ...(saved?.options ?? {}), ...(params ?? {}) });
  if (!saved || !Array.isArray(saved.seats)) {
    return { ...fallback, options: mergedOptions };
  }
  const { min, max } = game.info.players;
  const selectableBots = selectableBotsOf(game.module);
  const seats = saved.seats.filter((s) => s && (s.kind === 'human' || s.kind === 'bot')).slice(0, max);
  return {
    seats:
      seats.length >= min
        ? seats.map((s) => {
            const matchedBot = s.botId ? selectableBots.find((b) => b.id === s.botId) : undefined;
            const level = BOT_LEVELS.includes(s.level) ? s.level : 'medium';
            const validLevel = matchedBot && !matchedBot.levels.includes(level) ? matchedBot.levels[0]! : level;
            return {
              kind: s.kind,
              name: String(s.name ?? ''),
              level: validLevel,
              ...(matchedBot ? { botId: matchedBot.id } : {}),
              ...(s.kind === 'human' && s.passId && passBook.list().some((p) => p.id === s.passId) ? { passId: s.passId } : {}),
            };
          })
        : fallback.seats,
    options: mergedOptions,
    time: TIME_PRESETS.includes(saved.time) ? saved.time : fallback.time,
    ...(isSeriesRounds(saved.rounds) ? { rounds: saved.rounds } : {}),
  };
}

/** Name, den ein Platz ohne eigene Eingabe trägt. */
export function defaultSeatName(seats: readonly SeatDraft[], index: number, profile: { name: string } | null = storage.loadProfile()): string {
  return index === ownSeatIndex(seats) && profile?.name ? profile.name : t('setup.defaultName', { n: index + 1 });
}

/**
 * Plätze in die Form der Spielleitung bringen. Hat das Spiel Märchenfiguren als Gegner (`module`), bekommt jeder
 * Bot-Platz ohne gewählten Bot eine zufällige, verschiedene Figur: Wolf, Rotkäppchen und Co. sitzen jedes Mal anders.
 */
export function toSeatConfigs(seats: SeatDraft[], gameId: string, module?: LoadedGame['module']): SeatConfig[] {
  const profile = storage.loadProfile();
  const botCount = seats.filter((s) => s.kind === 'bot').length;
  let botNumber = 0;
  const open = module && figureBotsOf(module).length > 0 ? seats.filter((s) => s.kind === 'bot' && !s.botId).length : 0;
  const random = module && open > 0 ? pickFigureBots(module, open, Math.random, seats.flatMap((s) => (s.kind === 'bot' && s.botId ? [s.botId] : []))) : [];
  let nextRandom = 0;
  return seats.map((seat, i) => {
    if (seat.kind === 'human') {
      const entry = seat.passId ? passBook.list().find((p) => p.id === seat.passId) : undefined;
      if (entry) return { kind: 'human', name: entry.name || seat.name.trim() || t('setup.defaultName', { n: i + 1 }), avatar: entry.avatar || undefined, passId: entry.id };
      return { kind: 'human', name: seat.name.trim() || defaultSeatName(seats, i, profile), avatar: profile?.avatar };
    }
    botNumber++;
    const botId = seat.botId ?? (open > 0 ? random[nextRandom++] : undefined);
    const figure = figureName(botId);
    if (figure) return { kind: 'bot', name: figure, level: seat.level, botId };
    const botLabel = botName(gameId);
    return { kind: 'bot', name: botCount > 1 ? `${botLabel} ${botNumber}` : botLabel, level: seat.level, ...(seat.botId ? { botId: seat.botId } : {}) };
  });
}

/** Speichert die Einstellungen und startet die Partie (ohne Navigation). */
export async function launchGame(game: LoadedGame, draft: SetupDraft): Promise<void> {
  const { info, module, ui } = game;
  ensureStartProfile();
  try {
    sessionStorage.removeItem('brett-und-blatt:poker-buehne');
  } catch {
    /* ohne Speicher */
  }
  storage.saveSetup(info.id, withoutHidden(module, draft));
  await startGame({
    gameId: info.id,
    seats: toSeatConfigs(draft.seats, info.id, module),
    options: ui.prepareOptions ? ui.prepareOptions(draft.options) : draft.options,
    seed: randomSeed(),
    time: timePresetsOf(module, draft.options)[draft.time],
    ...(info.series && isSeriesRounds(draft.rounds) ? { series: newRoundSeries(draft.rounds, draft.seats.length) } : {}),
  });
}
