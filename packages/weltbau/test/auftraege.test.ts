import { describe, expect, it } from 'vitest';
import {
  annehmen,
  AUSREISSER_MS,
  besuche,
  entferneAuftrag,
  istLeer,
  leeresBau,
  lesen,
  neuerAuftrag,
  neueStation,
  schreiben,
  unterschied,
  zerlegen,
  ziele,
  zusammensetzen,
  type AuftragStand,
  type WeltAuftrag,
} from '../src';

const leer = () => leeresBau('mutschelbach', 'mutschelbach-1');
const mit = (a: WeltAuftrag['a'], stationen: number) => {
  let { doc, id } = neuerAuftrag(leer(), { a, t: 0 }, [0, 0, 0])!;
  for (let i = 1; i < stationen; i += 1) doc = neueStation(doc, id, [i * 40, 0, 0])!;
  return { doc, q: doc.auftraege![0]! };
};

describe('Aufträge', () => {
  it('begrenzt Stationen, übergeht Unbekanntes und gleicht sich beim gemeinsamen Bauen ab', () => {
    const { doc, q } = mit('botengang', 2);
    expect(neueStation(doc, q.id, [1, 0, 1])).toBeNull();
    expect(istLeer(doc)).toBe(false);
    expect(lesen(JSON.parse(schreiben(doc)!), 'mutschelbach', 'mutschelbach-1')).toEqual({ doc, verworfen: 0 });
    expect(lesen({ ...leer(), auftraege: [{ id: 'q1', a: 'drachenjagd', s: [[0, 0, 0]] }] }, 'mutschelbach', 'mutschelbach-1').verworfen).toBe(1);
    const r = annehmen(new Map(), unterschied(new Map(), zerlegen(doc)), false);
    expect(r.abgelehnt).toBeUndefined();
    expect(zusammensetzen(r.stand, doc.welt, doc.basis)).toEqual(doc);
    expect(entferneAuftrag(doc, q.id).auftraege).toBeUndefined();
  });

  it('führt durch Rundgang und Botengang', () => {
    const rund = mit('rundgang', 3).q;
    let stand: AuftragStand | undefined;
    for (const i of [2, 0]) stand = besuche(rund, stand, i, 0)!.stand;
    expect(besuche(rund, stand, 0, 0)).toBeNull();
    const ende = besuche(rund, stand, 1, 0)!;
    expect(ende.fertig).toBe(true);
    expect(ziele(rund, ende.stand, 0)).toEqual([]);

    const bote = mit('botengang', 2).q;
    expect(ziele(bote, undefined, 0)).toEqual([0]);
    const geholt = besuche(bote, undefined, 0, 0)!;
    expect(geholt.fertig).toBe(false);
    expect(ziele(bote, geholt.stand, 0)).toEqual([1]);
    expect(besuche(bote, geholt.stand, 1, 0)!.fertig).toBe(true);
    // Mit nur einer Station noch nicht spielbar.
    expect(ziele(mit('botengang', 1).q, undefined, 0)).toEqual([]);
  });

  it('lässt das Huhn später woanders wieder auftauchen', () => {
    const huhn = mit('ausreisser', 3).q;
    const [wo] = ziele(huhn, undefined, 0);
    const r = besuche(huhn, undefined, wo!, 0)!;
    expect(ziele(huhn, r.stand, AUSREISSER_MS - 1)).toEqual([]);
    expect(ziele(huhn, r.stand, AUSREISSER_MS)).toEqual([(wo! + 1) % 3]);
  });
});
