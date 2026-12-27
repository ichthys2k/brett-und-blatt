import { describe, expect, it } from 'vitest';
import { TRAUF_ORTE } from '../src/felsen/landmarken';
import { fernOrte } from '../src/fernKacheln';
import { laubNachMonat, traufFelsen, traufKante, traufSchotter, traufSchutt, traufWald } from '../src/trauf';
import { buildWelt } from '../src/welt';

describe('Orte am Albtrauf', () => {
  it('stehen alle in der Welt', () => {
    const ids = fernOrte(buildWelt()).gross.map((t) => t.id);
    for (const ort of TRAUF_ORTE) expect(ids.some((id) => id.startsWith(`biom-albweg-${ort.id}-`)), ort.id).toBe(true);
  });

  it('legen die Lichtungen an die Aussichtsfelsen', () => {
    for (const x of [-510, 540]) {
      const kante = traufKante(x);
      expect(traufWald().some((k) => Math.hypot(k.x - x, k.z - kante - 5) < 8), `${x}`).toBe(false);
    }
  });

  it('streut Schotter an festen Stellen', () => {
    expect(traufSchotter().length).toBeGreaterThan(400);
    expect(traufSchotter()).toEqual(traufSchotter());
  });

  it('färben das Laub je Monat und legen Schutt an den Wandfuß', () => {
    for (let m = 0; m < 12; m += 1) expect(laubNachMonat(m).farben).toHaveLength(5);
    expect(laubNachMonat(6).farben).not.toEqual(laubNachMonat(11).farben);
    expect(traufSchutt()).toHaveLength(traufFelsen().length * 7);
  });
});
