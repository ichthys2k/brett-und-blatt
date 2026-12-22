import { inlineBotRunner, type AnyGameModule, type GameModule } from '@brett-und-blatt/engine';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION,
  Room,
  addRank,
  classFeatureBlocked,
  emptyRank,
  emptyRankBoard,
  maxRank,
  publicRankView,
  rankPoints,
  recordClassRank,
  recordPublicRank,
  sanitizeRank,
  sortRanking,
  type PublicRankState,
  type RankReport,
  type ServerMessage,
} from '../src';
import { sanitizeNote } from '../src/friends-core';

const report: RankReport = {
  id: 'r1',
  players: 4,
  seats: [
    { token: 'token-aaaa', name: 'Ada', place: 1 },
    { token: 'token-bbbb', name: 'Bo', place: 3 },
    { token: 'token-cccc', name: 'Cem', place: 4 },
  ],
};

describe('Punkte', () => {
  it('Plätze am Tisch minus Platz plus 1', () => {
    expect([rankPoints(1, 8), rankPoints(8, 8), rankPoints(1, 2), rankPoints(2, 2)]).toEqual([8, 1, 2, 1]);
    const stats = addRank(addRank(emptyRank(), 1, 4), 3, 4);
    expect(stats).toMatchObject({ games: 2, wins: 1, points: 6 });
    expect(stats.places.slice(0, 4)).toEqual([1, 0, 1, 0]);
    expect(addRank(stats, 9, 8)).toBe(stats);
    expect(addRank(stats, 3, 2)).toBe(stats);
  });
  it('fremde Zahlen werden gestutzt, Gerätestände je Zahl zusammengeführt', () => {
    expect(sanitizeRank({ games: 1, wins: 7, points: 999, places: [-1, 'x'] })).toMatchObject({ games: 1, wins: 1, points: 8 });
    const a = addRank(emptyRank(), 1, 2);
    expect(maxRank(a, addRank(a, 2, 2))).toMatchObject({ games: 2, wins: 1, points: 3 });
  });
  it('sortiert nach Punkten, dann Siegen, dann weniger Partien', () => {
    const row = (name: string, points: number, wins: number, games: number) => ({ name, stats: { ...emptyRank(), points, wins, games } });
    expect(sortRanking([row('c', 5, 1, 3), row('a', 9, 0, 5), row('b', 5, 1, 2)]).map((r) => r.name)).toEqual(['a', 'b', 'c']);
  });
  it('der Freundes-Zettel trägt nur gültige Zahlen', () => {
    const note = { v: 1, name: 'Ada', avatar: '🦊', at: 1 };
    expect(sanitizeNote(note)?.rank).toBeUndefined();
    expect(sanitizeNote({ ...note, rank: addRank(emptyRank(), 2, 8) })?.rank).toMatchObject({ games: 1, points: 7 });
  });
});

describe('Klasse und öffentliche Liste', () => {
  it('die Klasse wertet nur Partien mit zwei Mitgliedern und jede nur einmal', () => {
    const board = emptyRankBoard();
    expect(recordClassRank(board, report, (t) => t === 'token-aaaa', 1)).toBe(false);
    expect(recordClassRank(board, report, (t) => t !== 'token-cccc', 1)).toBe(true);
    expect(recordClassRank(board, report, () => true, 2)).toBe(false);
    expect(Object.keys(board.entries).sort()).toEqual(['token-aaaa', 'token-bbbb']);
    expect(board.entries['token-bbbb']!.stats.points).toBe(2);
  });
  it('öffentlich steht nur, wer selbst meldet, und ohne Kennungen', () => {
    const state: PublicRankState = { entries: {} };
    expect(recordPublicRank(state, 'k1', report, 'token-aaaa', 1)).toBe(true);
    expect(recordPublicRank(state, 'k1', report, 'token-aaaa', 2)).toBe(false);
    expect(recordPublicRank(state, 'k9', report, 'fremd-token', 2)).toBe(false);
    const view = publicRankView(state, 'k1', 3);
    expect(view).toEqual([{ name: 'Ada', mine: true, stats: expect.objectContaining({ points: 4 }) }]);
    expect(JSON.stringify(view)).not.toContain('token');
  });
  it('beides ist ohne Schalter gesperrt', () => {
    expect(classFeatureBlocked({ action: 'rankBoard' }, {}, () => false)).toBe('tafelrunde-rangliste');
    expect(classFeatureBlocked({ action: 'rankReport' }, {}, () => true)).toBeNull();
  });
});

/** Wer zuerst zieht, gewinnt; die Plätze liefert das Spiel selbst. */
type Race = { winner: number | null };
const race: GameModule<Race, 'go'> = {
  info: { ...ticTacToe.info, id: 'wettlauf', ranking: true },
  options: [],
  timePresets: ticTacToe.timePresets,
  setup: () => ({ winner: null }),
  currentPlayers: (s) => (s.winner === null ? [0, 1] : []),
  legalMoves: (s) => (s.winner === null ? ['go'] : []),
  applyMove: (_s, actor) => ({ state: { winner: actor as number }, events: [] }),
  playerView: (s) => s,
  result: (s) => (s.winner === null ? null : { kind: 'win', winners: [s.winner] }),
  rankedPlaces: (s) => (s.winner === null ? null : [0, 1].map((seat) => (seat === s.winner ? 1 : 2))),
  bots: ticTacToe.bots as unknown as GameModule<Race, 'go'>['bots'],
};

describe('Ergebnis aus dem Spielraum', () => {
  it('nennt Plätze nur Mitspielenden, auch wenn jemand schon gegangen ist', () => {
    const sent: ServerMessage[] = [];
    const room = new Room('🦊🍎🚀🎈', {
      now: () => 1000,
      findGame: () => race as unknown as AnyGameModule,
      botRunner: inlineBotRunner([race as unknown as AnyGameModule], { timeBudgetMs: 5 }),
      randomSeed: () => 's',
      send: (_id, m) => void sent.push(m),
      close: () => {},
    });
    const say = (id: string, message: object) => room.receive(id, JSON.stringify(message));
    for (const [id, token, name] of [['a', 'token-aaaa-0123456789', 'Ada'], ['b', 'token-bbbb-0123456789', 'Bo']] as const) {
      room.connect(id);
      say(id, { type: 'hello', protocol: PROTOCOL_VERSION, token, name, avatar: '🦊' });
    }
    say('a', { type: 'setGame', gameId: 'wettlauf' });
    say('a', { type: 'takeSeat', index: 0 });
    say('b', { type: 'takeSeat', index: 1 });
    say('a', { type: 'start' });
    const game = sent.filter((m) => m.type === 'game').at(-1)!;
    expect(room.rankReport('token-aaaa-0123456789')).toBeNull();
    say('a', { type: 'move', version: game.type === 'game' ? game.version : 0, move: 'go' });
    say('b', { type: 'leave' });
    const result = room.rankReport('token-aaaa-0123456789')!;
    expect(result.players).toBe(2);
    expect(result.seats).toEqual([
      { token: 'token-aaaa-0123456789', name: 'Ada', place: 1 },
      { token: 'token-bbbb-0123456789', name: 'Bo', place: 2 },
    ]);
    expect(room.rankReport('fremd-token-0123456789')).toBeNull();
    // Die Kennungen überstehen das Schlafen, stehen aber in keiner Nachricht.
    expect(room.snapshot().game?.seatTokens).toHaveLength(2);
    expect(JSON.stringify(sent)).not.toContain('token-bbbb');
  });
});
