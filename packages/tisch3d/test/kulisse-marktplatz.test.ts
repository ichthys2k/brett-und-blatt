import { describe, expect, it } from 'vitest';
import {
  MARKET_FREE_RADIUS,
  MARKET_SQUARE_BUILDINGS,
  NIGHT_SKY_FOG_COLOR,
  NIGHT_SKY_HORIZON,
  SKYBOX_BASE_RADIUS,
  flickerIntensity,
  scalePointLight,
  skyboxRadiusForScale,
  marketCamera,
  marketSpread,
  squareFootprint,
  trayX,
  vrTablePosition,
} from '../src/kulissen';
import { selectModelUrl } from '../src/figures/FigureModel';
import { getFigureModel } from '../src/figures/catalog';

describe('Kulisse „Marktplatz“ – Mutschelbach bei Abendlicht (#1482, #1498)', () => {
  it('moduliert Laternen-Flackern sanft um die Grundhelligkeit', () => {
    const samples = Array.from({ length: 40 }, (_, i) => flickerIntensity(0.85, i * 0.25, 1.2));
    expect(Math.min(...samples)).toBeGreaterThan(0.7);
    expect(Math.max(...samples)).toBeLessThan(1.0);
    expect(new Set(samples.map((n) => n.toFixed(3))).size).toBeGreaterThan(10);
  });

  it('skaliert PointLights (decay = 2) quadratisch in der Intensität und linear in der Reichweite (Dame ×1 vs. Schach ×20)', () => {
    const checkers = scalePointLight(0.42, 0.68, 1);
    const chess = scalePointLight(0.42, 0.68, 20);
    expect(checkers).toEqual({ intensity: 0.42, distance: 0.68 });
    expect(chess.distance).toBeCloseTo(0.68 * 20, 5);
    expect(chess.intensity).toBeCloseTo(0.42 * 400, 5);
    // Gleiche Beleuchtungsstärke im skalierten Abstand: I / d² bleibt invariant
    const eCheckers = checkers.intensity / (0.34 * 0.34);
    const eChess = chess.intensity / (0.34 * 20 * (0.34 * 20));
    expect(eChess).toBeCloseTo(eCheckers, 5);
  });

  it('konfiguriert die Nacht-Skybox passend zur Tabletop-Perspektive und Kamera-Sichtweite (Dame & Schach)', () => {
    expect(NIGHT_SKY_FOG_COLOR).toBe('#05070e');
    // Horizont leicht unter Äquator, damit Himmel, Sterne & Silhouette im Schrägblick sichtbar sind
    expect(NIGHT_SKY_HORIZON).toBeGreaterThan(0.55);
    expect(NIGHT_SKY_HORIZON).toBeLessThan(0.7);
    // Kuppel liegt weit hinter dem Diorama (r=0,84 m), aber deutlich vor camera.far (20 m bzw. 400 Einheiten)
    expect(SKYBOX_BASE_RADIUS).toBeGreaterThan(3);
    expect(SKYBOX_BASE_RADIUS).toBeLessThan(15);
    expect(skyboxRadiusForScale(20)).toBeLessThan(350);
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

  it('rückt die Umgebung nur für größere Grundflächen auseinander; Dame und Schach bleiben wie bisher', () => {
    const dame = squareFootprint(0.45);
    expect(marketSpread(dame)).toBe(1);
    expect(trayX(dame.halfWidth)).toBeCloseTo(0.303, 3);
    expect(marketCamera(dame)).toMatchObject({ polar: 0.68, radius: 0.92, minPolar: 0.34, maxPolar: 1.16, minRadius: 0.52, maxRadius: 1.32 });
    const gross = { halfWidth: 0.4, halfDepth: 0.4, radius: 0.51, shape: 'round' as const };
    expect(marketSpread(gross)).toBeCloseTo(0.51 / MARKET_FREE_RADIUS, 5);
    expect(marketCamera(gross).radius).toBeCloseTo(0.92 * marketSpread(gross), 5);
  });

  it('lässt den freien Kreis um das Brett leer (Häuser, Bäume, Kisten)', () => {
    for (const b of MARKET_SQUARE_BUILDINGS) expect(Math.hypot(b.position[0], b.position[2])).toBeGreaterThan(MARKET_FREE_RADIUS);
  });
});
