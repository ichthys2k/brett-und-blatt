import { DEFAULT_FIGURE, type FigureSpec } from '@brett-und-blatt/engine';
import { buildFigure3d, type Figure3d, type Figure3dQuality } from '@brett-und-blatt/figur3d';
import {
  VOXEL_MAX_Y,
  createFigureAnimState,
  figureAnimToMix,
  getVoxelBlockDef,
  stepFigureAnim,
  type FigureAnimState,
  type VoxelWorldGrid,
} from '@brett-und-blatt/welt3d/light';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Group, Vector3 } from 'three';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { AnimalWorld, hashText, type SurfaceAt } from '../tiere';

/*
 * Zeichnet die Tiere aus `tiere.ts` (#1689) mit den Passtieren aus figur3d. Die Logik (wo, wann, wohin)
 * liegt komplett in `tiere.ts`; hier entstehen nur Figuren, Posen und Aufräumen.
 */

/** Höhe eines Tiers in Blöcken (ein Passtier steht dem Kind etwa bis zur Hüfte). */
const ANIMAL_HEIGHT = 0.8;
/** Alle Sekunde den Umkreis neu abgleichen. */
const SYNC_INTERVAL = 0.6;

interface Visual {
  group: Group;
  figure: Figure3d;
  anim: FigureAnimState;
}

/** Oberfläche einer Spalte: oberster fester Block mit freien Blöcken darüber; Wasser und ungeladene Chunks zählen nicht. */
export function surfaceFromGrid(grid: VoxelWorldGrid): SurfaceAt {
  return (x, z) => {
    const wx = Math.floor(x);
    const wz = Math.floor(z);
    if (!grid.isInsideWorld(wx, 2, wz)) return null;
    if (!grid.hasChunk([Math.floor(wx / 16), 0, Math.floor(wz / 16)])) return null;
    for (let y = VOXEL_MAX_Y - 2; y >= 1; y -= 1) {
      const def = getVoxelBlockDef(grid.getBlock(wx, y, wz));
      if (def.solid) {
        const above = getVoxelBlockDef(grid.getBlock(wx, y + 1, wz));
        const above2 = getVoxelBlockDef(grid.getBlock(wx, y + 2, wz));
        return !above.solid && !above2.solid && !above.liquid ? y + 1 : null;
      }
    }
    return null;
  };
}

function specFor(kind: string): FigureSpec {
  return { ...DEFAULT_FIGURE, pet: { ...DEFAULT_FIGURE.pet, kind } };
}

export function WorldAnimals({
  gridRef,
  playerPoseRef,
  quality,
}: {
  gridRef: RefObject<VoxelWorldGrid>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  quality: Figure3dQuality;
}) {
  const holder = useRef<Group>(null);
  const worldRef = useRef<AnimalWorld | null>(null);
  const visuals = useRef(new Map<string, Visual>());
  const sinceSync = useRef(SYNC_INTERVAL);
  const surfaceRef = useRef<{ grid: VoxelWorldGrid; at: SurfaceAt } | null>(null);

  useEffect(() => {
    const map = visuals.current;
    return () => {
      for (const v of map.values()) {
        v.group.removeFromParent();
        v.figure.dispose();
      }
      map.clear();
      worldRef.current = null;
    };
  }, []);

  const scratch = useMemo(() => new Vector3(), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const grid = gridRef.current;
    if (!grid || !holder.current) return;
    if (!surfaceRef.current || surfaceRef.current.grid !== grid) {
      surfaceRef.current = { grid, at: surfaceFromGrid(grid) };
      worldRef.current = new AnimalWorld(grid.seed);
      for (const v of visuals.current.values()) {
        v.group.removeFromParent();
        v.figure.dispose();
      }
      visuals.current.clear();
      sinceSync.current = SYNC_INTERVAL;
    }
    const surface = surfaceRef.current.at;
    const world = worldRef.current!;
    const pos = playerPoseRef.current.pos;

    sinceSync.current += dt;
    if (sinceSync.current >= SYNC_INTERVAL) {
      sinceSync.current = 0;
      world.sync(Math.floor(pos[0] / 16), Math.floor(pos[2] / 16), surface);
    }
    world.step(dt, surface);

    const live = new Set<string>();
    for (const a of world.list()) {
      live.add(a.id);
      let v = visuals.current.get(a.id);
      if (!v) {
        const figure = buildFigure3d(specFor(a.kind), { who: 'pet', quality, outline: false });
        const size = figure.bounds.getSize(scratch);
        const scale = ANIMAL_HEIGHT / Math.max(1e-6, size.y);
        const centre = figure.bounds.getCenter(new Vector3());
        figure.root.scale.setScalar(scale);
        figure.root.position.set(-centre.x * scale, -figure.bounds.min.y * scale, -centre.z * scale);
        const group = new Group();
        group.name = 'kzl-tier';
        group.add(figure.root);
        holder.current.add(group);
        v = { group, figure, anim: createFigureAnimState('pet', hashText(a.id)) };
        visuals.current.set(a.id, v);
      }
      v.group.position.set(a.x, a.y, a.z);
      v.group.rotation.y = a.yaw;
      v.anim = stepFigureAnim(v.anim, { vel: [a.vx, 0, a.vz], grounded: true, action: null }, dt * 1000);
      const mix = figureAnimToMix(v.anim);
      v.figure.pose(mix.clipId, mix.ms, {
        ...(mix.from ? { from: mix.from } : {}),
        ...(mix.over ? { over: mix.over } : {}),
      });
    }
    for (const [id, v] of visuals.current) {
      if (live.has(id)) continue;
      v.group.removeFromParent();
      v.figure.dispose();
      visuals.current.delete(id);
    }
    (window as unknown as { __kloetzchenTiere?: number }).__kloetzchenTiere = visuals.current.size;
  });

  return <group ref={holder} name="kzl-tiere" />;
}
