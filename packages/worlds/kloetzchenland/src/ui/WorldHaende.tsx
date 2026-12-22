import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, Euler } from 'three';
import { TOOL_TIER_COLORS, gearParts, isGearKey, type GearKind } from '../werkzeug';
import type { NightBridge } from './nachtSteuerung';

/*
 * Ausrüstung in der eigenen Hand (#2230, Etappe 2) aus Klötzchen, in einem Zeichenaufruf: in der Ich-Ansicht unten im Bild, in
 * der Brille an den Controllern (Ausrüstung rechts, Schild und Bogen links). Von außen gesehen zeigt sie `AvatarRig3D`.
 */

/** Quader je Sorte in Metern; der Stiel zeigt nach vorn (−z), `head` trägt die Farbe der Stufe. */
type Part = readonly [x: number, y: number, z: number, w: number, h: number, d: number, head: boolean];
const PARTS: Readonly<Record<GearKind, readonly Part[]>> = {
  schwert: [[0, 0, 0, 0.04, 0.04, 0.16, false], [0, 0, -0.1, 0.05, 0.18, 0.04, false], [0, 0, -0.4, 0.025, 0.08, 0.56, true]],
  schlaegel: [[0, 0, -0.18, 0.045, 0.045, 0.6, false], [0, 0, -0.52, 0.18, 0.32, 0.18, true]],
  speer: [[0, 0, -0.35, 0.035, 0.035, 1.3, false], [0, 0, -1.08, 0.03, 0.1, 0.2, true]],
  bogen: [[0, 0, 0, 0.045, 0.22, 0.05, false], [0, 0.22, 0.04, 0.035, 0.26, 0.04, true], [0, -0.22, 0.04, 0.035, 0.26, 0.04, true], [0, 0.38, 0.11, 0.03, 0.1, 0.12, true], [0, -0.38, 0.11, 0.03, 0.1, 0.12, true]],
  schutzschild: [[0, 0, -0.06, 0.34, 0.4, 0.04, false], [0, 0.21, -0.06, 0.38, 0.04, 0.06, true], [0, -0.21, -0.06, 0.38, 0.04, 0.06, true], [-0.18, 0, -0.06, 0.04, 0.42, 0.06, true], [0.18, 0, -0.06, 0.04, 0.42, 0.06, true], [0, 0, -0.1, 0.12, 0.12, 0.04, true], [0, 0, -0.02, 0.2, 0.05, 0.04, true]],
};
const MAX = 14;
const WOOD = new Color('#8a5a2c');
const STRING = new Color('#f3f0e6');
const TIER = Object.fromEntries(Object.entries(TOOL_TIER_COLORS).map(([k, v]) => [k, new Color(v)])) as Record<string, Color>;
/** So lange dauert die Schlagbewegung (Sekunden). */
const SWING = 0.28;

export function WorldHaende({ night, view }: { night: NightBridge; view: 'first' | 'vr' | null }) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial({ emissive: '#3a332c' }), MAX);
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

  useFrame(({ gl, camera }, _dt, frame) => {
    let n = 0;
    const add = (x: number, y: number, z: number, w: number, h: number, d: number, color: Color) => {
      if (n >= MAX) return;
      tmp.part.compose(tmp.pos.set(x, y, z), tmp.id, tmp.scale.set(w, h, d)).premultiply(tmp.hand);
      mesh.setMatrixAt(n, tmp.part);
      mesh.setColorAt(n, color);
      n += 1;
    };
    const gear = (kind: GearKind, tier: string) => {
      for (const [x, y, z, w, h, d, head] of PARTS[kind]) add(x, y, z, w, h, d, head ? TIER[tier]! : WOOD);
    };
    const { run } = night;
    const item = night.item();
    const own = isGearKey(item) ? gearParts(item) : null;
    const shield = run.shieldUp ? gearParts(run.shieldUp) : null;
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
      if (rightKind && grip(rightKind.kind === 'bogen' ? 'left' : 'right')) gear(rightKind.kind, rightKind.tier);
      if (leftShield && rightKind?.kind !== 'bogen' && grip('left')) gear('schutzschild', leftShield.tier);
    } else if (view === 'first' && !gl.xr.isPresenting) {
      const aspect = 'aspect' in camera ? Math.min(1, (camera.aspect as number) / 1.4) : 1;
      const place = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
        tmp.q.setFromEuler(tmp.e.set(rx, ry, rz));
        tmp.hand.compose(tmp.pos.set(x * aspect, y, z), tmp.q, tmp.one).premultiply(camera.matrixWorld);
      };
      if (rightKind) {
        const k = calm || night.swing >= SWING ? 0 : Math.sin((night.swing / SWING) * Math.PI);
        if (rightKind.kind === 'bogen') {
          const d = run.drawn;
          place(0.3 - d * 0.12, -0.24 + d * 0.06, -0.75, 0, 0.1, -0.25 + d * 0.15);
          gear('bogen', rightKind.tier);
          if (d > 0) {
            add(0, 0, 0.1 + d * 0.15 - 0.25, 0.02, 0.02, 0.6, STRING);
            add(0, 0, 0.13 + d * 0.15, 0.05, 0.05, 0.06, STRING);
          }
        } else if (rightKind.kind === 'speer') {
          place(0.34, -0.3, -0.45 - k * 0.5, 0.08, 0.12, 0);
          gear('speer', rightKind.tier);
        } else {
          place(0.42 - k * 0.3, -0.38 + k * 0.05, -0.7 - k * 0.15, 0.75 - k * 1.1, 0.25 + k * 0.5, 0);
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
