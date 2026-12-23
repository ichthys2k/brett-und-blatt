import { describe, expect, it } from 'vitest';
import { stillPossible } from '../src/ui/turnEnd';

describe('Rückfrage beim Rundenende', () => {
  it('fragt nur, wenn noch eine Karte oder die Feder geht', () => {
    expect(stillPossible([{ type: 'play' }, { type: 'ready' }])).toBe(true);
    expect(stillPossible([{ type: 'calc' }, { type: 'ready' }])).toBe(true);
    expect(stillPossible([{ type: 'feather' }, { type: 'ready' }])).toBe(true);
    // Vorräte darf man aufheben.
    expect(stillPossible([{ type: 'snack' }, { type: 'ready' }])).toBe(false);
    expect(stillPossible([])).toBe(false);
  });
});
