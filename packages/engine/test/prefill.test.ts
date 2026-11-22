import { describe, expect, it } from 'vitest';
import { inlineBotRunner, LocalSession, prefillLog, type SessionConfig } from '../src';
import { nim, type NimMove, type NimState } from './nim';

const config: SessionConfig = {
  gameId: 'nim',
  seats: [
    { kind: 'human', name: 'Ada' },
    { kind: 'bot', name: '', level: 'easy' },
  ],
  options: { heap: '21' },
  seed: 'vorspielen-test',
  time: { kind: 'none' },
};

describe('prefillLog (#717)', () => {
  it('spielt erlaubte Züge vor, ohne die Partie zu beenden, und endet mit dem Menschen am Zug', () => {
    const log = prefillLog(nim, config, 4);
    expect(log.length).toBeGreaterThanOrEqual(4);
    const session = new LocalSession(nim, config, { botRunner: inlineBotRunner([nim]) }, log);
    expect(session.result).toBeNull();
    expect(session.humanSeatsToAct()).toEqual([0]);
    session.dispose();
  });

  it('hängt nur am Startwert', () => {
    expect(prefillLog(nim, config, 6)).toEqual(prefillLog(nim, config, 6));
  });

  it('hört vor dem letzten Zug auf, wenn mehr Züge verlangt sind als die Partie hat', () => {
    const log = prefillLog(nim, { ...config, options: { heap: '10' } }, 50);
    const left = 10 - log.reduce((sum, entry) => sum + (entry.move as { take: number }).take, 0);
    expect(left).toBeGreaterThan(0);
  });

  it('ohne Züge bleibt das Protokoll leer', () => {
    expect(prefillLog(nim, config, 0)).toEqual([]);
  });
});

describe('prefillLog mit wartender Spielleitung (#717)', () => {
  // Wie ein Rundenspiel mit Uhr: Die Spielleitung steht neben den Plätzen bereit und könnte die Partie beenden.
  const timed = {
    ...nim,
    currentPlayers: (s: NimState) => (s.left === 0 ? [] : [s.turn, 'system' as const]),
    legalMoves: (s: NimState, actor: number | 'system') => (actor === 'system' ? [{ take: 0 }] : nim.legalMoves(s, actor)),
    applyMove: (s: NimState, actor: number | 'system', move: NimMove) =>
      actor === 'system' ? { state: { ...s, left: 0, lastTaker: s.turn }, events: [] } : nim.applyMove(s, actor, move),
  } as unknown as typeof nim;

  it('zieht keinen Systemzug, solange ein Platz am Zug ist', () => {
    const log = prefillLog(timed, config, 4);
    expect(log.length).toBeGreaterThanOrEqual(4);
    expect(log.every((entry) => entry.actor !== 'system')).toBe(true);
  });
});
