import { describe, expect, it } from 'vitest';
import type { Zone } from '@brett-und-blatt/engine';
import { buildPieceWaypoints, chooseMotionStyle, edgePointFor, matchMovedPieces, motionDurationMs, samplePieceMotion, WALK_SPEED } from '../src/motion';

describe('3D-Figurenbewegung ohne Beamen (#1477)', () => {
  it('erzeugt bei Ludo-Rundkurs Feld-für-Feld-Zwischenpunkte für 2..6 Schritte', () => {
    // 40 Punkte auf einem Kreis (Radius 0.2 m) + 4 Hauspunkte danach
    const points: [number, number][] = [];
    for (let i = 0; i < 40; i++) {
      const a = (2 * Math.PI * i) / 40;
      points.push([Math.sin(a) * 0.2, Math.cos(a) * 0.2]);
    }
    for (let k = 0; k < 4; k++) points.push([0.3, 0.3 + k * 0.03]);
    const zone: Zone = { kind: 'points', id: 'brett', points, lines: [], plate: [0.62, 0.62], cell: 0.03 };

    const fromPos: [number, number, number] = [points[38]![0], 0.015, points[38]![1]];
    const toPos: [number, number, number] = [points[2]![0], 0.015, points[2]![1]];
    const wp = buildPieceWaypoints({ zone: 'brett', at: 38 }, { zone: 'brett', at: 2 }, fromPos, toPos, zone, 0.015);
    // 38 → 39 → 0 → 1 → 2 = 4 Sprünge = 5 Wegpunkte
    expect(wp).toHaveLength(5);
    expect(wp[0]).toEqual(fromPos);
    expect(wp[4]).toEqual(toPos);
    expect(chooseMotionStyle({ shape: 'peg', color: 'red' }, fromPos, toPos, wp.length)).toBe('hop');
  });

  it('hebt Figuren beim Hüpfen im Bogen an und landet exakt am Ziel', () => {
    const a: [number, number, number] = [0, 0.015, 0];
    const b: [number, number, number] = [0.1, 0.015, 0];
    const dur = motionDurationMs([a, b], 'hop');
    const mid = samplePieceMotion([a, b], dur * 0.5, 'hop');
    expect(mid.done).toBe(false);
    expect(mid.pos[0]).toBeCloseTo(0.05, 2);
    expect(mid.pos[1]).toBeGreaterThan(0.04); // deutlich über dem Brett im Bogen

    const end = samplePieceMotion([a, b], dur + 10, 'hop');
    expect(end.done).toBe(true);
    expect(end.pos).toEqual(b);
    expect(end.tiltX).toBe(0);
    expect(end.tiltZ).toBe(0);
  });

  it('wählt Gleiten für kurze Stein-/Turm-Züge und Hüpfen für weite Dame-Schläge', () => {
    expect(chooseMotionStyle({ shape: 'rook', color: 'blue' }, [0, 0, 0], [0.1, 0, 0], 2)).toBe('glide');
    expect(chooseMotionStyle({ shape: 'checker', color: 'light' }, [0, 0, 0], [0.05, 0, 0.05], 2)).toBe('glide');
    expect(chooseMotionStyle({ shape: 'checker', color: 'light' }, [0, 0, 0], [0.1, 0, 0.1], 2)).toBe('hop');
  });

  it('bestimmt einen Spielrand- oder Vorratspunkt für ein- und ausfliegende Steine', () => {
    const zones: Zone[] = [
      { kind: 'supply', id: 'v-light', owner: 0, at: [-0.32, 0.1], piece: { shape: 'stone', color: 'light' }, style: 'row' },
    ];
    const p = edgePointFor([0.05, 0.015, 0.05], zones, 'light');
    expect(p[0]).toBeCloseTo(-0.32, 3);
    expect(p[2]).toBeCloseTo(0.1, 3);
    const fallback = edgePointFor([0.1, 0.015, 0], [], 'dark');
    expect(Math.hypot(fallback[0], fallback[2])).toBeGreaterThan(0.3);
  });

  it('erkennt gezogene Dame-Steine mit feld-basierten IDs als Ort-zu-Ort-Bewegung und trennt geschlagene Steine ab', () => {
    const prev = new Map([
      ['dame-10-0', { pos: [-0.1, 0.015, 0.1] as [number, number, number], look: { color: 'light' as const, shape: 'checker' as const } }],
      ['dame-19-1', { pos: [-0.05, 0.015, 0.05] as [number, number, number], look: { color: 'dark' as const, shape: 'checker' as const } }],
    ]);
    // Weißer Stein schlägt schwarzen Stein und landet als Dame auf Feld 28 (neue ID `dame-28-0k`)
    const next = new Map([
      ['dame-28-0k', { pos: [0, 0.015, 0] as [number, number, number], look: { color: 'light' as const, shape: 'checker' as const } }],
    ]);
    const { movedFrom, removedIds } = matchMovedPieces(prev, next);
    expect(movedFrom.get('dame-28-0k')).toEqual({ fromId: 'dame-10-0', fromPos: [-0.1, 0.015, 0.1] });
    expect([...removedIds]).toEqual(['dame-19-1']);
  });
});

describe('Spielfigur läuft im 3D-Tisch (#1583)', () => {
  it('läuft gleichmäßig nach Weglänge, ohne Bogen, und schaut in Laufrichtung', () => {
    const path: [number, number, number][] = [[0, 0.01, 0], [0.1, 0.01, 0], [0.1, 0.01, 0.1]];
    const total = motionDurationMs(path, 'walk');
    expect(total).toBeCloseTo((0.2 / WALK_SPEED) * 1000);
    const quarter = samplePieceMotion(path, total / 4, 'walk');
    expect(quarter.pos[0]).toBeCloseTo(0.05);
    expect(quarter.pos[1]).toBeCloseTo(0.01);
    expect(quarter.yaw).toBeCloseTo(Math.PI / 2);
    expect(samplePieceMotion(path, (total * 3) / 4, 'walk').yaw).toBeCloseTo(0);
    expect(samplePieceMotion(path, total, 'walk').done).toBe(true);
  });
});
