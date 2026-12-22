import { describe, expect, it } from 'vitest';
import { ORTE } from '../src/orte';
import { holeSpielWelt } from '../src/welt';
import { tischSitze } from '../src/tischSitze';

const welt = holeSpielWelt();
const tische = ORTE.filter((o) => o.art === 'tisch');

describe('Sitze an den Spieltischen', () => {
  it('zwei Spielende sitzen sich auf den Bänken gegenüber', () => {
    for (const o of tische) {
      const [a, b] = tischSitze(o, welt.teile, 2);
      expect([a?.hocker, b?.hocker]).toEqual([false, false]);
      expect(a!.x).toBeGreaterThan(o.x);
      expect(b!.x).toBeLessThan(o.x);
    }
  });

  it('jeder der bis zu sieben Plätze hat seinen eigenen Sitz mit Blick zur Mitte', () => {
    for (const o of tische) {
      for (let n = 1; n <= 7; n++) {
        const sitze = tischSitze(o, welt.teile, n);
        expect(sitze).toHaveLength(n);
        expect(new Set(sitze.map((s) => `${s.x.toFixed(2)}:${s.z.toFixed(2)}`)).size).toBe(n);
        for (const s of sitze) expect(Math.sin(s.yaw) * (o.x - s.x) + Math.cos(s.yaw) * (o.z - s.z)).toBeGreaterThan(0);
      }
    }
  });
});
