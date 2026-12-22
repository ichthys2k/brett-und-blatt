import type { VoxelWorldGrid, Vec3 } from '@brett-und-blatt/welt3d/light';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { MOBS, MOB_LIMIT_DESKTOP, MOB_PARTS_MAX, MobWorld, mobPartPose, type MobPartPose } from '../mobs';

/*
 * Zeichnet alle Klötzchen-Wesen (#2230) in einem einzigen instanzierten Netz aus Einheitswürfeln: ein Zeichenaufruf und
 * keine Lichter, gleich wie viele da sind. Wo sie sind und wie sie sich bewegen, steht in `mobs.ts`.
 */

const MAX_PARTS = MOB_LIMIT_DESKTOP * MOB_PARTS_MAX;
const COLORS = MOBS.map((m) => m.parts.map((p) => new Color(p.color)));
const UP = new Vector3(0, 1, 0);

/** Verbindung zwischen Zeichnen (jedes Bild) und Netz (viermal je Sekunde), außerhalb von React. */
export interface MobLink {
  world: MobWorld | null;
  /** Rechnet dieses Gerät? Allein immer, im Raum nur die Führung der Welt. */
  authority: () => boolean;
  /** Lagen der anderen in der Welt. */
  others: () => readonly Vec3[];
}
export const createMobLink = (): MobLink => ({ world: null, authority: () => true, others: () => [] });

export function WorldMobs({
  gridRef,
  playerPoseRef,
  link,
  limit,
  home,
}: {
  gridRef: RefObject<VoxelWorldGrid>;
  playerPoseRef: RefObject<AvatarPoseRefState>;
  link: MobLink;
  limit: number;
  home: readonly [number, number];
}) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial(), MAX_PARTS);
    m.name = 'kzl-wesen';
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.setColorAt(0, COLORS[0]![0]!);
    m.instanceColor!.setUsage(DynamicDrawUsage);
    // Die Hülle wandert jedes Bild; geprüft wird stattdessen je Wesen gegen den Nebel.
    m.frustumCulled = false;
    m.count = 0;
    m.visible = false;
    return m;
  }, []);
  const calm = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const tmp = useMemo(() => ({ m: new Matrix4(), pos: new Vector3(), scale: new Vector3(), q: new Quaternion(), part: { x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0 } as MobPartPose }), []);

  useEffect(
    () => () => {
      link.world = null;
      mesh.geometry.dispose();
      (mesh.material as MeshLambertMaterial).dispose();
      mesh.dispose();
      delete (window as unknown as { __kloetzchenWesen?: number }).__kloetzchenWesen;
    },
    [link, mesh],
  );

  useFrame(({ scene }, dt) => {
    const grid = gridRef.current;
    if (!grid) return;
    if (!link.world || link.world.grid !== grid) link.world = new MobWorld(grid, { limit, home });
    const own = playerPoseRef.current.pos;
    link.world.step(dt, [own, ...link.others()], link.authority());
    const far = scene.fog && 'far' in scene.fog ? (scene.fog.far as number) + 2 : Infinity;
    let n = 0;
    for (const mob of link.world.mobs.values()) {
      const def = MOBS[mob.kind]!;
      const [x, y, z] = mob.agent.pos;
      if (Math.hypot(x - own[0], z - own[2]) > far || n + def.parts.length > MAX_PARTS) continue;
      const { yaw } = mob.agent;
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      tmp.q.setFromAxisAngle(UP, yaw);
      for (let i = 0; i < def.parts.length; i += 1) {
        const o = mobPartPose(def, def.parts[i]!, i, mob.t, mob.moving, calm, tmp.part);
        tmp.pos.set(x + o.x * cos + o.z * sin, y + o.y, z - o.x * sin + o.z * cos);
        tmp.scale.set(o.sx, o.sy, o.sz);
        mesh.setMatrixAt(n, tmp.m.compose(tmp.pos, tmp.q, tmp.scale));
        mesh.setColorAt(n, COLORS[mob.kind]![i]!);
        n += 1;
      }
    }
    mesh.count = n;
    mesh.visible = n > 0;
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, n * attr.itemSize);
      attr.needsUpdate = n > 0;
    }
    (window as unknown as { __kloetzchenWesen?: number }).__kloetzchenWesen = link.world.mobs.size;
  });

  return <primitive object={mesh} />;
}
