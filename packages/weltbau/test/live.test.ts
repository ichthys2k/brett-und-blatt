import { describe, expect, it } from 'vitest';
import {
  annehmen,
  anwendenSchritte,
  blockAusPunkten,
  blockPunkte,
  ruecknahmePerson,
  type Verlaufseintrag,
  budgetJeZone,
  leeresBau,
  ruecknahme,
  setzen,
  unterschied,
  zerlegen,
  zusammensetzen,
  ZONE_BUDGET,
  type Eintrag,
  type Schritt,
  type TeilSpec,
  type WeltBau,
} from '../src';

const teil = (x: number): TeilSpec => ({ kit: 'car-kit', model: 'ambulance', pos: [x, 0, 0], rotY: 0 });
const bau = (praefix: string): WeltBau => ({ ...leeresBau('mutschelbach', 'x'), praefix });
const block = (i: number, wert: number): Eintrag => {
  const h = new Int16Array(1024);
  h[i] = wert;
  return blockAusPunkten([0, 0], h, new Uint8Array(1024))!;
};

describe('gemeinsames Bauen', () => {
  it('gibt zwei Personen verschiedene Kennungen und führt ihre Teile zusammen', () => {
    const a = unterschied(new Map(), zerlegen(setzen(bau('a1'), [teil(1)], 'Hof').doc));
    const b = unterschied(new Map(), zerlegen(setzen(bau('b2'), [teil(9)], 'Haus').doc));
    const stand = annehmen(annehmen(new Map(), a, false).stand, b, false).stand;
    const doc = zusammensetzen(stand, 'mutschelbach', 'x');
    expect(doc.neu.map((t) => t.id)).toEqual(['a1-n1', 'b2-n1']);
    expect(doc.gruppen.map((g) => g.id)).toEqual(['a1-g1', 'b2-g1']);
  });

  it('führt Gelände im selben Block punktweise zusammen und nimmt nur Eigenes zurück', () => {
    const a: Schritt = { k: 'c:0,0', alt: null, v: block(1, 10) };
    const b: Schritt = { k: 'c:0,0', alt: null, v: block(2, 20) };
    const stand = annehmen(annehmen(new Map(), [a], false).stand, [b], false).stand;
    const h = blockPunkte(stand.get('c:0,0') as never).h;
    expect([h[1], h[2]]).toEqual([10, 20]);
    const danach = anwendenSchritte(stand, ruecknahme(stand, [a]));
    const r = blockPunkte(danach.get('c:0,0') as never).h;
    expect([r[1], r[2]]).toEqual([0, 20]);
  });

  it('lässt beim Rückgängig stehen, was jemand anderes inzwischen geändert hat', () => {
    const eigen = unterschied(new Map(), zerlegen(setzen(bau('a1'), [teil(1), teil(5)]).doc));
    const stand = anwendenSchritte(new Map(), eigen);
    const fremd = { ...(stand.get('t:a1-n1') as object), rotY: 90 } as Eintrag;
    stand.set('t:a1-n1', fremd);
    const zurueck = ruecknahme(stand, eigen);
    expect(zurueck.map((s) => s.k)).toEqual(['t:a1-n2']);
  });

  it('hält das Zonenbudget ein, lässt Entfernen aber immer zu', () => {
    const viele = Array.from({ length: ZONE_BUDGET }, () => teil(3));
    const r = annehmen(new Map(), unterschied(new Map(), zerlegen(setzen(bau('a1'), viele).doc)), false);
    expect(r.abgelehnt).toBe('budget');
    const punkte = budgetJeZone(zusammensetzen(r.stand, 'mutschelbach', 'x').neu).get('0,0')!;
    expect(punkte).toBeGreaterThan(ZONE_BUDGET - 4);
    expect(punkte).toBeLessThanOrEqual(ZONE_BUDGET);
    const weg: Schritt = { k: 't:a1-n1', v: null, alt: r.stand.get('t:a1-n1')! };
    expect(annehmen(r.stand, [weg], false).geaendert).toEqual(['t:a1-n1']);
  });

  it('nimmt Ungültiges und alles bei Baustopp nicht an', () => {
    const kaputt = [{ k: 't:x', alt: null, v: { id: 'x', kit: 'nein', model: 'nein', pos: [0, 0, 0] } }, { k: '__proto__', alt: null, v: true }];
    expect(annehmen(new Map(), kaputt, false)).toMatchObject({ geaendert: [], abgelehnt: 'ungueltig' });
    const s = unterschied(new Map(), zerlegen(setzen(bau('a1'), [teil(1)]).doc));
    const r = annehmen(new Map(), s, true);
    expect(r).toMatchObject({ geaendert: [], abgelehnt: 'stopp' });
    expect(r.werte).toEqual([['t:a1-n1', null]]);
  });

  it('nimmt alles einer Person aus einem Zeitraum zurück, lässt die Arbeit anderer stehen und ist selbst widerrufbar', () => {
    let stand = new Map<string, Eintrag>();
    const verlauf: Verlaufseintrag[] = [];
    const tu = (p: string, z: number, schritte: Schritt[]) => {
      const r = annehmen(stand, schritte, false);
      stand = r.stand;
      verlauf.push(...r.gemacht.map((s) => ({ ...s, p, z })));
    };
    const aendere = (p: string, z: number, k: string, v: Eintrag | null) => tu(p, z, [{ k, v, alt: stand.get(k) ?? null }]);
    const b = bau('b2');
    tu('b', 1, unterschied(new Map(), zerlegen(setzen(b, [teil(1), teil(20)]).doc)));
    const [erstes, zweites] = [stand.get('t:b2-n1')!, stand.get('t:b2-n2')!];
    // „a“ löscht eines, verschiebt das andere und baut Müll; „b“ verschiebt danach den Müll.
    aendere('a', 10, 't:b2-n1', null);
    aendere('a', 11, 't:b2-n2', { ...(zweites as object), rotY: 90 } as Eintrag);
    tu('a', 12, unterschied(new Map(), zerlegen(setzen(bau('a1'), [teil(40)]).doc)));
    aendere('b', 13, 't:a1-n1', { ...(stand.get('t:a1-n1') as object), rotY: 180 } as Eintrag);
    const vorher = new Map(stand);
    const r = ruecknahmePerson(stand, verlauf, 'a', 10, 20);
    expect([r.entfernt, r.wiederhergestellt, r.behalten]).toEqual([1, 2, 0]);
    const danach = anwendenSchritte(stand, r.schritte);
    expect(danach.get('t:b2-n1')).toEqual(erstes);
    expect(danach.get('t:b2-n2')).toEqual(zweites);
    expect(danach.has('t:a1-n1')).toBe(false);
    expect(anwendenSchritte(danach, ruecknahme(danach, r.schritte))).toEqual(vorher);
  });

  it('behält, was andere nach der Person geändert haben, und schützt Sperrflächen', () => {
    const t = unterschied(new Map(), zerlegen(setzen(bau('b2'), [teil(1)]).doc));
    const r = annehmen(new Map(), t, false);
    const eins = r.stand.get('t:b2-n1') as object;
    const verlauf: Verlaufseintrag[] = [
      { k: 't:b2-n1', alt: eins as Eintrag, v: { ...eins, rotY: 90 } as Eintrag, p: 'a', z: 5 },
      { k: 't:b2-n1', alt: { ...eins, rotY: 90 } as Eintrag, v: { ...eins, rotY: 180 } as Eintrag, p: 'b', z: 6 },
    ];
    r.stand.set('t:b2-n1', { ...eins, rotY: 180 } as Eintrag);
    expect(ruecknahmePerson(r.stand, verlauf, 'a', 0, 9)).toMatchObject({ schritte: [], behalten: 1 });
    const fest = unterschied(new Map(), zerlegen(setzen(bau('a1'), [{ ...teil(1), solid: true }]).doc));
    expect(annehmen(new Map(), fest, false, [{ x0: -3, z0: -3, x1: 3, z1: 3 }])).toMatchObject({ geaendert: [], abgelehnt: 'sperre' });
    const hang = annehmen(new Map(), [{ k: 'c:0,0', alt: null, v: block(0, 99) }], false, [{ x0: -3, z0: -3, x1: 3, z1: 3 }]);
    expect(hang).toMatchObject({ geaendert: [], abgelehnt: 'sperre' });
  });
});
