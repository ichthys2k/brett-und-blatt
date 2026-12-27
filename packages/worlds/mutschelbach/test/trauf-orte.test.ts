import { describe, expect, it } from 'vitest';
import { TRAUF_ORTE } from '../src/felsen/landmarken';
import { fernOrte } from '../src/fernKacheln';
import { laubNachMonat, traufFelsen, traufSchutt } from '../src/trauf';
import { buildWelt } from '../src/welt';

describe('Orte am Albtrauf', () => {
  it('stehen alle in der Welt', () => {
    const ids = fernOrte(buildWelt()).gross.map((t) => t.id);
    for (const ort of TRAUF_ORTE) expect(ids.some((id) => id.startsWith(`biom-albweg-${ort.id}-`)), ort.id).toBe(true);
  });

  it('färben das Laub je Monat und legen Schutt an den Wandfuß', () => {
    for (let m = 0; m < 12; m += 1) expect(laubNachMonat(m).farben).toHaveLength(5);
    expect(laubNachMonat(6).farben).not.toEqual(laubNachMonat(11).farben);
    expect(traufSchutt()).toHaveLength(traufFelsen().length * 7);
  });
});
