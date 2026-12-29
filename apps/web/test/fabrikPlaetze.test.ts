/* Eigene Bauplätze in der offenen Welt (#2577, „Fabrik überall“ F2): was gezeichnet wird, was der Dialog verspricht, was wächst. */
import { FernKacheln, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { HANG, Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { offerAt, plotAt } from '../src/console/fabrikGelaende/Found';
import { AreaScenes, SIGHT, distanceTo, nearestArea } from '../src/console/fabrikGelaende/areaScenes';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);
const DESERT = { tx: 23, tz: -4 };
const ALB = { tx: 13, tz: 15 };

function withPlots(): Works {
  const works = new Works(new Hill(ground, HANG), ground);
  for (const tile of [DESERT, ALB]) {
    const offer = offerAt(works, tile, false);
    if ('reason' in offer) throw new Error(offer.reason);
    expect(works.found(offer.move, '')).toBe(null);
  }
  return works;
}

describe('Bauplatz anlegen: der Dialog', () => {
  it('sagt je Ort, was im Boden liegt', () => {
    const works = new Works(new Hill(ground, HANG), ground);
    expect(offerAt(works, DESERT, false)).toMatchObject({ name: 'Wüste', soil: expect.stringContaining('Quarzsand') });
    expect(offerAt(works, ALB, false)).toMatchObject({ soil: expect.stringContaining('Kalkstein') });
  });

  it('nennt den Grund, wo es nicht geht', () => {
    expect(offerAt(new Works(new Hill(ground, HANG), ground), { tx: 5_000, tz: 0 }, false)).toEqual({ reason: expect.stringMatching(/Welt/) });
    expect(offerAt(withPlots(), DESERT, false)).toEqual({ reason: expect.stringContaining('schon ein Bauplatz') });
  });

  it('findet den neuen Platz wieder', () => {
    const works = withPlots();
    expect([plotAt(works, DESERT), plotAt(works, ALB)]).toEqual([2, 3]);
  });
});

describe('Zeichnung der Plätze', () => {
  it('zeichnet nur Plätze in Sichtweite, je Aufruf höchstens einen neuen, und räumt ferne weg', () => {
    const works = withPlots();
    const dispose = vi.fn();
    const make = vi.fn(() => ({ root: new Group(), near: 0, dispose, setBuild: () => {}, show: () => {} }));
    const scenes = new AreaScenes(works, make as never);
    const { corner, side } = works.hills[2]!.area;
    const [x, z] = [corner.x + side / 2, corner.z + side / 2];
    expect(nearestArea(works, x, z)).toEqual({ area: 2, away: 0 });
    scenes.follow(x, z);
    scenes.follow(x, z);
    expect([...scenes.drawn.keys()]).toEqual([2]);
    const hang = { x: HANG.corner.x + 5, z: HANG.corner.z + 5 };
    expect(distanceTo(works.hills[2]!.area, hang.x, hang.z)).toBeGreaterThan(SIGHT);
    scenes.follow(hang.x, hang.z);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect([...scenes.drawn.keys()]).toEqual([0]);
  });
});

describe('Fernes Pflanzenkleid', () => {
  it('pflanzt nur die Kacheln am neuen Platz neu', () => {
    const { corner, side } = withPlots().hills[2]!.area;
    const free = { x0: corner.x, z0: corner.z, x1: corner.x + side, z1: corner.z + side };
    const before = new FernKacheln(welt);
    const tiles: [number, number, ReturnType<FernKacheln['at']>][] = [];
    for (let ix = 0; ix < 60; ix++) for (let iz = -30; iz < 30; iz++) {
      const tile = tiles.length < 40 && Math.hypot(ix - 25, iz + 4) < 14 ? before.at(ix, iz) : null;
      if (tile) tiles.push([ix, iz, tile]);
    }
    expect(tiles.length).toBeGreaterThan(5);
    const after = new FernKacheln(welt, [free], before);
    expect(tiles.some(([ix, iz, tile]) => after.at(ix, iz) === tile)).toBe(true);
    for (const [ix, iz] of tiles) for (const part of after.at(ix, iz)!.gross) {
      expect(part.pos[0] > free.x0 && part.pos[0] < free.x1 && part.pos[2] > free.z0 && part.pos[2] < free.z1).toBe(false);
    }
  });
});
