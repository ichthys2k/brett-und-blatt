import { describe, expect, it } from 'vitest';
import { handyTeile } from '../src/sicht';

describe('Sichtweiten am Handy', () => {
  it('teilt nur Gepflanztes auf und verliert nichts', () => {
    const teile = [
      { from: 'streu', model: 'grass' },
      { from: 'streu', model: 'flower_redA' },
      { from: 'wald', model: 'tree_oak' },
      { from: 'streu', model: 'tree_pineSmallA' },
      { from: 'streu', model: 'tree_fat' },
      { from: 'streu', model: 'rock_smallA' },
      { from: 'bau', model: 'tree_oak' },
    ];
    const r = handyTeile(teile);
    expect([r.klein.length, r.baumFern.length, r.baumNah.length, r.rest.length]).toEqual([2, 1, 2, 2]);
  });
});
