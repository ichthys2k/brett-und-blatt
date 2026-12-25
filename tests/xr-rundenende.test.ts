/** VR Etappe 3: Regeln und Rundenserie in der Lobby, Ergebnis und Abstimmung, Zughinweis, Konfetti. */
import type { AnyGameModule, ClockReading } from '../packages/engine/src';
import { AFTER_RANDOM, type ClientMessage, type GameMessage, type RoomMessage } from '../packages/online/src';
import { describe, expect, it } from 'vitest';
import { gameModule as uno } from '../packages/games/uno/src';
import { loadGameModule } from '../apps/xr/src/game-module';
import { CONFETTI_COUNT, flakeAt, flakes } from '../apps/xr/src/scene/confetti';
import { optionsBlock, vrOptions } from '../apps/xr/src/scene/lobby-options';
import { RANK_ROWS, rankSeats, rankingLines, reasonLine, roundEndBlock, seriesLines, type AfterState } from '../apps/xr/src/scene/round-end';
import { seatScore } from '../apps/xr/src/scene/seat-scores';
import { bannerDue, countdownNow, turnEventFor } from '../apps/xr/src/scene/turn-cue';

const module = uno as unknown as AnyGameModule;

const room = (over: Partial<RoomMessage> = {}, lobby: Partial<RoomMessage['lobby']> = {}): RoomMessage =>
  ({ type: 'room', code: 'x', phase: 'lobby', hostId: 'me', members: [], lobby: { gameId: 'uno', options: {}, time: 'normal', seats: [], isPublic: false, ...lobby }, ...over }) as RoomMessage;

const game = (over: Partial<GameMessage> = {}): GameMessage =>
  ({
    type: 'game',
    gameId: 'estimate',
    round: 1,
    version: 3,
    seats: ['Anna', 'Ben', 'Cem'].map((name) => ({ kind: 'human', name, memberId: name })),
    yourSeat: 0,
    view: { scores: [3, 9, 5] },
    result: { kind: 'win', winners: [1] },
    forfeit: null,
    events: [],
    clocks: [],
    ...over,
  }) as unknown as GameMessage;

const collect = () => {
  const sent: ClientMessage[] = [];
  return { sent, send: (m: ClientMessage) => void sent.push(m) };
};

const labels = (rows: { label: string }[][]) => rows.flat().map((b) => b.label);
const press = (rows: { label: string; press: () => void }[][], start: string) => rows.flat().find((b) => b.label.startsWith(start))!.press();

const end = (g: GameMessage, over: { host?: boolean; after?: AfterState | null } = {}) => {
  const { sent, send } = collect();
  let chose = 0;
  const block = roundEndBlock({ room: room({ phase: 'finished', hostId: over.host === false ? 'other' : 'me' }), game: g, you: 'me', after: over.after ?? null, now: 0, send, onChooseGame: () => chose++, gameName: (id) => id });
  return { block, sent, chosen: () => chose };
};

describe('Regeln in der Lobby', () => {
  it('zeigt weder verborgene Optionen noch solche mit eigener Oberfläche und beachtet when', () => {
    for (const spec of vrOptions(module, {})) expect(spec.hidden || spec.customUi).toBeFalsy();
  });

  it('schaltet Runden, Paket und Optionen über die vorhandenen Nachrichten', () => {
    const { sent, send } = collect();
    const block = optionsBlock(module, room(), 0, () => {}, send);
    press(block.rows, '🔁 Runden');
    expect(sent).toContainEqual({ type: 'setRounds', rounds: 3 });
    press(block.rows, '📦 Paket');
    expect(sent.some((m) => m.type === 'setOption')).toBe(true);
    const spec = vrOptions(module, {})[0]!;
    sent.length = 0;
    press(block.rows, `${spec.label}:`);
    expect(sent[0]).toMatchObject({ type: 'setOption', id: spec.id });
  });

  it('lädt auch die Fassung „Mit Fragen“', async () => {
    expect((await loadGameModule('quiz-uno'))?.info.id).toBe('quiz-uno');
  });
});

describe('Rundenende', () => {
  it('ordnet Sieger zuerst, dahinter nach Punkten', () => {
    expect(rankSeats({ kind: 'win', winners: [1] }, [3, 9, 5]).map((r) => [r.seat, r.place])).toEqual([[1, 1], [2, 2], [0, 3]]);
    // Wenig ist gut (Tiefflug).
    expect(rankSeats({ kind: 'win', winners: [0] }, [1, 9, 5]).map((r) => r.seat)).toEqual([0, 2, 1]);
    expect(rankSeats({ kind: 'win', winners: [0] }, [null, null]).map((r) => r.place)).toEqual([1, null]);
  });

  it('liest Punkte aus der Sicht', () => {
    expect(seatScore('estimate', { scores: [1, 2] }, 1, 2)).toBe(2);
    expect(seatScore('low-flight', { players: [{ total: 7 }] }, 0, 1)).toBe(7);
    expect(seatScore('chess', {}, 0, 2)).toBeNull();
  });

  it('nennt Aufgabe und Zeitablauf', () => {
    expect(reasonLine(game({ forfeit: { seat: 2, reason: 'resign' } }))).toContain('Cem hat aufgegeben');
    expect(reasonLine(game({ forfeit: { seat: 0, reason: 'time' } }))).toContain('Zeit abgelaufen: Anna');
    expect(reasonLine(game())).toBeNull();
  });

  it('kürzt lange Ranglisten und behält den eigenen Platz', () => {
    const seats = Array.from({ length: 20 }, (_, i) => ({ kind: 'human', name: `P${i}`, memberId: `${i}` }));
    const lines = rankingLines(game({ seats: seats as never, yourSeat: 19, view: { scores: seats.map((_, i) => 100 - i) }, result: { kind: 'win', winners: [0] } }));
    expect(lines).toHaveLength(RANK_ROWS);
    expect(lines.some((l) => l.includes('(du)'))).toBe(true);
  });

  it('zeigt den Stand der Serie und die nächste Runde', () => {
    const g = game({ tally: { rounds: 3, round: 1, wins: [0, 1, 0], done: false, champions: [] } });
    expect(seriesLines(g)[0]).toContain('Runde 1 von 3');
    expect(labels(end(g).block.rows)[0]).toBe('▶ Nächste Runde (2/3)');
  });

  it('allein mit Bots: die Leitung startet neu oder geht für ein anderes Spiel in die Lobby', () => {
    const e = end(game());
    press(e.block.rows, '🔁 Nochmal');
    press(e.block.rows, '🎲 Anderes Spiel');
    expect(e.sent).toEqual([{ type: 'start', rotate: true }, { type: 'toLobby' }]);
    expect(e.chosen()).toBe(1);
    expect(end(game(), { host: false }).block.rows).toEqual([]);
  });

  it('mit mehreren: stimmt ab, wählt und schlägt vor', () => {
    const after: AfterState = { endsAt: 30_000, info: { round: 1, deadline: 0, serverNow: 0, voters: 2, voted: 1, again: 0, other: 1, canVote: true, you: { choice: 'other' }, candidates: [{ gameId: 'chess', votes: 1 }, { gameId: AFTER_RANDOM, votes: 0 }] } };
    const e = end(game(), { after });
    expect(e.block.lines.join()).toContain('1/2');
    press(e.block.rows, '🔁 Nochmal');
    press(e.block.rows, 'chess');
    press(e.block.rows, '➕');
    expect(e.sent).toEqual([{ type: 'afterVote', choice: 'again' }, { type: 'afterPick', gameId: 'chess' }]);
    expect(e.chosen()).toBe(1);
  });
});

describe('Zughinweis', () => {
  const clock = { kind: 'perMove', running: true, leftMs: 30_000, fraction: 1, bankLeftMs: null, usingBank: false } as unknown as ClockReading;

  it('zählt erst kurz vor Schluss herunter', () => {
    expect(countdownNow(clock, 0)).toBeNull();
    expect(countdownNow(clock, 25_000)).toBe(5);
    expect(countdownNow(null, 0)).toBeNull();
  });

  it('zeigt das Band beim ersten Zug und nach längerem Warten', () => {
    expect(bannerDue(null, 0, 2500)).toBe(true);
    expect(bannerDue(1000, 2000, 2500)).toBe(false);
    expect(bannerDue(1000, 4000, 2500)).toBe(true);
  });

  it('erkennt Extrazeit und Zeitablauf des eigenen Platzes', () => {
    expect(turnEventFor([{ type: 'extraTime', seat: 0 }], [0])).toEqual({ kind: 'extra' });
    expect(turnEventFor([{ type: 'timeoutMove', seat: 1, label: 'x' }], [0])).toBeNull();
  });
});

describe('Konfetti', () => {
  it('fällt bis auf die Tischplatte', () => {
    const list = flakes();
    expect(list).toHaveLength(CONFETTI_COUNT);
    expect(flakeAt(list[0]!, 60)[1]).toBeCloseTo(0.01);
    expect(CONFETTI_COUNT * 2).toBeLessThan(1000);
  });
});
