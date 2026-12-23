import { describe, expect, it } from 'vitest';
import { applyMove, setup, type GoState } from '../src/rules';
import { explainScore } from '../src/ui/explain';

function scored(): GoState {
  let state = setup(2, { size: '9', komi: '7.5' });
  for (const [seat, move] of [
    [0, { type: 'place', point: 40 }],
    [1, { type: 'pass' }],
    [0, { type: 'pass' }],
    [0, { type: 'acceptScore' }],
    [1, { type: 'acceptScore' }],
  ] as const) {
    state = applyMove(state, seat, move).state;
  }
  return state;
}

describe('Erklärung der Auszählung', () => {
  it('rechnet mit den Zahlen der Partie', () => {
    const text = explainScore(scored())!.join(' ');
    expect(text).toContain('Schwarz: 1 Stein + 80 Gebiet = 81 Punkte.');
    expect(text).toContain('Weiß: 0 Steine + 0 Gebiet + 7,5 Komi');
    expect(text).toContain('= 7,5 Punkte.');
  });

  it('schweigt während der Partie', () => {
    expect(explainScore(setup(2, {}))).toBeNull();
  });
});
