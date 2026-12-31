/* Auf den Spiel-Schauplätzen baut auch die Fabrik nicht. */
import { BUILDING } from '@brett-und-blatt/fabrik';
import { SCHAUPLAETZE, aufSchauplatz } from '@brett-und-blatt/world-mutschelbach/schauplaetze';
import { cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { describe, expect, it } from 'vitest';
import { areaAt } from '../src/area';
import { Hill } from '../src/hill';
import { previewPlot } from '../src/shared/tools';
import { Works } from '../src/works';

describe('Schauplätze in der Fabrik', () => {
  it('lassen dort weder Haus noch Bahn, Ebnen oder Halde zu, daneben schon', () => {
    const ground = cityPlace();
    const works = new Works(new Hill(ground), ground);
    const seen = new Set<string>();
    let beside = 0;
    for (const p of SCHAUPLAETZE) {
      const [tx, tz] = [Math.floor(p.x / 64), Math.floor(p.z / 64)];
      const area = areaAt(tx, tz);
      if (!area.buildable || area.existing !== null) continue;
      const preview = previewPlot(works, tx, tz);
      if (typeof preview === 'string') continue;
      const { hill } = preview;
      const { side, corner } = hill.area;
      for (let at = 0; at < side * side; at += 1) {
        const [x, z] = [corner.x + (at % side) + 0.5, corner.z + Math.floor(at / side) + 0.5];
        if (aufSchauplatz(x, z)) {
          seen.add(p.id);
          expect(hill.build({ art: 'haus', type: BUILDING['stack-yard']!, feld: at, ware: -1 }), p.id).not.toBeNull();
          expect(hill.markHeap(at, 4), p.id).not.toBeNull();
          at += 37;
        } else if (beside < 1 && typeof hill.foresee(BUILDING['stack-yard']!, at) !== 'string') beside += 1;
      }
      if (seen.size >= 3 && beside > 0) break;
    }
    expect(seen.size).toBeGreaterThan(0);
    expect(beside).toBe(1);
  });
});
