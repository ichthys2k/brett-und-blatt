import { describe, expect, it } from 'vitest';
import { addRoundReport, assignTeams, createRoundBoard, DEFAULT_TEAMS, type RoundPlan } from '@brett-und-blatt/welt3d/light';
import { roundResultCard } from '../src/lib/roundResult';

const PLAN: RoundPlan = {
  stages: [
    { id: 'lauf', label: 'Lauf', countdownMs: 1000, runMs: 10_000, resultsMs: 1000 },
    { id: 'sprung', label: 'Sprung', countdownMs: 1000, runMs: 10_000, resultsMs: 1000 },
  ],
};

describe('roundResultCard', () => {
  it('Teamsumme, Punktestand und alphabetische Namen ohne Rang', () => {
    const members = [
      { id: 'z', name: 'Zora' },
      { id: 'a', name: 'Anton' },
    ];
    const teamOf = assignTeams(['z', 'a'], 1);
    const board = createRoundBoard();
    addRoundReport(PLAN, board, { by: 'z', ms: 4000, points: 2, round: 0, stage: 'lauf' });
    addRoundReport(PLAN, board, { by: 'a', ms: 6000, points: 3, round: 0, stage: 'lauf' });
    const card = roundResultCard({ plan: PLAN, board, round: 0, stage: 'lauf', members, teamOf, teams: DEFAULT_TEAMS, me: 'z' });
    expect(card.title).toBe('Lauf geschafft');
    expect(card.timeMs).toBe(4000);
    expect(card.team!.total.sumMs).toBe(10_000);
    expect(card.team!.members.map((m) => m.name)).toEqual(['Anton', 'Du']);
    expect(card.rows).toEqual([{ label: 'Team Rot', value: '5 Punkte' }]);
  });
});
