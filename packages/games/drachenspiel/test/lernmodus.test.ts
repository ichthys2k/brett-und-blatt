import { resolveOptions, type SeatId } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { gameModule } from '../src';
import { LEARN_BASE_MANA, LEARN_MAX_ASKS, currentQuestion } from '../src/lernmodus';
import type { DrachenspielState } from '../src/types';

const learnOpts = (extra = {}) => ({ ...sampleLearnOptions('choice', 12, { knappen: 'quiz', deckSelection: 'forest', ...extra }) });

function start(seed: string, extra = {}): DrachenspielState {
  let state = gameModule.setup(2, resolveOptions(gameModule, learnOpts(extra)), seed);
  while (state.phase === 'mulligan') {
    const seat = gameModule.currentPlayers(state)[0] as SeatId;
    state = gameModule.applyMove(state, seat, { type: 'mulligan', discardIndices: [] }).state;
  }
  // Im ersten Zug ist die Obergrenze 1 und es gibt nichts zu verdienen: Züge beenden, bis eine Aufgabenphase beginnt.
  for (let i = 0; i < 6 && !state.learn?.earning; i++) state = gameModule.applyMove(state, state.activeSeat, { type: 'endTurn' }).state;
  return state;
}

describe('drachenspiel: allgemeine Prüfungen im Lernmodus', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 6, extraOptionSets: [learnOpts(), learnOpts({ antworten: 'tippen' })] })) test(check.name, check.run);
});

describe('drachenspiel: Lernmodus (#2075)', () => {
  it('ohne Stoff oder ohne Option bleibt alles beim Alten', () => {
    const plain = gameModule.setup(2, resolveOptions(gameModule, { deckSelection: 'forest' }), 'x');
    expect(plain.learn).toBeUndefined();
    const noStuff = gameModule.setup(2, resolveOptions(gameModule, { knappen: 'quiz', deckSelection: 'forest' }), 'x');
    expect(noStuff.learn).toBeUndefined();
  });

  it('Zugbeginn: Grundvorrat, nur Aufgabenzüge; die Sicht verrät keine Lösung', () => {
    const state = start('a');
    const seat = state.activeSeat;
    expect(state.learn?.earning).toBe(true);
    expect(state.players[seat].mana).toBe(LEARN_BASE_MANA);
    const moves = gameModule.legalMoves(state, seat);
    expect(moves.every((m) => m.type === 'learnAnswer' || m.type === 'learnStop')).toBe(true);
    const view = gameModule.playerView(state, seat);
    expect(view.learn?.current?.correct).toBe(-1);
    expect(JSON.stringify(view)).not.toContain('Erklärung');
  });

  it('richtige Antwort bringt einen Knappen, falsche nicht; Stopp beendet die Phase', () => {
    let state = start('b');
    const seat = state.activeSeat;
    const q = currentQuestion(state.learn!)!;
    state = gameModule.applyMove(state, seat, { type: 'learnAnswer', option: q.correct }).state;
    expect(state.players[seat].mana).toBe(LEARN_BASE_MANA + (state.learn!.earning || state.learn!.left === 0 ? 1 : 1));
    const manaAfterRight = state.players[seat].mana;
    if (state.learn!.earning) {
      const q2 = currentQuestion(state.learn!)!;
      state = gameModule.applyMove(state, seat, { type: 'learnAnswer', option: (q2.correct + 1) % q2.options.length }).state;
      expect(state.players[seat].mana).toBe(manaAfterRight);
    }
    if (state.learn!.earning) state = gameModule.applyMove(state, seat, { type: 'learnStop' }).state;
    expect(state.learn!.earning).toBe(false);
    expect(gameModule.legalMoves(state, seat).some((m) => m.type === 'endTurn')).toBe(true);
    expect(() => gameModule.applyMove(state, seat, { type: 'learnStop' })).toThrow();
  });

  it('höchstens so viele Aufgaben wie erlaubt, Knappen nie über der Obergrenze', () => {
    let state = start('c');
    const seat = state.activeSeat;
    const cap = state.players[seat].maxMana;
    let asks = 0;
    while (state.learn!.earning) {
      const q = currentQuestion(state.learn!)!;
      state = gameModule.applyMove(state, seat, { type: 'learnAnswer', option: q.correct }).state;
      asks++;
    }
    expect(asks).toBeLessThanOrEqual(LEARN_MAX_ASKS);
    expect(state.players[seat].mana).toBeLessThanOrEqual(cap);
  });

  it('Zeitablauf in der Aufgabenphase beendet sie, ohne zu raten', () => {
    const state = start('d');
    expect(gameModule.timeoutMove!(state, state.activeSeat)).toEqual({ type: 'learnStop' });
  });

  it('Bot-Zug würfelt über die Stufe und zählt sauber', () => {
    let state = start('e');
    const seat = state.activeSeat;
    state = gameModule.applyMove(state, seat, { type: 'learnBot', level: 'hard' }).state;
    expect(state.learn!.results).toHaveLength(1);
  });
});
