import { describe, expect, it, vi } from 'vitest';
import { createLimitedCache } from '../src/react/modelCache';

describe('createLimitedCache', () => {
  it('gibt über der Grenze den am längsten ungenutzten Eintrag frei', () => {
    const release = vi.fn();
    const cache = createLimitedCache<string>(2, release);
    cache.get('a', () => 'A');
    cache.get('b', () => 'B');
    cache.get('a', () => 'neu');
    cache.get('c', () => 'C');
    expect(release.mock.calls).toEqual([['B']]);
    expect(cache.get('a', () => 'neu')).toBe('A');
    cache.clear();
    expect(release).toHaveBeenCalledTimes(3);
  });
});
