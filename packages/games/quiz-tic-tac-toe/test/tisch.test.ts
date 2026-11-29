/** Tischbeschreibung der Quiz-Hülle (#974): ohne und mit Lernstoff (Frage als Schild, Antworten als Knöpfe). */
import { resolveOptions } from '@brett-und-blatt/engine';
import type { TableOf } from '@brett-und-blatt/engine';
import { sampleLearnOptions, tableContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

const offTable = (m: unknown) => (m as { type?: string }).type === 'quizBot';

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { randomGames: 4, offTable })) it(`ohne Stoff: ${check.name}`, check.run);
  for (const check of tableContractChecks(gameModule, table as TableOf, { randomGames: 4, offTable, options: sampleLearnOptions('choice', 12) })) it(`mit Stoff: ${check.name}`, check.run);

  it('mit Stoff steht erst die Frage da, ohne Lösung; richtig beantwortet gelten die Züge des Grundspiels', () => {
    let state = gameModule.setup(2, resolveOptions(gameModule, sampleLearnOptions('choice', 12)), 'tisch-frage');
    const seat = gameModule.currentPlayers(state).find((a): a is number => typeof a === 'number')!;
    const asTable = () => (table as TableOf)(gameModule.playerView(state, seat), gameModule.legalMoves(state, seat), seat);
    let spec = asTable();
    expect(spec.zones.some((z) => z.kind === 'sign' && z.id === 'quiz-frage')).toBe(true);
    expect(JSON.stringify(spec)).not.toContain('"correct"');
    const q = state.quiz.questions[state.quiz.asked[seat]!]!;
    const answer = spec.actions.find((a) => (gameModule.legalMoves(state, seat)[a.move] as { option?: number }).option === q.correct)!;
    state = gameModule.applyMove(state, seat, gameModule.legalMoves(state, seat)[answer.move]!).state;
    spec = asTable();
    expect(spec.zones.some((z) => z.kind === 'sign' && z.id === 'quiz-frage')).toBe(false);
    expect(spec.actions.length).toBeGreaterThan(0);
  });
});
