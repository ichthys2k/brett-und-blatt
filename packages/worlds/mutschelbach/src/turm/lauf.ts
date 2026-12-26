/*
 * Eine Runde am Turmplatz: das Wettklettern aus dem Spiel Turmbau, allein gegen Bots und ganz auf diesem Gerät. Regeln,
 * Bots und Zeit kommen unverändert aus `@brett-und-blatt/game-tower-climb` und der örtlichen Spielleitung.
 */
import { LocalSession, computeBotMove, type BotLevel, type SessionConfig } from '@brett-und-blatt/engine';
import { gameModule, type TowerMove, type TowerState } from '@brett-und-blatt/game-tower-climb';
import { TURM_PLAETZE } from './platz';

export interface TurmWahl {
  topic: 'plus20' | 'plus100' | 'times' | 'mix';
  bots: number;
  level: BotLevel;
  time: '3' | '5' | '8';
  summit: '30' | '50';
  /** Eigener oder mitgelieferter Lernstoff (Option `lern`), sonst Kopfrechnen. */
  lern?: string;
}

export const TURM_STANDARD: TurmWahl = { topic: 'plus100', bots: 2, level: 'easy', time: '3', summit: '30' };

export type TurmSitzung = LocalSession<TowerState, TowerMove, TowerState>;

export function turmConfig(wahl: TurmWahl, seed: string): SessionConfig {
  const bots = Math.min(TURM_PLAETZE - 1, Math.max(0, Math.floor(wahl.bots)));
  return {
    gameId: gameModule.info.id,
    seats: [{ kind: 'human', name: 'Du' }, ...Array.from({ length: bots }, (_, i) => ({ kind: 'bot' as const, name: `Bot ${i + 1}`, level: wahl.level }))],
    // Allein gegen Bots beginnt die Runde in der Welt sofort, ohne Startschuss.
    options: { mode: 'climb', topic: wahl.topic, time: wahl.time, summit: wahl.summit, host: 'plays', startGate: 'off', ...(wahl.lern ? { lern: wahl.lern } : {}) },
    seed,
    time: { kind: 'none' },
  };
}

/** Die Bots dieses Spiels würfeln nur; sie dürfen im selben Thread rechnen. */
export function turmSitzung(wahl: TurmWahl, seed: string): TurmSitzung {
  return new LocalSession(gameModule, turmConfig(wahl, seed), { botRunner: { requestMove: async (request) => computeBotMove(gameModule, request) } });
}

const BEST = 'brett-und-blatt:turmplatz-best';

export function turmBestLesen(): number {
  try {
    const n = Number((globalThis as { localStorage?: { getItem(k: string): string | null } }).localStorage?.getItem(BEST) ?? 0);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

/** Merkt die höchste erreichte Höhe auf diesem Gerät; `true`, wenn es eine neue ist. */
export function turmBestMerken(hoehe: number): boolean {
  if (hoehe <= turmBestLesen()) return false;
  try {
    (globalThis as { localStorage?: { setItem(k: string, v: string): void } }).localStorage?.setItem(BEST, String(hoehe));
  } catch {
    // Ohne Speicher eben ohne Rekord.
  }
  return true;
}
