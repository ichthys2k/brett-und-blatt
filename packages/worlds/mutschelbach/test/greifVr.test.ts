import { smallestTarget, tafelLayout, tafelTargets } from '@brett-und-blatt/hud/light';
import { VrWalk } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { GREIF_STATIONEN } from '../src/greifen';
import { DREH_MAX, REIT_AUGE, flugDrehen, flugVignette } from '../src/greifVr';
import { LANDZIELE } from '../src/reiseziele';
import { SCHNELLREISE } from '../src/schnellreise';
import { greifTafel, reiseTafel, type VrZiel } from '../src/vr';

const tafeln = (ziele: readonly VrZiel[], praefix: string, model: ReturnType<typeof greifTafel>) => {
  const layout = tafelLayout(model);
  const ids = tafelTargets(layout).map((c) => c.id);
  expect(ids).toEqual(expect.arrayContaining([...ziele.map((z) => `${praefix}${z.id}`), 'zu']));
  expect(smallestTarget(layout)).toBeGreaterThanOrEqual(0.052);
};

describe('Greifenflug und Schnellreise in der Brille', () => {
  it('bietet alle anderen Stationen und alle Reiseziele zum Anzielen', () => {
    const ziele = GREIF_STATIONEN.filter((z) => z.id !== 'stadt');
    tafeln(ziele, 'flug:', greifTafel('stadt', ziele));
    tafeln([...SCHNELLREISE, { id: 'muehle', name: 'Mühle an der Echaz' }], 'reise:', reiseTafel('stadt', [...SCHNELLREISE, { id: 'muehle', name: 'Mühle an der Echaz' }]));
    tafeln(LANDZIELE, 'reise:', reiseTafel('land', LANDZIELE));
  });

  it('dreht den Blick höchstens mit der Grenze und auf dem kurzen Weg', () => {
    expect(flugDrehen(0, 3, 0.1)).toBeCloseTo(DREH_MAX * 0.1);
    expect(flugDrehen(3.1, -3.1, 0.1)).toBeGreaterThan(3.1);
    expect(flugDrehen(1, 1, 0.1)).toBe(1);
  });

  it('dunkelt im Stand nicht ab und in schnellen Kurven deutlich', () => {
    expect(flugVignette(0, 0)).toBe(0);
    expect(flugVignette(30, DREH_MAX)).toBeCloseTo(0.85);
  });

  it('setzt die Augen auf die Reithöhe, egal wie groß man ist', () => {
    for (const kopf of [1.1, 1.75]) {
      let y = 0;
      new VrWalk().end({ active: true, session: true, feet: [0, 20, 0], eyeY: 20 + REIT_AUGE, rigYaw: 0, head: { pos: [0, kopf, 0], dir: [0, 0, -1] } }, (off) => ((y = -off.position[1]), true));
      expect(y + kopf).toBeCloseTo(20 + REIT_AUGE);
    }
  });
});
