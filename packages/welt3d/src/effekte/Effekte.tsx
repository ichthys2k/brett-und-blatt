/*
 * Zeichnet einen `EffektVorrat` (Staub, Funken, Spritzer, Konfetti) als ein InstancedMesh: ein Zeichenaufruf, solange etwas
 * fliegt, sonst keiner. In die Szene stellen und den Vorrat von überall füttern.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Color, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, OctahedronGeometry } from 'three';
import { EFFEKT_MAX, type EffektVorrat } from './light';

export * from './light';

export function EffektSchicht({ vorrat }: { vorrat: EffektVorrat }) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(new OctahedronGeometry(1, 0), new MeshBasicMaterial({ toneMapped: false }), EFFEKT_MAX);
    m.name = 'effekte';
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.setColorAt(0, new Color(1, 1, 1));
    m.count = 0;
    m.visible = false;
    return m;
  }, []);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  const hilfe = useMemo(() => ({ o: new Object3D(), c: new Color() }), []);
  useFrame((_, dt) => {
    vorrat.schritt(Math.min(dt, 0.05));
    const n = vorrat.teilchen.length;
    mesh.count = n;
    mesh.visible = n > 0;
    if (n === 0) return;
    const { o, c } = hilfe;
    vorrat.teilchen.forEach((t, i) => {
      // Statt durchsichtig zu werden, schrumpfen die Teilchen: So genügt ein deckendes Material.
      const rest = 1 - t.alter / t.dauer;
      const s = t.groesse * Math.min(1, rest * 2.5);
      o.position.set(t.x, t.y, t.z);
      o.rotation.set(t.dreh, t.dreh * 0.7, 0);
      o.scale.set(s, s, s * t.flach);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.setHex(t.farbe));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
