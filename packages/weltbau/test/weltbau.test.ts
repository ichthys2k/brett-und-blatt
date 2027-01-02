/*
 * Welt-Editor (#2116): Dokument über der erzeugten Welt Mutschelbach. Prüft Kennungen, Anwenden samt Blockern, Lesen
 * fremder Daten, Bearbeiten (Drehen stimmt mit der Darstellung überein), Hausbau, Hexkacheln und Straßenpinsel.
 */
import { placementBox, unionBox } from '@brett-und-blatt/kenney3d/light';
import { buildWelt, WELT_SEED } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import {
  HEX_ARTEN,
  LIMITS,
  anwenden,
  basisKennungen,
  dachFuer,
  drehenAuswahl,
  duplizieren,
  entfernen,
  festhalten,
  gruppeVon,
  gruppieren,
  haus,
  istGesperrt,
  hexTauschen,
  leeresBau,
  lesen,
  lesenAusText,
  neuerVerlauf,
  palette,
  platzHinweise,
  rasten,
  rueckgaengig,
  schreiben,
  setzen,
  skalieren,
  stempeln,
  strasseMalen,
  strasseWeg,
  vorlageAus,
  verschieben,
  wiederholen,
  zellenZwischen,
  zuruecksetzen,
  type AufgeloestesTeil,
  type WeltBau,
} from '../src';

const welt = buildWelt(WELT_SEED);
const leer = leeresBau('mutschelbach', WELT_SEED);
const angewendet = (doc: WeltBau) => anwenden(welt.teile, welt.blocker, doc);

describe('Kennungen und Anwenden', () => {
  it('vergibt eindeutige, stabile Kennungen', () => {
    const a = basisKennungen(welt.teile);
    const b = basisKennungen(buildWelt(WELT_SEED).teile);
    expect(new Set(a).size).toBe(a.length);
    expect(a).toEqual(b);
  });

  it('leeres Dokument ändert nichts', () => {
    const r = angewendet(leer);
    expect(r.teile.length).toBe(welt.teile.length);
    expect(r.blocker).toEqual(welt.blocker);
    expect(r.verwaist).toEqual([]);
  });

  it('Haus entfernen nimmt Teil und Blocker weg, Zurücksetzen holt beides zurück', () => {
    const r0 = angewendet(leer);
    const haus0 = r0.teile.find((t) => t.from.startsWith('haus-') && t.solid)!;
    const doc = entfernen(leer, [haus0]);
    const r1 = angewendet(doc);
    expect(r1.teile.length).toBe(r0.teile.length - 1);
    expect(r1.blocker.length).toBeLessThan(r0.blocker.length);
    const r2 = angewendet(zuruecksetzen(doc, [haus0.id]));
    expect(r2.teile.length).toBe(r0.teile.length);
    expect(r2.blocker.length).toBe(r0.blocker.length);
  });

  it('verschobenes festes Teil bekommt einen Blocker an neuer Stelle', () => {
    const r0 = angewendet(leer);
    const wand = r0.teile.find((t) => t.solid && t.from === 'stadtmauer')!;
    const doc = verschieben(leer, [wand], 4.8, 0, 0);
    const r1 = angewendet(doc);
    const box = placementBox({ ...wand, pos: [wand.pos[0] + 4.8, wand.pos[1], wand.pos[2]] });
    expect(r1.blocker.some((b) => Math.abs(b.x0 - box.min[0]) < 0.01 && Math.abs(b.z0 - box.min[2]) < 0.01)).toBe(true);
    expect(r1.blocker.length).toBe(r0.blocker.length);
  });

  it('meldet Kennungen, die es in der Welt nicht gibt', () => {
    const doc: WeltBau = { ...leer, weg: ['h:00000000'], bewegt: [{ id: 'h:ffffffff', pos: [1, 0, 1] }] };
    expect(angewendet(doc).verwaist.sort()).toEqual(['h:00000000', 'h:ffffffff']);
  });
});

describe('Setzen und Bearbeiten', () => {
  const spec = { kit: 'fantasy-town-kit', model: 'wall-block', pos: [0, 0, 0] as [number, number, number], rotY: 0 as const, scale: 2.4, solid: true };

  it('setzt, dupliziert und entfernt eigene Teile', () => {
    const a = setzen(leer, [spec, { ...spec, pos: [2.4, 0, 0] }]);
    expect(a.ids).toEqual(['n1', 'n2']);
    const r = angewendet(a.doc);
    const eigene = r.teile.filter((t) => t.neuImDokument);
    expect(eigene.length).toBe(2);
    const b = duplizieren(a.doc, eigene, 0, 4.8);
    expect(b.doc.neu.length).toBe(4);
    const c = entfernen(b.doc, angewendet(b.doc).teile.filter((t) => t.neuImDokument && t.pos[2] > 1));
    expect(c.neu.length).toBe(2);
  });

  it('Obergrenze für neue Teile', () => {
    const viele = Array.from({ length: LIMITS.neu + 5 }, (_, i) => ({ ...spec, pos: [(i % 50) * 2.4, 0, Math.floor(i / 50) * 2.4] as [number, number, number] }));
    const r = setzen(leer, viele);
    expect(r.doc.neu.length).toBe(LIMITS.neu);
    expect(r.voll).toBe(true);
  });

  it('Drehen um 90° stimmt mit der Box-Rechnung der Darstellung überein', () => {
    const lang = { kit: 'fantasy-town-kit', model: 'wall-block', pos: [0, 0, 0] as [number, number, number], rotY: 0 as const, scale: [4.8, 3, 2.4] as [number, number, number], solid: true };
    const b = { ...lang, pos: [7.2, 0, 0] as [number, number, number] };
    const doc0 = setzen(leer, [lang, b]).doc;
    const sel = angewendet(doc0).teile.filter((t) => t.neuImDokument);
    const vorher = unionBox(sel.map((t) => placementBox(t)))!;
    const doc1 = drehenAuswahl(doc0, sel, 90);
    const nachher = unionBox(angewendet(doc1).teile.filter((t) => t.neuImDokument).map((t) => placementBox(t)))!;
    // Vier Drehungen ergeben wieder den Ausgangszustand; eine Drehung vertauscht Breite und Tiefe um die Mitte.
    const breite = (box: typeof vorher, k: 0 | 2) => box.max[k] - box.min[k];
    expect(breite(nachher, 0)).toBeCloseTo(breite(vorher, 2), 2);
    expect(breite(nachher, 2)).toBeCloseTo(breite(vorher, 0), 2);
    let doc = doc0;
    for (let i = 0; i < 4; i += 1) doc = drehenAuswahl(doc, angewendet(doc).teile.filter((t) => t.neuImDokument), 90, [3.6, 0]);
    expect(doc.neu.map((t) => t.pos)).toEqual(doc0.neu.map((t) => t.pos));
    expect(doc.neu.map((t) => t.rotY)).toEqual(doc0.neu.map((t) => t.rotY));
  });

  it('skaliert innerhalb der Grenzen', () => {
    const doc = setzen(leer, [spec]).doc;
    const sel = angewendet(doc).teile.filter((t) => t.neuImDokument);
    expect(skalieren(doc, sel, 1e9).neu[0]!.scale).toBe(LIMITS.scaleMax);
  });

  it('Gruppen: Zusammenfassen, Auswahl entfernt Mitglieder aus der Gruppe', () => {
    const doc = setzen(leer, [spec, { ...spec, pos: [2.4, 0, 0] }, { ...spec, pos: [4.8, 0, 0] }]).doc;
    const sel = angewendet(doc).teile.filter((t) => t.neuImDokument);
    const g = gruppieren(doc, sel, 'Mein Haus');
    expect(g.gruppen).toHaveLength(1);
    const ohne = entfernen(g, [sel[0]!]);
    expect(ohne.gruppen[0]!.teile).toHaveLength(2);
  });
});

describe('Bauwerke der Stadt', () => {
  it('ein erzeugtes Haus wird als Ganzes gewählt und entfernt', () => {
    const r = angewendet(leer);
    const dach = r.teile.find((t) => t.from.startsWith('haus-') && t.model === 'roof-high')!;
    const alle = gruppeVon(leer, r.teile, dach);
    expect(alle.length).toBeGreaterThan(3);
    expect(alle.every((t) => t.from === dach.from)).toBe(true);
    const ohne = angewendet(entfernen(leer, alle));
    expect(ohne.teile.some((t) => t.from === dach.from)).toBe(false);
    // Mauerteile sind kein Bauwerk: einzeln wählen.
    const wand = r.teile.find((t) => t.from === 'stadtmauer')!;
    expect(gruppeVon(leer, r.teile, wand)).toEqual([wand]);
  });
});

describe('Rückgängig', () => {
  it('geht Schritt für Schritt zurück und wieder vor', () => {
    let v = neuerVerlauf(leer);
    const a = setzen(leer, [{ kit: 'fantasy-town-kit', model: 'lantern', pos: [0, 0, 0], rotY: 0 }]).doc;
    v = festhalten(v, a);
    expect(v.jetzt.neu).toHaveLength(1);
    v = rueckgaengig(v);
    expect(v.jetzt.neu).toHaveLength(0);
    v = wiederholen(v);
    expect(v.jetzt.neu).toHaveLength(1);
    expect(festhalten(v, v.jetzt)).toBe(v);
  });
});

describe('Lesen fremder Daten', () => {
  const ok = { kit: 'fantasy-town-kit', model: 'lantern', pos: [1, 0, 2], rotY: 90 };
  it('übernimmt Gültiges und verwirft Ungültiges, ohne zu werfen', () => {
    const daten = {
      v: 1,
      welt: 'mutschelbach',
      basis: WELT_SEED,
      neu: [
        { id: 'n1', ...ok },
        { id: 'n1', ...ok },
        { id: 'n2', ...ok, model: 'gibt-es-nicht' },
        { id: 'n3', ...ok, pos: [99999, 0, 0] },
        { id: 'n4', ...ok, scale: 1e6 },
        { id: '../x', ...ok },
        { id: 'n5', ...ok, rotY: 450 },
      ],
      weg: ['h:abc', 5, 'h:abc'],
      bewegt: [{ id: 'h:1', pos: [1, 0, 1] }, { id: 'h:2', pos: 'x' }],
      gruppen: [{ id: 'g1', name: 'A', teile: ['n1'] }, { id: 'g2', name: '', teile: ['n1'] }],
    };
    const { doc, verworfen } = lesen(daten, 'mutschelbach', WELT_SEED);
    expect(doc.neu.map((t) => t.id)).toEqual(['n1', 'n5']);
    expect(doc.neu[1]!.rotY).toBe(90);
    expect(doc.weg).toEqual(['h:abc']);
    expect(doc.bewegt.map((b) => b.id)).toEqual(['h:1']);
    expect(doc.gruppen).toHaveLength(1);
    expect(verworfen).toBeGreaterThanOrEqual(6);
  });

  it('falsche Welt, falsche Version und kaputter Text ergeben ein leeres Dokument', () => {
    expect(lesen({ v: 2, welt: 'mutschelbach' }, 'mutschelbach', 'x').doc.neu).toEqual([]);
    expect(lesen({ v: 1, welt: 'dorf', neu: [{ id: 'n1', ...ok }] }, 'mutschelbach', 'x').doc.neu).toEqual([]);
    expect(lesenAusText('{kaputt', 'mutschelbach', 'x').doc.neu).toEqual([]);
    expect(lesenAusText('x'.repeat(LIMITS.zeichen + 1), 'mutschelbach', 'x').doc.neu).toEqual([]);
  });

  it('Schreiben und Lesen sind umkehrbar', () => {
    const doc = setzen(leer, [{ kit: 'fantasy-town-kit', model: 'lantern', pos: [1, 0, 2], rotY: 90, scale: 2.4 }]).doc;
    const text = schreiben(doc)!;
    expect(lesenAusText(text, 'mutschelbach', WELT_SEED).doc).toEqual(doc);
  });
});

describe('Regeln und Palette', () => {
  it('Hinweise: außerhalb ist hart, Sperre und Überschneidung sind weich', () => {
    const ctx = { sperren: [{ x0: 0, z0: 0, x1: 5, z1: 5, name: 'Tor' }], blocker: [{ x0: 10, z0: 10, x1: 14, z1: 14, from: 'x' }] };
    expect(platzHinweise({ x0: 2000, z0: 0, x1: 2002, z1: 2 }, true, ctx)[0]!.art).toBe('hart');
    expect(platzHinweise({ x0: 1, z0: 1, x1: 3, z1: 3 }, true, ctx)[0]!.text).toContain('Tor');
    expect(platzHinweise({ x0: 11, z0: 11, x1: 13, z1: 13 }, true, ctx)[0]!.text).toContain('Überschneidet');
    expect(platzHinweise({ x0: 1, z0: 1, x1: 3, z1: 3 }, false, ctx)).toEqual([]);
  });

  it('Raster rastet', () => {
    expect(rasten(3.5, 2.4)).toBeCloseTo(2.4);
    expect(rasten(3.7, 0)).toBe(3.7);
  });

  it('Palette hat nur bekannte Modelle, mit Natur und ohne Figuren', () => {
    const p = palette();
    expect(p.length).toBeGreaterThan(5);
    const kits = new Set(p.flatMap((k) => k.eintraege.map((e) => e.kit)));
    expect(kits.has('nature-kit')).toBe(true);
    expect(kits.has('mini-characters')).toBe(false);
    expect(kits.has('fantasy-town-kit')).toBe(true);
  });
});

describe('Hausbau', () => {
  it('Haus aus Grundriss: bekannte Modelle, Block fest, Tür auf der gewählten Seite', () => {
    const teile = haus({ x: 0, z: 0, breite: 3, tiefe: 2, etagen: 2, tuer: 's', stil: 'verputzt', dach: 'satteldach', kamin: true });
    expect(teile.filter((t) => t.solid)).toHaveLength(1);
    expect(teile.filter((t) => t.model === 'wall-doorway-round')).toHaveLength(1);
    expect(teile.filter((t) => t.model === 'roof-high')).toHaveLength(2);
    const tuer = teile.find((t) => t.model === 'wall-doorway-round')!;
    expect(tuer.pos[2]).toBeGreaterThan(0);
    expect(haus({ x: 0, z: 0, breite: 2, tiefe: 2, etagen: 1, tuer: 'n', stil: 'holz', dach: 'keins', kamin: true }).some((t) => t.model === 'chimney')).toBe(false);
  });

  it('Vorlage gespiegelt stempeln: Plätze und Blickrichtung links/rechts vertauscht, Vorlage unverändert', () => {
    const v = { id: 'v', name: 'V', teile: [{ kit: 'fantasy-town-kit', model: 'wall', pos: [2, 0, 1] as [number, number, number], rotY: 0 as const }] };
    expect(stempeln(v, 10, 10, 0, true)[0]).toMatchObject({ pos: [8, 0, 11], rotY: 180 });
    expect(stempeln(v, 10, 10, 0)[0]).toMatchObject({ pos: [12, 0, 11], rotY: 0 });
    expect(v.teile[0]!.pos).toEqual([2, 0, 1]);
  });

  it('Dach über Auswahl und Vorlage stempeln', () => {
    const doc = setzen(leer, haus({ x: 0, z: 0, breite: 3, tiefe: 3, etagen: 1, tuer: 's', stil: 'holz', dach: 'keins', kamin: false })).doc;
    const sel = angewendet(doc).teile.filter((t) => t.neuImDokument);
    const dach = dachFuer(sel);
    expect(dach).toHaveLength(2);
    const v = vorlageAus(sel, 'Hütte', 'v1')!;
    const a = stempeln(v, 24, 0, 0);
    const b = stempeln(v, 24, 0, 1);
    expect(a).toHaveLength(sel.length);
    expect(b[0]!.rotY).toBe(((v.teile[0]!.rotY + 90) % 360) as 0 | 90 | 180 | 270);
  });
});

describe('Hexkacheln und Straßen', () => {
  it('Kachel tauschen: Höhe und Festigkeit passen zur Art', () => {
    // Seit dem Gelände-Umbau erzeugt Mutschelbach keine Wiesenkacheln mehr; die Kachel wird für den Test von Hand beschrieben.
    const kachel = { ...(angewendet(leer).teile[0] as AufgeloestesTeil), kit: 'hexagon-kit', model: 'grass', pos: [0, -2, 0], scale: [40, 10, 40] } as AufgeloestesTeil;
    const a = hexTauschen(kachel, 'stone-mountain')!;
    expect(a.model).toBe('stone-mountain');
    expect(a.solid).toBe(true);
    const gras = hexTauschen(kachel, 'grass')!;
    // Gleiche Art ergibt dasselbe Maß wie die erzeugte Kachel (Wiese: oben 0).
    expect(gras.scale).toEqual(kachel.scale);
    expect(hexTauschen({ ...kachel, kit: 'fantasy-town-kit' }, 'grass')).toBeNull();
    expect(HEX_ARTEN.length).toBeGreaterThan(5);
  });

  it('Straßenpinsel setzt nur auf freie Zellen und nimmt sie wieder weg', () => {
    const teile = angewendet(leer).teile;
    const zellen = zellenZwischen([30, 30], [34, 30]);
    expect(zellen).toHaveLength(5);
    const neu = strasseMalen(teile, zellen);
    expect(neu).toHaveLength(5);
    const doc = setzen(leer, neu).doc;
    const nach = angewendet(doc).teile;
    expect(strasseMalen(nach, zellen)).toHaveLength(0);
    expect(strasseWeg(nach, zellen)).toHaveLength(5);
    // Auf der Hauptstraße (Zelle 0, 5) liegt schon Pflaster.
    expect(strasseMalen(teile, [[0, 5]])).toHaveLength(0);
  });
});

describe('gesperrte Teile', () => {
  it('Spieltische sind gesperrt', () => {
    expect(istGesperrt({ from: 'spielort-stadt-schach-tisch' })).toBe(true);
    expect(istGesperrt({ from: 'spielortx' })).toBe(false);
  });

  it('die Brücke in Mutschelbach lässt sich weder löschen noch verschieben, das Dokument bleibt gültig', () => {
    const vorher = anwenden(welt.teile, welt.blocker, leer);
    const bruecke = vorher.teile.filter(istGesperrt);
    expect(bruecke.length).toBeGreaterThan(10);
    const weg = entfernen(leer, bruecke);
    const verschoben = verschieben(leer, bruecke, 5, 1, 5);
    for (const doc of [weg, verschoben]) {
      const nachher = anwenden(welt.teile, welt.blocker, doc);
      expect(nachher.teile.filter(istGesperrt)).toEqual(bruecke);
      expect(nachher.verwaist).toEqual([]);
    }
  });
});
