import { describe, expect, it } from 'vitest';
import { fussweg, neuerMerker } from '../src/fuehrung';
import { holeSpielWelt } from '../src/welt';

describe('Fußweg mit Merker', () => {
  it('misst mit geteiltem Merker dasselbe wie ohne', () => {
    const welt = holeSpielWelt();
    const ziele = welt.wegweiser!.filter((s) => s.id.startsWith('pfosten-') && s.id.endsWith('-0')).map((s) => s.boden!);
    const merker = neuerMerker();
    for (const von of ziele.slice(0, 3)) {
      for (const nach of ziele.slice(3, 6)) expect(fussweg(welt, von, nach, merker)).toBe(fussweg(welt, von, nach));
    }
    expect(merker.gesperrt.size).toBeGreaterThan(0);
  });
});
