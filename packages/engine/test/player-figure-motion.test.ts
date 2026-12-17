import { describe, expect, it } from 'vitest';
import { FIGURE_CATALOG, FIGURE_MOTION_ORDER, FIGURE_MOTION_SLOTS, figureMotion, figureStandVariants } from '../src';

describe('Grundbewegung der Spielfigur', () => {
  it('hat die zehn festen Plätze', () => {
    expect([...FIGURE_MOTION_ORDER]).toEqual(['stehen', 'gehen', 'laufen', 'springen', 'fallen', 'landen', 'klettern', 'kriechen', 'schwimmen', 'sitzen']);
  });

  it('jeder Platz nennt einen Katalogeintrag und liefert für Kind und Tier einen Clip', () => {
    for (const slot of FIGURE_MOTION_ORDER) {
      expect(FIGURE_CATALOG.some((entry) => entry.id === FIGURE_MOTION_SLOTS[slot])).toBe(true);
      for (const who of ['person', 'pet'] as const) {
        const clip = figureMotion(slot, who);
        expect(clip, `${slot}/${who}`).toBeDefined();
        expect(clip.ms).toBeGreaterThan(0);
      }
    }
  });

  it('für „stehen“ gibt es Langeweile-Bewegungen mit Clip', () => {
    for (const who of ['person', 'pet'] as const) {
      expect(figureStandVariants(who).length).toBeGreaterThan(0);
      for (const id of figureStandVariants(who)) expect(figureMotion('stehen', who)).toBeDefined(), expect(FIGURE_CATALOG.some((e) => e.id === id)).toBe(true);
    }
  });
});
