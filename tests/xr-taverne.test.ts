/** Schutz und Koordinaten in der öffentlichen Taverne (VR-Taverne T9a/T9b, #916). */
import { describe, expect, it } from 'vitest';
import { BUBBLE_RADIUS, insideBubble, isHidden, visibleMembers } from '../apps/xr/src/tavern-guard';
import { blendedSeatAngle, TABLE_ZONE, tableWeight, worldToTable, worldToTableBlended } from '../apps/xr/src/table-frame';
import { blocked } from '../apps/xr/src/locomotion';
import { EASTER_NEST, FIREPLACE, FIRE_POSITION, GAME_TABLE, insideRoom } from '../apps/xr/src/world';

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

describe('Osternest hinter dem Kamin', () => {
  const [x, , z] = EASTER_NEST.position;
  /** Lage im System des Kaminblocks: seitlich (rechts positiv) und nach vorn ab der Rückseite. */
  const local = (px: number, pz: number) => {
    const dx = px - FIREPLACE.position[0];
    const dz = pz - FIREPLACE.position[2];
    const c = Math.cos(FIREPLACE.yaw);
    const s = Math.sin(FIREPLACE.yaw);
    return { side: dx * c - dz * s, ahead: dx * s + dz * c };
  };
  /** Verdeckt der Kaminblock die Sicht von einem Standpunkt aufs Nest (Grundriss)? */
  const hidden = (fromX: number, fromZ: number) => {
    for (let i = 0; i <= 200; i += 1) {
      const p = local(fromX + ((x - fromX) * i) / 200, fromZ + ((z - fromZ) * i) / 200);
      if (Math.abs(p.side) < FIREPLACE.width / 2 && p.ahead > 0 && p.ahead < FIREPLACE.depth) return true;
    }
    return false;
  };

  it('liegt hinter dem Kaminblock und ganz im Raum', () => {
    expect(local(x, z).ahead).toBeLessThan(-EASTER_NEST.radius);
    expect(insideRoom(EASTER_NEST.position, EASTER_NEST.radius)).toBe(true);
    expect(EASTER_NEST.text).toBe('A.B. ist der Beste!');
  });

  it('ist vom Spieltisch aus versteckt, durch den Spalt neben dem Kamin aber zu sehen', () => {
    expect(hidden(GAME_TABLE.center[0], GAME_TABLE.center[2] + 1)).toBe(true);
    // Dieser Standpunkt ist begehbar.
    expect(blocked(-1.9, -3.72)).toBe(false);
    expect(hidden(-1.9, -3.72)).toBe(false);
  });
});
