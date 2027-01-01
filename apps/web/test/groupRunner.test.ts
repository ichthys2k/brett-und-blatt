/* Die Bedienung in der Gruppe: Sie ändert nichts selbst, meldet nur eigene Ablehnungen und nimmt nur Eigenes zurück. */
import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { LiveDigWork, type LiveClock } from '@brett-und-blatt/graben';
import { EMPTY_BAG, EMPTY_GEAR, loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { DEPOSITS, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it, vi } from 'vitest';
import { HANG } from '@brett-und-blatt/fabrik-gelaende/hill';
import { factoryChecksum } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { progressOf } from '@brett-und-blatt/fabrik-gelaende/projects';
import { foundingMove } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import { bandsOf, crossingTo } from '@brett-und-blatt/fabrik-gelaende/uebergabe';
import { bandTiles } from '../src/console/fabrikGelaende/bandScene';
import { openSites } from '../src/console/fabrikGelaende/guide';
import { GroupRunner, noMoves } from '../src/console/gruppen/groupRunner';
import { GroupSite, loadShared, withFactory, type GroupCommand } from '../src/console/gruppen/groupSite';

/** Der Notschalter für Bänder über den Rand, hier umlegbar. */
const edge = vi.hoisted(() => ({ off: false }));
vi.mock('@brett-und-blatt/fabrik-gelaende/edgeBands', () => ({ get NEW_EDGE_BANDS() { return !edge.off; } }));

const welt = holeSpielWelt();
const place = digPlace(welt, DEPOSITS);
const START = 1_800_000_000_000;
const [ANNA, BEN] = ['0000000a', '0000000b'] as const;
const cell = (x: number, y: number): number => y * HANG.side + x;
const yard = { art: 'haus', type: BUILDING['stack-yard'], feld: cell(46, 46), ware: -1 } as const;

/** Der Beutel fasst zwanzig Waren. */
const full = (goods: readonly (readonly [number, number])[]) => ({ bag: { ...EMPTY_BAG, wares: goods }, gear: EMPTY_GEAR });

function group(annas = full([[WARE.wood, 20]]), bens = full([[WARE.wood, 20]]), delivery = false) {
  const base = withFactory(freshDigSite(welt, 'gemeinsam-probe', DEPOSITS), place, DIG_VERSIONS, START, delivery);
  const first = saveWorksite({ ...base, hands: [{ member: ANNA, ...annas }, { member: BEN, ...bens }] });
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

  it('bucht überall vom Beutel dessen ab, der baut', () => {
    const { anna, ben, deliver, same } = group(undefined, full([[WARE.wood, 4]]));
    const wood = (d: typeof anna) => [ANNA, BEN].map((who) => d.site.work.purseOf(who).count('wood'));
    anna.runner.build(0, yard);
    ben.runner.build(0, { ...yard, feld: cell(52, 46) });
    deliver();
    expect([wood(anna), wood(ben)]).toEqual([[10, 4], [10, 4]]);
    expect([anna.site.work.goods('wood'), ben.site.work.goods('wood')]).toEqual([10, 4]);
    expect([anna.runner.message, ben.runner.message?.text]).toEqual([null, 'Es fehlen noch 6 Holz.']);
    // Anna legt ihr Holz ins Baulager, dann reicht es auch für Ben.
    anna.runner.unload(0);
    deliver();
    ben.runner.build(0, { ...yard, feld: cell(52, 46) });
    deliver();
    expect([wood(anna), wood(ben)]).toEqual([[0, 4], [0, 4]]);
    expect(ben.runner.works.hills[0]!.site.stock[WARE.wood]).toBe(0);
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

  it('mit Anlieferung: „Zurück“ und „Vor“ gelten für die eigene Baustelle, und ein fertiges Haus erscheint von selbst', () => {
    const { anna, ben, deliver, count, same } = group(full([[WARE.wood, 4]]), full([]), true);
    const sites = () => anna.runner.works.hills[0]!.baustellen;
    let ms = START;
    const wait = (seconds: number) => {
      for (let k = 0; k < seconds * 20; k++) for (const d of [anna, ben]) d.site.tick(ms + (k + 1) * 50);
      ms += seconds * 1000;
    };
    anna.runner.build(0, yard);
    ben.runner.build(0, { ...yard, feld: cell(52, 46) });
    deliver();
    expect(sites()).toHaveLength(2);
    const [mine, other] = sites();
    // Mats begleitet nur die eigene Baustelle.
    expect([anna.runner.isOwnSite(mine!.id), anna.runner.isOwnSite(other!.id), ben.runner.isOwnSite(other!.id)]).toEqual([true, false, true]);
    expect(openSites(anna.runner.works, (id) => anna.runner.isOwnSite(id)).map((s) => s.at)).toEqual([cell(46, 46)]);
    anna.runner.undo();
    deliver();
    expect([sites().map((b) => b.at), anna.runner.message]).toEqual([[cell(52, 46)], null]);
    anna.runner.redo();
    deliver();
    expect(sites()).toHaveLength(2);
    for (const d of [anna, ben]) d.site.factory!.works.hills[0]!.site.stock[WARE.wood]! += 20;
    const before = [count(anna), anna.runner.version];
    wait(60);
    anna.runner.frame(0.05, [new Set(), new Set()]);
    expect([count(anna), sites().length, anna.runner.version > before[1]!]).toEqual([before[0]! + 2, 0, true]);
    // Das fertige Haus geht mit „Zurück“ ebenso weg.
    anna.runner.undo();
    deliver();
    expect(count(anna)).toBe(before[0]! + 1);
    same();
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

  it('sucht der gemeinsamen Baustelle eine neue Stelle, wenn jemand darauf baut', () => {
    vi.stubGlobal('location', { hash: '#/welt/mutschelbach?grossprojekt=1' });
    const { anna, ben, deliver, line, same } = group();
    const project = (d: typeof anna) => d.runner.works.hills[0]!.project;
    expect(anna.runner.startProject(0, 'church')).toBe(true);
    deliver();
    const { x, y } = project(ben)!.place!;
    for (const d of [anna, ben]) d.runner.works.hills[0]!.site.stock.fill(100);
    expect(ben.runner.bringToProject(0)).toBe(true);
    expect(ben.runner.build(0, { art: 'haus', type: BUILDING['stack-yard'], feld: cell(x, y), ware: -1 })).toBe(true);
    deliver();
    expect(project(anna)!.place).toBeNull();
    // Nur Bens Gerät schickt eine Stelle, und das zählt nicht als sein Umbau.
    expect(line.map(({ who }) => who)).toEqual([BEN]);
    expect(ben.own.undo).toHaveLength(1);
    deliver();
    expect(line).toHaveLength(0);
    expect(project(anna)!.place).not.toBeNull();
    expect(project(anna)!.place).not.toMatchObject({ x, y });
    expect(progressOf(project(anna)!, anna.runner.works.hills[0]!.site.delivered).section).toBe(1);
    expect(project(ben)).toEqual(project(anna));
    same();
    vi.unstubAllGlobals();
  });
});

it('Band über den Rand: entsteht erst in der Reihe, auf beiden Geräten gleich, und „Zurück“ nimmt alles zusammen', () => {
  const { anna, ben, line, deliver, same } = group();
  const runner = anna.runner;
  const move = foundingMove(runner.works, 13, 15, true);
  if (typeof move === 'string') throw new Error(move);
  runner.found(move);
  deliver();
  const hang = runner.works.hills[0]!;
  // Ein Lager am Ostrand, auf Holz eingestellt, und der Platz gegenüber.
  const spot = Array.from({ length: 80 }, (_, n) => cell(112, 20 + n)).find((at) => {
    const place = hang.foresee(BUILDING['stack-yard'], at);
    return typeof place !== 'string' && place.at === at && typeof crossingTo(hang, runner.works.hills[2]!, [at + 1], 56 * (Math.floor(at / HANG.side) % 56) + 3) === 'string';
  })!;
  runner.build(0, { art: 'haus', type: BUILDING['stack-yard'], feld: spot, ware: WARE.wood });
  deliver();
  const crossing = crossingTo(hang, runner.works.hills[2]!, [spot + 1], 56 * Math.floor(spot / HANG.side) + 3);
  if (typeof crossing === 'string') throw new Error(crossing);
  const done = vi.fn();
  expect(runner.cross(0, crossing, done)).toBe(true);
  expect([line.length, done.mock.calls.length, bandsOf(runner.works.hills).length]).toEqual([1, 0, 0]);
  deliver();
  expect([done.mock.calls.length, ...[anna, ben].map((d) => bandsOf(d.runner.works.hills).length)]).toEqual([1, 1, 1]);
  same();
  const tiles = bandTiles(runner.works, bandsOf(runner.works.hills)[0]!);
  expect([tiles.heading, tiles.tiles.length]).toEqual([-0, 10]);
  // Ohne Stufen: Jedes Feld beginnt, wo das vorige aufhört.
  for (let n = 1; n < tiles.tiles.length; n++) expect(tiles.tiles[n]!.ramp[0]).toBe(tiles.tiles[n - 1]!.ramp[2]);
  runner.undo();
  deliver();
  expect([anna, ben].map((d) => bandsOf(d.runner.works.hills).length)).toEqual([0, 0]);
  runner.redo();
  deliver();
  expect([anna, ben].map((d) => bandsOf(d.runner.works.hills).length)).toEqual([1, 1]);
  same();
});

it('Notschalter aus: Ein Band über den Rand wird gar nicht erst losgeschickt', () => {
  const { anna, line, deliver } = group();
  const runner = anna.runner;
  const move = foundingMove(runner.works, 13, 15, true);
  if (typeof move === 'string') throw new Error(move);
  runner.found(move);
  deliver();
  edge.off = true;
  const done = vi.fn();
  expect(runner.cross(0, { from: cell(100, 20), way: '0', on: '' }, done)).toBe(false);
  expect([line.length, done.mock.calls.length, runner.message?.text]).toEqual([0, 0, 'Neue Bänder über den Rand sind gerade abgeschaltet.']);
  edge.off = false;
});
