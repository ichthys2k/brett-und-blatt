import { describe, expect, it } from 'vitest';
import { nextReplacements } from '../scripts/vorleser/markiert.mjs';

const mark = (files: string[], kind = 'vorleser') => ({ id: 'x', kind, files });

describe('Neuaufnahme markierter Sätze', () => {
  it('zählt den Dateinamen einmal hoch und lässt Bausteine liegen', () => {
    const hash = 'aaaaaaaaaaaaaaaa';
    const first = nextReplacements([mark([hash]), mark([hash]), mark([hash, hash]), mark(['quests/x'], 'quest')], {});
    expect(first.ersatz).toEqual({ [hash]: `${hash}-2` });
    expect(first.skipped).toHaveLength(2);
    expect(nextReplacements([mark([hash])], first.ersatz).ersatz).toEqual(first.ersatz);
    expect(nextReplacements([mark([`${hash}-2`])], first.ersatz).ersatz).toEqual({ [hash]: `${hash}-3` });
  });
});
