import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { sheetLeader, sheetTotals, turnSeat, WHEEL_TABLES } from '@brett-und-blatt/helfer';
import { describe, expect, it, test } from 'vitest';
import { gameModule, type TableMatchMove, type TableMatchState } from '../src';

function play(seats: number, moves: [number, TableMatchMove][], seed = 'test'): TableMatchState {
  let state = gameModule.setup(seats, {}, seed);
  for (const [seat, move] of moves) state = gameModule.applyMove(state, seat, move).state;
  return state;
}

describe('Tischpartie', () => {
  it('ein Sieg zählt erst, wenn alle zugestimmt haben', () => {
    const half = play(3, [[0, { type: 'claim', outcome: 2 }], [1, { type: 'agree' }]]);
    expect(gameModule.result(half)).toBeNull();
    expect(gameModule.result(gameModule.applyMove(half, 2, { type: 'agree' }).state)).toEqual({ kind: 'win', winners: [2] });
  });

  it('Ablehnen verwirft den Vorschlag; Unentschieden geht', () => {
    const state = play(2, [[0, { type: 'claim', outcome: 0 }], [1, { type: 'reject' }]]);
    expect(state.claim).toBeNull();
    expect(state.rejectedBy).toBe(1);
    expect(gameModule.result(play(2, [[1, { type: 'claim', outcome: 'draw' }], [0, { type: 'agree' }]]))).toEqual({ kind: 'draw' });
  });

  it('zu zweit gewinnt beim Verschenken sofort die andere Person, zu dritt scheidet man aus', () => {
    expect(gameModule.result(play(2, [[0, { type: 'give' }]]))).toMatchObject({ kind: 'win', winners: [1] });
    const three = play(3, [[0, { type: 'give' }]]);
    expect(gameModule.result(three)).toBeNull();
    expect(gameModule.legalMoves(three, 0)).toEqual([]);
  });

  it('die Münze braucht alle Zustimmungen, trifft jeden Platz und ist vorher nicht zu sehen', () => {
    const winners = new Set<number>();
    for (let i = 0; i < 20; i++) {
      const state = play(2, [[0, { type: 'claim', outcome: 'coin' }], [1, { type: 'agree' }]], `s${i}`);
      const result = gameModule.result(state);
      if (result?.kind === 'win') winners.add(result.winners[0]!);
    }
    expect([...winners].sort()).toEqual([0, 1]);
    expect(gameModule.playerView(play(2, []), 0).seed).toBe('');
  });
});

describe('Helfer', () => {
  const all = { dice: '2w6', hourglass: '60', sheet: 'low', life: '10', coin: 'on', starter: 'on', wheel: 'farben', turns: 'on' };
  const start = () => gameModule.setup(2, all, 'helfer');

  it('ohne Helfer bleibt der Spielstand wie früher', () => {
    const state = gameModule.setup(2, { dice: 'off', hourglass: 'off', sheet: 'off' }, 'x');
    expect(state).not.toHaveProperty('helpers');
    expect(gameModule.legalMoves(state, 0).map((m) => m.type)).toEqual(['claim', 'claim', 'claim', 'claim', 'give']);
  });

  it('würfelt aus dem Startwert, für alle gleich', () => {
    const roll = () => gameModule.applyMove(start(), 1, { type: 'roll' }).state;
    expect(roll().helpers!.dice!.values).toEqual(roll().helpers!.dice!.values);
    expect(roll().helpers!.dice!.values!.every((v) => v >= 1 && v <= 6)).toBe(true);
    expect(gameModule.playerView(roll(), 0).helpers).toEqual(roll().helpers);
  });

  it('die Sanduhr läuft über einen verzögerten Systemzug ab', () => {
    const running = gameModule.applyMove(start(), 0, { type: 'glass', action: 'start' }).state;
    expect(gameModule.currentPlayers(running)).toContain('system');
    expect(gameModule.systemDelayMs!(running)).toBe(60_000);
    const again = gameModule.applyMove(running, 1, { type: 'glass', action: 'start' }).state;
    expect(gameModule.systemTimerKey!(again)).not.toBe(gameModule.systemTimerKey!(running));
    const done = gameModule.applyMove(again, 'system', { type: 'glassEnd' }).state;
    expect(done.helpers!.glass).toMatchObject({ running: false, finished: true });
    expect(gameModule.currentPlayers(done)).not.toContain('system');
  });

  it('der Zettel sammelt Runden, prüft Eingaben und verwirft einen offenen Vorschlag', () => {
    let state = gameModule.applyMove(start(), 0, { type: 'claim', outcome: 0 }).state;
    state = gameModule.applyMove(state, 0, { type: 'round', points: [5, -2] }).state;
    expect(state.claim).toBeNull();
    state = gameModule.applyMove(state, 1, { type: 'round', points: [1, 1] }).state;
    expect(sheetTotals(state.helpers!.sheet!, 2)).toEqual([6, -1]);
    // Wenige Punkte gewinnen.
    expect(sheetLeader(state.helpers!.sheet!, state.active)).toBe(1);
    expect(gameModule.isLegal!(state, 0, { type: 'round', points: [1] })).toBe(false);
    expect(gameModule.isLegal!(state, 0, { type: 'round', points: [1.5, 0] })).toBe(false);
  });

  it('Lebenspunkte: bei 0 ist Schluss nach unten, niemand scheidet aus', () => {
    let state = start();
    for (let i = 0; i < 2; i++) state = gameModule.applyMove(state, 0, { type: 'life', seat: 1, by: -5 }).state;
    expect(state.helpers!.life!.points).toEqual([10, 0]);
    expect(state.active).toEqual([true, true]);
    expect(gameModule.isLegal!(state, 0, { type: 'life', seat: 1, by: -1 })).toBe(false);
    expect(gameModule.isLegal!(state, 0, { type: 'life', seat: 2, by: 1 })).toBe(false);
    expect(gameModule.applyMove(state, 1, { type: 'life', seat: 1, by: 5 }).state.helpers!.life!.points[1]).toBe(5);
  });

  it('Münze und Startspieler kommen aus dem Startwert und treffen alle Seiten', () => {
    const heads = new Set<boolean | null>();
    const seats = new Set<number | null>();
    let state = start();
    for (let i = 0; i < 20; i++) {
      state = gameModule.applyMove(state, 0, { type: 'flip' }).state;
      state = gameModule.applyMove(state, 1, { type: 'starter' }).state;
      heads.add(state.helpers!.coin!.heads);
      seats.add(state.helpers!.starter!.seat);
    }
    expect([...heads].sort()).toEqual([false, true]);
    expect([...seats].sort()).toEqual([0, 1]);
    expect(gameModule.result(state)).toBeNull();
  });

  it('Glücksrad trifft nur Felder der festen Tabelle, freie Werte gibt es nicht', () => {
    let state = start();
    for (let i = 0; i < 20; i++) {
      state = gameModule.applyMove(state, 0, { type: 'spin' }).state;
      expect(WHEEL_TABLES.farben!.entries[state.helpers!.wheel!.index!]).toBeDefined();
    }
    expect(gameModule.setup(2, { wheel: 'Eigenes' }, 'x')).not.toHaveProperty('helpers');
  });

  it('die Reihenfolge zählt Runden, geht zurück und überspringt Ausgeschiedene', () => {
    let state = gameModule.setup(3, { turns: 'on' }, 'x');
    const move = (type: 'next' | 'back' | 'give', seat = 0) => (state = gameModule.applyMove(state, seat, { type }).state);
    const now = () => [turnSeat(state.helpers!.turns!, state.active), state.helpers!.turns!.round];
    expect(gameModule.isLegal!(state, 0, { type: 'back' })).toBe(false);
    move('next');
    expect(now()).toEqual([1, 1]);
    move('give', 2);
    move('next');
    expect(now()).toEqual([0, 2]);
    move('back');
    expect(now()).toEqual([1, 1]);
  });

  it('der ausgeloste Startspieler führt die Reihenfolge an, solange sie am Anfang steht', () => {
    const state = gameModule.applyMove(gameModule.setup(4, { starter: 'on', turns: 'on' }, 'y'), 0, { type: 'starter' }).state;
    expect(turnSeat(state.helpers!.turns!, state.active)).toBe(state.helpers!.starter!.seat);
  });

  for (const check of gameContractChecks({ ...gameModule, savedOptions: all, options: gameModule.options.map((o) => ({ ...o, default: all[o.id as keyof typeof all] })) })) test(`mit Helfern: ${check.name}`, check.run);
});

describe('Vertrag für Spielmodule', () => {
  for (const check of gameContractChecks(gameModule)) test(check.name, check.run);
});
