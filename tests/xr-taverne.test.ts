/** Schutz in der öffentlichen Taverne (VR-Taverne T9a, #916). */
import { describe, expect, it } from 'vitest';
import { BUBBLE_RADIUS, insideBubble, isHidden, visibleMembers } from '../apps/xr/src/tavern-guard';

describe('Taverne: Schutzblase und Ausblenden', () => {
  it('Schutzblase misst waagerecht, 60 cm', () => {
    expect(BUBBLE_RADIUS).toBe(0.6);
    expect(insideBubble([0, 1.6, 0], [0.3, 0.9, 0.3])).toBe(true);
    expect(insideBubble([0, 1.6, 0], [0.6, 1.6, 0])).toBe(false);
  });

  it('gemeldet (bis zum Ablauf) oder selbst ausgeblendet ist unsichtbar, man selbst nie', () => {
    const members = [{ id: 'm1' }, { id: 'm2', hiddenUntil: 2000 }, { id: 'm3' }, { id: 'm4', hiddenUntil: 500 }];
    expect(isHidden(members[1]!, new Set(), 1000)).toBe(true);
    expect(isHidden(members[3]!, new Set(), 1000)).toBe(false);
    expect(visibleMembers(members, new Set(['m3', 'm1']), 1000, 'm1').map((m) => m.id)).toEqual(['m1', 'm4']);
  });
});
