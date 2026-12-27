import { buildFigure3d, type Figure3d, type Figure3dQuality } from '@brett-und-blatt/figur3d';
import type { VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { Group, Vector3 } from 'three';
import { BEWOHNER, BEWOHNER_DRAW_RADIUS, bewohnerVerhalten } from '../bewohner';
import { surfaceFromGrid, type SurfaceAt } from '../tiere';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

/*
 * Zeichnet die Bewohner aus `bewohner.ts` (3.G, #1846) als Figuren aus figur3d (ohne Tier, ohne Umriss: etwa 22
 * Zeichenaufrufe je Figur). Nur in der Nähe (`BEWOHNER_DRAW_RADIUS`) und nur am Tag; nachts sind sie im Haus.
 */

/** Größe einer Figur in Blöcken (wie die Spielerfigur). */
const PERSON_HEIGHT = 1.6;
/** Winken dauert 1,6 s, dann eine Pause. */
const WAVE_CYCLE_MS = 3200;
const WAVE_MS = 1600;

interface Visual {
  group: Group;
  figure: Figure3d;
  ms: number;
}

export function WorldBewohner({
  gridRef,
  playerPoseRef,
  quality,
  night,
  tusche = false,
}: {
  gridRef: RefObject<VoxelWorldGrid>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  quality: Figure3dQuality;
  night: () => boolean;
  /** Sticker-Stil: Kontur in Tusche. */
  tusche?: boolean;
}) {
  const holder = useRef<Group>(null);
  const visuals = useRef(new Map<string, Visual>());
  const surfaceRef = useRef<{ grid: VoxelWorldGrid; at: SurfaceAt } | null>(null);

  useEffect(() => {
    const map = visuals.current;
    return () => {
      for (const v of map.values()) {
        v.group.removeFromParent();
        v.figure.dispose();
      }
      map.clear();
    };
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const grid = gridRef.current;
    if (!grid || !holder.current) return;
    if (!surfaceRef.current || surfaceRef.current.grid !== grid) surfaceRef.current = { grid, at: surfaceFromGrid(grid) };
    const surface = surfaceRef.current.at;
    const pos = playerPoseRef.current.pos;
    const isNight = night();
    let drawn = 0;
    for (const b of BEWOHNER) {
      const dist = Math.hypot(b.day[0] - pos[0], b.day[1] - pos[2]);
      const mood = bewohnerVerhalten(isNight, dist);
      const y = surface(b.day[0], b.day[1]);
      let v = visuals.current.get(b.id);
      if (mood === 'zuhause' || dist > BEWOHNER_DRAW_RADIUS || y === null) {
        if (v) {
          v.group.removeFromParent();
          v.figure.dispose();
          visuals.current.delete(b.id);
        }
        continue;
      }
      if (!v) {
        const figure = buildFigure3d(b.figure, { who: 'person', quality, outline: false, tusche, merge: true });
        ruesteSaum(figure.root);
        const size = figure.bounds.getSize(new Vector3());
        const scale = PERSON_HEIGHT / Math.max(1e-6, size.y);
        const centre = figure.bounds.getCenter(new Vector3());
        figure.root.scale.setScalar(scale);
        figure.root.position.set(-centre.x * scale, -figure.bounds.min.y * scale, -centre.z * scale);
        const group = new Group();
        group.name = 'kzl-bewohner';
        group.add(figure.root);
        holder.current.add(group);
        v = { group, figure, ms: 0 };
        visuals.current.set(b.id, v);
      }
      drawn += 1;
      v.ms += dt * 1000;
      v.group.position.set(b.day[0], y, b.day[1]);
      // Wer nah ist, wird angeschaut; sonst schaut der Bewohner in seine feste Richtung.
      v.group.rotation.y = mood === 'winken' ? Math.atan2(pos[0] - b.day[0], pos[2] - b.day[1]) : b.yaw;
      const t = v.ms % WAVE_CYCLE_MS;
      // Winken ist ein Clip für den Oberkörper; darunter läuft das Stehen weiter.
      if (mood === 'winken' && t < WAVE_MS) v.figure.pose('stehen', v.ms, { over: { clip: 'winken', ms: t } });
      else v.figure.pose('stehen', v.ms);
    }
    (window as unknown as { __kloetzchenBewohner?: number }).__kloetzchenBewohner = drawn;
  });

  return <group ref={holder} name="kzl-bewohner" />;
}
