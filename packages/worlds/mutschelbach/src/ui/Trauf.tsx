import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Color, ConeGeometry, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { felsNetz } from '../felsen/form';
import type { Relief } from '../relief';
import { traufFelsen, traufWald, type Krone } from '../trauf';
import { mitFernDunst } from './fernDunst';

/*
 * Probe „Albtrauf“: Buchenwald als Kronen-Teppich und der Felskranz, je instanziert. Der Wald ist in Streifen von
 * `STREIFEN` Metern geteilt, damit nur gezeichnet wird, was im Bild liegt.
 */
const STREIFEN = 200;
const LAUB = ['#2f5426', '#3b6a2c', '#4a7c31', '#5b8a37', '#6d8f34'].map((c) => new Color(c));
const NADEL = new Color('#1f3d2a');

export function Trauf({ relief }: { relief: Relief }) {
  const netze = useMemo(() => {
    const out: InstancedMesh[] = [];
    const stoff = mitFernDunst(new MeshStandardMaterial({ roughness: 1, flatShading: true, emissive: '#0c1608' }));
    const buche = new IcosahedronGeometry(1, 0);
    const fichte = new ConeGeometry(0.75, 2.6, 6, 1, true);
    const o = new Object3D();
    const streifen = new Map<string, Krone[]>();
    for (const k of traufWald()) {
      const key = `${Math.floor(k.x / STREIFEN)},${k.nadel ? 1 : 0}`;
      streifen.set(key, [...(streifen.get(key) ?? []), k]);
    }
    for (const [key, kronen] of streifen) {
      const nadel = key.endsWith(',1');
      const m = new InstancedMesh(nadel ? fichte : buche, stoff, kronen.length);
      kronen.forEach((k, i) => {
        o.position.set(k.x, relief.y(k.x, k.z) + k.r * (nadel ? 1.15 : 0.55), k.z);
        o.rotation.set(0, i * 2.4, 0);
        o.scale.set(k.r, k.r * (nadel ? 1.15 : 0.95), k.r);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        m.setColorAt(i, nadel ? NADEL : LAUB[Math.min(LAUB.length - 1, Math.floor(k.farbe * LAUB.length))]!);
      });
      out.push(m);
    }

    const kalk = mitFernDunst(new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, emissive: '#7a7564' }));
    const felsen = traufFelsen();
    for (let v = 0; v < 4; v += 1) {
      const netz = felsNetz({ form: 'turm', stufe: 2, farbe: [236, 230, 212], moos: 0.3, variante: v + 3 });
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(netz.positions, 3));
      g.setAttribute('normal', new BufferAttribute(netz.normals, 3));
      g.setAttribute('color', new BufferAttribute(netz.colors, 3));
      const teile = felsen.filter((f) => f.variante === v);
      const m = new InstancedMesh(g, kalk, teile.length);
      teile.forEach((f, i) => {
        o.position.set(f.x, relief.y(f.x, f.z - 3) - 4, f.z);
        o.rotation.set(0, f.dreh, 0);
        o.scale.set(f.breite, f.hoehe, 9);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      out.push(m);
    }
    for (const m of out) {
      m.matrixAutoUpdate = false;
      m.userData.keinSchattenwurf = true;
      m.computeBoundingSphere();
    }
    return out;
  }, [relief]);

  useEffect(
    () => () => {
      for (const m of netze) {
        m.geometry.dispose();
        (m.material as MeshStandardMaterial).dispose();
        m.dispose();
      }
    },
    [netze],
  );

  return (
    <>
      {netze.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}
