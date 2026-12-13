import { describe, expect, it } from 'vitest';
import { FIGURE_CATALOG, TABLE_FIGURE_SETS, gameHasFigureModels, getFigureModel, resolveFigureModel } from '../src/figures/catalog';
import { computeFigureScale } from '../src/figures/FigureModel';

describe('3D-Figurenkatalog (P4, #1458)', () => {
  it('enthält den Kegel für Nicht ärgern! mit Kollisionsform und Zielhöhe', () => {
    const kegel = getFigureModel('ludo.kegel');
    expect(kegel).not.toBeNull();
    expect(kegel?.key).toBe('ludo.kegel');
    expect(kegel?.url).toContain('kegel.glb');
    expect(kegel?.heightMeter).toBeGreaterThan(0);
    expect(kegel?.triangles).toBeLessThanOrEqual(3000);
    expect(kegel?.sizeKb).toBeLessThanOrEqual(150);
    expect(kegel?.collision.form).toBe('cylinder');
    expect(FIGURE_CATALOG.has('ludo.kegel')).toBe(true);
  });

  it('fällt bei fehlendem oder unbekanntem Schlüssel auf Grundkörper zurück', () => {
    expect(getFigureModel(undefined)).toBeNull();
    expect(getFigureModel('')).toBeNull();
    expect(getFigureModel('unbekannt.figur')).toBeNull();
  });

  it('fällt im Satz „classic“ auf Grundkörper zurück und liefert im Satz „models“ das Modell', () => {
    expect(resolveFigureModel('ludo.kegel', 'models')?.key).toBe('ludo.kegel');
    expect(resolveFigureModel('ludo.kegel', 'classic')).toBeNull();
    expect(TABLE_FIGURE_SETS.map((s) => s.id)).toEqual(['models', 'classic']);
  });

  it('erkennt, welche Spiele 3D-Modelle im Katalog haben', () => {
    expect(gameHasFigureModels('ludo')).toBe(true);
    expect(gameHasFigureModels('maexle')).toBe(true);
    expect(gameHasFigureModels('kniffel')).toBe(true);
    expect(gameHasFigureModels('mill')).toBe(true);
    expect(gameHasFigureModels('checkers')).toBe(true);
    expect(gameHasFigureModels('chinese-checkers')).toBe(true);
    expect(gameHasFigureModels('go')).toBe(true);
    expect(gameHasFigureModels('reversi')).toBe(true);
    expect(gameHasFigureModels('turnip-patch')).toBe(true);
    expect(gameHasFigureModels('mole-tunnels')).toBe(true);
    expect(gameHasFigureModels('dragon-towers')).toBe(true);
    expect(gameHasFigureModels('connect-four')).toBe(false);
    expect(getFigureModel('dice.becher')?.tintable).toBe(false);
    expect(getFigureModel('mill.stein-hell')?.url).toContain('stein-hell.glb');
    expect(getFigureModel('checkers.stein')?.url).toContain('stein.glb');
    expect(getFigureModel('checkers.dame')?.url).toContain('dame.glb');
    expect(getFigureModel('halma.murmel')?.url).toContain('murmel.glb');
    expect(getFigureModel('go.stein')?.url).toContain('stein.glb');
    expect(getFigureModel('reversi.stein')?.url).toContain('stein.glb');
  });

  it('enthält die Familienspiel-Figuren Hase, Maulwurf und Drachenturm (#1470)', () => {
    for (const key of ['turnip-patch.hase', 'mole-tunnels.maulwurf', 'dragon-towers.turm']) {
      const spec = getFigureModel(key);
      expect(spec).not.toBeNull();
      expect(spec?.triangles).toBeLessThanOrEqual(3000);
      expect(spec?.sizeKb).toBeLessThanOrEqual(150);
    }
  });

  it('begrenzt den Durchmesser flacher Spielsteine (Dame, Mühle, Go, Reversi) auf das Feld', () => {
    const stein = getFigureModel('checkers.stein')!;
    const cell = 0.0525; // 8×8-Damebrett
    const scale = computeFigureScale(stein, cell * 0.24, cell * 0.76);
    const renderedDiameter = (stein.collision.form === 'cylinder' ? stein.collision.radius * 2 : 0) * scale;
    expect(renderedDiameter).toBeLessThanOrEqual(cell * 0.76 + 1e-6);
    expect(renderedDiameter).toBeGreaterThan(cell * 0.6);
  });
});
