import { describe, expect, it, vi } from 'vitest';
import { AM_ZIEL, WARTE_AB, schritt, planeStrecke, starte, zwischenziel, type Fuehrung, type Punkt } from '../src/fuehrung';
import { kartenEintraege } from '../src/karte/namen';
import { STADT_R } from '../src/spec';
import { wegZiele } from '../src/wegweiser';
import { holeSpielWelt } from '../src/welt';

// Ziele und Wege der alten Stadt.
vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=alt' } });
});

const welt = holeSpielWelt();
const abstand = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Die Figur geht dem Begleiter mit gleichem Tempo nach. */
function geheNach(von: Punkt, ziel: Punkt, sekunden: number): { f: Fuehrung; figur: Punkt } {
  let figur = von;
  let f = starte(welt, figur, ziel);
  const dt = 0.1;
  for (let t = 0; t < sekunden && !f.da; t += dt) {
    f = schritt(welt, f, figur, ziel, dt, 5);
    const d = abstand(figur, f.pos);
    if (d > 2) figur = [figur[0] + ((f.pos[0] - figur[0]) / d) * 0.5, figur[1] + ((f.pos[1] - figur[1]) / d) * 0.5];
  }
  return { f, figur };
}

describe('Führung', () => {
  const ziele = new Map(wegZiele(welt).map((z) => [z.id, [z.x, z.z] as Punkt]));

  it('wartet, wenn man zurückbleibt', () => {
    let f = starte(welt, [0, -9], ziele.get('viertel-brettgasse')!);
    for (let i = 0; i < 200; i += 1) f = schritt(welt, f, [0, -9], ziele.get('viertel-brettgasse')!, 0.1, 5);
    expect(f.wartet).toBe(true);
    expect(abstand(f.pos, [0, -9])).toBeLessThan(WARTE_AB + 1);
  });

  it.each(['viertel-brettgasse', 'viertel-gelehrte', 'viertel-abenteuer', 'viertel-kirche', 'ort-rathaus', 'ort-laden', 'portal-bibliothek', 'minigolf', 'feldflur', 'land-echaz-auen', 'land-buchenwald'])('führt vom Markt bis %s', (id) => {
    const ziel = ziele.get(id)!;
    const { f } = geheNach([0, -9], ziel, 200);
    expect(abstand(f.pos, ziel)).toBeLessThanOrEqual(AM_ZIEL + 2);
  });

  it.each(['land-savanne', 'land-regenwald', 'land-wueste'])('führt durch den Pass bis %s', (id) => {
    const ziel = ziele.get(id)!;
    let hier: Punkt = [0, -9];
    for (let i = 0; i < 300 && abstand(hier, ziel) > AM_ZIEL; i += 1) {
      const strecke = planeStrecke(welt, hier, zwischenziel(hier, ziel));
      expect(strecke.length, `${id} bei ${hier.map(Math.round).join(',')}`).toBeGreaterThan(0);
      hier = strecke[strecke.length - 1]!;
    }
    expect(abstand(hier, ziel)).toBeLessThanOrEqual(AM_ZIEL);
  });

  it('geht von drinnen durch ein Tor hinaus', () => {
    const z = zwischenziel([0, 0], [0, 300]);
    expect(z[1]).toBeGreaterThan(STADT_R);
    expect(Math.abs(z[0])).toBeLessThan(1);
  });

  it('kennt die Spiele der Karte', () => {
    expect(kartenEintraege(welt).some((e) => e.id.startsWith('portal-'))).toBe(true);
  });

  // Die Ansicht fragt bei jedem Neuzeichnen; die Suche nach den Plätzen darf je Welt nur einmal laufen.
  it('sucht die Plätze der Orte je Welt nur einmal', () => {
    expect(kartenEintraege(welt)).toBe(kartenEintraege(welt));
    expect(kartenEintraege({ ...welt })).not.toBe(kartenEintraege(welt));
  });
});
