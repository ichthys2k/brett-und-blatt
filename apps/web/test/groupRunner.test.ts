/* Die Bedienung in der Gruppe: Sie ändert nichts selbst, meldet nur eigene Ablehnungen und nimmt nur Eigenes zurück. */
import { BUILDING } from '@brett-und-blatt/fabrik';
import { LiveDigWork, type LiveClock } from '@brett-und-blatt/graben';
import { loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { DEPOSITS, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it, vi } from 'vitest';
import { HANG } from '../src/console/fabrikGelaende/hill';
import { factoryChecksum } from '../src/console/fabrikGelaende/shared/factory';
import { GroupRunner, noMoves } from '../src/console/gruppen/groupRunner';
import { GroupSite, loadShared, withFactory, type GroupCommand } from '../src/console/gruppen/groupSite';

const welt = holeSpielWelt();
const place = digPlace(welt, DEPOSITS);
const START = 1_800_000_000_000;
const [ANNA, BEN] = ['0000000a', '0000000b'] as const;
const cell = (x: number, y: number): number => y * HANG.side + x;
const yard = { art: 'haus', type: BUILDING['stack-yard'], feld: cell(46, 46), ware: -1 } as const;

function group() {
  const first = saveWorksite(withFactory(freshDigSite(welt, 'gemeinsam-probe', DEPOSITS), place, DIG_VERSIONS, START));
  const read = loadWorksite(first, DIG_VERSIONS);
  if (!read.ok) throw new Error(read.reason);
  const line: { who: string; c: GroupCommand }[] = [];
  const devices = [ANNA, BEN].map((you) => {
    const send = (c: GroupCommand) => void line.push({ who: you, c });
    const clock: LiveClock = { ms: START };
    const site = new GroupSite(new LiveDigWork(read.worksite, place, clock, you, send), loadShared(read.worksite, place, DIG_VERSIONS, START), you, place, DIG_VERSIONS, send);
    const own = noMoves();
    const device = { site, own, runner: new GroupRunner(site, own) };
    site.onFactory = (news) => device.runner.receive(news);
    return device;
  });
  /** Stellt alles zu, was unterwegs ist. */
  const deliver = () => {
    for (const { who, c } of line.splice(0)) for (const d of devices) d.site.act(who, c);
  };
  const [anna, ben] = devices as [(typeof devices)[0], (typeof devices)[0]];
  const count = (d: typeof anna) => d.runner.works.hills[0]!.site.buildings.size;
  const same = () => expect(factoryChecksum(anna.site.factory!)).toBe(factoryChecksum(ben.site.factory!));
  return { anna, ben, line, deliver, count, same };
}

describe('Gemeinsame Fabrik bedienen', () => {
  it('baut erst, wenn der Zug zurückkommt, und rechnet selbst nicht', () => {
    const { anna, ben, line, deliver, count, same } = group();
    const before = count(anna);
    const done = vi.fn();
    expect(anna.runner.build(0, yard, done)).toBe(true);
    const { tick } = anna.runner.works.hills[0]!.site;
    for (let i = 0; i < 40; i++) anna.runner.frame(0.05, [new Set(), new Set()]);
    expect(anna.runner.works.hills[0]!.site.tick).toBe(tick);
    expect([count(anna), count(ben), line.length, done.mock.calls.length]).toEqual([before, before, 1, 0]);
    deliver();
    expect([count(anna), count(ben), done.mock.calls.length]).toEqual([before + 1, before + 1, 1]);
    expect([anna.runner.changes, ben.runner.changes]).toEqual([1, 1]);
    same();
  });

  it('meldet nur eigene Ablehnungen', () => {
    const { anna, ben, deliver } = group();
    anna.runner.build(0, yard);
    ben.runner.build(0, yard);
    deliver();
    expect(anna.runner.message).toBeNull();
    expect(ben.runner.message?.text).toBeTruthy();
    // Was schon vor dem Abschicken nicht geht, geht nicht auf die Reise.
    expect(anna.runner.build(0, yard)).toBe(false);
    expect(anna.runner.message?.text).toBeTruthy();
    expect(anna.own.sent).toEqual([]);
  });

  it('nimmt nur eigene Umbauten zurück und holt sie wieder', () => {
    const { anna, ben, line, deliver, count, same } = group();
    const before = count(anna);
    anna.runner.build(0, yard);
    // Noch unterwegs: nicht den vorletzten erwischen.
    expect(anna.runner.undo()).toBe(false);
    expect(line.length).toBe(1);
    deliver();
    ben.runner.build(0, { ...yard, feld: cell(52, 46) });
    deliver();
    expect([anna.runner.canUndo, count(anna)]).toEqual([true, before + 2]);
    anna.runner.undo();
    deliver();
    expect([anna.runner.canUndo, ben.runner.canUndo, count(anna)]).toEqual([false, true, before + 1]);
    anna.runner.redo();
    deliver();
    expect([anna.runner.canUndo, count(ben)]).toEqual([true, before + 2]);
    same();
    expect(anna.runner.message).toBeNull();
  });

  it('schickt auch Ebnen, Halde, Sortieren und Linien als Züge', () => {
    const { anna, deliver, same } = group();
    const tal = anna.runner.works.hills[1]!;
    const built = (type: number, x: number) => anna.runner.build(1, { art: 'haus', type, feld: 14 * tal.area.side + x, ware: -1 });
    anna.runner.build(0, yard);
    built(BUILDING['stack-yard'], 22);
    deliver();
    const [hang, down] = [0, 1].map((area) => anna.runner.works.stores().find((s) => s.ref.area === area)!.ref);
    const check = factoryChecksum(anna.site.factory!);
    anna.runner.sort(hang!, 0);
    anna.runner.saveLine({ from: hang!, to: down!, ware: 0, vehicle: 'donkey', count: 2, partial: false });
    anna.runner.level(0, cell(70, 70));
    anna.runner.markHeap(0, cell(90, 90), 4);
    expect(factoryChecksum(anna.site.factory!)).toBe(check);
    deliver();
    expect([anna.runner.works.lines().length, anna.runner.message]).toEqual([1, null]);
    anna.runner.removeLine(anna.runner.works.lines()[0]!);
    const [heap] = anna.runner.works.hills[0]!.heaps;
    expect(heap).toBeDefined();
    anna.runner.removeHeap(0, heap!.id);
    deliver();
    expect([anna.runner.works.lines().length, anna.runner.works.hills[0]!.heaps.length]).toEqual([0, 0]);
    same();
    // Nur Umbauten zählen für „Zurück“.
    expect(anna.own.undo.length).toBe(2);
  });
});
