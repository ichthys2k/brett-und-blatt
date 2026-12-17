import { describe, expect, it } from 'vitest';
import { FIGURE_CATALOG, FIGURE_REACTIONS, DEFAULT_WHEEL, WHEEL_SLOTS, figureClipFor, parseWheel, reactionClip, sanitizeWheel, serializeWheel, setWheelSlot } from '../src';

describe('Reaktionsrad der Spielfigur', () => {
  it('jede Startreaktion hat eine eindeutige Kennung, Beschriftung und einen bekannten Clip', () => {
    expect(FIGURE_REACTIONS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(FIGURE_REACTIONS.map((r) => r.id)).size).toBe(FIGURE_REACTIONS.length);
    for (const reaction of FIGURE_REACTIONS) {
      expect(reaction.label).not.toBe('');
      expect(FIGURE_CATALOG.some((entry) => entry.id === reaction.clip)).toBe(true);
      expect(figureClipFor(reaction.clip)).toBeDefined();
      expect(figureClipFor(reaction.clip, 'pet')).toBeDefined();
      expect(reactionClip(reaction.id)).toBe(reaction.clip);
    }
  });

  it('die Standardbelegung hat acht gültige Plätze', () => {
    expect(DEFAULT_WHEEL).toHaveLength(WHEEL_SLOTS);
    expect(sanitizeWheel(DEFAULT_WHEEL)).toEqual([...DEFAULT_WHEEL]);
  });

  it('verwirft Unbekanntes, füllt auf acht auf und schneidet ab', () => {
    expect(sanitizeWheel(null)).toEqual([...DEFAULT_WHEEL]);
    const fixed = sanitizeWheel(['xyz', 42, 'tanzen', 'jubeln']);
    expect(fixed).toHaveLength(WHEEL_SLOTS);
    expect(fixed.slice(0, 2)).toEqual(['tanzen', 'jubeln']);
    expect(fixed.every((id) => FIGURE_REACTIONS.some((r) => r.id === id))).toBe(true);
    expect(sanitizeWheel(FIGURE_REACTIONS.map((r) => r.id))).toHaveLength(WHEEL_SLOTS);
  });

  it('belegt einen Platz neu und ignoriert Ungültiges', () => {
    const wheel = setWheelSlot(DEFAULT_WHEEL, 2, 'herz');
    expect(wheel[2]).toBe('herz');
    expect(setWheelSlot(wheel, 99, 'ok')).toEqual(wheel);
    expect(setWheelSlot(wheel, 0, 'gibt-es-nicht')).toEqual(wheel);
  });

  it('speichert als JSON und liest Kaputtes als Standard', () => {
    const wheel = setWheelSlot(DEFAULT_WHEEL, 7, 'gute-nacht');
    expect(parseWheel(serializeWheel(wheel))).toEqual(wheel);
    expect(parseWheel('{kaputt')).toEqual([...DEFAULT_WHEEL]);
    expect(parseWheel(null)).toEqual([...DEFAULT_WHEEL]);
  });
});
