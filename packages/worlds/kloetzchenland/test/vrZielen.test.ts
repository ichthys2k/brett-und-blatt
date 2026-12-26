import { raycastVoxel, type VoxelBlockQuery } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { lookDirectionFromYawPitch } from '../src/world';
import { EYE_HEIGHT, aimFromHand, anglesOfDirection } from '../src/vrZielen';

/** Ein einzelner Block bei (2, 0, -4). */
const einBlock: VoxelBlockQuery = (x, y, z) => (x === 2 && y === 0 && z === -4 ? 1 : 0);

describe('Zielen in VR', () => {
  it('kehrt die Blickwinkel um', () => {
    for (const [yaw, pitch] of [[0, 0], [1.2, -0.6], [-2.5, 0.4]] as const) {
      const a = anglesOfDirection(lookDirectionFromYawPitch(yaw, pitch))!;
      expect(a.yaw).toBeCloseTo(yaw);
      expect(a.pitch).toBeCloseTo(pitch);
    }
  });

  it('trifft von den Augen aus denselben Block wie die Hand', () => {
    const feet = [0.5, 0, 0.5] as const;
    const hand = [1.2, 1.1, -0.2] as const;
    const to = [2.5 - hand[0], 0.5 - hand[1], -3.5 - hand[2]] as const;
    const a = aimFromHand(hand, to, feet, einBlock)!;
    const hit = raycastVoxel([feet[0], feet[1] + EYE_HEIGHT, feet[2]], lookDirectionFromYawPitch(a.yaw, a.pitch), 10, einBlock);
    expect(hit?.blockPos).toEqual([2, 0, -4]);
  });

  it('nimmt ohne Treffer die Richtung der Hand', () => {
    const a = aimFromHand([0, 1, 0], [0, 1, 0], [0, 0, 0], einBlock)!;
    expect(a.pitch).toBeCloseTo(Math.PI / 2);
  });
});
