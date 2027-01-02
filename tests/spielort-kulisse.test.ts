import { existsSync, readdirSync } from 'node:fs';
import { placementBox, type KenneyBox } from '../packages/kenney3d/src/light';
import { imSichtkeil } from '../packages/worlds/mutschelbach/src/spielorte/miniatur';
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

describe('Sichtkeil der Miniaturwelt', () => {
  it('nichts steht zwischen Kamera und Brett oder den Plätzen gegenüber und seitlich', () => {
    const imWeg = Object.entries(ORTE).filter(([, ort]) => ort.teile.some((t) => imSichtkeil(placementBox(t))));
    expect(imWeg.map(([spiel]) => spiel)).toEqual([]);
  });

  it('erkennt einen Baum vor dem Platz gegenüber, nicht aber einen dahinter', () => {
    const baum = (z: number): KenneyBox => ({ min: [-1, 0, z - 1], max: [1, 8, z + 1] });
    expect(imSichtkeil(baum(-10))).toBe(true);
    expect(imSichtkeil(baum(-22))).toBe(false);
  });
});
