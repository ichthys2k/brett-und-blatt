/* Gleise in gemeinsamen Städten erst planen, dann bauen (Bahn B8, Schalter `stadt-gleisplan`): Rechte, Preis, Lieferung, Protokoll, Speicherstand. */
import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { heightAt } from '@brett-und-blatt/gelaende';
import { Journal, saveWorksite, shownEntries, type SavedWorksite } from '@brett-und-blatt/werkort';
import { CityRoom, LEAD, type CityStore, type FromRoom } from '@brett-und-blatt/werkort/live';
import { cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { describe, expect, it } from 'vitest';
import { areaAt } from '../src/area';
import { gleisBestellungen } from '../src/baustellen';
import { cityView } from '../src/cityDevice';
import { bestellt } from '../src/fuhren';
import { foundMove } from '../src/plots';
import { MAX_CITY_PLANS, MAX_PLANS_EACH, goodsOf, priceOfTrack, readCityPlans, refOf, survey } from '../src/railPlans';
import { NOT_YOURS, PLANS_FULL } from '../src/shared/city';
import { PLAN_GONE } from '../src/shared/plannedRails';
import type { FactoryMove } from '../src/shared/moves';
import type { SiteCommand } from '../src/shared/site';
import * as stadt from '../src/stadt';
import type { Works } from '../src/works';
import { ANNA, BEN, Town, house, read } from './town';

const ENTRY = 'fabrik:albtrauf:gleisplaene';
const HARD = ['rail', 'sleeper', 'gravel', 'iron-gear', 'ashlar'] as const;
type PlanMove = Extract<FactoryMove, { k: 'railPlan' }>;

/** Zwei Lager von Anna, das erste am Hang; danach ist alles, was am Hang liegt, bekannt. */
function town(own: boolean, { delivery = false, plans = true } = {}): Town {
  const t = new Town(own, 90, saveWorksite(stadt.firstCity('stadt', delivery)), plans);
  expect(t.do(ANNA, house('stack-yard', 40, 40))).toBeNull();
  expect(t.do(ANNA, { k: 'house', area: 1, type: BUILDING['stack-yard'], at: 20 * 56 + 20, ware: -1 })).toBeNull();
  t.run(2);
  expect(t.works.stores()).toHaveLength(2);
  return t;
}
/** Von Lager zu Lager, `shift` Meter daneben, auf Bodenhöhe mit Zahnstange. */
function planMove({ works }: Town, shift = 0, extra: object = {}): PlanMove {
  const [from, to] = works.stores().map(({ ref }) => ref) as [{ area: number; id: number }, { area: number; id: number }];
  const points = [from, to].map((ref) => {
    const c = works.centre(ref);
    return { x: Math.round((c.x + shift) * 100), z: Math.round(c.z * 100), y: Math.round(heightAt(works.field, c.x, c.z) * 100), build: 'earth' as const, rack: true };
  });
  return { k: 'railPlan', from: [from.area, from.id], to: [to.area, to.id], track: { format: 1, kind: 'rail', points }, ...extra };
}
const refs = ({ works }: Town): string[] => works.plans.map(refOf);
const buildMove = (t: Town, n = 0): FactoryMove => ({ k: 'railBuild', ref: refs(t)[n]!, ware: WARE.limestone! });
const drop = (t: Town, n = 0): FactoryMove => ({ k: 'railDrop', ref: refs(t)[n]! });
const priceOf = (t: Town, n = 0) => goodsOf(priceOfTrack(survey(t.works, t.works.plans[n]!.track).cost));
const giveAll = (t: Town, who: string, n = 200): void => { for (const key of HARD) t.give(who, WARE[key]!, n); };
/** Was am Hang im Baulager (öffentlich im Anteil) und in den Lagern liegt. */
const held = (t: Town, who = ''): number[] => HARD.map((key) => {
  const stores = t.works.hills.flatMap(({ site }) => [...site.buildings.values()]).filter((b) => b.type.kind === 'store');
  const yards = t.works.hills.reduce((n, { site }) => n + (who ? t.works.shares.of(site, who) : site.stock)[WARE[key]!]!, 0);
  return yards + stores.reduce((n, b) => n + b.input[WARE[key]!]!, 0);
});
const journalKeys = (t: Town): string[] => {
  for (const row of t.journal.take(t.now)) t.rows.set(row.id, row);
  return [...t.rows.values()].flatMap((row) => row.changes.map(([key]) => key));
};
const without = (entries: SavedWorksite, change: (text: string) => string): SavedWorksite => ({ ...entries, [ENTRY]: change(entries[ENTRY]!) });

describe('Ohne Schalter', () => {
  it('nimmt der Server keinen der neuen Züge an, und es entsteht kein Eintrag', () => {
    const t = town(true, { plans: false });
    const before = JSON.stringify(t.text);
    const plan = planMove(t);
    const ref = '1:1:2:1:5';
    for (const move of [plan, { k: 'railDrop', ref }, { k: 'railBuild', ref, ware: 1 }] as FactoryMove[]) expect(t.server.accepts(ANNA, { k: 'factory', move })).toBe(false);
    expect(t.server.accepts(ANNA, { k: 'factory', move: { k: 'rail', from: plan.from, to: plan.to, ware: 1, track: plan.track } })).toBe(true);
    expect(JSON.stringify(t.text)).toBe(before);
    expect(journalKeys(t).filter((key) => key.startsWith('gleis'))).toEqual([]);
  });

  it('legt auch die Rücknahme der Leitung keine Planung an', () => {
    const on = town(false);
    expect(on.do(ANNA, planMove(on))).toBeNull();
    expect(on.do(BEN, drop(on))).toBeNull();
    const off = stadt.buildCity(on.text, on.point, on.journal, false) as unknown as Town['server'];
    const row = [...on.journal.take(on.now)].filter((r) => r.who === BEN).at(-1)!;
    const back = row.changes.map(([key, before, after]) => [key, after, before] as const);
    expect(off.restore(back)).toEqual({ commands: [], stuck: 1 });
    expect(on.server.restore(back)).toMatchObject({ commands: [{ move: { k: 'railPlan' } }], stuck: 0 });
  });

  it.each([[false, false], [true, false], [false, true], [true, true]])('lädt und sichert eine bestehende Stadt Zeichen für Zeichen gleich, mit und ohne Schalter (öffentlich %s, Anlieferung %s)', (own, delivery) => {
    const t = town(own, { delivery, plans: false });
    const { from, to, track } = planMove(t);
    expect(t.do(ANNA, { k: 'rail', from, to, ware: WARE.limestone!, track })).toBeNull();
    t.run(20);
    const rows = JSON.stringify(t.journal.take(t.now));
    expect(rows).not.toContain('gleis:');
    for (const plans of [false, true]) {
      const again = stadt.buildCity(t.text, t.point, t.journal, own, true, plans);
      expect(JSON.stringify(saveWorksite({ ...again.snapshot(t.point), revision: 0 }))).toBe(JSON.stringify(t.text));
    }
    expect(t.journal.take(t.now)).toEqual([]);
    expect(t.text).not.toHaveProperty([ENTRY]);
  });
});

describe('Planen und Verwerfen', () => {
  it('Klassenstadt: alle sehen dieselbe Planung, alle dürfen sie verwerfen, und der Stand nennt niemanden', () => {
    const t = town(false);
    const empty = JSON.stringify(t.text);
    expect(t.do(ANNA, planMove(t))).toBeNull();
    expect([t.works.plans.length, t.works.rails.length, t.works.lines().length]).toEqual([1, 0, 0]);
    t.expectSame();
    expect(t.text[ENTRY]).not.toMatch(/owner|0000000a/);
    expect(t.do(BEN, drop(t))).toBeNull();
    expect(t.works.plans).toEqual([]);
    expect(Object.keys(t.text)).toEqual(Object.keys(JSON.parse(empty) as object));
    expect(t.do(BEN, { k: 'railDrop', ref: '1:1:2:1:5' })).toBe(PLAN_GONE);
  });

  it('mit Schalter führt kein Weg am Planen vorbei', () => {
    const t = town(false);
    const { from, to, track } = planMove(t);
    expect(t.server.accepts(ANNA, { k: 'factory', move: { k: 'rail', from, to, ware: 1, track } })).toBe(false);
  });

  it('öffentlich: nur wer geplant hat (und die Leitung), höchstens zwei je Person, nur ab dem eigenen Lager', () => {
    const t = town(true);
    expect(t.do(BEN, planMove(t))).toBe(NOT_YOURS);
    for (let n = 0; n < MAX_PLANS_EACH; n++) expect(t.do(ANNA, planMove(t, n))).toBeNull();
    expect(t.works.plans.map((p) => p.owner)).toEqual([ANNA, ANNA]);
    expect(t.do(ANNA, planMove(t, 5))).toBe(PLANS_FULL);
    for (const move of [drop(t), buildMove(t)]) expect(t.do(BEN, move)).toBe(NOT_YOURS);
    // Ändern ersetzt, auch wenn die Zahl voll ist.
    expect(t.do(ANNA, planMove(t, 5, { instead: refs(t)[0] }))).toBeNull();
    expect(t.works.plans).toHaveLength(2);
    expect(t.revert(ANNA)).toMatchObject({ kept: 0 });
    // Annas Lager stehen erst durch sie; ohne sie bleibt auch keine Planung.
    expect(t.works.plans).toEqual([]);
    t.expectSame();
  });

  it('begrenzt die Planungen der ganzen Stadt und nimmt keine Strecke doppelt', () => {
    const t = town(false);
    for (let n = 0; n < MAX_CITY_PLANS; n++) expect(t.do(n % 2 ? ANNA : BEN, planMove(t, n / 10))).toBeNull();
    expect(t.do(ANNA, planMove(t, 5))).toContain('Es sind schon 12 Strecken geplant');
    expect(t.do(ANNA, planMove(t))).toBe('Diese Strecke gibt es schon.');
    t.expectSame();
  });

  it('lässt Fremdes am Zug nicht in den Stand', () => {
    const t = town(true);
    const move = planMove(t);
    const track = { ...move.track, gruss: 'hallo', points: move.track.points.map((p) => ({ ...p, text: 'hallo' })) };
    expect(t.do(ANNA, { ...move, track, owner: BEN, work: { ware: 1, order: 1 } } as FactoryMove)).toBeNull();
    expect(JSON.stringify(t.text)).not.toContain('hallo');
    expect(t.works.plans[0]).toMatchObject({ owner: ANNA });
    expect(t.works.plans[0]).not.toHaveProperty('work');
    t.expectSame();
  });
});

describe('Bauen', () => {
  it.each([false, true])('Träger liefern den Preis der Stadt, dann liegt das Gleis (öffentlich %s)', (own) => {
    const t = town(own, { delivery: true });
    giveAll(t, ANNA);
    if (own) giveAll(t, BEN);
    const before = held(t, own ? ANNA : '');
    expect(t.do(ANNA, planMove(t))).toBeNull();
    const price = priceOf(t);
    const { track } = t.works.plans[0]!;
    // Ein verändertes Gerät will es billiger; es zählt, was der Server einsetzt.
    expect(t.do(ANNA, { ...buildMove(t), cost: [[WARE.rail!, 1]] } as FactoryMove)).toBeNull();
    expect(bestellt(t.works.fuhrwerk!, t.works.plans[0]!.work!.order)).toEqual(price);
    expect(t.do(ANNA, buildMove(t))).toBe('Dieses Gleis wird schon gebaut.');
    t.run(30);
    // Mitten in der Lieferung rechnet jemand Neues genauso weiter.
    expect(t.works.rails).toEqual([]);
    const late = t.open(t.text);
    const text = t.text;
    expect(saveWorksite({ ...late.snapshot(t.point, false), revision: 0 })).toEqual(text);
    for (let k = 1; k <= 600 * 20; k++) late.tick(t.now + k * 50);
    t.run(600);
    expect(saveWorksite({ ...late.snapshot(t.point, false), revision: 0 })).toEqual(t.text);
    expect(t.works.plans).toEqual([]);
    expect(t.works.rails).toMatchObject([{ track, delivered: price }]);
    expect(held(t, own ? ANNA : '')).toEqual(HARD.map((key, n) => before[n]! - (price[key] ?? 0)));
    if (own) expect(held(t, BEN).slice(0, 4)).toEqual([200, 200, 200, 200].map((n, i) => n + t.works.stores().reduce((sum, { store }) => sum + store.input[WARE[HARD[i]!]!]!, 0)));
    expect(JSON.stringify(t.text)).not.toContain('owner":"0');
    t.expectSame();
    // Abbauen gibt genau das zurück.
    const { line } = t.works.rails[0]!;
    expect(t.do(ANNA, { k: 'unline', area: line.area, id: line.id })).toBeNull();
    expect(held(t, own ? ANNA : '')).toEqual(before);
    t.expectSame();
  }, 60_000);

  it('öffentlich zählt nur das Material der Person, die geplant hat; ohne es wartet die Planung', () => {
    const t = town(true, { delivery: true });
    giveAll(t, BEN);
    expect(t.do(ANNA, planMove(t))).toBeNull();
    expect(t.do(ANNA, buildMove(t))).toBeNull();
    t.run(120);
    expect([t.works.rails.length, t.works.plans.length]).toEqual([0, 1]);
    expect(held(t, BEN)).toEqual([200, 200, 200, 200, 200]);
    giveAll(t, ANNA, 60);
    t.run(60);
    // Verwerfen mitten in der Lieferung: Alles kommt zu Annas Anteil zurück.
    expect(t.do(ANNA, drop(t))).toBeNull();
    expect(held(t, ANNA)).toEqual([60, 60, 60, 60, 60]);
    expect(gleisBestellungen(t.works)).toEqual([]);
    t.expectSame();
  }, 30_000);

  it('ohne Anlieferung wird sofort bezahlt oder gar nicht gebaut', () => {
    for (const own of [false, true]) {
      const t = town(own);
      if (own) giveAll(t, BEN);
      expect(t.do(ANNA, planMove(t))).toBeNull();
      const price = priceOf(t);
      expect(t.do(ANNA, buildMove(t))).toContain('Es fehlen noch');
      giveAll(t, ANNA);
      t.run(6);
      const before = held(t, own ? ANNA : '');
      expect(t.do(ANNA, buildMove(t))).toBeNull();
      expect(t.works.rails).toMatchObject([{ delivered: price }]);
      expect(held(t, own ? ANNA : '')).toEqual(HARD.map((key, n) => before[n]! - (price[key] ?? 0)));
      expect(t.text).not.toHaveProperty([ENTRY]);
      t.expectSame();
    }
  });

  it('der Server lehnt ab, was sich nicht bauen lässt, und vermisst nicht pausenlos', () => {
    const t = town(false);
    const move = planMove(t);
    // Ohne Zahnstange zu steil: planen geht, bauen nicht.
    const track = { ...move.track, points: move.track.points.map(({ rack: _, ...p }) => p) };
    expect(t.do(ANNA, { ...move, track })).toBeNull();
    expect(t.do(ANNA, { ...buildMove(t), cost: [[WARE.rail!, 1]] } as FactoryMove)).toContain('Ändere die Planung');
    expect(t.do(ANNA, buildMove(t))).toContain('gleich noch einmal');
    t.run(6);
    expect(t.do(ANNA, buildMove(t))).toContain('Ändere die Planung');
    // Ohne den Server setzt niemand einen Preis ein.
    t.device.act(ANNA, { k: 'factory', move: buildMove(t) } as SiteCommand);
    expect(t.reason).toContain('gleich noch einmal');
    expect([t.works.rails.length, t.works.plans.length]).toEqual([0, 1]);
  });
});

describe('Im Raum des Servers', () => {
  it('kommt der Zug eines Geräts mit dem Preis des Servers in die Reihe aller, ohne Schalter gar nicht', () => {
    for (const plans of [true, false]) {
      const t = town(false);
      expect(t.do(ANNA, planMove(t))).toBeNull();
      const store: CityStore = { load: () => null, append: () => {}, save: () => {}, bans: () => {}, journal: () => [] };
      let now = t.now;
      const room = CityRoom.open<unknown>(store, { version: 'x', first: () => read(t.text), build: (entries, base) => stadt.buildCity(entries, base, new Journal(), false, true, plans), random: () => crypto.randomUUID() }, now);
      const got: FromRoom<SiteCommand>[] = [];
      const line = { send: (text: string) => void got.push(JSON.parse(text) as FromRoom<SiteCommand>), close: () => {} };
      room.hello(line, ANNA, { dev: '0123456789abcdef', version: 'x' }, now);
      room.beat((now += 200));
      room.act(line, 1, { k: 'factory', move: { ...buildMove(t), cost: [[WARE.rail!, 1]] } }, now);
      room.beat((now += 200));
      const sent = got.flatMap((m) => (m.t === 'beat' ? m.beat.entries : [])).flatMap(({ act }) => (act.k === 'do' ? [act.c] : []));
      expect(sent).toEqual([plans ? { k: 'factory', move: { ...buildMove(t), cost: priceOfTrack(survey(t.works, t.works.plans[0]!.track).cost) } } : null]);
    }
  });
});

describe('Protokoll und Rücknahme', () => {
  it('nennt Planen, Bauen und Verwerfen unter einem Schlüssel, und die Leitung nimmt auch das fertige Gleis zurück', () => {
    for (const own of [false, true]) {
      const t = town(own, { delivery: true });
      giveAll(t, ANNA);
      t.run(70);
      const who = own ? ANNA : '';
      const before = held(t, who);
      expect(t.do(ANNA, planMove(t))).toBeNull();
      const key = `gleis:${refs(t)[0]!}`;
      const from = t.now;
      expect(t.do(ANNA, buildMove(t))).toBeNull();
      t.run(600);
      expect(t.works.rails).toHaveLength(1);
      const rail = JSON.stringify(t.works.rails[0]);
      expect(journalKeys(t).filter((k) => /^(gleis|linie):/.test(k))).toEqual([key]);
      // Nur Planen und Bauen, nicht die Lager davor.
      const last = [...t.rows.values()].at(-1)!;
      expect([last.who, last.to >= from - 1000, stadt.ofPlot(t.site.id)(key)]).toEqual([ANNA, true, true]);
      const undo = (changes: typeof last.changes) => t.server.restore(changes.map(([k, was]) => [k, t.server.valueOf(k), was]));
      const first = undo(last.changes);
      expect(first).toMatchObject({ commands: [{ move: { k: 'unline' } }], stuck: 0 });
      for (const c of first.commands) t.act(LEAD, c);
      expect([t.works.rails.length, held(t, who)]).toEqual([0, before]);
      t.expectSame();
      // Und wieder zurück: Gleis und Material wie vorher, nicht doppelt.
      expect(t.revert(LEAD)).toEqual({ places: 1, kept: 0 });
      const again = JSON.parse(rail) as { delivered: Record<string, number>; track: unknown };
      expect(t.works.rails).toMatchObject([{ track: again.track, delivered: again.delivered }]);
      expect(held(t, who)).toEqual(HARD.map((k, n) => before[n]! - (again.delivered[k] ?? 0)));
      t.expectSame();
    }
  }, 60_000);

  it('eine verworfene Planung kommt in der Klasse zurück, öffentlich nicht', () => {
    for (const own of [false, true]) {
      const t = town(own);
      expect(t.do(ANNA, planMove(t))).toBeNull();
      t.run(70);
      expect(t.do(ANNA, drop(t))).toBeNull();
      const row = [...t.journal.take(t.now)].at(-1)!;
      const { commands, stuck } = t.server.restore(row.changes.map(([key, was]) => [key, null, was]));
      for (const c of commands) t.act(LEAD, c);
      expect([t.works.plans.length, stuck]).toEqual(own ? [0, 1] : [1, 0]);
      t.expectSame();
    }
  });
});

describe('Speicherstand', () => {
  it('Besucher sehen keine Kennung, und mit dem Beutel verschwinden Planung und Kennung', () => {
    const t = town(true, { delivery: true });
    giveAll(t, ANNA, 20);
    expect(t.do(ANNA, planMove(t))).toBeNull();
    expect(t.do(ANNA, buildMove(t))).toBeNull();
    t.run(20);
    expect(t.text[ENTRY]).toContain(ANNA);
    const shown = shownEntries(t.text);
    expect(JSON.stringify(shown)).not.toContain(ANNA);
    expect(shown).not.toHaveProperty([ENTRY]);
    expect(cityView(read(shown)).works!.plans).toEqual([]);
    for (const w of [t.server, t.device]) w.left(ANNA);
    expect(JSON.stringify(t.text)).not.toContain(ANNA);
    expect([t.works.plans, gleisBestellungen(t.works)]).toEqual([[], []]);
    t.expectSame();
  });

  it('unlesbare oder veränderte Einträge fallen weg, der Stand bleibt heil', () => {
    const t = town(true, { delivery: true });
    giveAll(t, ANNA, 20);
    expect(t.do(ANNA, planMove(t))).toBeNull();
    expect(t.do(ANNA, buildMove(t))).toBeNull();
    t.run(10);
    const good = JSON.parse(t.text[ENTRY]!) as [Record<string, unknown>];
    const [row] = good;
    const worksOf = (text: string): Works => t.open(without(t.text, () => text)).factory!.works;
    const bad = ['', '{', 'null', '7', '{}', '[null,3,"x",[]]', JSON.stringify([{ ...row, track: { ...(row.track as object), points: 'x' } }]),
      JSON.stringify([{ ...row, from: null }]), JSON.stringify([{ ...row, from: { site: 999_999, id: 1 } }]), JSON.stringify([{ ...row, to: row.from }])];
    for (const text of bad) {
      const works = worksOf(text);
      expect([works.plans, gleisBestellungen(works)], text).toEqual([[], []]);
      // Das Bestellte ist nicht verloren.
      expect(works.hills.reduce((n, { site }) => n + site.stock[WARE.rail!]!, 0) + works.shares.of(works.hills[0]!.site, ANNA)[WARE.rail!]!, text).toBeGreaterThan(0);
    }
    for (const work of [null, 5, { ware: 9999, order: 1 }, { ware: 1, order: 987_654 }, { ware: 1, order: 'x' }]) {
      expect(worksOf(JSON.stringify([{ ...row, work }])).plans, JSON.stringify(work)).toEqual([expect.not.objectContaining({ work: expect.anything() })]);
    }
    expect(worksOf(JSON.stringify([{ ...row, owner: '<b>Anna</b>' }])).plans[0]!.owner).toBe('');
    expect(worksOf(JSON.stringify([row, row])).plans).toHaveLength(1);
    expect(readCityPlans(JSON.stringify(Array.from({ length: 50 }, (_, n) => ({ ...row, from: { site: 1000 + n, id: 1 } }))))).toHaveLength(MAX_CITY_PLANS);
    expect(worksOf(t.text[ENTRY]!).plans).toEqual(t.works.plans);
  });

  it('eine lange Pause verlegt, wofür alles da ist', () => {
    const t = town(true, { delivery: true });
    giveAll(t, ANNA);
    expect(t.do(ANNA, planMove(t))).toBeNull();
    expect(t.do(ANNA, buildMove(t))).toBeNull();
    const from = t.now;
    t.now += 3_600_000;
    for (const w of [t.server, t.device]) w.away(from, t.now);
    expect([t.works.rails.length, t.works.plans.length]).toEqual([1, 0]);
    t.run(3);
    t.expectSame();
  });

  it('mit einem Bauplatz verschwinden auch die Planungen dorthin, das Material bleibt der Person', () => {
    const t = town(true, { delivery: true });
    const tile = Array.from({ length: 900 }, (_, k) => areaAt((k % 30) - 15, Math.floor(k / 30) - 15)).find((a) => a.buildable && a.existing === null)!;
    expect(t.do(ANNA, foundMove(tile, cityPlace().base))).toBeNull();
    const { site, area: { side } } = t.works.hills[2]!;
    const at = Array.from({ length: side * side }, (_, k) => k).find((k) => {
      const place = t.works.hills[2]!.foresee(BUILDING['stack-yard'], k);
      return typeof place !== 'string' && place.at === k;
    })!;
    t.do(ANNA, { k: 'house', area: 2, type: BUILDING['stack-yard'], at, ware: -1 });
    t.run(2);
    giveAll(t, ANNA, 20);
    const stores = t.works.stores().map(({ ref }) => ref);
    const [a, b] = [stores[0]!, stores.at(-1)!];
    const track = { format: 1, kind: 'rail' as const, points: [a, b].map((ref) => ({ x: Math.round(t.works.centre(ref).x * 100), z: Math.round(t.works.centre(ref).z * 100), y: 9000, build: 'bridge' as const })) };
    expect(t.do(ANNA, { k: 'railPlan', from: [a.area, a.id], to: [b.area, b.id], track })).toBeNull();
    expect(t.do(ANNA, planMove(t))).toBeNull();
    const kept = refs(t)[1]!;
    const gone = `gleis:${refs(t)[0]!}`;
    expect([gone, `gleis:${kept}`].map(stadt.ofPlot(site.id))).toEqual([true, false]);
    const { works } = t.open(stadt.cityWithoutPlot(t.text, site.id, 7)!).factory!;
    expect(works.plans.map(refOf)).toEqual([kept]);
  });
});
