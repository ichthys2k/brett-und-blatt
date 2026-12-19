import { describe, expect, it } from 'vitest';
import { parseOcclusion, zoneAnchor, zoneArea, zoneAt, zoneCenter, zoneInDirection, zonePlace } from '../src';

/* Treffertest und Navigation der Bildzonen (#2012). */

const rect = parseOcclusion('{{c1::image-occlusion:rect:left=.1:top=.1:width=.2:height=.2}}')[0]!;
const ellipse = parseOcclusion('{{c2::image-occlusion:ellipse:left=.5:top=.5:rx=.1:ry=.2}}')[0]!;
const polygon = parseOcclusion('{{c3::image-occlusion:polygon:points=.1,.6 .4,.6 .25,.9}}')[0]!;
const all = [rect, ellipse, polygon];

describe('zoneAt', () => {
  it('trifft Rechteck, Ellipse und Vieleck', () => {
    expect(zoneAt(all, 0.2, 0.2)).toBe(1);
    expect(zoneAt(all, 0.6, 0.7)).toBe(2); // Mitte der Ellipse
    expect(zoneAt(all, 0.25, 0.7)).toBe(3);
  });

  it('die Ellipse gilt nur innerhalb ihrer Rundung, das Vieleck nur innerhalb seiner Kanten', () => {
    expect(zoneAt(all, 0.69, 0.55)).toBeNull(); // Ecke der Hüllbox der Ellipse
    expect(zoneAt(all, 0.11, 0.88)).toBeNull(); // Ecke der Hüllbox des Dreiecks
  });

  it('der Rand zählt zur Zone, außerhalb trifft nichts', () => {
    expect(zoneAt(all, 0.1, 0.1)).toBe(1);
    expect(zoneAt(all, 0.3, 0.3)).toBe(1);
    expect(zoneAt(all, 0.31, 0.31)).toBeNull();
    expect(zoneAt([], 0.5, 0.5)).toBeNull();
  });

  it('bei Überlappung gewinnt die kleinste Fläche', () => {
    const big = parseOcclusion('{{c1::image-occlusion:rect:left=.1:top=.1:width=.8:height=.8}}')[0]!;
    const small = parseOcclusion('{{c2::image-occlusion:ellipse:left=.4:top=.4:rx=.05:ry=.05}}')[0]!;
    expect(zoneAt([big, small], 0.45, 0.45)).toBe(2);
    expect(zoneAt([small, big], 0.45, 0.45)).toBe(2);
    expect(zoneAt([big, small], 0.2, 0.2)).toBe(1);
  });

  it('mit Toleranz gewinnt die nächste Zone, sonst nichts', () => {
    expect(zoneAt(all, 0.32, 0.2)).toBeNull();
    expect(zoneAt(all, 0.32, 0.2, 0.03)).toBe(1);
    expect(zoneAt(all, 0.45, 0.45, 0.02)).toBeNull();
    // zwei Kandidaten: die nähere
    expect(zoneAt(all, 0.47, 0.7, 0.2)).toBe(2);
    expect(zoneAt(all, 0.27, 0.4, 0.2)).toBe(1);
    // Vieleck mit Toleranz
    expect(zoneAt(all, 0.25, 0.93, 0.05)).toBe(3);
  });

  it('das Seitenverhältnis macht die Toleranz in x und y gleich lang', () => {
    // Breites Bild: 0,03 Bildhöhen sind in x nur 0,03 / 2 des Anteils
    expect(zoneAt([rect], 0.3 + 0.02, 0.2, 0.03, 2)).toBeNull();
    expect(zoneAt([rect], 0.3 + 0.01, 0.2, 0.03, 2)).toBe(1);
  });
});

describe('Maße', () => {
  it('Fläche und Mitte', () => {
    expect(zoneArea(rect)).toBeCloseTo(0.04);
    expect(zoneArea(ellipse)).toBeCloseTo(Math.PI * 0.02);
    expect(zoneArea(polygon)).toBeCloseTo(0.5 * 0.3 * 0.3);
    expect(zoneCenter(rect)).toEqual([expect.closeTo(0.2), expect.closeTo(0.2)]);
    expect(zoneCenter(ellipse)).toEqual([expect.closeTo(0.6), expect.closeTo(0.7)]);
    expect(zoneCenter(polygon)[0]).toBeCloseTo(0.25);
  });

  it('der Anker ist die angegebene Stelle, sonst die Mitte', () => {
    const board = { shapes: all, anchors: { 2: [0.9, 0.1] as [number, number] } };
    expect(zoneAnchor(board, 2)).toEqual([0.9, 0.1]);
    expect(zoneAnchor(board, 1)).toEqual([expect.closeTo(0.2), expect.closeTo(0.2)]);
    expect(zoneAnchor(board, 9)).toBeNull();
  });
});

describe('zoneInDirection', () => {
  const anchors = { 1: [0.2, 0.2], 2: [0.8, 0.2], 3: [0.5, 0.8], 4: [0.2, 0.5] } as const;

  it('springt zur nächsten Zone im 90°-Kegel der Richtung', () => {
    expect(zoneInDirection(anchors, 1, 'right')).toBe(2);
    expect(zoneInDirection(anchors, 1, 'down')).toBe(4);
    expect(zoneInDirection(anchors, 2, 'left')).toBe(1);
    expect(zoneInDirection(anchors, 4, 'up')).toBe(1);
    expect(zoneInDirection(anchors, 3, 'up')).toBe(4);
  });

  it('gibt null, wenn in der Richtung nichts liegt oder die Nummer fehlt', () => {
    expect(zoneInDirection(anchors, 1, 'left')).toBeNull();
    expect(zoneInDirection(anchors, 1, 'up')).toBeNull();
    expect(zoneInDirection(anchors, 9, 'up')).toBeNull();
    // schräg außerhalb des Kegels
    expect(zoneInDirection({ 1: [0.1, 0.1], 2: [0.2, 0.9] }, 1, 'right')).toBeNull();
  });
});

describe('zonePlace', () => {
  it('nennt die Lage in neun Feldern', () => {
    expect(zonePlace([0.1, 0.1])).toBe('oben links');
    expect(zonePlace([0.5, 0.1])).toBe('oben');
    expect(zonePlace([0.9, 0.1])).toBe('oben rechts');
    expect(zonePlace([0.1, 0.5])).toBe('links');
    expect(zonePlace([0.5, 0.5])).toBe('Mitte');
    expect(zonePlace([0.9, 0.5])).toBe('rechts');
    expect(zonePlace([0.1, 0.9])).toBe('unten links');
    expect(zonePlace([0.5, 0.9])).toBe('unten');
    expect(zonePlace([0.9, 0.9])).toBe('unten rechts');
    expect(zonePlace([1, 1])).toBe('unten rechts');
  });
});
