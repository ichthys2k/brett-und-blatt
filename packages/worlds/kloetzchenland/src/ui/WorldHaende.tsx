import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, Euler } from 'three';
import { HAND_MAX_PARTS, HAND_PARTS, VR_SWING_TILT, firstPersonPose, handParts, swingAmount, type HandKey, type HandKind, type HeldState } from '../hand';
import { TOOL_TIER_COLORS, gearParts, isToolKey } from '../werkzeug';
import type { NightBridge } from './nachtSteuerung';

/*
 * Werkzeug und Ausrüstung in der eigenen Hand (#2230) aus Klötzchen, in einem Zeichenaufruf: in der Ich-Ansicht unten im Bild, in
 * der Brille an den Controllern (rechts, Schild und Bogen links). Formen und Bewegungen stehen in `../hand.ts`.
 */

export const WOOD = new Color('#8a5a2c');
/** Ich-Ansicht: zum Auge hin verkleinert sieht das Bild gleich aus, aber das Werkzeug steckt nicht im Block direkt davor. */
const NEAR_SCALE = 0.25;
const STRING = new Color('#f3f0e6');
export const TIER = Object.fromEntries(Object.entries(TOOL_TIER_COLORS).map(([k, v]) => [k, new Color(v)])) as Record<string, Color>;

interface Props {
  /** Was die Hand hält (`itemInHand`). */
  item: HandKey | null;
  held: HeldState;
  /** Nur im Modus „Überleben“: gehobener Schild und gespannter Bogen. */
  night: NightBridge | null;
  view: 'first' | 'vr' | null;
  /** Hände anderweitig beschäftigt (Angeln). */
  busy: () => boolean;
}

export function WorldHaende({ item, held, night, view, busy }: Props) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial({ emissive: '#3a332c' }), HAND_MAX_PARTS);
    m.name = 'kzl-haende';
    m.setColorAt(0, WOOD);
    m.frustumCulled = false;
    m.visible = false;
    return m;
  }, []);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshLambertMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  const calm = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const tmp = useMemo(() => ({ base: new Matrix4(), hand: new Matrix4(), part: new Matrix4(), pos: new Vector3(), scale: new Vector3(), one: new Vector3(1, 1, 1), q: new Quaternion(), id: new Quaternion(), e: new Euler() }), []);

  useFrame(({ gl, camera }, dt, frame) => {
    held.swing += dt;
    let n = 0;
    const add = (x: number, y: number, z: number, w: number, h: number, d: number, color: Color) => {
      if (n >= HAND_MAX_PARTS) return;
      tmp.part.compose(tmp.pos.set(x, y, z), tmp.id, tmp.scale.set(w, h, d)).premultiply(tmp.hand);
      mesh.setMatrixAt(n, tmp.part);
      mesh.setColorAt(n, color);
      n += 1;
    };
    const gear = (kind: HandKind, tier: string) => {
      for (const [x, y, z, w, h, d, head] of HAND_PARTS[kind]) add(x, y, z, w, h, d, head ? TIER[tier]! : WOOD);
    };
    const free = !busy();
    const own = free && item ? handParts(item) : null;
    const shield = night?.run.shieldUp ? gearParts(night.run.shieldUp) : null;
    const k = swingAmount(held.swing, calm);
    // Schild als gewählter Gegenstand: hängt auch ungehoben an der Hand.
    const rightKind = own && own.kind !== 'schutzschild' ? own : null;
    const leftShield = shield ?? (own?.kind === 'schutzschild' ? own : null);

    if (view === 'vr' && gl.xr.isPresenting) {
      const session = gl.xr.getSession();
      const space = gl.xr.getReferenceSpace();
      const xr = frame as XRFrame | undefined;
      const grip = (hand: 'left' | 'right'): boolean => {
        const src = session ? [...session.inputSources].find((s) => s.handedness === hand && s.gripSpace) : undefined;
        const pose = src?.gripSpace && xr && space ? xr.getPose(src.gripSpace, space) : undefined;
        if (!pose) return false;
        const { position: p, orientation: o } = pose.transform;
        tmp.hand.compose(tmp.pos.set(p.x, p.y, p.z), tmp.q.set(o.x, o.y, o.z, o.w), tmp.one);
        return true;
      };
      if (rightKind && grip(rightKind.kind === 'bogen' ? 'left' : 'right')) {
        if (k > 0 && item && isToolKey(item)) tmp.hand.multiply(tmp.part.makeRotationX(-k * VR_SWING_TILT));
        gear(rightKind.kind, rightKind.tier);
      }
      if (leftShield && rightKind?.kind !== 'bogen' && grip('left')) gear('schutzschild', leftShield.tier);
    } else if (view === 'first' && !gl.xr.isPresenting) {
      const aspect = 'aspect' in camera ? Math.min(1, (camera.aspect as number) / 1.4) : 1;
      const place = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
        tmp.q.setFromEuler(tmp.e.set(rx, ry, rz));
        tmp.hand.compose(tmp.pos.set(x * aspect, y, z).multiplyScalar(NEAR_SCALE), tmp.q, tmp.scale.setScalar(NEAR_SCALE)).premultiply(camera.matrixWorld);
      };
      if (rightKind) {
        if (rightKind.kind === 'bogen') {
          const d = night?.run.drawn ?? 0;
          place(0.3 - d * 0.12, -0.24 + d * 0.06, -0.75, 0, 0.1, -0.25 + d * 0.15);
          gear('bogen', rightKind.tier);
          if (d > 0) {
            add(0, 0, 0.1 + d * 0.15 - 0.25, 0.02, 0.02, 0.6, STRING);
            add(0, 0, 0.13 + d * 0.15, 0.05, 0.05, 0.06, STRING);
          }
        } else if (rightKind.kind !== 'schutzschild') {
          place(...firstPersonPose(rightKind.kind, k));
          gear(rightKind.kind, rightKind.tier);
        }
      }
      if (leftShield && rightKind?.kind !== 'bogen') {
        if (shield) place(-0.3, -0.26, -0.75, 0, 0.12, 0);
        else place(-0.55, -0.52, -0.8, -0.2, 0.5, 0.15);
        gear('schutzschild', leftShield.tier);
      }
    }
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = n > 0;
    mesh.instanceColor!.needsUpdate = n > 0;
  });

  return <primitive object={mesh} />;
}
