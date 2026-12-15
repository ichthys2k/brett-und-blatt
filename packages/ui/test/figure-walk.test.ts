import { describe, expect, it } from 'vitest';
import { walkPlan } from '../src';

describe('Spielfigur läuft statt zu gleiten (#1583)', () => {
  it('läuft Feld für Feld in gleichmäßigem Tempo', () => {
    const plan = walkPlan([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 300 }], { speed: 200 })!;
    expect(plan.ms).toBe(2000);
    expect(plan.keyframes.map((frame) => frame.offset)).toEqual([0, 0.25, 1]);
    expect(plan.keyframes[1]!.transform).toBe('translate(100px, 0px)');
    expect(plan.facing).toBe(1);
  });

  it('kennt die Richtung, begrenzt die Dauer und läuft nicht ohne Weg', () => {
    expect(walkPlan([{ x: 50, y: 0 }, { x: 0, y: 0 }])!.facing).toBe(-1);
    expect(walkPlan([{ x: 0, y: 0 }, { x: 1, y: 0 }])!.ms).toBe(320);
    expect(walkPlan([{ x: 0, y: 0 }, { x: 99999, y: 0 }])!.ms).toBe(4000);
    expect(walkPlan([{ x: 3, y: 3 }, { x: 3, y: 3 }])).toBeNull();
  });
});
