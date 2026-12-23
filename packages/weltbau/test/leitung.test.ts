import { describe, expect, it } from 'vitest';
import { Abgleich, Baustelle, leeresBau, setzen, unterschied, zerlegen, type Ablage, type AnBauer, type TeilSpec, type VomBauer } from '../src';

function speicher(): Ablage {
  const m = new Map<string, unknown>();
  return {
    get: async (k) => structuredClone(m.get(k)),
    put: async (e) => void Object.entries(e).forEach(([k, v]) => m.set(k, structuredClone(v))),
    delete: async (keys) => void keys.forEach((k) => m.delete(k)),
    list: async (p) => new Map([...m].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k, structuredClone(v)])),
  };
}

const teil = (x: number): TeilSpec => ({ kit: 'car-kit', model: 'ambulance', pos: [x, 0, 0], rotY: 0 });
let uhr = 1_000_000;
let n = 0;
const umgebung = { sperren: [], jetzt: () => (uhr += 1000), hash: async (t: string) => `h-${t}`, zufall: () => `token-${String((n += 1)).padStart(20, '0')}`, saat: async () => null };
const baut = (praefix: string, ...teile: TeilSpec[]) => unterschied(new Map(), zerlegen(setzen({ ...leeresBau('mutschelbach', 'x'), praefix }, teile).doc));

describe('Baustelle auf dem Server', () => {
  it('lässt nur Eingeladene bauen und hält den Stand über einen Neustart', async () => {
    const ablage = speicher();
    const b = new Baustelle(ablage, umgebung);
    const { id, token } = (await b.einladen('CL'))!;
    expect((await b.einladungFuer(token))?.id).toBe(id);
    expect(await b.einladungFuer('falsch-falsch-falsch')).toBeNull();
    expect((await b.baue(id, baut('a', teil(1)))).geaendert).toHaveLength(1);
    expect((await b.baue('e99', baut('x', teil(2)))).geaendert).toHaveLength(0);
    await b.sperre(id, true);
    expect((await b.baue(id, baut('b', teil(3)))).geaendert).toHaveLength(0);
    expect(await b.einladungFuer(token)).toBeNull();
    const neu = new Baustelle(ablage, umgebung);
    await neu.laden();
    expect(neu.alles().map(([k]) => k)).toEqual(['t:a-n1']);
  });

  it('nimmt eine Person zurück, widerruft das und stellt Sicherungen wieder her', async () => {
    const b = new Baustelle(speicher(), umgebung);
    const gut = (await b.einladen('A'))!.id;
    const spam = (await b.einladen('B'))!.id;
    await b.baue(gut, baut('a', teil(1)));
    const sicherung = await b.sichere();
    await b.baue(spam, baut('b', teil(40), teil(50)));
    const alles = [0, Number.MAX_SAFE_INTEGER] as const;
    expect(await b.nimmZurueck(spam, ...alles, true)).toMatchObject({ entfernt: 2, z: null });
    expect(b.alles()).toHaveLength(3);
    const r = await b.nimmZurueck(spam, ...alles, false);
    expect(b.alles()).toHaveLength(1);
    await b.widerrufe(r.z!);
    expect(b.alles()).toHaveLength(3);
    expect(await b.wiederherstellen(sicherung)).toBe(true);
    expect(b.alles().map(([k]) => k)).toEqual(['t:a-n1']);
    expect((await b.personen()).map((p) => [p.kuerzel, p.schritte > 0])).toEqual([['A', true], ['B', true]]);
  });

  it('übernimmt den veröffentlichten Stand und sichert den alten', async () => {
    let veroeffentlicht: ReturnType<typeof leeresBau> | null = null;
    const b = new Baustelle(speicher(), { ...umgebung, saat: async () => veroeffentlicht });
    const id = (await b.einladen('A'))!.id;
    await b.baue(id, baut('a', teil(1)));
    expect(await b.uebernimmVeroeffentlichtes()).toBeNull();
    veroeffentlicht = setzen({ ...leeresBau('mutschelbach', 'x'), praefix: 'p' }, [teil(2), teil(3)]).doc;
    const sicherung = (await b.uebernimmVeroeffentlichtes())!;
    expect(b.alles().map(([k]) => k).sort()).toEqual(['t:p-n1', 't:p-n2']);
    expect(await b.wiederherstellen(sicherung)).toBe(true);
    expect(b.alles().map(([k]) => k)).toEqual(['t:a-n1']);
  });

  it('schützt beim Übernehmen den alten Boden am Fluss und behält vorhandenen Schutz', async () => {
    const ablage = speicher();
    let stadt = { ...setzen({ ...leeresBau('mutschelbach', 'x'), praefix: 'p' }, [teil(2)]).doc, alt: [[1, 2]] as [number, number][] };
    const mit = { ...umgebung, saat: async () => stadt };
    const b = new Baustelle(ablage, mit);
    await b.uebernimmVeroeffentlichtes();
    stadt = { ...stadt, alt: [[3, 4]] };
    await b.uebernimmVeroeffentlichtes();
    const neu = new Baustelle(ablage, mit);
    await neu.laden();
    expect(neu.alles().map(([k]) => k).filter((k) => k.startsWith('h:')).sort()).toEqual(['h:1,2', 'h:3,4']);
  });

  it('holt eine schon veröffentlichte Stadt einmalig nach', async () => {
    const ablage = speicher();
    const alt = new Baustelle(ablage, umgebung);
    const id = (await alt.einladen('A'))!.id;
    await alt.baue(id, baut('a', teil(1)));
    await ablage.put({ meta: { stopp: false, zaehler: 1, letzteSicherung: 0 } }); // Stand vor der Reparatur
    let stadt = setzen({ ...leeresBau('mutschelbach', 'x'), praefix: 'p' }, [teil(2)]).doc;
    const mit = { ...umgebung, saat: async () => stadt };
    const neu = new Baustelle(ablage, mit);
    await neu.laden();
    expect(neu.alles().map(([k]) => k)).toEqual(['t:p-n1']);
    expect(await neu.sicherungen()).not.toHaveLength(0);
    stadt = setzen({ ...leeresBau('mutschelbach', 'x'), praefix: 'q' }, [teil(3)]).doc;
    const nochmal = new Baustelle(ablage, mit);
    await nochmal.laden();
    expect(nochmal.alles().map(([k]) => k)).toEqual(['t:p-n1']);
  });

  it('bringt zwei Bauende auf denselben Stand, mit eigenem Rückgängig', async () => {
    const b = new Baustelle(speicher(), umgebung);
    const ids = [(await b.einladen('A'))!.id, (await b.einladen('B'))!.id];
    const post: VomBauer[][] = [[], []];
    const leute = post.map((p) => new Abgleich((m) => p.push(m)));
    const zustellen = async () => {
      for (const i of [0, 1]) {
        for (const m of post[i]!.splice(0)) {
          if (m.t !== 'schritte') continue;
          const r = await b.baue(ids[i]!, m.schritte);
          const an: AnBauer = { t: 'schritte', von: String(i), nr: m.nr, werte: r.werte };
          leute.forEach((l, j) => l.empfange(an, String(j)));
        }
      }
    };
    leute[0]!.baue(baut('a', teil(1)));
    leute[1]!.baue(baut('b', teil(9)));
    expect(leute[0]!.ansicht().size).toBe(1);
    await zustellen();
    expect([...leute[0]!.ansicht().keys()].sort()).toEqual([...leute[1]!.ansicht().keys()].sort());
    leute[0]!.zurueck();
    await zustellen();
    expect([...leute[1]!.ansicht().keys()]).toEqual(['t:b-n1']);
    leute[0]!.vor();
    await zustellen();
    expect(leute[1]!.ansicht().size).toBe(2);
  });

  it('löscht Kürzel und Link einer Einladung, ohne die Nummer neu zu vergeben', async () => {
    const b = new Baustelle(speicher(), umgebung);
    const { id, token } = (await b.einladen('CL'))!;
    expect(await b.loesche(id)).toBe(true);
    expect(await b.einladungFuer(token)).toBeNull();
    expect(await b.sperre(id, false)).toBe(false);
    expect((await b.personen())[0]).toMatchObject({ id, kuerzel: 'Person 1', geloescht: true });
    expect((await b.einladen('X'))!.id).not.toBe(id);
  });

  it('räumt Verlauf und Sicherungen nach Ablauf auch ohne neue Änderung weg', async () => {
    let jetzt = 1_000_000_000_000;
    const ablage = speicher();
    const b = new Baustelle(ablage, { ...umgebung, jetzt: () => jetzt });
    await b.sichere();
    await ablage.put({ 'j:0000000000001:000000001': { k: 't:x', v: null, alt: null, p: 'e1', z: jetzt } });
    expect(await b.raeume()).toBe(true);
    jetzt += 31 * 86_400_000;
    expect(await b.raeume()).toBe(false);
  });
});
