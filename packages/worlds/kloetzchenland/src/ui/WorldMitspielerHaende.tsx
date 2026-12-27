import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { BoxGeometry, Euler, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, type Object3D } from 'three';
import { HAND_PARTS, REMOTE_HANDS_MAX, REMOTE_HANDS_MAX_PARTS, handParts, type HandKind } from '../hand';
import type { HaendeNetz } from '../haendeNetz';
import { TIER, WOOD } from './WorldHaende';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

/*
 * Werkzeuge und Ausrüstung in den Händen der Mitspieler, für alle zusammen ein Zeichenaufruf. Die Modelle sind dieselben wie in
 * der eigenen Hand (`../hand.ts`); sie hängen am Unterarm der Figur und schwingen deshalb mit ihrer Bewegung mit.
 */

/** Weiter weg ist ein Werkzeug nicht mehr zu erkennen (Blöcke). */
const DRAW_DISTANCE = 40;
/** Fast unsichtbare Figuren (Schutzblase) halten auch nichts sichtbar. */
const MIN_FADE = 0.6;

/** Lage am Unterarm in Figur-Einheiten: Der Stiel zeigt aus der Faust nach vorn oben, die Schneide nach unten. */
const TOOL_GRIP = new Matrix4()
  .compose(new Vector3(0, -3.4, 0.8), new Quaternion().setFromEuler(new Euler(0.85, -Math.PI / 2, 0)), new Vector3(11, 11, 11))
  .multiply(new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(-1, 0, 0), new Vector3(0, -1, 0)));
const upright = (scale: number) => new Matrix4().compose(new Vector3(0, -3.4, 1.8), new Quaternion().setFromEuler(new Euler(0.18, Math.PI + 0.32, 0)), new Vector3(scale, scale, scale));
const GRIPS: Readonly<Partial<Record<HandKind, Matrix4>>> = { bogen: upright(8), schutzschild: upright(10) };

interface Props {
  netz: HaendeNetz;
  members: readonly { id: string }[];
  boneRef: (id: string) => RefObject<Object3D | null>;
  fadeRef: (id: string) => RefObject<number>;
  playerPoseRef: RefObject<{ pos: readonly [number, number, number] }>;
  poseRef: (id: string) => RefObject<{ pos: readonly [number, number, number] }>;
}

export function WorldMitspielerHaende({ netz, members, boneRef, fadeRef, playerPoseRef, poseRef }: Props) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial({ emissive: '#3a332c' }), REMOTE_HANDS_MAX_PARTS);
    ruesteSaum(m.material as MeshLambertMaterial);
    m.name = 'kzl-mitspieler-haende';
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
      delete (window as unknown as { __kloetzchenHaende?: unknown }).__kloetzchenHaende;
    },
    [mesh],
  );
  const tmp = useMemo(() => ({ inverse: new Matrix4(), hand: new Matrix4(), part: new Matrix4(), pos: new Vector3(), scale: new Vector3(), id: new Quaternion() }), []);

  useFrame(() => {
    let n = 0;
    let figures = 0;
    if (netz.hands.size > 0 && mesh.parent) {
      const me = playerPoseRef.current.pos;
      const near = members
        .flatMap(({ id }) => {
          const item = netz.hands.get(id);
          const bone = item ? boneRef(id).current : null;
          const p = poseRef(id).current.pos;
          const d = Math.hypot(p[0] - me[0], p[1] - me[1], p[2] - me[2]);
          return item && bone && d <= DRAW_DISTANCE && fadeRef(id).current >= MIN_FADE ? [{ item, bone, d }] : [];
        })
        .sort((a, b) => a.d - b.d)
        .slice(0, REMOTE_HANDS_MAX);
      if (near.length > 0) {
        mesh.parent.updateWorldMatrix(true, false);
        tmp.inverse.copy(mesh.parent.matrixWorld).invert();
      }
      for (const { item, bone } of near) {
        const { kind, tier } = handParts(item);
        bone.updateWorldMatrix(true, false);
        tmp.hand.multiplyMatrices(tmp.inverse, bone.matrixWorld).multiply(GRIPS[kind] ?? TOOL_GRIP);
        figures += 1;
        for (const [x, y, z, w, h, d, head] of HAND_PARTS[kind]) {
          mesh.setMatrixAt(n, tmp.part.compose(tmp.pos.set(x, y, z), tmp.id, tmp.scale.set(w, h, d)).premultiply(tmp.hand));
          mesh.setColorAt(n, head ? TIER[tier]! : WOOD);
          n += 1;
        }
      }
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
    // Für Browserproben.
    (window as unknown as { __kloetzchenHaende?: unknown }).__kloetzchenHaende = { andere: Object.fromEntries(netz.hands), figuren: figures, quader: n };
  });

  return <primitive object={mesh} />;
}
