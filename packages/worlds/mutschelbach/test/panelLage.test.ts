import { describe, expect, it } from 'vitest';
import { panelLage } from '../src/ui/panelLage';

const z = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe('Lage des Orts-Panels', () => {
  it('sitzt ohne Zonen unten in der Mitte', () => {
    const l = panelLage(1280, 800, []);
    expect(l.bottom).toBe(12);
    expect(l.width).toBe(440);
    expect(l.left).toBe(420);
  });
  it('bleibt am Handy quer zwischen Stick und Daumenknöpfen', () => {
    const stick = z(12, 190, 160, 160);
    const knoepfe = z(680, 200, 150, 150);
    const l = panelLage(844, 390, [stick, knoepfe]);
    expect(l.bottom).toBe(12);
    expect(l.left).toBeGreaterThanOrEqual(stick.x + stick.width);
    expect(l.left + l.width).toBeLessThanOrEqual(knoepfe.x);
  });
  it('steigt am Handy hoch über die Zonen, wenn die Mitte zu schmal ist', () => {
    const stick = z(12, 640, 130, 130);
    const knoepfe = z(240, 650, 140, 130);
    const l = panelLage(390, 844, [stick, knoepfe]);
    expect(l.bottom).toBeGreaterThanOrEqual(844 - 640);
    expect(l.left).toBeGreaterThanOrEqual(0);
    expect(l.left + l.width).toBeLessThanOrEqual(390);
  });
  it('ignoriert Zonen oben', () => {
    expect(panelLage(844, 390, [z(12, 12, 100, 60)]).bottom).toBe(12);
  });
});
