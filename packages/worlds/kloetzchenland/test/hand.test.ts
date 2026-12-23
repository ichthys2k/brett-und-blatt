import { describe, expect, it } from 'vitest';
import { HAND_MAX_PARTS, HAND_PARTS, SWING_SECONDS, firstPersonPose, itemInHand, swingAmount } from '../src/hand';
import { SWING_INTERVAL } from '../src/kreislauf';
import { GEAR_KINDS, TOOL_KINDS } from '../src/werkzeug';

const beutel = { 'axt-stein': 1, 'schwert-holz': 1, 'schutzschild-holz': 1 };

describe('Werkzeuge in der Hand', () => {
  it('jede Sorte hat ein Modell aus höchstens sieben Quadern mit farbigem Kopf', () => {
    for (const kind of [...TOOL_KINDS, ...GEAR_KINDS]) {
      expect(HAND_PARTS[kind].length).toBeLessThanOrEqual(7);
      expect(HAND_PARTS[kind].some((p) => p[6])).toBe(true);
      expect(HAND_PARTS[kind].length + HAND_PARTS.schutzschild.length).toBeLessThanOrEqual(HAND_MAX_PARTS);
    }
  });

  it('das zuletzt benutzte Werkzeug bleibt, solange es im Beutel liegt', () => {
    expect(itemInHand('axt-stein', 'gras', beutel, false)).toBe('axt-stein');
    expect(itemInHand('axt-stein', 'gras', {}, false)).toBeNull();
    expect(itemInHand(null, 'gras', beutel, false)).toBeNull();
    expect(itemInHand('eimer', 'gras', { eimer: 1 }, false)).toBeNull();
    expect(itemInHand('schutzschild-holz', 'gras', beutel, true)).toBeNull();
  });

  it('das Schwert ist auch friedlich zu sehen; im Überleben geht gewählte Ausrüstung vor', () => {
    expect(itemInHand(null, 'schwert-holz', beutel, false)).toBe('schwert-holz');
    expect(itemInHand(null, 'schwert-erz', beutel, false)).toBeNull();
    expect(itemInHand('axt-stein', 'schwert-holz', beutel, false)).toBe('axt-stein');
    expect(itemInHand('axt-stein', 'schwert-holz', beutel, true)).toBe('schwert-holz');
  });

  it('der Schlag passt in den Takt des Abbauens und ruht bei reduzierter Bewegung', () => {
    expect(SWING_SECONDS).toBeLessThan(SWING_INTERVAL);
    expect(swingAmount(SWING_SECONDS / 2, false)).toBeCloseTo(1);
    expect(swingAmount(Infinity, false)).toBe(0);
    expect(swingAmount(SWING_SECONDS / 2, true)).toBe(0);
    const poses = TOOL_KINDS.map((k) => JSON.stringify(firstPersonPose(k, 1)));
    expect(new Set(poses).size).toBe(TOOL_KINDS.length);
  });
});
