/* Vorprüfung zu Bahn B5: Ändert das darübergelegte Erdprofil (`earthwork`) eine Strecke, deren Geländeauftrag fertig gegraben ist? */
import { surveyTrack, type Track } from '@brett-und-blatt/bahn';
import { ORDER_TOLERANCE, flat, orderProgress, type HeightField, type LiveField, type Strata } from '@brett-und-blatt/gelaende';
import { DigWork, type WorkPlace } from '@brett-und-blatt/graben';
import { createWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { earthwork } from '../src/console/bahn/railModel';

const LEVEL = 2_000;
const strata: Strata = { version: 1, bands: () => [{ material: 1, bottom: -5_000 }] };
/** Sanfte Welle längs der Strecke: Das Gleis liegt erst im Einschnitt, dann auf dem Damm. */
const base: HeightField = { cm: (i) => LEVEL + Math.max(-83, Math.min(83, (30 - i) * 7)), surface: () => null, revision: () => 0 };
const place: WorkPlace = { base, strata, land: { world: { ground: 1, strata: 1 } }, clock: () => 0 };
const IDLE = { dig: false, dump: null, aim: null, feet: { x: 0, z: 0 } };
const track: Track = { format: 1, kind: 'rail', points: [{ x: 2_000, z: 4_000, y: LEVEL, build: 'earth' }, { x: 10_000, z: 4_000, y: LEVEL }] };

/** Größter Unterschied zwischen dem Boden und dem Bild darüber, und an wie vielen Punkten es einen gibt. */
function changed(ground: LiveField, shown: LiveField): { most: number; points: number } {
  let most = 0;
  let points = 0;
  for (let j = 0; j < 45; j++) for (let i = 0; i < 65; i++) {
    const off = Math.abs(shown.cm(i, j) - ground.cm(i, j));
    most = Math.max(most, off);
    if (off > 0) points++;
  }
  return { most, points };
}

describe('Erdprofil über einer fertig gegrabenen Strecke', () => {
  const planned = surveyTrack(track, { field: base });
  const work = new DigWork(createWorksite('probe'), place);
  const order = work.giveOrder(planned.targets);
  // Eine Grube daneben liefert, was dem Damm fehlt.
  work.giveOrder(flat({ i0: 20, j0: 38, i1: 40, j1: 40 }, LEVEL - 100));
  for (let n = 0; n < 20_000 && !work.orders[0]?.done; n++) {
    work.workOrder();
    work.step(0.05, IDLE);
  }

  it('der Auftrag wird fertig', () => {
    expect(planned.issues).toEqual([]);
    expect(planned.earth.cut).toBeGreaterThan(0);
    expect(planned.earth.fill).toBeGreaterThan(0);
    expect(order).not.toBeNull();
    expect(work.orders[0]!.done).toBe(true);
    expect(orderProgress({ ...order!, done: false }, work).done).toBe(true);
  });

  it('das Erdprofil ändert die Höhen noch, höchstens um die Toleranz des Auftrags', () => {
    // Ein Punkt gilt ab `ORDER_TOLERANCE` als fertig, das Erdprofil setzt ihn aber genau auf Gleishöhe.
    for (const survey of [surveyTrack(track, { field: work }), planned]) {
      const { most, points } = changed(work, earthwork(work, [survey]));
      expect(points).toBeGreaterThan(0);
      expect(most).toBeGreaterThan(0);
      expect(most).toBeLessThanOrEqual(ORDER_TOLERANCE);
    }
  });

  it('läge der Boden genau auf den Sollhöhen, änderte es nichts', () => {
    const goal = earthwork(work, [planned]);
    expect(changed(goal, earthwork(goal, [surveyTrack(track, { field: goal })]))).toEqual({ most: 0, points: 0 });
  });

  it('wer später am Gleis gräbt, sieht davon nichts: Das Erdprofil deckt das Loch zu', () => {
    const [i, j] = [20, 20];
    const before = work.cm(i, j);
    const spot = { x: i * 2, z: j * 2 };
    for (let n = 0; n < 200; n++) work.step(0.05, { dig: true, dump: null, aim: spot, feet: { x: spot.x + 1, z: spot.z } });
    const hole = before - work.cm(i, j);
    expect(hole).toBeGreaterThan(5 * ORDER_TOLERANCE);
    expect(earthwork(work, [surveyTrack(track, { field: work })]).cm(i, j)).toBe(LEVEL);
  });
});
