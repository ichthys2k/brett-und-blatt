/* Regale, Bücher und Teppiche im Saal des Rathauses (`rathaus.ts`) als ein Netz aus farbigen Kästen. */
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Color, Matrix4, type InstancedMesh } from 'three';
import { buecherNah, rathausMoebel } from '../rathaus';

export function RathausInnen({ vr = false, focusRef }: { vr?: boolean; focusRef?: RefObject<{ pos: readonly number[] }> }) {
  // Bücher ans Ende: So lassen sie sich über die Instanzzahl weglassen.
  const kaesten = useMemo(() => rathausMoebel().sort((a, b) => Number(Boolean(a.buch)) - Number(Boolean(b.buch))), []);
  const ohneBuecher = useMemo(() => kaesten.filter((k) => !k.buch).length, [kaesten]);
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const netz = ref.current;
    if (!netz) return;
    const m = new Matrix4();
    const farbe = new Color();
    kaesten.forEach((k, i) => {
      netz.setMatrixAt(i, m.makeScale(k.sx, k.sy, k.sz).setPosition(k.x, k.y, k.z));
      netz.setColorAt(i, farbe.set(k.farbe));
    });
    netz.instanceMatrix.needsUpdate = true;
    if (netz.instanceColor) netz.instanceColor.needsUpdate = true;
    netz.computeBoundingSphere();
  }, [kaesten]);
  useFrame(() => {
    const netz = ref.current;
    const pos = focusRef?.current.pos;
    if (netz) netz.count = !vr || !pos || buecherNah(pos[0]!, pos[2]!) ? kaesten.length : ohneBuecher;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, kaesten.length]}>
      <boxGeometry args={[1, 1, 1]} />
      {/* Etwas Eigenleuchten, damit der Saal ohne Sonne nicht düster wirkt. */}
      <meshLambertMaterial emissive="#ffffff" emissiveIntensity={0.06} />
    </instancedMesh>
  );
}
