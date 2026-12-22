import { describe, expect, it } from 'vitest';
import { bauSperren } from '../src/bausperren';
import { ORTE } from '../src/orte';
import { SPAWN } from '../src/spec';
import { TORE } from '../src/stadt';

describe('geschützte Flächen der Baustelle', () => {
  it('decken Startplatz, jedes Tor und jeden Ort ab', () => {
    const s = bauSperren();
    for (const [x, z, name] of [[SPAWN[0], SPAWN[1], 'Startplatz'], ...TORE.map((t) => [t.x, t.z, t.name] as const), ...ORTE.map((o) => [o.x, o.z, o.name] as const)] as const) {
      expect(s.some((r) => x > r.x0 + 1 && x < r.x1 - 1 && z > r.z0 + 1 && z < r.z1 - 1), `${name} (${x}, ${z})`).toBe(true);
    }
  });
});
