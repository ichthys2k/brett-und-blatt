/*
 * Eine Runde im Stausee: die Spielart „Stausee“ aus dem Spiel Turmbau, allein gegen Bots und ganz auf diesem Gerät.
 */
import { LocalSession, computeBotMove, type BotLevel, type SessionConfig } from '@brett-und-blatt/engine';
import { gameModule, type TowerMove, type TowerState } from '@brett-und-blatt/game-tower-climb';
import { SEE_PLAETZE } from './platz';

export interface SeeWahl {
  topic: 'plus20' | 'plus100' | 'times' | 'mix';
  bots: number;
  level: BotLevel;
  tempo: 'slow' | 'normal' | 'fast';
  lern?: string;
}

export const SEE_STANDARD: SeeWahl = { topic: 'plus100', bots: 5, level: 'medium', tempo: 'normal' };

export type SeeSitzung = LocalSession<TowerState, TowerMove, TowerState>;

export function seeConfig(wahl: SeeWahl, seed: string): SessionConfig {
  const bots = Math.min(SEE_PLAETZE - 1, Math.max(0, Math.floor(wahl.bots)));
  return {
    gameId: gameModule.info.id,
    seats: [{ kind: 'human', name: 'Du' }, ...Array.from({ length: bots }, (_, i) => ({ kind: 'bot' as const, name: `Bot ${i + 1}`, level: wahl.level }))],
    // Allein gegen Bots beginnt die Runde in der Welt sofort, ohne Startschuss.
    options: { mode: 'lake', topic: wahl.topic, tempo: wahl.tempo, host: 'plays', startGate: 'off', ...(wahl.lern ? { lern: wahl.lern } : {}) },
    seed,
    time: { kind: 'none' },
  };
}

export function seeSitzung(wahl: SeeWahl, seed: string): SeeSitzung {
  return new LocalSession(gameModule, seeConfig(wahl, seed), { botRunner: { requestMove: async (request) => computeBotMove(gameModule, request) } });
}
