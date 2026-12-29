/* Eigene Bahn an der Fabrik (#2577, D7): abstecken, vermessen, Gelände darüberlegen, Zug als Linie. */
import { digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { BUILDING } from '@brett-und-blatt/fabrik';
import { locate } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { TRAIN, earthwork, planRail, readRails, trainTravel, type Peg } from '../src/console/bahn/railModel';
import { HANG, exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';

const works = exampleWorks(digPlace(holeSpielWelt()));
// Ein Stapelplatz am Nordrand des Hangs; das Gleis endet jeweils neben dem Lager, nicht in den Häusern.
works.build(0, { art: 'haus', type: BUILDING['stack-yard'], feld: 4 * HANG.side + 20, ware: -1 });
const peg = (x: number, z: number, rack = true): Peg => ({ x, z, up: 0, build: 'earth', rack });
const START = [729, 962] as const;
const END = [731, 858] as const;

describe('Bahn an der Fabrik', () => {
  const stores = works.stores();
  const hang = stores.find((s) => s.ref.area === 0 && s.name.endsWith('Stapelplatz 1'))!.ref;
  const tal = stores.find((s) => s.ref.area === 1)!.ref;

  it('zwischen zwei Lagern auf zwei Plätzen gibt es eine baubare Strecke, und ein Zug fährt sie', () => {
    const plan = planRail(works, [peg(...START), peg(...END)]);
    expect(plan.problems).toEqual([]);
    const travel = trainTravel(plan.survey.line!);
    const line = works.saveRail(hang, tal, works.waresAt(hang)[0]!, travel);
    expect(typeof line).not.toBe('string');
    const route = works.hills[0]!.site.routes.get((line as { id: number }).id)!;
    expect(route.vehicle).toBe(TRAIN);
    const rail = { track: plan.track, from: hang, to: tal, line };
    expect(readRails(JSON.stringify([rail]))).toEqual([rail]);
    expect(readRails('Unsinn')).toEqual([]);
  });

  it('meldet, was fehlt', () => {
    expect(planRail(works, [peg(800, 920)]).problems[0]).toContain('erste Punkt');
    expect(planRail(works, [peg(...START, false), peg(...END, false)]).problems.join(' ')).toContain('zu steil');
  });

  it('legt Damm und Einschnitt nur darüber', () => {
    const plan = planRail(works, [peg(...START), peg(...END)]);
    const t = plan.survey.targets[0]!;
    const field = earthwork(works.field, [plan.survey]);
    expect(field.cm(t.i, t.j)).toBe(t.cm);
    expect(field.covers(locate(t.i, t.j).tx, locate(t.i, t.j).tz)).toBe(true);
    expect(earthwork(works.field, [])).toBe(works.field);
  });
});
