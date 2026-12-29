import { MATERIALS, TILE_CELLS, toCm, type HeightField, type Strata } from '@brett-und-blatt/gelaende';
import { amountOf, changeMaterial, createWorksite, loadWorksite, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { BAG_UNITS, DigWork, carriedUnits, type Deed, type SharedPit, type SharedStroke, type WorkInput } from '../src';

const LIMESTONE = MATERIALS.find((m) => m.key === 'limestone')!.id;
const ORE = MATERIALS.find((m) => m.key === 'bog-iron')!.id;
const base: HeightField = { cm: () => 1000, surface: () => null, revision: () => 0 };
const strata: Strata = { version: 1, bands: () => [{ material: LIMESTONE, bottom: -5000 }] };
const FEET = { x: 30, z: 30 };
const dig: WorkInput = { dig: true, dump: null, aim: { x: 34, z: 30 }, feet: FEET };
const idle: WorkInput = { dig: false, dump: null, aim: null, feet: FEET };

/** Berg mit einem nachgestellten Server: `answer` bucht den offenen Stich. */
function berg(material = LIMESTONE, depth = 500) {
  const taken = new Map<string, number>();
  const at = (i: number, j: number): number => taken.get(`${i},${j}`) ?? 0;
  const strokes: SharedStroke[] = [];
  let open: SharedStroke | null = null;
  let online = true;
  let total = 0;
  const pit: SharedPit = {
    region: { id: 'berg', layer: 'shared', owner: '', tx: 0, tz: 0, tw: 1, th: 1 },
    get waiting() {
      return open !== null;
    },
    above: (i, j) => depth - at(i, j),
    top: () => ({ material, loose: false }),
    cm: (i, j) => toCm(10 + i * 0.01) - at(i, j),
    surface: (i, j) => (at(i, j) ? { material, loose: false } : null),
    revision: () => strokes.length,
    covers: (tx, tz) => tx === 0 && tz === 0,
    dig(stroke) {
      if (!online) return false;
      strokes.push(stroke);
      open = stroke;
      return true;
    },
  };
  const account = () => ({ mine: 'berg', serial: 'serie', total: [[material, total] as const] });
  return {
    pit, strokes, account,
    offline: () => void (online = false),
    answer(work: DigWork) {
      if (!open) return;
      const units = Math.min(open.power, open.room, depth - at(open.i, open.j));
      taken.set(`${open.i},${open.j}`, at(open.i, open.j) + units);
      total += units;
      open = null;
      work.credit(account());
    },
    dropped: () => void (open = null),
  };
}
const start = (change: (w: Worksite) => Worksite = (w) => w) => new DigWork(change(createWorksite('ich')), { base, strata });

describe('Graben am gemeinsamen Berg', () => {
  it('schickt einen Stich nach dem anderen und meldet jede Gutschrift genau einmal', () => {
    const [work, b] = [start(), berg()];
    work.share(b.pit);
    expect(work.step(0.05, dig)).toEqual([]);
    for (let n = 0; n < 40; n++) work.step(0.05, dig);
    expect(b.strokes).toHaveLength(1);
    const deeds: Deed[] = [];
    for (let n = 0; n < 200; n++) {
      b.answer(work);
      deeds.push(...work.step(0.05, dig));
    }
    b.answer(work);
    deeds.push(...work.step(0.05, idle), ...work.step(0.05, idle));
    const units = deeds.reduce((sum, d) => sum + (d.kind === 'dug' ? d.units : 0), 0);
    expect(units).toBeGreaterThan(300);
    expect(deeds.every((d) => d.kind === 'dug')).toBe(true);
    expect(units).toBe(amountOf(work.bag.materials, LIMESTONE));
    work.credit(b.account());
    expect(carriedUnits(work.bag)).toBe(units);
  });

  it('bucht nach dem Neuladen nur, was noch fehlt, ohne es als Tat zu melden', () => {
    const [work, b] = [start(), berg()];
    work.share(b.pit);
    work.step(0.05, dig);
    b.answer(work);
    const saved = saveWorksite(work.snapshot());
    const first = carriedUnits(work.bag);
    for (let n = 0; n < 6; n++) work.step(0.05, dig);
    b.answer(work);
    const total = carriedUnits(work.bag);
    expect(total).toBeGreaterThan(first);
    const read = loadWorksite(saved, { ground: 1, strata: 1 });
    if (!read.ok) throw new Error(read.reason);
    const again = new DigWork(read.worksite, { base, strata });
    again.credit(b.account());
    expect(carriedUnits(again.bag)).toBe(total);
    expect(again.step(0.05, idle)).toEqual([]);
  });

  it('nennt dem Server den freien Platz und überfüllt den Beutel nie', () => {
    const [work, b] = [start((w) => ({ ...w, bag: changeMaterial(w.bag, LIMESTONE, BAG_UNITS - 7) })), berg()];
    work.share(b.pit);
    work.step(0.05, dig);
    expect(b.strokes[0]).toMatchObject({ room: 7 });
    b.answer(work);
    const deeds = Array.from({ length: 20 }, () => work.step(0.05, dig)).flat();
    expect(deeds.map((d) => d.kind)).toEqual(['dug', 'bagFull']);
    expect(carriedUnits(work.bag)).toBe(BAG_UNITS);
  });

  it('sagt, warum es nicht geht: Sohle, hartes Erz, keine Verbindung, Schütten', () => {
    const says = (b: ReturnType<typeof berg>, input = dig) => {
      const work = start((w) => ({ ...w, bag: changeMaterial(w.bag, LIMESTONE, 100) }));
      work.share(b.pit);
      return Array.from({ length: 20 }, () => work.step(0.05, input)).flat();
    };
    expect(says(berg(LIMESTONE, 0))).toEqual([{ kind: 'refused', reason: 'cleared' }]);
    expect(says(berg(ORE))).toEqual([{ kind: 'refused', reason: 'hard' }]);
    const away = berg();
    away.offline();
    expect(says(away)).toEqual([{ kind: 'refused', reason: 'offline' }]);
    expect(says(berg(), { ...dig, dig: false, dump: LIMESTONE })).toEqual([{ kind: 'refused', reason: 'shared' }]);
  });

  it('meldet eine Ablehnung des Servers, ohne etwas zu buchen', () => {
    const [work, b] = [start(), berg()];
    work.share(b.pit);
    work.step(0.05, dig);
    b.dropped();
    work.refused('floor');
    expect(work.step(0.05, idle)).toEqual([{ kind: 'refused', reason: 'floor' }]);
    expect(carriedUnits(work.bag)).toBe(0);
  });

  it('liest Höhen aus dem Berg, solange er offen ist', () => {
    const [work, b] = [start(), berg()];
    expect(work.covers(0, 0)).toBe(false);
    work.share(b.pit);
    expect(work.covers(0, 0)).toBe(true);
    expect(work.cm(5, 5)).toBe(b.pit.cm(5, 5));
    expect(work.cm(TILE_CELLS + 1, 5)).toBe(1000);
    work.share(null);
    expect(work.cm(5, 5)).toBe(1000);
  });

  it('findet die nächste Stelle in Reichweite, wenn andere am Ziel schon alles abgetragen haben', () => {
    const [work, b] = [start(), berg(LIMESTONE, 10)];
    work.share(b.pit);
    const aim = { x: 34, z: 30 };
    expect(work.digAim(aim, FEET)).toEqual(aim);
    // Zu weit gezielt: höchstens so weit, wie die Figur reicht.
    expect(work.digAim({ x: 60, z: 30 }, FEET).x).toBeCloseTo(35.99);
    const deeds: Deed[] = [];
    for (let n = 0; n < 3000; n++) {
      b.answer(work);
      deeds.push(...work.step(0.05, { ...dig, aim: work.digAim(aim, FEET) }));
    }
    // Alles in Reichweite (29 Punkte) ist leer, erst dann kommt die Meldung.
    expect(new Set(b.strokes.map((s) => `${s.i},${s.j}`)).size).toBeGreaterThanOrEqual(29);
    expect(deeds.at(-1)).toEqual({ kind: 'refused', reason: 'cleared' });
    expect(deeds.filter((d) => d.kind === 'refused')).toHaveLength(1);
  });

  it('lässt das Ziel am eigenen Hang, wie es ist', () => {
    const work = start();
    expect(work.digAim({ x: 60, z: 30 }, FEET)).toEqual({ x: 60, z: 30 });
  });
});
