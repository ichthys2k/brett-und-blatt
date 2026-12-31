/* „Fabrik überall“ (#2577, F2): Bauplätze anlegen, festschreiben, sichern und laden, gleich auf allen Geräten. */
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { DEPOSITS, SLOPE } from '../../../packages/worlds/mutschelbach/src/grabgebiete';
import { BUILDING, FORMAT, WARE, changeStock, loadFactory, type WareKey } from '@brett-und-blatt/fabrik';
import { DIG_TILES, areaSiteId } from '@brett-und-blatt/fabrik-gelaende/area';
import { FAR_SOURCES, HANG, Hill, TAL } from '@brett-und-blatt/fabrik-gelaende/hill';
import { MAX_PLOTS, packGround, packRuns, plantSitesFrom, unpackGround, unpackRuns, verifyFound, type FoundMove } from '@brett-und-blatt/fabrik-gelaende/plots';
import { applyMove, advanceTo, factoryChecksum, openFactory, putFactory, type SharedFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { MOVE_CHARS, isFactoryMove, type FactoryMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';
import { around, type Purse } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { foundingBuild, foundingMove, lineMove, previewPlot } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import { restoreWorks, storeWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { createWorksite, loadWorksite, saveWorksite, type SavedWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { catchUpWorksite } from '../../../packages/werkort/src/absence';
import { describe, expect, it } from 'vitest';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);
const NOW = 1_700_000_000_000;
const tileOf = (x: number, z: number): [number, number] => [Math.floor(x / 64), Math.floor(z / 64)];
const DESERT = tileOf(1500, -200);
const ALB: [number, number] = [13, 15];
const LAKE = tileOf(870, 20);
const RIVER: [number, number] = [42, 30];
const MOUNTAIN: [number, number] = [15, -15];

const parsed = (saved: SavedWorksite): Worksite => {
  const r = loadWorksite(saved, DIG_VERSIONS);
  if (!r.ok) throw new Error(r.reason);
  return r.worksite;
};
function open(worksite: Worksite, now = NOW): SharedFactory {
  const r = openFactory(worksite, ground, DIG_VERSIONS, now, 'empty');
  if (!r.ok) throw new Error(r.reason);
  return r.factory;
}
function put(worksite: Worksite, factory: SharedFactory): Worksite {
  const r = putFactory(worksite, factory, DIG_VERSIONS);
  if (!r.ok) throw new Error(r.reason);
  return r.worksite;
}
const START = put(createWorksite('gruppe'), open(createWorksite('gruppe')));
const start = (): SharedFactory => open(parsed(saveWorksite(START)));
function found(f: SharedFactory, [tx, tz]: readonly [number, number]): FoundMove {
  const move = foundingMove(f.works, tx, tz);
  if (typeof move === 'string') throw new Error(move);
  return JSON.parse(JSON.stringify(move)) as FoundMove;
}
const good = (f: SharedFactory, move: FactoryMove | string, who = '') => {
  if (typeof move === 'string') throw new Error(move);
  const r = applyMove(f, JSON.parse(JSON.stringify(move)), undefined, who);
  if (!r.ok) throw new Error(`${JSON.stringify(move).slice(0, 200)}: ${r.reason}`);
  return r;
};
/** Das erste Feld, auf dem dieses Haus geht. */
function spot(hill: Hill, key: keyof typeof BUILDING): number {
  for (let cell = 0; cell < hill.area.side ** 2; cell += 3) {
    const place = hill.foresee(BUILDING[key], cell);
    if (typeof place !== 'string' && place.at === cell) return cell;
  }
  throw new Error(`Kein Platz für ${key} auf ${hill.area.name}`);
}
const build = (f: SharedFactory, area: number, key: keyof typeof BUILDING, who = '') =>
  good(f, { k: 'house', area, type: BUILDING[key], at: spot(f.works.hills[area]!, key), ware: -1 }, who);
const produced = (f: SharedFactory, area: number, ware: WareKey): number => [...f.works.hills[area]!.site.buildings.values()].reduce((n, b) => n + (b.output?.[WARE[ware]] ?? 0) + (b.input?.[WARE[ware]] ?? 0), 0) + f.works.hills[area]!.site.produced[WARE[ware]]!;

describe('Packen', () => {
  it('gibt Läufe und Höhen genau zurück', () => {
    for (const list of [[], [0], [3135], [0, 1, 2, 7, 8, 100]]) expect(unpackRuns(packRuns(list), 3136)).toEqual(list);
    const cm = Int16Array.from({ length: 1024 }, (_, n) => Math.round(Math.sin(n / 7) * 4_000 + n * 3));
    expect(unpackGround(packGround({ cm }))!.cm).toEqual(cm);
  });

  it('weist Beschädigtes ab, ohne sich daran zu verschlucken', () => {
    for (const text of ['1', '0,0', '0,zzzzzz', 'x!,1', '0,1,0,1']) expect(unpackRuns(text, 2 ** 31), text).toBeNull();
    for (const text of ['', 'A', 'g'.repeat(1024), 'A'.repeat(1025)]) expect(unpackGround(text)).toBeNull();
  });
});

describe('Einen Platz anlegen', () => {
  it.each([['Wüste', DESERT], ['Alb', ALB], ['Fluss', RIVER], ['See', LAKE], ['Abbauberg', MOUNTAIN], ['Stadt', [0, 0] as [number, number]], ['Grabungsgebiet', tileOf(218, -44)]])('%s: der Zug passt in die Reihe und zur Landschaft', (_, tile) => {
    const f = start();
    const move = found(f, tile);
    expect(JSON.stringify(move).length).toBeLessThan(MOVE_CHARS);
    expect(isFactoryMove(move)).toBe(true);
    expect(verifyFound(move, ground.base)).toBe(true);
    good(f, move, 'ab12cd34');
    const hill = f.works.hills[2]!;
    expect(hill.site.id).toBe(areaSiteId(...tile));
    expect(hill.site.tick).toBe(f.works.hills[0]!.site.tick);
    expect(hill.area.plot).toMatchObject({ n: 0, founder: 'ab12cd34' });
    expect(f.works.field.covers(...tile)).toBe(!move.keep);
    expect(applyMove(f, move)).toMatchObject({ ok: false, reason: expect.stringContaining('schon ein Bauplatz') });
    build(f, 2, 'stack-yard');
  });

  it('passt überall: eine Stichprobe über die ganze Welt', () => {
    const f = start();
    let [longest, plots] = [0, 0];
    for (let tx = -46; tx <= 46; tx += 7) for (let tz = -46; tz <= 53; tz += 7) {
      const move = foundingMove(f.works, tx, tz);
      if (typeof move === 'string') {
        expect(move).toMatch(/Welt|Wasser|hoch/);
        continue;
      }
      plots += 1;
      longest = Math.max(longest, JSON.stringify(move).length);
    }
    console.info(`Plätze ${plots}, längster Zug ${longest}`);
    expect(plots).toBeGreaterThan(80);
  }, 60_000);

  it('erkennt Gelogenes', () => {
    const f = start();
    const move = found(f, ALB);
    expect(verifyFound({ ...move, deposits: move.deposits.map(([w, , , g, r, c]) => [w, 150_000, 150_000, g, r, c] as const) }, ground.base)).toBe(false);
    expect(verifyFound({ ...move, tx: move.tx + 1 }, ground.base)).toBe(false);
    for (const bad of [{ word: 'Dein Klo' }, { ground: 'AAAA' }, { water: '0,zzz' }, { tx: 0.5 }, { deposits: [[1, 5, 5, 0, 0, '']] }]) expect(isFactoryMove({ ...move, ...bad })).toBe(false);
  });

  it('benennt mit festen Wörtern und zählt durch, höchstens vierundzwanzig', () => {
    const f = start();
    const [x, z] = DESERT;
    for (let n = 0; n < MAX_PLOTS; n++) good(f, found(f, [x + (n % 4), z + Math.floor(n / 4)]));
    expect(f.works.hills.slice(2, 4).map((h) => h.area.name)).toEqual(['Wüste', 'Wüste 2']);
    expect(foundingMove(f.works, x, z + 6)).toMatch(/24 eigene Bauplätze/);
    expect(applyMove(f, { ...found(start(), [x, z + 6]) })).toMatchObject({ ok: false });
  });

  it('schreibt erst ab dem neunten Platz die höhere Speicherfassung und lädt ihn wieder', () => {
    const f = start();
    const [x, z] = DESERT;
    const formatOf = () => (JSON.parse(put(START, f).plants[0]!.saved.kopf!) as { format: number }).format;
    for (let n = 0; n < 8; n++) good(f, found(f, [x + (n % 4), z + Math.floor(n / 4)]));
    expect(formatOf()).toBe(2);
    good(f, found(f, [x, z + 2]));
    expect(formatOf()).toBe(FORMAT);
    const back = restoreWorks(put(START, f), ground, DIG_VERSIONS);
    expect(back).toMatchObject({ ok: true });
    if (back.ok) expect(back.works.hills.slice(2).map((h) => h.area.name)).toEqual(f.works.hills.slice(2).map((h) => h.area.name));
  }, 60_000);

  it('kennt die eigenen Grabungsgebiete', () => {
    const plain = (list: readonly { tx: number; tz: number; tw: number; th: number }[]) => list.map(({ tx, tz, tw, th }) => ({ tx, tz, tw, th }));
    expect(DIG_TILES).toEqual(plain([...DEPOSITS.sites, ...SLOPE.sites]));
  });
});

describe('Bauen auf neuen Plätzen', () => {
  it('fördert, was dort liegt, und nichts anderes', () => {
    const f = start();
    good(f, found(f, DESERT));
    good(f, found(f, ALB));
    const [desert, alb] = [f.works.hills[2]!, f.works.hills[3]!];
    expect(desert.offers(BUILDING['sand-pit'])).toBe(true);
    expect(desert.offers(BUILDING.quarry)).toBe(false);
    expect(desert.foresee(BUILDING.quarry, 500)).toMatch(/Kalkstein/);
    expect(alb.offers(BUILDING.quarry)).toBe(true);
    build(f, 2, 'sand-pit');
    build(f, 3, 'quarry');
    advanceTo(f, f.ms + 60_000);
    expect(produced(f, 2, 'quartz-sand')).toBeGreaterThan(0);
    expect([...alb.site.deposits.values()][0]!.mined).toBeGreaterThan(0);
    for (const hill of [f.works.hills[0]!, f.works.hills[1]!]) for (const type of FAR_SOURCES) expect(typeof hill.foresee(type, 200)).toBe('string');
  });

  it('gräbt vom Fluss einen Graben, in dem Wasser fließt', () => {
    const f = start();
    good(f, found(f, RIVER));
    const hill = f.works.hills[2]!;
    let dug = false;
    for (let cell = 0; cell < hill.area.side ** 2 && !dug; cell += 1) {
      const plan = hill.ditch(cell);
      if (typeof plan !== 'string' && plan.cells.length >= 3) {
        good(f, { k: 'ditch', area: 2, cell });
        dug = true;
      }
    }
    expect(dug).toBe(true);
    const channels = [...hill.site.buildings.values()].filter((b) => b.type.kind === 'channel');
    expect(channels.length).toBeGreaterThan(2);
    expect(channels.every((b) => b.flow > 0)).toBe(true);
  });

  it('ändert an gemeinsamen Bergen und Grabungsgebieten den sichtbaren Boden nicht', () => {
    const f = start();
    good(f, found(f, tileOf(218, -44)));
    const hill = f.works.hills[2]!;
    const { i, j } = hill.area.origin;
    const before = Array.from({ length: 28 }, (_, n) => f.works.field.cm(i + n, j + n));
    build(f, 2, 'stack-yard');
    expect(Array.from({ length: 28 }, (_, n) => f.works.field.cm(i + n, j + n))).toEqual(before);
    for (const move of [{ k: 'level', area: 2, cell: 900 }, { k: 'heap', area: 2, cell: 900, points: 4 }, { k: 'ditch', area: 2, cell: 900 }]) expect(applyMove(f, move)).toMatchObject({ ok: false, reason: expect.stringContaining('von Hand') });
    // Steht nicht als Gebiet am Werkort, also stört es die eigene Grube dort nicht.
    const dug = { ...START };
    const saved = put(dug, f);
    expect(saved.pits.map((p) => p.region.id)).toEqual(START.pits.map((p) => p.region.id));
    expect(factoryChecksum(open(parsed(saveWorksite(saved)), f.ms))).toBe(factoryChecksum(f));
  });

  it('verbindet Plätze mit einer Linie und lehnt zu weite ab', () => {
    const f = start();
    good(f, found(f, [HANG.region.tx + 4, HANG.region.tz]));
    good(f, found(f, DESERT));
    build(f, 1, 'stack-yard');
    build(f, 2, 'stack-yard');
    build(f, 3, 'stack-yard');
    const draft = (to: number) => ({ from: { area: 1, id: 1 }, to: { area: to, id: 1 }, ware: WARE.wood, vehicle: 'donkey' as const, count: 1, partial: true });
    good(f, lineMove(f.works, draft(2)));
    expect(f.works.lines()).toHaveLength(1);
    const far = lineMove(f.works, draft(3));
    if (typeof far === 'string') expect(far).toMatch(/zu weit|zu steil/);
    else good(f, far);
  });
});

describe('Sichern und Laden', () => {
  it('ohne neuen Platz bleibt der Stand Zeichen für Zeichen, wie ihn auch ältere Fassungen schreiben', () => {
    const saved = saveWorksite(START);
    expect(JSON.parse(saved['fabrik:albtrauf:kopf']!)).toMatchObject({ format: 1 });
    expect(Object.keys(saved).some((key) => /platz:|erbauer|abgegraben/.test(key))).toBe(false);
    expect(saveWorksite(put(parsed(saved), start()))).toEqual(saved);
  });

  it('stellt Plätze samt Haus wieder her, auch im Alleinspiel, und rechnet nichts neu', () => {
    const f = start();
    good(f, found(f, DESERT));
    good(f, found(f, RIVER));
    build(f, 2, 'sand-pit');
    const stored = storeWorks(createWorksite('allein'), f.works, DIG_VERSIONS, f.ms);
    if (!stored.ok) throw new Error(stored.reason);
    const saved = saveWorksite(stored.worksite);
    expect(JSON.parse(saved['fabrik:albtrauf:kopf']!)).toMatchObject({ format: 2 });
    // Ein anderes Gelände darunter ändert nichts: Höhen und Angaben kommen aus dem Stand.
    const other = { ...ground, base: { ...ground.base, cm: (i: number, j: number) => ground.base.cm(i, j) + 3 } };
    const r = restoreWorks(parsed(saved), other, DIG_VERSIONS);
    if (!r.ok) throw new Error(r.reason);
    expect(r.works.hills.map((h) => [h.area.name, h.site.id])).toEqual(f.works.hills.map((h) => [h.area.name, h.site.id]));
    expect(r.works.hills[2]!.site.buildings.size).toBe(1);
    expect(r.works.hills[2]!.cm(5, 5)).toBe(f.works.hills[2]!.cm(5, 5));
    const again = storeWorks(parsed(saved), r.works, DIG_VERSIONS, f.ms);
    expect(again.ok && saveWorksite(again.worksite)).toEqual(saved);
  });

  it('eine ältere App sieht einen neueren Stand, und ein Stand ohne den Platz überschreibt ihn nicht', () => {
    const f = start();
    good(f, found(f, DESERT));
    const worksite = put(START, f);
    const plant = worksite.plants[0]!;
    // Frühere Fassungen kannten nur Format 1 und melden darum „neuer“, bevor sie irgendetwas anderes lesen.
    expect((JSON.parse(plant.saved.kopf!) as { format: number }).format).toBeGreaterThan(1);
    expect(loadFactory([HANG.spec, TAL.spec], plant.saved)).toMatchObject({ ok: false });
    expect(storeWorks(worksite, start().works, DIG_VERSIONS, NOW)).toEqual({ ok: false, reason: 'conflict' });
    const broken = { ...worksite, plants: [{ ...plant, saved: { ...plant.saved, [`platz:${areaSiteId(...DESERT)}`]: '{}' } }] };
    expect(restoreWorks(broken, ground, DIG_VERSIONS)).toEqual({ ok: false, reason: 'broken' });
  });

  it('misst, wie groß ein Platz wird', () => {
    const size = (f: SharedFactory) => Object.values(saveWorksite(put(START, f))).reduce((n, text) => n + text.length, 0);
    const f = start();
    const empty = size(f);
    good(f, found(f, ALB));
    const one = size(f);
    // Dicht bebaut: Häuser, wo immer eines passt.
    const hill = f.works.hills[2]!;
    for (let cell = 0, n = 0; cell < hill.area.side ** 2 && n < 100; cell += 1) if (applyMove(f, { k: 'house', area: 2, type: BUILDING.sawmill, at: cell, ware: -1 }, undefined, 'ab12cd34').ok) n += 1;
    const full = size(f);
    console.info(`Werkort leer ${empty}, ein Platz ${one - empty}, bebaut (${hill.site.buildings.size} Häuser) ${full - empty}`);
    expect(empty + (full - empty) * MAX_PLOTS).toBeLessThan(1_000_000);
  }, 60_000);
});

describe('In der Gruppe', () => {
  it('rechnen zwei Geräte und ein später dazugekommenes gleich, mit Erbauern', () => {
    const [a, b] = [start(), start()];
    const log: [FactoryMove, string, number][] = [];
    const both = (move: FactoryMove | string, who: string, ms: number) => {
      if (typeof move === 'string') throw new Error(move);
      log.push([move, who, ms]);
      for (const f of [a, b]) {
        // Das zweite Gerät rechnet in anderen Schritten.
        if (f === b) for (let at = f.ms; at < ms; at += 350) advanceTo(f, at);
        advanceTo(f, ms);
      }
      return [a, b].map((f) => applyMove(f, JSON.parse(JSON.stringify(move)), undefined, who));
    };
    both(found(a, ALB), 'aaaaaaaa', NOW + 1_000);
    const at = spot(a.works.hills[2]!, 'quarry');
    both({ k: 'house', area: 2, type: BUILDING.quarry, at, ware: -1 }, 'bbbbbbbb', NOW + 2_000);
    const site = a.works.hills[2]!.site;
    const id = site.owner[at]!;
    expect(a.works.builders.house(site.id, id)).toBe('bbbbbbbb');
    const [gone] = both({ k: 'demolish', area: 2, cells: [at] }, 'cccccccc', NOW + 30_000);
    const late = open(parsed(saveWorksite(put(START, b))), b.ms);
    both(gone!.ok ? gone!.undo! : 'nein', 'cccccccc', NOW + 31_000);
    const [undo, who, ms] = log.at(-1)!;
    advanceTo(late, ms);
    expect(applyMove(late, undo, undefined, who).ok).toBe(true);
    for (const f of [a, b, late]) {
      expect(f.works.builders.house(site.id, id)).toBe('bbbbbbbb');
      advanceTo(f, NOW + 90_000);
    }
    expect(new Set([a, b, late].map(factoryChecksum)).size).toBe(1);
    expect(saveWorksite(put(START, a))).toEqual(saveWorksite(put(START, b)));
    expect(saveWorksite(put(START, late))).toEqual(saveWorksite(put(START, a)));
  });

  it('holt der Server die neuen Plätze nach, und das Gerät gräbt den Rest', () => {
    const f = start();
    good(f, found(f, ALB));
    build(f, 2, 'quarry');
    const worksite = put(START, f);
    const plant = worksite.plants[0]!;
    expect(plantSitesFrom('albtrauf', plant.saved)!.map((s) => s.id)).toEqual(expect.arrayContaining([HANG.spec.id, TAL.spec.id, areaSiteId(...ALB)]));
    expect(plantSitesFrom('albtrauf', START.plants[0]!.saved)).toBeNull();
    expect(plantSitesFrom('heimat', plant.saved)).toBeNull();
    const later = f.ms + 3_600_000;
    const done = catchUpWorksite(worksite, later, plantSitesFrom)!;
    expect(done.worksite.plants[0]!.computedUntil).toBeGreaterThan(f.ms);
    const [server, device] = [open(parsed(saveWorksite(done.worksite)), later), open(worksite, later)];
    expect(factoryChecksum(server)).toBe(factoryChecksum(device));
    expect(catchUpWorksite(START, later, plantSitesFrom)).toBeNull();
  });

  it('lehnt Züge auf Plätze ab, die es nicht gibt', () => {
    const f = start();
    expect(applyMove(f, { k: 'level', area: 5, cell: 3 })).toMatchObject({ ok: false, reason: expect.stringContaining('gibt es nicht') });
    expect(applyMove(f, { k: 'line', from: [0, 1], to: [7, 1], ware: 1, vehicle: 'donkey', count: 1, partial: false, travel: [100, 100] })).toMatchObject({ ok: false });
    expect(isFactoryMove({ k: 'level', area: 2 + MAX_PLOTS, cell: 3 })).toBe(false);
  });
});

it('im Alleinspiel rechnet eine Fabrik mit eigenem Platz einfach weiter', () => {
  const works = new Works(new Hill(ground), ground);
  works.run(40);
  const move = foundingMove(works, ...DESERT);
  if (typeof move === 'string') throw new Error(move);
  expect(works.found(move)).toBeNull();
  expect(works.hills[2]!.area.plot!.founder).toBe('');
  expect(works.build(2, { art: 'haus', type: BUILDING['sand-pit'], feld: spot(works.hills[2]!, 'sand-pit'), ware: -1 })).toBeNull();
  works.run(works.hills[0]!.site.tick + 100, Infinity);
  expect(works.undo()).toBeNull();
  expect(works.hills[2]!.site.buildings.size).toBe(0);
});

describe('Einfach losbauen: erst prüfen, dann anlegen', () => {
  const house = (feld: number, key: keyof typeof BUILDING = 'stack-yard') => ({ type: BUILDING[key], feld, ware: -1 });
  const alone = (): Works => new Works(new Hill(ground), ground);
  /** Das erste Feld der freien Kachel, auf dem dieses Haus geht. */
  function free(works: Works, tile: readonly [number, number], key: keyof typeof BUILDING = 'stack-yard') {
    const preview = previewPlot(works, ...tile);
    if (typeof preview === 'string') throw new Error(preview);
    return { preview, feld: spot(preview.hill, key) };
  }

  it('liefert Platz und Bauzug, die nacheinander aufgehen, und ändert vorher nichts', () => {
    const works = alone();
    const ticks = works.factory.sites.length;
    const { preview, feld } = free(works, DESERT);
    const result = foundingBuild(works, preview, house(feld));
    if (typeof result === 'string') throw new Error(result);
    expect([works.hills.length, works.factory.sites.length]).toEqual([2, ticks]);
    expect(works.found(result.found)).toBeNull();
    expect(works.build(2, result.zug)).toBeNull();
    expect(works.hills[2]!.site.buildings.size).toBe(1);
  });

  it('nennt den Grund, wo das Haus nicht passt, und legt nichts an', () => {
    const works = alone();
    const { preview } = free(works, DESERT);
    expect(foundingBuild(works, preview, house(500, 'quarry'))).toMatch(/Kalkstein/);
    expect(foundingBuild(works, previewPlot(works, 5_000, 0), house(500))).toMatch(/Welt/);
    expect(works.hills).toHaveLength(2);
  });

  it('prüft auch das Material, bevor ein Platz entsteht', () => {
    const works = alone();
    const { preview, feld } = free(works, DESERT);
    expect(foundingBuild(works, preview, house(feld), { count: () => 0, take: () => 0 })).toEqual(expect.stringContaining('fehlen'));
  });

  it('lädt einen Stand von vorher mit denselben Häusern, Linien und Vorräten', () => {
    const f = start();
    good(f, found(f, DESERT));
    build(f, 2, 'stack-yard');
    const before = saveWorksite(put(START, f));
    previewPlot(f.works, ...ALB);
    expect(saveWorksite(put(START, f))).toEqual(before);
  });
});

describe('Bezahlen aus der Nachbarschaft (E5)', () => {
  /** Zwei Plätze nebeneinander auf der Alb, im ersten ein Lager mit Holz. */
  const paar = () => {
    const f = start();
    good(f, found(f, ALB));
    good(f, found(f, [ALB[0] + 1, ALB[1]]));
    const [a, b] = [f.works.hills[2]!, f.works.hills[3]!];
    good(f, { k: 'house', area: 2, type: BUILDING['stack-yard'], at: spot(a, 'stack-yard'), ware: -1 });
    const lager = [...a.site.buildings.values()][0]!;
    lager.input[WARE.wood] = 100;
    return { f, a, b, lager };
  };
  const leer: Purse = { count: () => 0, take: () => 0 };

  it('nimmt aus dem Lager nebenan, erst vom eigenen Platz, und rechnet überall gleich', () => {
    const run = () => {
      const { f, b, lager } = paar();
      expect(around(f.works, b.area)).toEqual([f.works.hills[2]!.site]);
      changeStock(b.site, WARE.wood, 5);
      const zug = { k: 'house', area: 3, type: BUILDING['stack-yard'], at: spot(b, 'stack-yard'), ware: -1 } as const;
      expect(applyMove(f, zug, leer).ok).toBe(true);
      expect([b.site.stock[WARE.wood], lager.input[WARE.wood]]).toEqual([0, 95]);
      return factoryChecksum(f);
    };
    expect(run()).toBe(run());
  });

  it('reicht nur bis 128 m', () => {
    const { f, a } = paar();
    good(f, found(f, [ALB[0] + 3, ALB[1]]));
    expect(around(f.works, f.works.hills[4]!.area)).not.toContain(a.site);
    expect(applyMove(f, { k: 'house', area: 4, type: BUILDING['stack-yard'], at: spot(f.works.hills[4]!, 'stack-yard'), ware: -1 }, leer).ok).toBe(false);
  });
});
