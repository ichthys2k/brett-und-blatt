/* Gleise in gemeinsamen Städten (Bahn B8): Die Fahrzeit rechnet die Reihe selbst, und das Zurücknehmen behält das gelieferte Material. */
import { BUILDING } from '@brett-und-blatt/fabrik';
import { validTrack } from '@brett-und-blatt/bahn';
import { HEIGHT_MAX, HEIGHT_MIN } from '@brett-und-blatt/gelaende';
import { LEAD } from '@brett-und-blatt/werkort/live';
import { describe, expect, it } from 'vitest';
import { docksAt, railTravel } from '../src/rails';
import type { FactoryCity } from '../src/cityWorld';
import type { FactoryMove } from '../src/shared/moves';
import type { Works } from '../src/works';
import { ANNA, BEN, Town, house, railMove } from './town';

const delivered = { rail: 12, sleeper: 30 };

function town(own = false): Town {
  const t = new Town(own);
  expect(t.do(ANNA, house('stack-yard', 40, 40))).toBeNull();
  expect(t.do(ANNA, { k: 'house', area: 1, type: BUILDING['stack-yard'], at: 20 * 56 + 20, ware: -1 })).toBeNull();
  return t;
}
const unline = ({ works }: Town): FactoryMove => ({ k: 'unline', area: works.rails[0]!.line.area, id: works.rails[0]!.line.id });
const worksOf = (t: Town): Works[] => [(t.server as FactoryCity as unknown as { works: Works }).works, t.works];

describe('Fahrzeit eines Gleises', () => {
  it('folgt aus der Strecke, egal was ein Gerät mitschickt', () => {
    const [honest, cheat] = [town(), town()];
    expect(honest.do(ANNA, railMove(honest.works))).toBeNull();
    expect(cheat.do(ANNA, { ...railMove(cheat.works), travel: [1, 1] } as FactoryMove)).toBeNull();
    const times = (t: Town) => t.works.lines().map(({ route }) => [route.travelTicks, route.backTicks]);
    expect(times(cheat)).toEqual(times(honest));
    expect(times(honest)[0]![0]).toBeGreaterThanOrEqual(railTravel(railMove(honest.works).track)!.there);
    expect(JSON.stringify(cheat.works.rails)).toBe(JSON.stringify(honest.works.rails));
    cheat.expectSame();
  });

  it('lässt sich nicht mit einem kurzen Gleis neben den Lagern abkürzen', () => {
    for (const own of [false, true]) {
      const t = town(own);
      const move = railMove(t.works);
      const [a, b] = move.track.points as [{ x: number; z: number; y: number }, { x: number; z: number; y: number }];
      const no = 'Das Gleis muss an seinen beiden Lagern beginnen und enden.';
      expect(t.do(ANNA, { ...move, track: { ...move.track, points: [a, { ...a, z: a.z + 500 }] } })).toBe(no);
      expect(t.do(ANNA, { ...move, track: { ...move.track, points: [b, a] } })).toBe(no);
      expect(t.do(ANNA, { ...move, track: { ...move.track, points: [] } })).toBe(no);
      expect(t.works.rails).toEqual([]);
      t.expectSame();
    }
  });

  it('lehnt ab, was keinen Verlauf ergibt oder zu lange dauert', () => {
    const t = town();
    const move = railMove(t.works);
    const [a, b] = move.track.points as [{ x: number; z: number; y: number }, { x: number; z: number; y: number }];
    const no = 'Auf dieser Strecke kann kein Zug fahren.';
    // Knick ohne Bogen.
    expect(t.do(ANNA, { ...move, track: { ...move.track, points: [a, { x: a.x + 5000, z: Math.round((a.z + b.z) / 2), y: 1000 }, b] } })).toBe(no);
    const wild = { ...move.track, points: [a, ...Array.from({ length: 8 }, (_, n) => ({ x: a.x, z: Math.round(a.z + ((b.z - a.z) * (n + 1)) / 9), y: n % 2 ? HEIGHT_MIN : HEIGHT_MAX })), b] };
    expect(validTrack(wild)).toBe(true);
    expect(t.do(ANNA, { ...move, track: wild })).toBe(no);
    t.expectSame();
  });

  it('gibt beim Andocken nur einen Zentimeter fürs Runden', () => {
    const track = (x: number) => ({ format: 1, kind: 'rail' as const, points: [{ x, z: 0, y: 0 }, { x: 10_000, z: 0, y: 0 }] });
    const [from, to] = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    expect([1400, 1401, 1402].map((x) => docksAt(track(x), from, to))).toEqual([true, true, false]);
  });
});

describe('Geliefertes Material eines Gleises', () => {
  /** Das Feld bekommen nur geplante Gleise (`stadtGleisplan.test.ts`); hier steht es, als wäre so geliefert worden. */
  const pay = (t: Town): void => {
    for (const works of worksOf(t)) works.rails = works.rails.map((rail) => ({ ...rail, delivered }));
  };

  it('kommt mit zurück, wenn die Leitung den Abbau zurücknimmt, am Server und auf jedem Gerät', () => {
    for (const own of [false, true]) {
      const t = town(own);
      expect(t.do(ANNA, railMove(t.works))).toBeNull();
      pay(t);
      const { track } = t.works.rails[0]!;
      const time = t.works.lines()[0]!.route.travelTicks;
      t.run(70);
      expect(t.do(ANNA, unline(t))).toBeNull();
      expect(t.works.rails).toEqual([]);
      t.run(70);
      // Nur den Abbau: Alles von Anna ergäbe wieder „kein Gleis“.
      const row = [...t.journal.take(t.now)].at(-1)!;
      expect(JSON.stringify(row.changes)).toContain('#rail:12 sleeper:30');
      const { commands, stuck } = t.server.restore(row.changes.map(([key, before, after]) => [key, after, before]));
      expect(stuck).toBe(0);
      for (const c of commands) t.act(LEAD, c);
      for (const works of worksOf(t)) expect(works.rails).toMatchObject([{ track, delivered }]);
      // Vorher kam das Laden bei jeder Rücknahme noch einmal zur Fahrzeit dazu.
      expect(t.works.lines()[0]!.route.travelTicks).toBe(time);
      t.expectSame();
      // Auch Zurücknehmen und Wiederholen durch die Leitung.
      expect(t.revert(LEAD).kept).toBe(0);
      expect(t.works.rails).toEqual([]);
      t.expectSame();
    }
  });

  it('erfindet kein Gerät: Im Zug einer Person zählt das Feld nicht', () => {
    const t = town();
    expect(t.do(BEN, { ...railMove(t.works), delivered })).toBeNull();
    expect(t.works.rails[0]).not.toHaveProperty('delivered');
    t.expectSame();
  });

  it('ohne das Feld steht im Protokoll dasselbe wie bisher', () => {
    const t = town();
    expect(t.do(ANNA, railMove(t.works))).toBeNull();
    const { track } = t.works.rails[0]!;
    const { route } = t.works.lines()[0]!;
    const changes = t.journal.take(t.now).flatMap((row) => row.changes).filter(([key]) => key.startsWith('linie:'));
    expect(changes.map(([, before, after]) => [before, after])).toEqual([[null, `1 1 ${route.travelTicks} ${route.backTicks ?? route.travelTicks} ${JSON.stringify(track)}`]]);
  });
});
