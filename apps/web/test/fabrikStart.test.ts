import { describe, expect, it } from 'vitest';
import { fabrikOffen } from '../src/lib/fabrikStart';
import { released } from '../src/lib/news';

describe('Freischaltung der eigenen Fabrik', () => {
  it('erscheint am 3. Januar 2027, nicht früher', () => {
    expect(fabrikOffen(new Date(2027, 0, 2, 23, 59))).toBe(false);
    expect(fabrikOffen(new Date(2027, 0, 3, 0, 0))).toBe(true);
  });

  it('hält die Ankündigung bis zu ihrem Tag zurück', () => {
    const entry = { date: '2027-01-03', id: 'a', title: 'a', text: 'a', important: true, held: true };
    expect(released([entry], '2027-01-02')).toEqual([]);
    expect(released([entry], '2027-01-03')).toEqual([entry]);
  });
});
