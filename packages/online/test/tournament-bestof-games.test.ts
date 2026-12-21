import { describe, expect, it } from 'vitest';
import { Tournament } from '../src';

/** Best of N je Spiel im Spieleabend (#1642). */

const token = (i: number) => `kennung-spieler-${String(i).padStart(4, '0')}`;
const LEADER = 'kennung-der-leitung-01';

describe('Best of N je Spiel', () => {
  it('die Raumanfrage trägt Best of 7 nur für Tic-Tac-Toe', () => {
    const t = Tournament.create(
      'ABCD2345',
      'seed-1',
      { name: 'Abend', gameId: 'chess', format: 'league', time: 'fast', days: 1, minutes: 5, disciplines: ['chess', 'reversi'], pairChoice: true, bestOfGames: { chess: 7 }, thirdPlace: false },
      { token: LEADER, name: 'Leitung' },
      { now: () => 1_000_000, randomClaim: () => 'NEUCODE1' },
    );
    for (let i = 0; i < 4; i++) expect(t.join(token(i), `Spieler${i}`, '🦊')).toBeNull();
    t.start(LEADER);
    t.startRound(LEADER);
    const [a, b] = t.view(LEADER).matches.filter((m) => m.stage === 0);
    const tokenOf = (id: string | null) => t.snapshot().players.find((p) => p.id === id)!.token;
    for (const [m, game] of [[a!, 'chess'], [b!, 'reversi']] as const) {
      expect(t.pick(tokenOf(m.slots[0].player), m.id, game)).toBeNull();
      expect(t.pick(tokenOf(m.slots[1].player), m.id, game)).toBeNull();
    }
    const rooms = t.pendingRooms();
    expect(rooms.find((r) => r.match === a!.id)?.bestOf).toBe(7);
    expect(rooms.find((r) => r.match === b!.id)?.bestOf).toBeUndefined();
  });
});
