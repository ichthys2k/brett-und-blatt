/* Regale, Bücher und Teppiche im Saal des Rathauses (`rathaus.ts`) als ein Netz aus farbigen Kästen. */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, Matrix4, type InstancedMesh } from 'three';
import { rathausMoebel } from '../rathaus';

export function RathausInnen() {
  const kaesten = useMemo(rathausMoebel, []);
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
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, kaesten.length]}>
      <boxGeometry args={[1, 1, 1]} />
      {/* Etwas Eigenleuchten, damit der Saal ohne Sonne nicht düster wirkt. */}
      <meshLambertMaterial emissive="#ffffff" emissiveIntensity={0.06} />
    </instancedMesh>
  );
}
