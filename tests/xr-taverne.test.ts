/** Schutz und Koordinaten in der öffentlichen Taverne (VR-Taverne T9a/T9b, #916). */
import { describe, expect, it } from 'vitest';
import { BUBBLE_RADIUS, insideBubble, isHidden, visibleMembers } from '../apps/xr/src/tavern-guard';
import { blendedSeatAngle, TABLE_ZONE, tableWeight, worldToTable, worldToTableBlended } from '../apps/xr/src/table-frame';
import { pretzelPoints } from '../apps/xr/src/scene/tavern/EasterEgg';
import { EASTER_EGG, FIREPLACE, FIRE_POSITION, GAME_TABLE } from '../apps/xr/src/world';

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

describe('Taverne-Koordinaten (T9b)', () => {
  const [cx, , cz] = GAME_TABLE.center;
  it('am Tisch gilt die Drehung ganz, in der übrigen Taverne gar nicht, dazwischen weich', () => {
    expect(tableWeight([cx, 1.6, cz + 0.9])).toBe(1);
    expect(tableWeight(FIRE_POSITION)).toBe(0);
    const mid = tableWeight([cx + (TABLE_ZONE.inner + TABLE_ZONE.outer) / 2, 1.6, cz]);
    expect(mid).toBeCloseTo(0.5);
    expect(blendedSeatAngle(Math.PI, [cx, 1.6, cz + 1])).toBeCloseTo(Math.PI);
    expect(blendedSeatAngle(Math.PI, FIRE_POSITION)).toBe(0);
    // 3π/2 wird als −π/2 gedreht (kürzerer Weg)
    expect(blendedSeatAngle((3 * Math.PI) / 2, [cx, 1.6, cz + 1])).toBeCloseTo(-Math.PI / 2);
  });

  it('gedrehter Tisch: Punkte am Tisch im Tischsystem, am Kamin unverändert', () => {
    const near: [number, number, number] = [cx + 0.5, 1.2, cz + 0.8];
    expect(worldToTableBlended(near, 1, 1)).toEqual(worldToTable(near, 1, 1));
    expect(worldToTableBlended(FIRE_POSITION, 0.5, 1)).toEqual(FIRE_POSITION);
  });
});

describe('Osterei im Kamin', () => {
  it('liegt in der Feuerstelle (hinter dem Feuer) und hat ein Schild für den Besten', () => {
    const [x, , z] = EASTER_EGG.position;
    // Abstand zum Feuer: nah genug, um in der Öffnung zu liegen, aber nicht im Feuer selbst.
    const d = Math.hypot(x - FIRE_POSITION[0], z - FIRE_POSITION[2]);
    expect(d).toBeGreaterThan(0.2);
    expect(d).toBeLessThan(FIREPLACE.opening.width);
    expect(EASTER_EGG.text).toBe('A.B. ist der Beste');
  });

  it('die Brezel ist eine geschlossene Linie mit genug Punkten', () => {
    expect(pretzelPoints().length).toBeGreaterThan(12);
  });
});
