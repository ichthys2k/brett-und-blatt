import { useEffect, useMemo, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Raycaster, Vector2, type ShaderMaterial } from 'three';
import { ITEM_AIM_REACH, getVoxelBlockDef, raycastVoxel, type Vec3, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';
import { lookDirectionFromYawPitch } from '../world';
import type { ItemsBridge } from './beuteBridge';

/*
 * Liegende Beute je Bild: fallen lassen, beim Darüberlaufen aufheben, den Gegenstand im Blick bestimmen („Benutzen“) und
 * zeichnen. Antippen am Handy und die Hand in der Brille greifen direkt zu.
 */

/** So nah muss die Hand in der Brille herankommen (Blöcke). */
const HAND_REACH = 0.45;
/** Ein Tipp: kurz und ohne Wischen, sonst ist es Umsehen. */
const TAP_MS = 300;
const TAP_PX = 12;

interface Props {
  kreislauf: { items?: ItemsBridge | null };
  gridRef: RefObject<VoxelWorldGrid>;
  playerPoseRef: RefObject<{ pos: readonly [number, number, number] }>;
  cameraTargetRef: RefObject<{ yaw: number; pitch: number }>;
  /** Block-Material der Welt: Kacheln, Nebel und Tageslicht. */
  blockMaterialRef: RefObject<ShaderMaterial | null>;
  /** Ich-Ansicht in der Brille: Hände greifen. */
  hands: boolean;
}

export function WorldBeute({ kreislauf, gridRef, playerPoseRef, cameraTargetRef, blockMaterialRef, hands }: Props) {
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);
  const ray = useMemo(() => new Raycaster(), []);

  useEffect(() => {
    let down: { id: number; x: number; y: number; at: number } | null = null;
    // Die Wischfläche fürs Umsehen liegt über dem Bild; Knöpfe und Fenster zählen nicht.
    const onScene = (t: EventTarget | null) => t === canvas || (t instanceof Element && t.classList.contains('w3d-touch-swipe'));
    const start = (e: PointerEvent) => {
      down = e.pointerType !== 'mouse' && e.isPrimary && onScene(e.target) ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() } : null;
    };
    const end = (e: PointerEvent) => {
      const d = down;
      down = null;
      const items = kreislauf.items;
      if (!items || !d || d.id !== e.pointerId || performance.now() - d.at > TAP_MS || Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_PX) return;
      const box = canvas.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
      const origin = ray.ray.origin.toArray() as Vec3;
      const dir = ray.ray.direction.toArray() as Vec3;
      const wall = raycastVoxel(origin, dir, 40, gridRef.current.blockQuery(), false);
      const scope = { now: performance.now(), viewer: items.viewer(), player: playerPoseRef.current.pos };
      const hit = items.view.aimAt({ ...scope, origin, dir, far: wall?.distance ?? 40 });
      if (hit) items.view.grab(hit.data.id, scope);
    };
    window.addEventListener('pointerdown', start, true);
    window.addEventListener('pointerup', end, true);
    return () => {
      window.removeEventListener('pointerdown', start, true);
      window.removeEventListener('pointerup', end, true);
    };
  }, [camera, canvas, gridRef, kreislauf, playerPoseRef, ray]);

  // Für Browserproben: was liegt, was im Blick ist und was es zeichnet.
  useEffect(() => {
    const w = window as unknown as { __kloetzchenBeute?: () => unknown };
    w.__kloetzchenBeute = () => {
      const items = kreislauf.items;
      return items ? { liegt: items.view.list().map((e) => ({ ...e.data, y: e.y })), imBlick: items.aimed?.data.id ?? null, yaw: cameraTargetRef.current.yaw, bild: items.fx.stats } : null;
    };
    return () => {
      delete w.__kloetzchenBeute;
    };
  }, [cameraTargetRef, kreislauf]);

  useFrame(({ gl }, dt, frame) => {
    const items = kreislauf.items;
    if (!items) return;
    const now = performance.now();
    const player = playerPoseRef.current.pos;
    const viewer = items.viewer();
    const scope = { now, viewer, player };
    const grid = gridRef.current;
    if (blockMaterialRef.current) items.fx.linkBlocks(blockMaterialRef.current);

    for (const r of items.view.update({ ...scope, dt, solid: (x, y, z) => getVoxelBlockDef(grid.getBlock(x, y, z)).solid })) {
      items.send({ type: 'worldItemPickup', id: r.id, op: r.op });
    }
    // Gemeldete Beute, die der Server nie zeigte (Rückschalter, Rate): nichts geht verloren, sie kommt direkt in den Beutel.
    const stale = items.awaiting.filter((a) => now - a.at > 3000);
    if (stale.length > 0) {
      items.awaiting = items.awaiting.filter((a) => now - a.at <= 3000);
      for (const a of stale) items.onBooked(a.item, a.count);
    }

    items.aimed = null;
    if (items.view.size > 0) {
      const origin: Vec3 = [player[0], player[1] + 1.5, player[2]];
      const dir = lookDirectionFromYawPitch(cameraTargetRef.current.yaw, cameraTargetRef.current.pitch);
      const far = ITEM_AIM_REACH + 1;
      items.aimed = items.view.aimAt({ ...scope, origin, dir, far: raycastVoxel(origin, dir, far, grid.blockQuery(), false)?.distance ?? far });
      const xr = frame as XRFrame | undefined;
      const space = hands && gl.xr.isPresenting ? gl.xr.getReferenceSpace() : null;
      if (xr && space) {
        for (const src of gl.xr.getSession()?.inputSources ?? []) {
          const p = src.gripSpace ? xr.getPose(src.gripSpace, space)?.transform.position : undefined;
          if (!p) continue;
          for (const e of items.view.list()) {
            if (Math.hypot(e.data.pos[0] - p.x, e.y - p.y, e.data.pos[2] - p.z) <= HAND_REACH) items.view.grab(e.data.id, scope);
          }
        }
      }
    }
    items.fx.update(items.view, viewer, now, player);
  });
  return null;
}
