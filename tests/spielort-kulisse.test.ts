import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ORTE from 'virtual:spielorte-miniatur';

/** Turmbau spielt man in 3D am Stausee Glems, er hat keinen 3D-Tisch in der Web-App. */
const OHNE_ORT = new Set(['tower-climb']);

describe('Kulisse aus Mutschelbach am 3D-Tisch (#2577)', () => {
  const mit3D = readdirSync('packages/games').filter((id) => existsSync(`packages/games/${id}/src/tisch.ts`) && !OHNE_ORT.has(id));

  it('jedes Spiel mit 3D-Tisch steht an einem Ort und zeigt ihn', () => {
    // Neues Spiel? Ihm in `worlds/mutschelbach/src/spielorte/` einen Tisch mit `schauplatz: 'miniatur'` geben.
    expect(mit3D.filter((id) => !ORTE[id])).toEqual([]);
    expect(mit3D.filter((id) => (ORTE[id]?.teile.reduce((n, t) => n + (t.kit === 'werk' ? 20 : 1), 0) ?? 0) < 10)).toEqual([]);
  });
});
