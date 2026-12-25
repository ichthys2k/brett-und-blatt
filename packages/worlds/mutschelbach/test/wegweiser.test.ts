import { fusswegFest } from '../src/fuehrung';
import { describe, expect, it } from 'vitest';
import { BRETT, PFOSTEN, holeSpielWelt, pfostenBei, wegZiele, zeigtAuf } from '../src';
import { Kollision } from '../src/kollision';
import { freierStand } from '../src/wegweiser';

const welt = holeSpielWelt();

describe('Wegweiser', () => {
  const namen = new Set(wegZiele(welt).map((z) => z.id));

  it('kennt jedes genannte Ziel und hängt höchstens fünf Bretter je Pfosten', () => {
    for (const p of PFOSTEN) {
      expect(p.ziele.length, p.id).toBeLessThanOrEqual(5);
      for (const z of p.ziele) expect(namen.has(z), `${p.id}: ${z}`).toBe(true);
    }
  });

  it('findet für jeden Pfosten einen freien Stand ohne Laterne oder Baum daneben', () => {
    for (const p of PFOSTEN) {
      const stuetze = welt.wegweiser!.find((s) => s.id === `pfosten-${p.id}-0`);
      expect(stuetze, p.id).toBeDefined();
      const [x, z] = stuetze!.boden!;
      for (const t of welt.teile.filter((t) => /lantern|tree/.test(t.model))) expect(Math.hypot(t.pos[0] - x, t.pos[2] - z), `${p.id} ${t.model}`).toBeGreaterThanOrEqual(2.8);
      expect(welt.kollision.blocked(x, z, 0.1), p.id).toBe(true);
    }
  });

  it('hängt das unterste Brett über Kopfhöhe', () => {
    expect(BRETT.unten - BRETT.hoch / 2).toBeGreaterThan(2);
  });

  it('zeigt von drinnen nach draußen zum Tor und sonst geradewegs', () => {
    expect(zeigtAuf(0, -30, { x: -222, z: -170 })[1]).toBeCloseTo(-57.6);
    expect(zeigtAuf(0, -65, { x: -222, z: -170 })).toEqual([-222, -170]);
    expect(zeigtAuf(5, 5, { x: -20, z: -20 })).toEqual([-20, -20]);
  });

  it('bleibt unter dem Dreiecksbudget der VR', () => {
    const dreiecke = welt.wegweiser!.reduce((n, s) => n + (s.pfeil ? 6 : 2), 0);
    expect(dreiecke).toBeLessThanOrEqual(1000);
  });
});

describe('Wegweiser und Bauten', () => {
  it('weicht einem Bau am Wunschort aus, statt darin zu stehen', () => {
    for (const p of PFOSTEN) {
      const vorher = freierStand(welt, p)!;
      // Ein Haus von 4 × 4 m genau auf dem bisherigen Stand.
      const bau = { x0: vorher[0] - 2, z0: vorher[1] - 2, x1: vorher[0] + 2, z1: vorher[1] + 2, from: 'bau' };
      const stand = freierStand({ teile: welt.teile, kollision: new Kollision([...welt.blocker, bau]) }, p);
      if (stand) expect(stand[0] > bau.x0 - 1 && stand[0] < bau.x1 + 1 && stand[1] > bau.z0 - 1 && stand[1] < bau.z1 + 1, p.id).toBe(false);
    }
  });
});

describe('Ziel am Wegweiser', () => {
  it('findet den Pfosten nur in Reichweite', () => {
    const [x, z] = welt.wegweiser!.find((s) => s.id === 'pfosten-markt-0')!.boden!;
    expect(pfostenBei(welt, x + 1, z)?.id).toBe('markt');
    expect(pfostenBei(welt, x + 6, z)).toBeNull();
  });
});

describe('Entfernung auf den Brettern', () => {
  it('nennt jedes Brett einen Fußweg, der die Häuser mitrechnet', () => {
    const welt = holeSpielWelt();
    const bretter = welt.wegweiser!.filter((s) => s.pfeil);
    expect(bretter.length).toBeGreaterThan(20);
    for (const s of bretter) expect(s.weit).toMatch(/^\d+ m$|^\d+,\d km$/);
    const pfosten = welt.wegweiser!.find((s) => s.id === 'wegweiser-markt-viertel-abenteuer')!;
    const ziel = wegZiele(welt).find((z) => z.id === 'viertel-abenteuer')!;
    const von = pfosten.boden! as [number, number];
    expect(fusswegFest(welt, von, [ziel.x, ziel.z])).toBeGreaterThan(Math.hypot(ziel.x - von[0], ziel.z - von[1]) * 1.2);
  });
});
