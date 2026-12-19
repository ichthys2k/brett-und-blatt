import { STREAMING_VOXEL_WORLD_BOUNDS, VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { STELLEN } from '../src/angeln';
import { FEUER, SITZE, TAFEL } from '../src/platz';
import {
  BAHN,
  BAHN_MITTE_Z,
  ERGEBNIS_MS,
  MAX_LAUF_MS,
  RICHTZEIT_MS,
  START_X,
  STOSS_FAKTOR,
  ZIEL_X,
  hindernisse,
  nahBeiParcours,
  parcoursAnsicht,
  parcoursAnsichtKey,
  parcoursEnabled,
  parcoursErgebnisText,
  parcoursLesen,
  parcoursSchritt,
  parcoursSterne,
  parcoursStart,
  parcoursText,
  parcoursTreffer,
  sekunden,
} from '../src/parcours';
import { DEFAULT_KLOETZCHEN_SEED } from '../src/storage';

describe('Parcours-Kurzstrecke (#2047)', () => {
  it('liegt auf ebenem, freiem Boden im Startgelände', () => {
    const grid = new VoxelWorldGrid(DEFAULT_KLOETZCHEN_SEED, STREAMING_VOXEL_WORLD_BOUNDS);
    const r = parcoursLesen(grid);
    expect(r).not.toBeNull();
    expect(r).not.toBe('fehlt');
  });

  it('liegt weit von Sitzen, Feuer, Tafel, Angelstellen und dem Startpunkt', () => {
    const naechster = (x: number, z: number): number => {
      const cx = Math.max(BAHN.x0, Math.min(BAHN.x1, x));
      const cz = Math.max(BAHN.z0, Math.min(BAHN.z1, z));
      return Math.hypot(x - cx, z - cz);
    };
    for (const s of SITZE) expect(naechster(s.x, s.z)).toBeGreaterThan(3);
    expect(naechster(FEUER.x, FEUER.z)).toBeGreaterThan(3);
    expect(naechster(TAFEL.x, TAFEL.z)).toBeGreaterThan(3);
    for (const st of STELLEN) expect(naechster(st.x, st.z)).toBeGreaterThan(3);
    expect(naechster(8.5, 8.5)).toBeGreaterThan(3);
  });

  it('hat wenige Hindernisse, alle in der Bahn zwischen Start und Ziel', () => {
    const h = hindernisse(10);
    expect(h.sweepers.length + h.pistons.length).toBeLessThanOrEqual(4);
    for (const s of [...h.sweepers, ...h.pistons]) {
      expect(s.x).toBeGreaterThan(START_X + 1);
      expect(s.x).toBeLessThan(ZIEL_X - 1);
    }
    for (const sw of h.sweepers) {
      expect(sw.z).toBe(BAHN_MITTE_Z);
      expect(sw.z - sw.length / 2).toBeGreaterThanOrEqual(BAHN.z0);
      expect(sw.z + sw.length / 2).toBeLessThanOrEqual(BAHN.z1);
    }
    expect(hindernisse(10)).toBe(h);
  });

  it('rechnet die Hindernisse ohne Zufall: gleiche Zeit, gleiche Treffer', () => {
    const a: unknown[] = [];
    const b: unknown[] = [];
    for (let t = 0; t < 30_000; t += 250) {
      a.push(parcoursTreffer([24.2 + 1, 10, BAHN_MITTE_Z], t, 10));
      b.push(parcoursTreffer([24.2 + 1, 10, BAHN_MITTE_Z], t, 10));
    }
    expect(a).toEqual(b);
    expect(a.some((x) => x !== null)).toBe(true);
    expect(a.some((x) => x === null)).toBe(true);
  });

  it('stößt freundlich und überspringbar', () => {
    const sw = hindernisse(10).sweepers[0]!;
    let treffer = null;
    for (let t = 0; t < sw.periodMs && !treffer; t += 50) treffer = parcoursTreffer([sw.x + 1, 10, sw.z], t, 10);
    expect(treffer).not.toBeNull();
    expect(treffer!.strength).toBeCloseTo(7 * STOSS_FAKTOR, 6);
    // Wer hoch genug springt, wird vom Balken nicht erfasst.
    for (let t = 0; t < sw.periodMs; t += 50) {
      const oben = parcoursTreffer([sw.x + 1, 10 + sw.height + 0.05, sw.z], t, 10);
      expect(oben?.by).not.toBe(sw.id);
    }
  });

  it('Lauf: Start, Ziel mit Zeit, Abbruch beim Verlassen, Rücksetzen nach dem Ergebnis', () => {
    let l = parcoursStart();
    expect(parcoursSchritt(l, START_X - 3, BAHN_MITTE_Z, 0).ereignis).toBeNull();
    let r = parcoursSchritt(l, START_X + 0.3, BAHN_MITTE_Z, 1000);
    expect(r.ereignis).toBe('start');
    l = r.lauf;
    expect(l.phase).toBe('unterwegs');
    expect(parcoursSchritt(l, 26, BAHN_MITTE_Z, 4000).ereignis).toBeNull();
    r = parcoursSchritt(l, ZIEL_X + 0.2, BAHN_MITTE_Z, 13_400);
    expect(r.ereignis).toBe('ziel');
    expect(r.lauf.zeitMs).toBe(12_400);
    const fertig = r.lauf;
    expect(parcoursSchritt(fertig, ZIEL_X + 1, BAHN_MITTE_Z, 13_400 + ERGEBNIS_MS - 1).lauf.phase).toBe('geschafft');
    expect(parcoursSchritt(fertig, ZIEL_X + 1, BAHN_MITTE_Z, 13_400 + ERGEBNIS_MS).lauf.phase).toBe('bereit');
    // Seitlich weglaufen bricht ab, Zurücktreten setzt zurück, zu lange dauert nicht ewig.
    expect(parcoursSchritt(l, 26, BAHN.z1 + 4, 3000).ereignis).toBe('abbruch');
    expect(parcoursSchritt(l, START_X - 0.5, BAHN_MITTE_Z, 3000).ereignis).toBe('zurueck');
    expect(parcoursSchritt(l, 26, BAHN_MITTE_Z, 1000 + MAX_LAUF_MS + 1).ereignis).toBe('abbruch');
  });

  it('Sterne nur gegen die Richtzeit der Strecke', () => {
    expect(parcoursSterne(RICHTZEIT_MS)).toBe(3);
    expect(parcoursSterne(RICHTZEIT_MS * 1.3)).toBe(2);
    expect(parcoursSterne(RICHTZEIT_MS * 3)).toBe(1);
  });

  it('Texte sind fest und zeigen nur die eigene Zeit', () => {
    expect(sekunden(12_449)).toBe('12,4');
    expect(parcoursErgebnisText(12_449, 2, null, false)).toBe('Geschafft in 12,4 s – 2 Sterne.');
    expect(parcoursErgebnisText(9_900, 3, 12_000, true)).toContain('Neue eigene Bestzeit');
    expect(parcoursErgebnisText(15_000, 1, 12_000, false)).toContain('Deine beste Zeit: 12,0 s');
    const l = { phase: 'unterwegs' as const, startAm: 1000, zielAm: null, zeitMs: null };
    const a = parcoursAnsicht(l, 4500, null);
    expect(a.sek).toBe(3);
    expect(parcoursText(a)).toContain('3 s');
    expect(parcoursAnsichtKey(a)).not.toBe(parcoursAnsichtKey(parcoursAnsicht(l, 5200, null)));
    // Ohne Ergebnis und im Bereit-Zustand steht nie etwas Personenbezogenes.
    expect(parcoursText(parcoursAnsicht(parcoursStart(), 0, 'x'))).not.toContain('x');
  });

  it('Nähe zur Bahn und Rückschalter', () => {
    expect(nahBeiParcours(26, 5)).toBe(true);
    expect(nahBeiParcours(8.5, 8.5)).toBe(false);
    expect(parcoursEnabled('?parcours=0')).toBe(false);
    expect(parcoursEnabled('?x=1&parcours=aus')).toBe(false);
    expect(parcoursEnabled('?parcours=1')).toBe(true);
    expect(parcoursEnabled('')).toBe(true);
  });
});
