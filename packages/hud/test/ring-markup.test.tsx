// @vitest-environment node
/** Schnellring, Ebenen, Schnellleiste und Kurve (Strategie-UI S2/S3/S6): Richtungswahl und gezeichnetes Markup. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MapLayers } from '../src/MapLayers';
import { QuickBar } from '../src/QuickBar';
import { QuickRing } from '../src/QuickRing';
import { StatSpark, sparkPoints } from '../src/StatSpark';
import { QUICK_RING_DEAD_PX, ringClamp, ringIndexAt, ringPoints, ringRelease } from '../src/light';

const glyph = (name: string) => ({ kind: 'glyph' as const, name });

describe('Schnellring: Richtung', () => {
  it('wählt oben zuerst, dann im Uhrzeigersinn, in der Mitte nichts', () => {
    expect(ringIndexAt(0, -60, 6)).toBe(0);
    expect(ringIndexAt(60, 0, 4)).toBe(1);
    expect(ringIndexAt(0, 60, 4)).toBe(2);
    expect(ringIndexAt(-60, 0, 4)).toBe(3);
    expect(ringIndexAt(QUICK_RING_DEAD_PX, 0, 6)).toBe(-1);
    expect(ringIndexAt(1, -3, 6)).toBe(-1);
  });
  it('stimmt mit den gezeichneten Punkten überein', () => {
    for (const n of [3, 4, 6, 8]) ringPoints(n).forEach((p, i) => expect(ringIndexAt(p.x, p.y, n)).toBe(i));
  });
  it('lässt den Ring offen, wenn nichts oder Gesperrtes gewählt ist', () => {
    expect(ringRelease(2, [false, false, false])).toEqual({ kind: 'pick', index: 2 });
    expect(ringRelease(1, [false, true])).toEqual({ kind: 'stay' });
    expect(ringRelease(-1)).toEqual({ kind: 'stay' });
  });
  it('hält den Ring im Bild', () => {
    expect(ringClamp({ x: 5, y: 5 }, { w: 800, h: 600 })).toEqual({ x: 104, y: 104 });
    expect(ringClamp({ x: 400, y: 300 }, { w: 800, h: 600 })).toEqual({ x: 400, y: 300 });
  });
});

describe('Bausteine: Markup', () => {
  it('Schnellring: Einträge mit aria-label und Sperrgrund, geschlossen leer', () => {
    const items = [{ id: 'a', label: 'Sammeln', icon: glyph('x') }, { id: 'b', label: 'Bauen', icon: glyph('y'), disabled: true, reason: 'Es fehlen 2 Holz' }];
    expect(renderToStaticMarkup(createElement(QuickRing, { title: 'Schnellring', items, center: null, onPick: () => undefined, onClose: () => undefined }))).toBe('');
    const html = renderToStaticMarkup(createElement(QuickRing, { title: 'Schnellring', items, center: { x: 100, y: 120 }, onPick: () => undefined, onClose: () => undefined }));
    expect(html).toContain('aria-label="Sammeln"');
    expect(html).toContain('Bauen. Es fehlen 2 Holz');
    expect(html).toContain('left:100px;top:120px');
  });
  it('Ebenen: Zustand in aria-pressed, erzwungene Ebene zählt als an', () => {
    const defs = [{ id: 'res', label: 'Ressourcen', color: '#4f9a3a', icon: glyph('t') }, { id: 'wege', label: 'Wege', color: '#c9b27c', icon: glyph('w') }];
    const html = renderToStaticMarkup(createElement(MapLayers, { defs, state: { res: true, wege: false }, forced: ['wege'], onToggle: () => undefined }));
    expect((html.match(/aria-pressed="true"/g) ?? []).length).toBe(2);
  });
  it('Schnellleiste: höchstens sechs, nur Bekanntes', () => {
    const cmds = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, label: `Befehl ${i}`, icon: glyph('x') }));
    const html = renderToStaticMarkup(createElement(QuickBar, { commands: cmds, pinned: ['c0', 'c1', 'nix', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'], onCommand: () => undefined }));
    expect((html.match(/hud-qbar-button/g) ?? []).length).toBe(5); // erste sechs Kennungen, davon eine unbekannt
  });
  it('Kurve: Punkte im Rahmen, Endpunkt, Wert im aria-label', () => {
    const pts = sparkPoints([0, 5, 10], 100, 40);
    expect(pts).toHaveLength(3);
    expect(pts[2]).toEqual({ x: 96, y: 4 });
    expect(pts[0]!.y).toBe(36);
    expect(sparkPoints([3], 100, 40)).toEqual([]);
    const html = renderToStaticMarkup(createElement(StatSpark, { label: 'Bretter pro Minute', values: [1, 2, 6] }));
    expect(html).toContain('Bretter pro Minute: 6');
    expect(html).toContain('hud-spark-end');
  });
});
