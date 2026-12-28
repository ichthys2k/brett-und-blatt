/* Zeichnet die Seilbahn: Stützen und Stationen, die umlaufenden Gondeln und die, in der man sitzt. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { MeshBasicMaterial, MeshStandardMaterial, type Group } from 'three';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { GONDEL_TEMPO, imUmlauf, kabineZu, umlaufLaenge, type Lage, type Trasse } from '../schlitten/gondel';
import { bahnForm, kabinenForm, laternenForm } from './gondelModell';
import type { SchlittenLage } from './useSchlitten';

const KABINEN = 8;
/** So viele Gondeln für sitzende Mitspieler gleichzeitig. */
const MITFAHRER = 4;

export function Gondelbahn({ seil, boden, lageRef, poseRefs }: { seil: Trasse; boden: (x: number, z: number) => number; lageRef: RefObject<SchlittenLage>; poseRefs?: RefObject<Map<string, RefObject<AvatarPoseRefState>>> }) {
  const teile = useMemo(
    () => ({
      bahn: bahnForm(seil, boden),
      kabine: kabinenForm(),
      laterne: laternenForm(),
      stoff: new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1 }),
      licht: new MeshBasicMaterial({ color: '#ffd27a' }),
    }),
    // Der Boden ändert sich mit derselben Welt wie die Trasse.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seil],
  );
  useEffect(() => () => Object.values(teile).forEach((t) => t.dispose()), [teile]);
  const umlaufend = useRef<(Group | null)[]>([]);
  const fremde = useRef<(Group | null)[]>([]);
  const eigene = useRef<Group>(null);
  const setze = (g: Group, k: Lage, wiege = 0) => {
    g.visible = true;
    g.position.set(k.x, k.y, k.z);
    g.rotation.set(0, k.dreh, wiege, 'YXZ');
  };
  useFrame(({ clock }) => {
    // Die eigene Gondel wartet unten in der Station, solange man nicht fährt.
    const sitzt = lageRef.current.gondel;
    const e = eigene.current;
    const meine = imUmlauf(seil, sitzt === null ? 0 : Math.min(sitzt, seil.laenge - 0.01));
    if (e) setze(e, meine);
    const umlauf = umlaufLaenge(seil);
    umlaufend.current.forEach((g, i) => {
      if (!g) return;
      const k = imUmlauf(seil, clock.elapsedTime * GONDEL_TEMPO * 0.35 + (i * umlauf) / KABINEN);
      setze(g, k, Math.sin(clock.elapsedTime * 1.3 + i * 2) * 0.035);
      // Nie durch die eigene hindurch.
      if (Math.hypot(k.x - meine.x, k.y - meine.y, k.z - meine.z) < 4) g.visible = false;
    });
    let n = 0;
    for (const ref of poseRefs?.current?.values() ?? []) {
      if (n >= MITFAHRER) break;
      const p = ref.current;
      const k = p && p.clip === 'sitzen' ? kabineZu(seil, p.pos) : null;
      const g = fremde.current[n];
      if (!k || !g || Math.hypot(k.x - meine.x, k.y - meine.y, k.z - meine.z) < 2) continue;
      setze(g, k);
      n += 1;
    }
    for (; n < MITFAHRER; n += 1) if (fremde.current[n]) fremde.current[n]!.visible = false;
  });
  const gondel = (
    <>
      <mesh geometry={teile.kabine} material={teile.stoff} />
      <mesh geometry={teile.laterne} material={teile.licht} />
    </>
  );
  return (
    <>
      <mesh geometry={teile.bahn} material={teile.stoff} />
      {Array.from({ length: KABINEN }, (_, i) => (
        <group key={i} ref={(g) => void (umlaufend.current[i] = g)}>
          {gondel}
        </group>
      ))}
      {Array.from({ length: MITFAHRER }, (_, i) => (
        <group key={i} ref={(g) => void (fremde.current[i] = g)} visible={false}>
          {gondel}
        </group>
      ))}
      <group ref={eigene}>{gondel}</group>
    </>
  );
}
