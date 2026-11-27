import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SEASONS } from '../packages/brezelbach/src';

describe('Brezelbach: Jahreszeiten-Kulissen (#846)', () => {
  it('zu jeder Jahreszeit gibt es ein Bild', () => {
    for (const season of SEASONS) expect(existsSync(new URL(`../apps/web/src/assets/brezelbach/backstube-${season}.webp`, import.meta.url)), season).toBe(true);
  });
});
