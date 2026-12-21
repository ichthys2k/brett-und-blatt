import { describe, expect, it } from 'vitest';
import {
  addRoundReport,
  assertRoundPlan,
  assignTeams,
  createRoundBoard,
  mergeRoundReports,
  roundAt,
  roundBannerText,
  roundDurationMs,
  roundKitContractChecks,
  teamPointTotals,
  teamStageResults,
  isValidRoundEvent,
  type RoundPlan,
} from '../src/light';

const PLAN: RoundPlan = {
  lobbyMs: 5000,
  stages: [
    { id: 'lauf', label: 'Lauf', countdownMs: 3000, runMs: 10_000, resultsMs: 4000 },
    { id: 'sprung', label: 'Sprung', countdownMs: 2000, runMs: 6000, resultsMs: 3000 },
  ],
};

describe('RoundKit', () => {
  for (const check of roundKitContractChecks(PLAN)) it(check.name, check.run);

  it('Phasen über Lobby, zwei Etappen und die nächste Runde', () => {
    expect(roundAt(PLAN, 0).phase).toBe('lobby');
    expect(roundAt(PLAN, 5000).phase).toBe('countdown');
    expect(roundAt(PLAN, 8000)).toMatchObject({ phase: 'run', stage: 0, runMs: 0 });
    expect(roundAt(PLAN, 18_500)).toMatchObject({ phase: 'results', stage: 0 });
    expect(roundAt(PLAN, 5000 + 17_000 + 2500)).toMatchObject({ phase: 'run', stage: 1, stageId: 'sprung', slot: 1 });
    expect(roundAt(PLAN, 5000 + roundDurationMs(PLAN))).toMatchObject({ round: 1, stage: 0, phase: 'countdown', slot: 2 });
    expect(roundAt(PLAN, Number.NaN).phase).toBe('lobby');
  });

  it('Banner', () => {
    expect(roundBannerText(PLAN, roundAt(PLAN, 5000))).toBe('3');
    expect(roundBannerText(PLAN, roundAt(PLAN, 8100))).toBe('Los!');
    expect(roundBannerText(PLAN, roundAt(PLAN, 8000 + 5000))).toBe('');
  });

  it('Pläne mit Unsinn werden abgelehnt', () => {
    expect(() => assertRoundPlan({ stages: [] })).toThrow();
    expect(() => assertRoundPlan({ stages: [PLAN.stages[0]!, PLAN.stages[0]!] })).toThrow();
    expect(() => assertRoundPlan({ stages: [{ ...PLAN.stages[0]!, runMs: 0 }] })).toThrow();
  });

  it('Teamsumme gilt erst, wenn alle im Ziel sind; Reihenfolge bleibt Beitritt', () => {
    const ids = ['z', 'a', 'm', 'k'];
    const teamOf = assignTeams(ids, 2);
    expect(teamOf).toEqual({ z: 'rot', a: 'blau', m: 'rot', k: 'blau' });
    const board = createRoundBoard();
    addRoundReport(PLAN, board, { by: 'z', ms: 4000, points: 2, round: 0, stage: 'lauf' });
    let res = teamStageResults(board, 0, 'lauf', ids, teamOf);
    expect(res[0]!.members.map((m) => m.id)).toEqual(['z', 'm']);
    expect(res[0]!.sumMs).toBeNull();
    expect(res[0]!.finished).toBe(1);
    addRoundReport(PLAN, board, { by: 'm', ms: 9000, points: 1, round: 0, stage: 'lauf' });
    res = teamStageResults(board, 0, 'lauf', ids, teamOf);
    expect(res[0]!.sumMs).toBe(13_000);
    expect(res[0]!.points).toBe(3);
    expect(teamPointTotals(board, teamOf).map((t) => t.team.id)).toEqual(['rot', 'blau']);
  });

  it('Zeit über der Höchstdauer und Fremdes wird abgelehnt, Zusammenführen nimmt nur Neues', () => {
    const board = createRoundBoard();
    expect(addRoundReport(PLAN, board, { by: 'a', ms: 10_001, points: 0, round: 0, stage: 'lauf' })).toBe(false);
    const reports = [{ by: 'a', ms: 1, points: 0, round: 0, stage: 'lauf' }, 'müll', null, { by: 'a', ms: 2, points: 0, round: 0, stage: 'lauf' }];
    expect(mergeRoundReports(PLAN, board, reports)).toBe(true);
    expect(board.reports).toHaveLength(1);
    expect(isValidRoundEvent(PLAN, { type: 'round-report', report: reports[0] })).toBe(true);
    expect(isValidRoundEvent(PLAN, { type: 'round-report', report: { ...(reports[0] as object), stage: 'x' } })).toBe(false);
  });
});
