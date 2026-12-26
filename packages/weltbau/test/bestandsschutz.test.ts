import { describe, expect, it } from 'vitest';
import { WELT_ID, WELT_SEED, altesRelief, alteBrueckenTeile, buildRelief, buildWelt, standHoehe, weltAufGrund, weltColliders } from '@brett-und-blatt/world-mutschelbach';
import { placementBox } from '@brett-und-blatt/kenney3d/light';
import {
  Abgleich,
  Baustelle,
  GelaendeFeld,
  LIMITS,
  altBauZellen,
  blockAusPunkten,
  blockPunkte,
  anwenden,
  basisKennung,
  basisKennungen,
  leeresBau,
  lesen,
  lesenAusText,
  reliefMitFeld,
  schreiben,
  setzen,
  zerlegen,
  zusammensetzen,
  type Ablage,
  type Schritt,
  type VomBauer,
  type WeltBau,
} from '../src';

const alt = altesRelief();
const neu = buildRelief();
const welt = buildWelt();
/** Ein Bau aus der Zeit vor der schwimmbaren Echaz: ohne Stand des Bodens. */
const altesDokument = (teile: Partial<WeltBau>): unknown => ({ v: 1, welt: WELT_ID, basis: WELT_SEED, neu: [], weg: [], bewegt: [], gruppen: [], ...teile });
const liesAlt = (teile: Partial<WeltBau>) => lesen(altesDokument(teile), WELT_ID, WELT_SEED).doc;
const kiste = (x: number, y: number, z: number, id = 'n1') => ({ id, kit: 'fantasy-town-kit', model: 'planks', pos: [x, y, z] as [number, number, number], rotY: 0 as const });

/** Speicher im Arbeitsspeicher und eine Baustelle darauf mit stellbarer Uhr. */
function baustelle(anfang: Record<string, unknown> = {}) {
  const daten = new Map<string, unknown>(Object.entries(anfang));
  const uhr = { z: 1000 };
  const fehler = { lesen: false };
  const ablage: Ablage = {
    get: async (k) => {
      if (fehler.lesen) throw new Error('Speicher weg');
      return structuredClone(daten.get(k));
    },
    put: async (e) => void Object.entries(e).forEach(([k, v]) => daten.set(k, structuredClone(v))),
    delete: async (ks) => void ks.forEach((k) => daten.delete(k)),
    list: async (p) => new Map([...daten].filter(([k]) => k.startsWith(p))),
  };
  const neu = () => new Baustelle(ablage, { sperren: [], jetzt: () => uhr.z, hash: async (t) => t, zufall: () => 'x'.repeat(20), saat: async () => null });
  return { daten, uhr, fehler, neu, site: neu() };
}
const schutz = (site: Baustelle) => [...site.jetzigerStand.keys()].filter((k) => k.startsWith('h:'));
const setze = (k: string, v: unknown, altWert: unknown = null) => ({ k, v, alt: altWert }) as Schritt;

/** Am Flussufer, weit weg von der Brücke: Dort hat sich der Boden deutlich verändert. */
const [UX, UZ] = [200, 302];

describe('Bestandsschutz an der Echaz (#2249)', () => {
  it('der Prüfpunkt liegt wirklich im veränderten Bereich', () => {
    expect(alt.y(UX, UZ) - neu.y(UX, UZ)).toBeGreaterThan(1);
  });

  it('am alten Ufer Gebautes steht weiter genau auf dem Boden', () => {
    const doc = liesAlt({ neu: [kiste(UX, alt.y(UX, UZ), UZ)] });
    expect(doc.alt!.length).toBeGreaterThan(0);
    const g = weltAufGrund(welt, doc.alt);
    expect(g.relief.y(UX, UZ)).toBeCloseTo(alt.y(UX, UZ), 9);
    for (const [dx, dz] of [[10, 0], [-10, 0], [0, 10], [0, -10]] as const) expect(g.relief.y(UX + dx, UZ + dz)).toBeCloseTo(alt.y(UX + dx, UZ + dz), 9);
    expect(g.relief.y(UX + 80, UZ)).toBe(neu.y(UX + 80, UZ));
    expect(anwenden(g.teile, g.blocker, doc).teile.find((t) => t.id === 'n1')!.pos[1]).toBeCloseTo(alt.y(UX, UZ), 3);
    // Gehen und Physik rechnen mit demselben Boden.
    const boden = weltColliders(g)[0] as { heights: Float32Array; x0: number; step: number; nx: number };
    const ix = Math.round((UX - boden.x0) / boden.step);
    const iz = Math.round((UZ - boden.x0) / boden.step);
    expect(boden.heights[ix + iz * (boden.nx + 1)]).toBeCloseTo(alt.y(boden.x0 + ix * boden.step, boden.x0 + iz * boden.step), 3);
    expect(standHoehe(g.relief, UX, UZ)).toBeCloseTo(alt.y(UX, UZ), 9);
  });

  it('nach dem Umbau Gebautes holt den alten Boden nicht zurück', () => {
    const r = setzen(leeresBau(WELT_ID, WELT_SEED), [kiste(UX, neu.y(UX, UZ), UZ), kiste(UX, neu.y(UX, UZ) + 6, UZ, 'n2')]);
    const doc = lesenAusText(schreiben(r.doc)!, WELT_ID, WELT_SEED).doc;
    expect(doc.alt).toBeUndefined();
    expect(weltAufGrund(welt, doc.alt).relief.y(UX, UZ)).toBe(neu.y(UX, UZ));
  });

  it('ein alter Geländeblock am Fluss behält seine Höhen, ein neuer bleibt neu', () => {
    const feld = new GelaendeFeld();
    for (let i = -3; i <= 3; i += 1) feld.setzeDelta(UX + i, UZ, 2, null);
    const gelaende = feld.zuDoc()!;
    const doc = liesAlt({ gelaende });
    const vorher = reliefMitFeld(alt, GelaendeFeld.ausDoc(gelaende));
    const nachher = reliefMitFeld(weltAufGrund(welt, doc.alt).relief, GelaendeFeld.ausDoc(doc.gelaende));
    for (let i = -8; i <= 8; i += 1) expect(nachher.y(UX + i, UZ)).toBeCloseTo(vorher.y(UX + i, UZ), 9);
    const frisch = lesenAusText(schreiben({ ...leeresBau(WELT_ID, WELT_SEED), gelaende })!, WELT_ID, WELT_SEED).doc;
    expect(frisch.alt).toBeUndefined();
  });

  it('Bauten fern vom Fluss bleiben unberührt', () => {
    const doc = liesAlt({ neu: [kiste(-30, 0, -30), kiste(470, 49.6, 640, 'n2')] });
    expect(doc.alt).toBeUndefined();
    const g = weltAufGrund(welt, doc.alt);
    expect(g.relief.y(UX, UZ)).toBe(neu.y(UX, UZ));
    expect(g.relief.ohneBruecke).toBeFalsy();
  });

  it('der Schutz übersteht Speichern, Einlesen und gemeinsames Bauen, ohne neu berechnet zu werden', () => {
    const doc = liesAlt({ neu: [kiste(UX, alt.y(UX, UZ), UZ)] });
    const mehr = setzen(doc, [kiste(-200, neu.y(-200, 302), 302)]).doc;
    for (const d of [lesenAusText(schreiben(mehr)!, WELT_ID, WELT_SEED).doc, zusammensetzen(zerlegen(mehr), WELT_ID, WELT_SEED)]) {
      expect([...d.alt!].sort()).toEqual([...doc.alt!].sort());
      expect(d.grund).toBe(2);
    }
  });

  it('beim gemeinsamen Bauen lässt sich der Schutz nur ergänzen', async () => {
    const daten = new Map<string, unknown>();
    const ablage: Ablage = {
      get: async (k) => daten.get(k),
      put: async (e) => void Object.entries(e).forEach(([k, v]) => daten.set(k, v)),
      delete: async (ks) => void ks.forEach((k) => daten.delete(k)),
      list: async (p) => new Map([...daten].filter(([k]) => k.startsWith(p))),
    };
    // Vorhandene Baustelle aus der Zeit davor: Der Schutz wird beim ersten Laden einmal ergänzt.
    daten.set('meta', { zaehler: 1 });
    daten.set('e:t:n1', kiste(UX, alt.y(UX, UZ), UZ));
    const site = new Baustelle(ablage, { sperren: [], jetzt: () => 1, hash: async (t) => t, zufall: () => 'x'.repeat(20), saat: async () => null });
    await site.laden();
    const stand = zusammensetzen(site.jetzigerStand, WELT_ID, WELT_SEED);
    expect(stand.alt!.length).toBeGreaterThan(0);
    const { id } = (await site.einladen('a'))!;
    const k = `h:${stand.alt![0]![0]},${stand.alt![0]![1]}`;
    const r = await site.baue(id, [{ k, v: null, alt: true }, { k: 'h:1,2', v: true, alt: null }]);
    expect(r.abgelehnt).toBeUndefined();
    expect(site.jetzigerStand.has(k)).toBe(true);
    expect(site.jetzigerStand.has('h:1,2')).toBe(true);
    const gesendet: VomBauer[] = [];
    const a = new Abgleich((m) => gesendet.push(m));
    a.baue([{ k: 'h:1,2', v: true, alt: null }]);
    a.zurueck();
    expect(gesendet).toHaveLength(1);
  });

  it('Bäume behalten ihre Kennungen, ohne Bau steht keiner im Wasser', () => {
    const baeume = welt.teile.filter((t) => t.from === 'wald');
    for (const t of baeume) expect(t.pos[1]).toBeGreaterThanOrEqual(-0.2);
    const amFluss = welt.basis.find((t) => t.from === 'wald' && alt.y(t.pos[0], t.pos[2]) - neu.y(t.pos[0], t.pos[2]) > 0.3)!;
    expect(amFluss).toBeDefined();
    const kennung = basisKennung(amFluss);
    const g = weltAufGrund(welt, undefined);
    expect(basisKennungen(g.teile)).toContain(kennung);
    const doc = { ...leeresBau(WELT_ID, WELT_SEED), weg: [kennung] };
    const r = anwenden(g.teile, g.blocker, doc);
    expect(r.verwaist).toEqual([]);
    expect(r.teile.some((t) => t.id === kennung)).toBe(false);
  });

  it('wer an der alten Brücke gebaut oder geändert hat, behält sie samt Damm', () => {
    const alte = alteBrueckenTeile();
    expect(alte.length).toBeGreaterThan(0);
    for (const doc of [liesAlt({ neu: [kiste(0, 0, 280)] }), liesAlt({ weg: [basisKennung(alte[0]!)] })]) {
      const g = weltAufGrund(welt, doc.alt);
      expect(g.relief.ohneBruecke).toBe(true);
      expect(g.relief.y(0, 280)).toBeCloseTo(0, 9);
      expect(standHoehe(g.relief, 0, 280)).toBeCloseTo(0, 9);
      expect(g.teile.some((t) => t.from === 'bruecke')).toBe(false);
      expect(anwenden(g.teile, g.blocker, doc).verwaist).toEqual([]);
      expect(weltColliders(g).some((c) => c.id.startsWith('bruecke'))).toBe(false);
    }
  });

  it('der Umbau schreibt keinen Eintrag, auch später nicht: der Schutz steht nur unter `schutz`', async () => {
    const eintraege = {
      'e:t:n1': kiste(UX, alt.y(UX, UZ), UZ),
      'e:t:n2': kiste(-30, 0, -30, 'n2'),
      // Schon vor dem Umbau gelöscht: braucht beim Laden keinen Schutz.
      'j:0000000000500:000000001': { k: 't:n3', v: null, alt: kiste(UX + 200, alt.y(UX + 200, UZ), UZ, 'n3'), p: 'e9', z: 500 },
    };
    const { daten, uhr, neu: neuStart, site } = baustelle({ meta: { zaehler: 1 }, ...eintraege });
    const speicher = () => JSON.stringify([...daten].filter(([k]) => k.startsWith('e:')).sort(([a], [b]) => (a < b ? -1 : 1)));
    const vorher = speicher();
    await site.laden();
    expect(speicher()).toBe(vorher);
    const zellen = schutz(site).sort();
    expect(zellen.length).toBeGreaterThan(0);
    expect((daten.get('schutz') as [number, number][]).map(([i, j]) => `h:${i},${j}`).sort()).toEqual(zellen);
    expect(site.alles().filter(([k]) => k.startsWith('h:'))).toHaveLength(zellen.length);

    // Neustart: derselbe Stand, ohne neu zu rechnen.
    const zweite = neuStart();
    await zweite.laden();
    expect(schutz(zweite).sort()).toEqual(zellen);
    expect(speicher()).toBe(vorher);

    // Bauen (auch mit dem Schutz selbst als Schritt), Sichern, Wiederherstellen, Zurücknehmen, Widerrufen.
    const ohneSchutzEintrag = () => expect([...daten.keys()].filter((k) => k.startsWith('e:h:'))).toEqual([]);
    const { id } = (await zweite.einladen('a'))!;
    uhr.z = 2000;
    await zweite.baue(id, [setze(zellen[0]!, true), setze(zellen[1]!, null, true), setze('t:n4', kiste(-60, 0, -30, 'n4'))]);
    ohneSchutzEintrag();
    const z = await zweite.sichere();
    expect((daten.get(`sd:${String(z).padStart(13, '0')}:0`) as [string, unknown][]).some(([k]) => k.startsWith('h:'))).toBe(false);
    uhr.z = 3000;
    expect(await zweite.wiederherstellen(z)).toBe(true);
    expect(schutz(zweite).sort()).toEqual(zellen);
    expect(speicher()).toBe(JSON.stringify([...JSON.parse(vorher), ['e:t:n4', kiste(-60, 0, -30, 'n4')]]));
    const r = await zweite.nimmZurueck(id, 0, 9000, false);
    expect(speicher()).toBe(vorher);
    await zweite.widerrufe(r.z!);
    ohneSchutzEintrag();
    expect(schutz(zweite).sort()).toEqual(zellen);

    // Eine Sicherung von vor dem Umbau: Was schon geschützt ist, wird auch dabei kein Eintrag.
    daten.set('s:0000000000600', { z: 600, anzahl: 1, teile: 1 });
    daten.set('sd:0000000000600:0', [['t:n1', eintraege['e:t:n1']]]);
    expect(await zweite.wiederherstellen(600)).toBe(true);
    ohneSchutzEintrag();
    expect(schutz(zweite).sort()).toEqual(zellen);

    // Hat der alte Code den Vermerk überschrieben, rechnet der neue noch einmal und behält den bisherigen Schutz.
    daten.delete('e:t:n1');
    daten.set('meta', { zaehler: 99 });
    const stand = speicher();
    const dritte = neuStart();
    await dritte.laden();
    expect(schutz(dritte).sort()).toEqual(zellen);
    expect(speicher()).toBe(stand);
  });

  it('eine Sicherung von vor dem Umbau kommt mit Schutz zurück', async () => {
    const { daten, uhr, site } = baustelle();
    await site.laden();
    daten.set('s:0000000000500', { z: 500, anzahl: 1, teile: 1 });
    daten.set('sd:0000000000500:0', [['t:n1', kiste(UX, alt.y(UX, UZ), UZ)]]);
    uhr.z = 2000;
    expect(await site.wiederherstellen(500)).toBe(true);
    expect(schutz(site).length).toBeGreaterThan(0);
    expect(daten.has(`e:${schutz(site)[0]}`)).toBe(true);
    // Eine neue Sicherung trägt den Stand des Bodens und bekommt nichts dazu.
    const b = baustelle();
    await b.site.laden();
    const { id } = (await b.site.einladen('a'))!;
    await b.site.baue(id, [setze('t:n1', kiste(UX, neu.y(UX, UZ), UZ))]);
    const z = await b.site.sichere();
    expect(await b.site.wiederherstellen(z)).toBe(true);
    expect(schutz(b.site)).toEqual([]);
  });

  it('Zurückgeholtes aus altem Verlauf bekommt Schutz', async () => {
    const teil = kiste(UX, alt.y(UX, UZ), UZ);
    const { uhr, site } = baustelle({
      meta: { zaehler: 1 },
      // Vor dem Umbau gelöscht: beim Umbau stand nichts da.
      'j:0000000000500:000000001': { k: 't:n1', v: null, alt: teil, p: 'e1', z: 500 },
    });
    await site.laden();
    expect(schutz(site)).toEqual([]);
    uhr.z = 2000;
    const r = await site.nimmZurueck('e1', 0, 900, false);
    expect(site.jetzigerStand.has('t:n1')).toBe(true);
    expect(schutz(site).length).toBeGreaterThan(0);
    for (const k of schutz(site)) expect(r.geaendert).toContain(k);
    // Widerrufen nimmt das Teil weg, der Schutz bleibt.
    await site.widerrufe(r.z!);
    expect(site.jetzigerStand.has('t:n1')).toBe(false);
    expect(schutz(site).length).toBeGreaterThan(0);
  });

  it('Zurücknehmen einer Person lässt den Schutz stehen', async () => {
    const { site } = baustelle();
    await site.laden();
    const { id } = (await site.einladen('a'))!;
    await site.baue(id, [setze('t:n1', kiste(UX, alt.y(UX, UZ), UZ)), setze('h:1,2', true)]);
    const r = await site.nimmZurueck(id, 0, 5000, false);
    expect(site.jetzigerStand.has('t:n1')).toBe(false);
    expect(site.jetzigerStand.has('h:1,2')).toBe(true);
    await site.widerrufe(r.z!);
    expect(site.jetzigerStand.has('h:1,2')).toBe(true);
  });

  it('alte Clients bekommen für Gebautes Schutz, neue nicht', async () => {
    const { site } = baustelle();
    await site.laden();
    const { id } = (await site.einladen('a'))!;
    await site.baue(id, [setze('t:n1', kiste(UX, neu.y(UX, UZ), UZ))], true);
    expect(schutz(site)).toEqual([]);
    const r = await site.baue(id, [setze('t:n2', kiste(UX, alt.y(UX, UZ), UZ, 'n2'))], false);
    expect(r.abgelehnt).toBeUndefined();
    expect(schutz(site).length).toBeGreaterThan(0);
    for (const k of schutz(site)) {
      expect(r.geaendert).toContain(k);
      expect(r.werte).toContainEqual([k, true]);
    }
    // Im selben Geländeblock zählt nur der geänderte Punkt, nicht das neu Geformte daneben.
    const b = baustelle();
    await b.site.laden();
    const p = (await b.site.einladen('a'))!;
    const c: [number, number] = [Math.floor(UX / 32), Math.floor(UZ / 32)];
    const block = (punkte: number[]) => {
      const leer = blockPunkte(null);
      for (const i of punkte) leer.h[i] = 8;
      return blockAusPunkten(c, leer.h, leer.b);
    };
    const i = UX - c[0] * 32 + (UZ - c[1] * 32) * 32;
    const k = `c:${c[0]},${c[1]}`;
    await b.site.baue(p.id, [setze(k, block([i]))], true);
    await b.site.baue(p.id, [setze(k, block([i]), block([i]))], false);
    expect(schutz(b.site)).toEqual([]);
    await b.site.baue(p.id, [setze(k, block([i, i + 1]), block([i]))], false);
    expect(schutz(b.site)).toHaveLength(1);
  });

  it('verschobene und ersetzte erzeugte Teile werden in voller Größe geschützt', () => {
    const basis = welt.basis;
    const ids = basisKennungen(basis);
    const groesse = (t: (typeof basis)[number]) => {
      const b = placementBox(t);
      // Gemessen wird nach Osten: Dort prüft der Test die Zellen (ein langer Steg nach Süden zählt nicht).
      return b.max[0] - b.min[0];
    };
    const i = basis.map(groesse).reduce((best, g, n, alle) => (g > alle[best]! ? n : best), 0);
    const breit = groesse(basis[i]!);
    expect(breit).toBeGreaterThan(10);
    const zellen = altBauZellen({ ...leeresBau(WELT_ID, WELT_SEED), bewegt: [{ id: ids[i]!, pos: [UX, alt.y(UX, UZ), UZ] }] }, WELT_SEED);
    const xs = zellen.map((z) => z[0] * 4);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(breit - 8);
    // Unbekannte Teile: großzügig.
    const fremd = altBauZellen({ ...leeresBau(WELT_ID, WELT_SEED), bewegt: [{ id: 'h:unbekannt', pos: [UX, 0, UZ] }] }, WELT_SEED).map((z) => z[0] * 4);
    expect(Math.max(...fremd) - Math.min(...fremd)).toBeGreaterThanOrEqual(28);
  });

  it('der Schutz zählt nicht gegen die Größe des Dokuments', () => {
    const viele: [number, number][] = Array.from({ length: 12_000 }, (_, n) => [-999 + (n % 100), -999 + Math.floor(n / 100)]);
    const leer = { ...leeresBau(WELT_ID, WELT_SEED), neu: [] as ReturnType<typeof kiste>[] };
    const laenge = JSON.stringify(kiste(0, 0, 0, 'n0000')).length + 1;
    leer.neu = Array.from({ length: Math.floor((LIMITS.zeichen - 200) / laenge) }, (_, n) => kiste(0, 0, 0, `n${String(n).padStart(4, '0')}`));
    const text = schreiben({ ...leer, alt: viele })!;
    expect(text.length).toBeGreaterThan(LIMITS.zeichen);
    expect(lesenAusText(text, WELT_ID, WELT_SEED).doc.alt).toHaveLength(12_000);
  });

  it('nach einem Speicherfehler lädt die Baustelle beim nächsten Mal', async () => {
    const { fehler, site } = baustelle({ meta: { zaehler: 1 }, 'e:t:n1': kiste(UX, alt.y(UX, UZ), UZ) });
    fehler.lesen = true;
    await expect(site.laden()).rejects.toThrow('Speicher weg');
    fehler.lesen = false;
    await site.laden();
    expect(site.jetzigerStand.has('t:n1')).toBe(true);
    expect(schutz(site).length).toBeGreaterThan(0);
  });
});

describe('Bestandsschutz auch für Bewohner, Wirkungen und Aufträge', () => {
  it('schützt ältere Dokumente, in denen nur so etwas am Fluss steht', () => {
    const p: [number, number, number] = [UX, alt.y(UX, UZ), UZ];
    for (const teil of <Parameters<typeof liesAlt>[0][]>[{ wirkungen: [{ id: 'e1', a: 'nebel', p, r: 8 }] }, { wesen: [{ id: 'l1', a: 'hase', p, r: 4, n: 2 }] }]) {
      expect(liesAlt(teil).alt?.length ?? 0).toBeGreaterThan(0);
    }
  });
});
