import { VORLAGEN, entferne, griffe, lesen, setze, verschiebe } from '@brett-und-blatt/tisch3d';
import { describe, expect, it } from 'vitest';

describe('Kulissenmodus', () => {
  it('jede Vorlage übersteht Speichern und Einlesen', () => {
    for (const v of VORLAGEN) {
      const doc = v.doc();
      expect(griffe(lesen(JSON.parse(JSON.stringify(doc)))!).length, v.id).toBe(griffe(doc).length);
    }
  });

  it('setzt, verschiebt und löscht, ohne das Brett zu verbauen', () => {
    const leer = VORLAGEN.find((v) => v.id === 'wiese')!.doc();
    const gesetzt = setze(leer, 'muehle', 0, 0);
    const [g] = griffe(gesetzt.doc);
    expect(Math.hypot(g!.x, g!.z)).toBeGreaterThanOrEqual(leer.gelaende.frei);
    const vorn = griffe(verschiebe(gesetzt.doc, gesetzt.ref!, 3, 30))[0]!;
    expect(vorn.z).toBeLessThanOrEqual(0);
    expect(griffe(entferne(gesetzt.doc, gesetzt.ref!))).toHaveLength(0);
    expect(griffe(leer)).toHaveLength(0);
  });

  it('nimmt aus fremden Dateien nur Bekanntes mit gedeckelten Zahlen', () => {
    expect(lesen({ v: 2 })).toBeNull();
    expect(lesen('unsinn')).toBeNull();
    const d = lesen({ v: 1, tiere: [{ art: 'animal-cow', anzahl: 999, x: 1e9 }, { art: '../x' }], streu: [{ modelle: ['fremd/ding'], anzahl: 5 }], gras: { anzahl: 1e9, farbe: 'url(x)' } })!;
    expect(d.tiere).toHaveLength(1);
    expect(d.tiere[0]).toMatchObject({ anzahl: 4, x: 60 });
    expect(d.streu).toHaveLength(0);
    expect(d.gras.anzahl).toBe(1600);
    expect(d.gras.farbe).toMatch(/^#/);
  });
});
