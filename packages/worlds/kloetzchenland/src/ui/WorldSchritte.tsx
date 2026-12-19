import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { getVoxelBlockDef, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import type { SoundName } from '@brett-und-blatt/ui';
import { Schritte, schrittKlangOf } from '../weltklaenge';

/*
 * Spielt die Schritte (3.H, #1851): je Bild nur Position und Boden an die reine Logik in `weltklaenge.ts`; der Untergrund
 * wird nur im Augenblick eines Schritts nachgeschlagen. Zufall (`Math.random`) gibt es nur hier.
 */
export function WorldSchritte({
  gridRef,
  playerPoseRef,
  stillRef,
  onSound,
}: {
  gridRef: RefObject<VoxelWorldGrid>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  stillRef: RefObject<boolean>;
  onSound?: (name: SoundName, opts?: { volume?: number }) => void;
}) {
  const logik = useMemo(() => new Schritte(), []);
  useEffect(() => () => logik.reset(), [logik]);

  useFrame(() => {
    const grid = gridRef.current;
    const pose = playerPoseRef.current;
    if (!grid || !pose) return;
    const pos = pose.pos;
    const still = stillRef.current === true || (typeof document !== 'undefined' && document.visibilityState === 'hidden');
    const x = Math.floor(pos[0]);
    const z = Math.floor(pos[2]);
    const yUnten = Math.floor(pos[1] - 0.05);
    const imWasser = grid.isInsideWorld(x, Math.floor(pos[1] + 0.4), z) && getVoxelBlockDef(grid.getBlock(x, Math.floor(pos[1] + 0.4), z)).liquid;
    const schritt = logik.step(
      {
        jetztMs: Date.now(),
        an: true,
        still,
        pos,
        grounded: pose.grounded,
        imWasser,
        traegt: pose.action === 'sitzen',
      },
      Math.random,
    );
    if (!schritt) return;
    const key = grid.isInsideWorld(x, yUnten, z) ? getVoxelBlockDef(grid.getBlock(x, yUnten, z)).key : null;
    onSound?.(schrittKlangOf(key), { volume: schritt.volume });
  });
  return null;
}
