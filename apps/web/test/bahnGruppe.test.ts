/* Eigene Bahn in der Gruppe (#2577, D7): Gleis und Linie in einem Zug, im gemeinsamen Stand gesichert. */
import { BUILDING, lineSpec } from '@brett-und-blatt/fabrik';
import { createWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { planRail, trainTravel, type Peg } from '../src/console/bahn/railModel';
import { MAX_SHARED_POINTS, railTravel } from '@brett-und-blatt/fabrik-gelaende/rails';
import { HANG } from '@brett-und-blatt/fabrik-gelaende/hill';
import { advanceTo, applyMove, factoryChecksum, openFactory, putFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { MOVE_CHARS, isFactoryMove, type FactoryMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';

const ground = digPlace(holeSpielWelt());
const NOW = 1_800_000_000_000;
const open = (worksite = createWorksite('gruppe'), now = NOW) => {
  const r = openFactory(worksite, ground, DIG_VERSIONS, now, 'example');
  if (!r.ok) throw new Error(r.reason);
  return r.factory;
};
const peg = (x: number, z: number): Peg => ({ x, z, up: 0, build: 'earth', rack: true });

describe('Bahn in der Gruppe', () => {
  it('legt Linie und Gleis in einem Zug, sichert beides und baut es wieder ab', () => {
    const f = open();
    expect(applyMove(f, { k: 'house', area: 0, type: BUILDING['stack-yard'], at: 4 * HANG.side + 20, ware: -1 } satisfies FactoryMove).ok).toBe(true);
    const other = open();
    expect(applyMove(other, { k: 'house', area: 0, type: BUILDING['stack-yard'], at: 4 * HANG.side + 20, ware: -1 } satisfies FactoryMove).ok).toBe(true);
    const plan = planRail(f.works, [peg(729, 962), peg(731, 858)]);
    expect(plan.problems).toEqual([]);
    const { from, to, track } = plan;
    const travel = trainTravel(plan.survey.line!);
    const move: Extract<FactoryMove, { k: 'rail' }> = { k: 'rail', from: [from!.area as 0, from!.id], to: [to!.area as 0, to!.id], ware: f.works.waresAt(from!)[0]!, track };
    expect(isFactoryMove(move)).toBe(true);
    const wire = JSON.parse(JSON.stringify(move)) as FactoryMove;
    // Auch mit Namen am Zug hält das Gleis nicht fest, wer es gebaut hat (Datenschutztext der Gruppen).
    expect(applyMove(f, wire, undefined, 'person-anna')).toMatchObject({ ok: true, undo: null });
    expect(Object.keys(f.works.rails[0]!).sort()).toEqual(['from', 'line', 'to', 'track']);
    expect(JSON.stringify(f.works.rails)).not.toContain('person-anna');
    expect(f.works.rails).toHaveLength(1);
    const { line } = f.works.rails[0]!;
    // Dieselbe Fahrzeit, die das Gerät bisher mitgeschickt hat: Für ehrlich gebaute Gleise ändert sich nichts.
    expect(railTravel(track)).toEqual(travel);
    expect(applyMove(other, { ...wire, travel: [1, 1] }).ok).toBe(true);
    expect(factoryChecksum(other)).toBe(factoryChecksum(f));
    const direct = lineSpec({ to: f.works.hills[to!.area]!.site.id, ware: move.ware, vehicle: 'train', count: 1, travel, partial: true })!;
    const { route } = f.works.lines()[0]!;
    expect([route.travelTicks, route.backTicks]).toEqual([direct.travelTicks, direct.backTicks]);

    const put = putFactory(createWorksite('gruppe'), f, DIG_VERSIONS);
    if (!put.ok) throw new Error(put.reason);
    const again = open(put.worksite, f.ms);
    expect(again.works.rails).toEqual(f.works.rails);
    advanceTo(f, f.ms + 60_000);
    advanceTo(again, again.ms + 60_000);
    expect(factoryChecksum(again)).toBe(factoryChecksum(f));

    expect(applyMove(again, { k: 'unline', area: line.area as 0, id: line.id } satisfies FactoryMove).ok).toBe(true);
    expect(again.works.rails).toEqual([]);
  });

  it('auch die längste Strecke passt in einen Zug', () => {
    const points = Array.from({ length: MAX_SHARED_POINTS }, (_, i) => ({ x: 1_000_000 + i * 10_000, z: -1_000_000, y: 100_000, build: 'bridge' as const, rack: true, radius: 4000 }));
    const move = { k: 'rail', from: [7, 99_999], to: [6, 99_999], ware: 1, track: { format: 1, kind: 'rail', points }, delivered: { rail: 9999, sleeper: 9999, gravel: 9999, 'iron-gear': 9999, ashlar: 9999 } };
    expect(JSON.stringify(move).length).toBeLessThan(MOVE_CHARS);
  });
});
