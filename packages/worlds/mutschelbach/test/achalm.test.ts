import { describe, expect, it } from 'vitest';
import { ACHALM, BURG, buildWelt } from '../src/index';

describe('Achalm mit Burg auf dem stufenlosen Gelände', () => {
  const welt = buildWelt('mutschelbach-1', 1400);

  it('trägt die Burg auf der ebenen Kuppe', () => {
    for (const [dx, dz] of [[0, 0], [10, 10], [-10, 10], [12, -12]] as const) {
      expect(welt.relief.y(ACHALM.x + dx, ACHALM.z + dz)).toBeCloseTo(BURG.sockelY, 1);
    }
  });

  it('lässt sich vom Fuß bis zum Burgtor zu Fuß ersteigen', () => {
    let x: number = ACHALM.x;
    let z: number = ACHALM.z - 220;
    let seite = 1;
    for (let i = 0; i < 9000 && z < ACHALM.z - 16; i += 1) {
      // Bäume umgehen: steht der Weg, seitlich ausweichen (Richtung merkt sich `seite`).
      let [nx, nz] = welt.gehe(x, z, 0, 0.3, 0.4);
      if (Math.abs(nz - z) < 0.05) [nx, nz] = welt.gehe(x, z, seite * 0.3, 0.05, 0.4);
      if (Math.abs(nz - z) < 0.01 && Math.abs(nx - x) < 0.01) seite = -seite;
      x = nx;
      z = nz;
    }
    expect(z).toBeGreaterThan(ACHALM.z - 18);
    expect(welt.relief.y(x, z)).toBeGreaterThan(BURG.sockelY - 6);
  });
});
