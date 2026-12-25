/** Tischbeschreibung (Tisch-Baukasten S7, #1024). Weitere Beispielzüge der Antwort sind frei wählbar. */
import { sampleLearnOptions, tableContractChecks } from '@brett-und-blatt/engine/testing';
import { parseFractionEntry, resolveOptions, withSet, type TableOf, type TableSpec } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [1, 3], randomGames: 3, offTable: (m) => (m as { type: string }).type === 'answer' })) it(check.name, check.run);
  // Eigener Lernstoff (#1139): Auswahl statt Zahl.
  for (const check of tableContractChecks(gameModule, table as TableOf, { options: sampleLearnOptions('choice', 12), seatCounts: [1, 3], randomGames: 3, offTable: (m) => (m as { type: string }).type === 'answer' })) it(`Lernstoff: ${check.name}`, check.run);
});

describe('Bruchaufgaben (#1024)', () => {
  const options = { topic: 'fractions' };
  for (const check of tableContractChecks(gameModule, table as TableOf, { options, seatCounts: [1, 3], randomGames: 3, offTable: (m) => (m as { type: string }).type === 'answer' })) it(`Brüche: ${check.name}`, check.run);

  it('zeigt ein Bruchfeld, aus „5/12“ wird ein erlaubter Zug mit Zähler und Nenner', () => {
    const state = gameModule.applyMove(gameModule.setup(1, resolveOptions(gameModule, options), 'bruch'), 'system', { type: 'drift' }).state;
    const moves = gameModule.legalMoves(state, 0);
    const spec: TableSpec = (table as TableOf)(gameModule.playerView(state, 0), moves, 0);
    expect(spec.hint).toBeUndefined();
    const entry = spec.zones.find((z) => z.kind === 'entry');
    expect(entry).toMatchObject({ mode: 'fraction' });
    const action = spec.actions.find((a) => a.kind === 'enter')!;
    const move = withSet(moves[action.move], { field: action.set!.field, value: parseFractionEntry('5/12')! });
    expect(move).toMatchObject({ type: 'answer', value: 5, den: 12 });
    expect(gameModule.isLegal?.(state, 0, move as (typeof moves)[number])).toBe(true);
    expect(withSet(moves[action.move], { field: '*', value: parseFractionEntry('3')! })).toMatchObject({ type: 'answer', value: 3 });
  });

  it('parseFractionEntry liest Brüche und ganze Zahlen, lehnt Unsinn ab', () => {
    expect(parseFractionEntry('5/12')).toEqual({ value: 5, den: 12 });
    expect(parseFractionEntry(' 5 / 12 ')).toEqual({ value: 5, den: 12 });
    expect(parseFractionEntry('7')).toEqual({ value: 7 });
    expect(parseFractionEntry('−3/4')).toEqual({ value: -3, den: 4 });
    for (const bad of ['', 'abc', '1/0', '1,5', '1/2/3', '/2', '5/', '12345678901']) expect(parseFractionEntry(bad), bad).toBeNull();
  });
});
