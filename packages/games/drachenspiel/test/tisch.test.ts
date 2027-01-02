/** Kampftisch (Tisch-Baukasten S8, #971): jede Handlung ist genau ein Zug, Wege eindeutig, nur aus der Sicht. */
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import { resolveOptions, type TableOf } from '@brett-und-blatt/engine';
import { sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [2], randomGames: 6 })) it(check.name, check.run);

  it('Startkarten tauschen: Menge in beliebiger Reihenfolge, Gegnerhand nur verdeckt', () => {
    let state = gameModule.setup(2, {}, 'kampftisch');
    // Deckwahl überspringen, bis getauscht wird.
    for (let k = 0; k < 4 && (state as { phase: string }).phase === 'deckSelection'; k++) {
      for (const seat of [0, 1]) {
        const moves = gameModule.legalMoves(state, seat);
        if (moves.length) state = gameModule.applyMove(state, seat, moves[0]).state;
      }
    }
    expect((state as { phase: string }).phase).toBe('mulligan');
    const view = gameModule.playerView(state, 0);
    const spec = table(view as never, gameModule.legalMoves(state, 0) as never, 0);
    expect(spec.unordered).toEqual(['hand']);
    expect(spec.zones.find((z) => z.kind === 'seat-hand')).toMatchObject({ seat: 1 });
    expect(spec.objects.filter((o) => o.kind === 'card' && o.spot.zone !== 'hand')).toEqual([]);
    expect(spec.zones.filter((z) => z.kind === 'arena')).toHaveLength(2);
    expect(spec.zones.filter((z) => z.kind === 'hero')).toHaveLength(2);
  });

  it('Lernmodus: Die Aufgabe steht über dem Tisch, die Antworten sind Knöpfe', () => {
    let state = gameModule.setup(2, resolveOptions(gameModule, sampleLearnOptions('choice', 12, { knappen: 'quiz', deckSelection: 'forest' })), 'lerntisch');
    while (state.phase === 'mulligan') state = gameModule.applyMove(state, gameModule.currentPlayers(state)[0]!, { type: 'mulligan', discardIndices: [] }).state;
    // Im ersten Zug gibt es nichts zu verdienen: Züge beenden, bis eine Aufgabenphase beginnt.
    for (let i = 0; i < 6 && !state.learn?.earning; i++) state = gameModule.applyMove(state, state.activeSeat, { type: 'endTurn' }).state;
    const seat = state.activeSeat;
    const view = gameModule.playerView(state, seat);
    const spec = table(view as never, gameModule.legalMoves(state, seat) as never, seat);
    expect(spec.question?.text).toBe(view.learn!.current!.question);
    expect(spec.zones.find((z) => z.kind === 'buttons' && z.id === 'aktionen')).toBeDefined();
    const answer = gameModule.legalMoves(state, seat).find((m) => m.type === 'learnAnswer')!;
    const after = gameModule.applyMove(state, seat, answer).state;
    expect(table(gameModule.playerView(after, seat) as never, [], seat).hint).toMatch(/Richtig|Falsch/);
    const other = gameModule.playerView(state, 1 - seat);
    expect(table(other as never, [], 1 - seat).question).toBeUndefined();
  });
});
