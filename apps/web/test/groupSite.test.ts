/* Graben und Fabrik in einer Reihe: Zwei Geräte und eines, das später kommt, haben am Ende denselben Stand. */
import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { LiveDigWork, type LiveClock } from '@brett-und-blatt/graben';
import { EMPTY_BAG, EMPTY_GEAR, loadWorksite, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { DEPOSITS, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { HANG } from '@brett-und-blatt/fabrik-gelaende/hill';
import { GroupSite, loadShared, withFactory, type FactoryNews, type GroupCommand } from '../src/console/gruppen/groupSite';

const welt = holeSpielWelt();
const place = digPlace(welt, DEPOSITS);
const START = 1_800_000_000_000;
const [ANNA, BEN] = ['0000000a', '0000000b'] as const;

function open(entries: Record<string, string>, you: string, ms: number, send: (c: GroupCommand) => void): GroupSite {
  const read = loadWorksite(entries, DIG_VERSIONS);
  if (!read.ok) throw new Error(read.reason);
  const clock: LiveClock = { ms };
  return new GroupSite(new LiveDigWork(read.worksite, place, clock, you, send), loadShared(read.worksite, place, DIG_VERSIONS, ms), you, place, DIG_VERSIONS, send);
}
const cell = (x: number, y: number): number => y * HANG.side + x;
const text = (site: Worksite) => saveWorksite({ ...site, revision: 0 });

describe('Gemeinsamer Werkort mit Fabrik', () => {
  it('rechnet Graben und Bauen auf allen Geräten gleich, auch für Späte', () => {
    const base = withFactory(freshDigSite(welt, 'gemeinsam-probe', DEPOSITS), place, DIG_VERSIONS, START);
    // Beide haben schon Holz gesammelt; Anna zahlt damit den Steinbruch, Ben den Stapelplatz.
    const bag = (wood: number) => ({ bag: { ...EMPTY_BAG, wares: [[WARE.wood, wood]] as const }, gear: EMPTY_GEAR });
    const first = saveWorksite({ ...base, hands: [{ member: ANNA, ...bag(20) }, { member: BEN, ...bag(10) }] });
    // Wer schon eine Fabrik hat, behält sie.
    const again = loadWorksite(first, DIG_VERSIONS);
    expect(again.ok && withFactory(again.worksite, place, DIG_VERSIONS, START + 5000)).toBe(again.ok && again.worksite);

    const line: { who: string; c: GroupCommand }[] = [];
    const [anna, ben] = [ANNA, BEN].map((who) => open(first, who, START, (c) => line.push({ who, c }))) as [GroupSite, GroupSite];
    const devices = [anna, ben];
    let ms = START;
    const at = () => ({ seq: 0, tick: 0, ms });
    const run = (seconds: number) => {
      for (let k = 0; k < seconds * 20; k++) {
        ms += 50;
        for (const d of devices) d.tick(ms);
        for (const { who, c } of line.splice(0)) for (const d of devices) d.act(who, c);
      }
    };
    const news: FactoryNews[] = [];
    ben.onFactory = (n) => news.push(n);

    const { x, z } = DEPOSITS.start;
    const dig = { dig: true, dump: null, aim: { x: x + 2, z }, feet: { x, z } } as const;
    for (let k = 0; k < 40; k++) {
      ben.work.step(0.05, dig);
      if (k === 10) anna.build({ k: 'house', area: 0, type: BUILDING.quarry, at: cell(46, 40), ware: -1 });
      if (k === 20) ben.build({ k: 'house', area: 0, type: BUILDING['stack-yard'], at: cell(46, 46), ware: -1 });
      run(0.05);
    }
    expect(news.map(({ who, mine }) => [who, mine])).toEqual([[ANNA, false], [BEN, true]]);
    expect(news.map(({ result }) => result.ok)).toEqual([true, true]);
    // Der freigegebene Datenschutztext sagt zu, dass der Stand nicht festhält, wer was gebaut hat.
    const plant = anna.snapshot(at(), false).plants[0]!.saved;
    expect(Object.keys(plant)).not.toContain('erbauer');
    for (const who of [ANNA, BEN]) expect(JSON.stringify(plant)).not.toContain(who);
    run(8);
    // Mitten in der Förderung kommt jemand dazu.
    const late = open(saveWorksite(anna.snapshot(at(), false)), '0000000c', ms, () => undefined);
    devices.push(late);
    run(20);
    // Der Steinbruch hat am Hang schon abgegraben, die Hacke in der Grube.
    expect(anna.snapshot(at(), false).pits.filter((p) => p.columns.length > 0).length).toBeGreaterThan(1);
    expect(text(anna.snapshot(at(), false))).toEqual(text(ben.snapshot(at(), false)));

    expect(text(late.snapshot(at(), false))).toEqual(text(anna.snapshot(at(), false)));
    anna.build({ k: 'demolish', area: 0, cells: [cell(46, 46)] });
    run(3);
    // Alle verlassen die Welt und kommen am nächsten Tag wieder.
    for (const d of devices) d.away(ms, ms + 86_400_000);
    ms += 86_400_000;
    run(2);
    expect(text(ben.snapshot(at(), false))).toEqual(text(anna.snapshot(at(), false)));
    expect(text(late.snapshot(at(), false))).toEqual(text(anna.snapshot(at(), false)));
    // Unsinn von fremden Geräten bleibt folgenlos.
    for (const c of [null, 7, { k: 'factory' }, { k: 'factory', move: { k: 'house', area: 9 } }]) expect(() => anna.act(BEN, c as never)).not.toThrow();
    expect(text(anna.snapshot(at(), false))).toEqual(text(ben.snapshot(at(), false)));
  });

  it('ergänzt die Fabrik in einer älteren Gruppe beim Sichern, durch genau ein Gerät', () => {
    const old = saveWorksite(freshDigSite(welt, 'gemeinsam-probe', DEPOSITS));
    const point = { seq: 4, tick: 100, ms: START + 5000 };
    const [anna, ben] = [ANNA, BEN].map((who) => open(old, who, START, () => undefined)) as [GroupSite, GroupSite];
    expect([anna.unfinished(), ben.unfinished()]).toEqual([true, true]);
    for (const d of [anna, ben]) d.tick(point.ms);
    anna.act(BEN, { k: 'factory', move: { k: 'demolish', area: 0, cells: [1] } });
    expect(ben.snapshot(point, false).plants).toEqual([]);
    const next = saveWorksite(anna.snapshot(point, true));
    const again = open(next, BEN, point.ms, () => undefined);
    expect(again.unfinished()).toBe(false);
    expect(text(again.snapshot(point, true))).toEqual(text(open(next, ANNA, point.ms, () => undefined).snapshot(point, false)));
  });
});
