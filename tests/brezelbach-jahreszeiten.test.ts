import { describe, expect, it } from 'vitest';
import { SEASONS } from '../packages/brezelbach/src';

type Fs = { existsSync(path: URL): boolean };
const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): Fs } }).process.getBuiltinModule('node:fs');

describe('Mutschelbach: Jahreszeiten-Kulissen (#846)', () => {
  it('zu jeder Jahreszeit gibt es ein Bild', () => {
    for (const season of SEASONS) expect(fs.existsSync(new URL(`../apps/web/src/assets/brezelbach/backstube-${season}.webp`, import.meta.url)), season).toBe(true);
  });
});
