/// <reference types="vite/client" />
import { baseGameId, derivedQuizInfo, quizEligible, type GameInfo } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { boardEligible } from '@brett-und-blatt/online';
import { onlineGames } from '../src/games';

const metas = import.meta.glob<GameInfo>('../../../packages/games/*/src/meta.ts', { eager: true, import: 'meta' });

describe('Spiele auf dem Server', () => {
  it('jedes fertige, verlinkte Spiel für mehrere Personen wird online angeboten', () => {
    const own = Object.values(metas).filter((info) => info.players.max >= 2 && !info.draft && !info.unlisted);
    // Dazu je passendem Spiel die Fassung „Mit Fragen“ (#2216).
    const multiplayer = [...own, ...own.filter(quizEligible).map(derivedQuizInfo)].map((info) => info.id);
    expect(onlineGames.map((m) => m.info.id).sort()).toEqual(multiplayer.sort());
  });

  it('Freitext-Spiele stehen nicht am Schwarzen Brett, auch nicht „Mit Fragen“', () => {
    const off = onlineGames.filter((m) => !boardEligible(m.info)).map((m) => baseGameId(m.info.id));
    expect([...new Set(off)].sort()).toEqual(['category-sprint', 'describe-duel']);
  });
});
