import { describe, expect, it } from 'vitest';
import { MARKET_SQUARE_BUILDINGS, flickerIntensity, vrTablePosition } from '../src/arenas';
import { selectModelUrl } from '../src/figures/FigureModel';
import { getFigureModel } from '../src/figures/catalog';

describe('3D-Dame-Arena „Brezelbach bei Abendlicht“ (#1482)', () => {
  it('moduliert Laternen-Flackern sanft um die Grundhelligkeit', () => {
    const samples = Array.from({ length: 40 }, (_, i) => flickerIntensity(0.85, i * 0.25, 1.2));
    expect(Math.min(...samples)).toBeGreaterThan(0.7);
    expect(Math.max(...samples)).toBeLessThan(1.0);
    expect(new Set(samples.map((n) => n.toFixed(3))).size).toBeGreaterThan(10);
  });

  it('stellt alle 13 3D-Arena-Modelle (Requisiten, Marktplatz-Gebäude, Bäume, Büsche & Kisten) ungefärbt im Katalog bereit', () => {
    for (const key of [
      'arena.laterne',
      'arena.fass',
      'arena.rabe',
      'arena.pfeiler',
      'arena.haus-taverne',
      'arena.haus-giebel',
      'arena.haus-laden',
      'arena.haus-turm',
      'arena.marktstand',
      'arena.brunnen',
      'arena.baum',
      'arena.busch',
      'arena.kisten',
    ]) {
      const spec = getFigureModel(key);
      expect(spec, key).not.toBeNull();
      expect(spec!.tintable).toBe(false);
      expect(spec!.sizeKb).toBeLessThanOrEqual(150);
    }
  });

  it('stellt modulare Marktplatz-Gebäude, Bäume, Büsche & Utensilien kompakt ums Brett auf und hält Brett & Kameragasse frei', () => {
    const kinds = new Set(MARKET_SQUARE_BUILDINGS.map((b) => b.kind));
    expect(kinds).toEqual(
      new Set(['haus-taverne', 'haus-giebel', 'haus-laden', 'haus-turm', 'marktstand', 'brunnen', 'baum', 'busch', 'kisten']),
    );
    expect(MARKET_SQUARE_BUILDINGS.length).toBeGreaterThanOrEqual(30);
    for (const b of MARKET_SQUARE_BUILDINGS) {
      const [x, , z] = b.position;
      const dist = Math.hypot(x, z);
      // Kein Objekt steht auf dem Damebrett oder den Steinschalen
      expect(dist).toBeGreaterThan(0.35);
      // Alles steht sehr gedrängt im Dota-Underlords-Diorama-Ring
      expect(dist).toBeLessThan(0.72);
      // Vordere Kamerasichtlinie bleibt frei von hohen Dächern
      if (z > 0.4 && b.height > 0.12) expect(Math.abs(x)).toBeGreaterThan(0.32);
    }
  });

  it('passt alle 36 Objekte für VR innerhalb des Tavernentischs (r = 0,62 m) ein und nutzt LOD1', () => {
    for (const b of MARKET_SQUARE_BUILDINGS) {
      const [vx, vy, vz] = vrTablePosition(b.position);
      const dist = Math.hypot(vx, vz);
      expect(dist).toBeGreaterThanOrEqual(0.36);
      expect(dist).toBeLessThanOrEqual(0.55);
      expect(vy).toBeGreaterThanOrEqual(0);
      const spec = getFigureModel(`arena.${b.kind}`);
      expect(spec?.lod1Url).toBeTruthy();
      expect(selectModelUrl(spec!, true)).toBe(spec!.lod1Url);
      expect(selectModelUrl(spec!, false)).toBe(spec!.url);
    }
  });
});
