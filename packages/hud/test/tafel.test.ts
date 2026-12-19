import { describe, expect, it } from 'vitest';
import { TAFEL_DISTANCE, XR_MIN_TARGET_DEG, angularSize, smallestTarget, tafelLayout, tafelPose, tafelTargets, wrapText, type TafelModel } from '../src/light';

const model: TafelModel = {
  id: 't',
  title: 'Probe',
  rows: [
    { kind: 'text', text: 'Ein ziemlich langer Satz, der in mehrere Zeilen umbrochen werden muss, damit er auf die Tafel passt.' },
    { kind: 'field', label: 'Antwort:', value: '12' },
    { kind: 'keys', keys: [[{ id: 'k:1', label: '1' }, { id: 'k:2', label: '2' }], [{ id: 'k:ok', label: 'Prüfen', wide: 2 }]] },
    { kind: 'wheels', id: 'w', symbols: ['1', '2', '3'] },
    { kind: 'buttons', buttons: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', disabled: true }] },
  ],
};

describe('Ort-Tafel (Refs #1770, #1769)', () => {
  it('bricht Text um und trennt zu lange Wörter hart', () => {
    expect(wrapText('eins zwei drei', 8)).toEqual(['eins', 'zwei', 'drei']);
    expect(wrapText('abcdefghij', 4)).toEqual(['abcd', 'efgh', 'ij']);
    expect(wrapText('', 10)).toEqual(['']);
  });

  it('legt alle Felder innerhalb der Tafel und ohne Überlappung der Ziele', () => {
    const l = tafelLayout(model);
    for (const c of l.cells) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(l.width + 1e-9);
      expect(c.y + c.h).toBeLessThanOrEqual(l.height + 1e-9);
    }
    const t = tafelTargets(l);
    for (const a of t) for (const b of t) if (a !== b) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
    expect(t.map((c) => c.id)).toContain('w:2:down');
    expect(t.map((c) => c.id)).not.toContain('b');
  });

  it('jedes Ziel ist aus der Entfernung der Tafel größer als 2,5 Grad, auch die kleinste Taste', () => {
    expect(angularSize(smallestTarget(tafelLayout(model)), TAFEL_DISTANCE.max)).toBeGreaterThanOrEqual(XR_MIN_TARGET_DEG);
  });

  it('die Tafel hängt einmal in Richtung des Ortes, begrenzt, dem Betrachter zugewandt, nie am Kopf', () => {
    const head = { x: 8, y: 1.6, z: 8, yaw: 0 };
    // yaw 0 blickt nach -z: ein Ort davor (z kleiner) zieht die Tafel dorthin, begrenzt auf die größte Entfernung
    const p = tafelPose(head, { x: 8.5, z: 4 });
    expect(Math.hypot(p.position[0] - 8, p.position[2] - 8)).toBeCloseTo(TAFEL_DISTANCE.max);
    expect(p.position[0]).toBeGreaterThan(8);
    // ein Ort hinter dem Rücken wird nicht beachtet: die Tafel hängt vor dem Gesicht
    const behind = tafelPose(head, { x: 8, z: 12 });
    expect(behind.position[2]).toBeCloseTo(8 - TAFEL_DISTANCE.default);
    expect(behind.position[0]).toBeCloseTo(8);
    expect(p.position[1]).toBeLessThan(head.y);
    expect(Math.abs(p.yaw)).toBeLessThan(0.3); // schaut zurück zum Betrachter (+z)
    const near = tafelPose(head, { x: 8.2, z: 7.7 });
    expect(Math.hypot(near.position[0] - 8, near.position[2] - 8)).toBeCloseTo(TAFEL_DISTANCE.min);
    const ahead = tafelPose(head, null);
    expect(ahead.position[2]).toBeCloseTo(8 - TAFEL_DISTANCE.default);
  });
});
