import { describe, expect, it } from 'vitest';
import { LANDSCHAFTSZIELE } from '../src/reiseziele';
import { linkAnkunft } from '../src/schnellreise';
import { STADTTEILE } from '../src/stadtteile';
import { buildWelt } from '../src/welt';

describe('Ankunft aus einem Link (?ziel=)', () => {
  const welt = buildWelt();

  it('kennt Turmplatz, Stadtteile und Landschaften', () => {
    const ziele = ['turmplatz', ...STADTTEILE.map((s) => `reise-${s.id}`), ...LANDSCHAFTSZIELE.map((l) => `reise-${l.id}`)];
    for (const ziel of ziele) expect(linkAnkunft(welt, ziel), ziel).not.toBeNull();
  });

  it('überlässt alles andere der Bühne', () => {
    for (const ziel of ['golf-1', 'feldflur', 'reise-nirgends', 'turm']) expect(linkAnkunft(welt, ziel), ziel).toBeNull();
  });
});
