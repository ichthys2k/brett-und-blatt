import { describe, expect, it } from 'vitest';
import { bauSperren, weltSperren } from '../src/bausperren';
import { digRefusal } from '../src/abbau';
import { ORTE } from '../src/orte';
import { SCHAUPLAETZE } from '../src/schauplaetze';
import { SPAWN } from '../src/spec';
import { TORE } from '../src/stadt';

describe('geschützte Flächen der Baustelle', () => {
  it('decken Startplatz, jedes Tor und jeden Ort ab', () => {
    const s = bauSperren();
    for (const [x, z, name] of [[SPAWN[0], SPAWN[1], 'Startplatz'], ...TORE.map((t) => [t.x, t.z, t.name] as const), ...ORTE.map((o) => [o.x, o.z, o.name] as const)] as const) {
      expect(s.some((r) => x > r.x0 + 1 && x < r.x1 - 1 && z > r.z0 + 1 && z < r.z1 - 1), `${name} (${x}, ${z})`).toBe(true);
    }
  });

  it('sperren auch jeden Schauplatz, ohne die Wegweiser zu versetzen', () => {
    const namen = bauSperren().filter((s) => s.ganz).map((s) => s.name);
    for (const p of SCHAUPLAETZE) expect(namen).toContain(p.name);
    expect(weltSperren()).toHaveLength(bauSperren().length - SCHAUPLAETZE.length);
  });

  it('lassen auf einem Schauplatz nicht graben', () => {
    const grund = { y: () => 100, steigung: () => 0 } as unknown as Parameters<typeof digRefusal>[0];
    const darf = digRefusal(grund, []);
    for (const p of SCHAUPLAETZE) expect(darf(Math.round(p.x / 2), Math.round(p.z / 2)), p.id).toBe('building');
  });
});
