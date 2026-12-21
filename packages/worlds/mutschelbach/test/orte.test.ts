import { describe, expect, it } from 'vitest';
import { buildWelt, naechsterOrt, ORTE } from '../src';

describe('Spielorte', () => {
  const welt = buildWelt();
  it('liegen nicht in Wänden und sind von einem begehbaren Punkt aus erreichbar', () => {
    for (const o of ORTE) {
      expect(welt.kollision.blocked(o.x, o.z, 0.4) || o.art === 'portal').toBe(true);
      let found = false;
      for (let a = 0; a < 16 && !found; a += 1) {
        const x = o.x + Math.cos((a / 16) * Math.PI * 2) * 2.6;
        const z = o.z + Math.sin((a / 16) * Math.PI * 2) * 2.6;
        if (!welt.kollision.blocked(x, z, 0.4) && naechsterOrt(x, z)?.id === o.id) found = true;
      }
      expect(found, o.id).toBe(true);
    }
  });
});
