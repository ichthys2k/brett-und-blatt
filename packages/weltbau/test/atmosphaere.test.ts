import { describe, expect, it } from 'vitest';
import {
  annehmen,
  entferneWirkung,
  himmelBei,
  istLeer,
  KlangPlan,
  leeresBau,
  lesen,
  schreiben,
  setzeStimmung,
  setzeWirkung,
  STIMMUNG_STANDARD,
  unterschied,
  WIRKUNGEN,
  wetterAm,
  wirkungBei,
  zerlegen,
  zusammensetzen,
  ZONE_BUDGET,
  type Stand,
  type WeltBau,
} from '../src';

const leer = () => leeresBau('mutschelbach', 'mutschelbach-1');
const mitRegen = () => setzeWirkung(setzeStimmung(leer(), { zeit: 'nacht', wetter: 'klar' }), 'regen', [10, 0, 10], 20)!;

describe('Atmosphäre', () => {
  it('speichert nur, was vom hellen Tag abweicht', () => {
    expect(setzeStimmung(leer(), STIMMUNG_STANDARD)).toEqual(leer());
    const doc = setzeStimmung(leer(), { zeit: 'abend', wetter: 'nebel' });
    expect(istLeer(doc)).toBe(false);
    expect(istLeer(setzeStimmung(doc, STIMMUNG_STANDARD))).toBe(true);
  });

  it('übersteht Speichern und Lesen; Unbekanntes fällt weg', () => {
    const doc = mitRegen();
    expect(lesen(JSON.parse(schreiben(doc)!), 'mutschelbach', 'mutschelbach-1')).toEqual({ doc, verworfen: 0 });
    const r = lesen({ ...leer(), stimmung: { zeit: 'immer', wetter: 'klar' }, wirkungen: [{ id: 'e1', a: 'gewitter', p: [0, 0, 0], r: 5 }, { id: 'e2', a: 'licht', p: [0, 0, 0], r: 999 }] }, 'mutschelbach', 'mutschelbach-1');
    expect(r.verworfen).toBe(2);
    expect(r.doc.wirkungen).toEqual([{ id: 'e2', a: 'licht', p: [0, 0, 0], r: WIRKUNGEN.licht.radius[2] }]);
  });

  it('findet und entfernt die nächste Wirkung; Kennungen tragen die Vorsilbe', () => {
    const doc = setzeWirkung({ ...mitRegen(), praefix: 'p3' }, 'licht', [30, 0, 30], 3)!;
    expect(doc.wirkungen!.map((w) => w.id)).toEqual(['e1', 'p3-e1']);
    expect(wirkungBei(doc, 31, 30)?.id).toBe('p3-e1');
    expect(wirkungBei(doc, 50, 50)).toBeNull();
    expect(entferneWirkung(entferneWirkung(doc, 'e1'), 'p3-e1').wirkungen).toBeUndefined();
  });

  it('regnet nur im Gebiet, die Nacht bleibt lesbar', () => {
    const doc = mitRegen();
    expect(wetterAm(doc.stimmung, doc.wirkungen, 10, 10).regen).toBe(1);
    expect(wetterAm(doc.stimmung, doc.wirkungen, 60, 10).regen).toBe(0);
    const nacht = himmelBei('nacht', wetterAm({ zeit: 'nacht', wetter: 'regen' }, [], 0, 0), 0);
    expect(nacht.hemi).toBeGreaterThanOrEqual(0.45);
    for (let t = 0; t < 12 * 60_000; t += 20_000) expect(himmelBei('lauf', wetterAm(undefined, [], 0, 0), t).hemi).toBeGreaterThanOrEqual(0.5);
  });

  it('spielt Klänge nur in der Nähe und höchstens zwei zugleich', () => {
    const w = ['voegel', 'grillen', 'froesche', 'bach'].reduce((d: WeltBau, a) => setzeWirkung(d, a as 'bach', [0, 0, 0], 15)!, leer()).wirkungen;
    const plan = new KlangPlan();
    let gleichzeitig = 0;
    const rufe: number[] = [];
    for (let t = 0; t < 60_000; t += 100) {
      for (const _ of plan.step(t, 1, 1, undefined, w, () => 0.5)) rufe.push(t);
      gleichzeitig = Math.max(gleichzeitig, rufe.filter((r) => r > t - 4000).length);
    }
    expect(rufe.length).toBeGreaterThan(5);
    expect(gleichzeitig).toBeLessThanOrEqual(2);
    const fern = new KlangPlan();
    for (let t = 0; t < 30_000; t += 100) expect(fern.step(t, 500, 500, undefined, w, () => 0.5)).toEqual([]);
  });

  it('gleicht sich beim gemeinsamen Bauen ab und zählt ins Baubudget', () => {
    const doc = mitRegen();
    const schritte = unterschied(new Map(), zerlegen(doc));
    const r = annehmen(new Map(), schritte, false);
    expect(r.abgelehnt).toBeUndefined();
    expect(zusammensetzen(r.stand, doc.welt, doc.basis)).toEqual(doc);
    let stand: Stand = new Map();
    let voll: WeltBau = leer();
    for (let i = 0; i <= ZONE_BUDGET / WIRKUNGEN.rauch.kosten; i += 1) voll = setzeWirkung(voll, 'rauch', [1, 0, 1], 1)!;
    const v = annehmen(stand, unterschied(stand, zerlegen(voll)), false);
    expect(v.abgelehnt).toBe('budget');
    stand = v.stand;
    expect(stand.size).toBe(Math.floor(ZONE_BUDGET / WIRKUNGEN.rauch.kosten));
    const falsch = annehmen(new Map(), [{ k: 'e:e1', v: { id: 'e1', a: 'gewitter', p: [0, 0, 0], r: 1 }, alt: null }], false);
    expect(falsch.stand.size).toBe(0);
  });
});
