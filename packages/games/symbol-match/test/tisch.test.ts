/** Tischbeschreibung mit freier Symbolwahl (Tisch-Baukasten S5b, #968): alle Spielarten. */
import { sampleLearnOptions, tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

describe('Tisch', () => {
  it('ein falsch gezeigtes Symbol ist ein gültiger Zug und sperrt, das richtige trifft', () => {
    const state = gameModule.setup(2, { mode: 'tower' }, 'symbole-wahl');
    const moves = gameModule.legalMoves(state, 0) as { symbol: number }[];
    const spec = table(gameModule.playerView(state, 0) as never, moves as never, 0);
    const send = (a: (typeof spec.actions)[number]) => ({ ...(moves[a.move] as object), [a.set!.field]: a.set!.value });
    const wrong = spec.actions.find((a) => a.set!.value !== moves[a.move]!.symbol)!;
    const after = gameModule.applyMove(state, 0, send(wrong) as never).state as { locked: boolean[]; mistakes: number[] };
    expect(after.mistakes[0]).toBe(1);
    expect(gameModule.legalMoves(after as never, 0)).toEqual([]);
    const right = spec.actions.find((a) => a.set!.value === moves[a.move]!.symbol)!;
    expect((gameModule.applyMove(state, 0, send(right) as never).state as { hits: number[] }).hits[0]).toBe(1);
  });

  for (const mode of ['tower', 'fountain', 'gift', 'hotPotato'])
    for (const check of tableContractChecks(gameModule, table as TableOf, { options: { mode }, seatCounts: [2, 3], randomGames: 3 })) it(`${mode}: ${check.name}`, check.run);

  for (const check of tableContractChecks(gameModule, table as TableOf, { options: sampleLearnOptions('pair', 13, { mode: 'gift' }), seatCounts: [2, 3], randomGames: 3 })) it(`Lernstoff: ${check.name}`, check.run);

  it('jede Handlung trägt ein Symbol zur freien Wahl, der Tisch verrät keines', () => {
    const state = gameModule.setup(2, { mode: 'tower' }, 'symbole');
    const moves = gameModule.legalMoves(state, 0);
    const spec = table(gameModule.playerView(state, 0) as never, moves as never, 0);
    expect(spec.secretMoves).toBe(true);
    expect(spec.actions.length).toBeGreaterThan(moves.length);
    expect(spec.actions.every((a) => a.kind === 'point' && a.set?.field === 'symbol')).toBe(true);
    // Je Zug eine Handlung je Symbol auf der Karte.
    expect(new Set(spec.actions.map((a) => a.set!.value)).size).toBe(spec.actions.length / moves.length);
  });
});
