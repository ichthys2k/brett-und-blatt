import { useEffect, useMemo } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { felsNetz } from '../felsen/form';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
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
const STAMM = [0.34, 0.2, 0.12] as const;

/** Krone samt Stamm (in Kronen-Halbmessern, Mitte der Krone im Ursprung); der Stamm ist dunkler eingefärbt. */
function baum(krone: BufferGeometry, unten: number): BufferGeometry {
  const stamm = new BoxGeometry(0.22, unten, 0.22).translate(0, -unten / 2, 0).toNonIndexed();
  const teile = [krone.index ? krone.toNonIndexed() : krone, stamm];
  for (const [i, t] of teile.entries()) {
    t.deleteAttribute('uv');
    const n = t.getAttribute('position').count;
    t.setAttribute('color', new BufferAttribute(Float32Array.from({ length: n * 3 }, (_, k) => (i === 1 ? STAMM[k % 3]! : 1)), 3));
  }
  return mergeGeometries(teile)!;
}

/** Kronen dicht vor der Kamera verschwinden, damit man im Wald noch etwas sieht. */
function mitFreierSicht(m: MeshStandardMaterial): MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= smoothstep(9.0, 18.0, distance(cameraPosition.xz, instanceMatrix[3].xz));');
  };
  m.customProgramCacheKey = () => 'trauf-wald';
  return m;
}

export function Trauf({ relief }: { relief: Relief }) {
  // Handy und „Sparsam“: weniger, dafür größere Kronen.
  const schlicht = useSchlichterBoden();
  const netze = useMemo(() => {
    const out: InstancedMesh[] = [];
    const stoff = mitFernDunst(mitFreierSicht(new MeshStandardMaterial({ roughness: 1, flatShading: true, vertexColors: true, emissive: '#0c1608' })));
    const buche = baum(new IcosahedronGeometry(1, 0), 1.7);
    const fichte = baum(new ConeGeometry(0.75, 2.6, 6, 1, true), 1.6);
    const o = new Object3D();
    const streifen = new Map<string, Krone[]>();
    for (const k of traufWald(schlicht ? 8.2 : 6.2)) {
      const key = `${Math.floor(k.x / STREIFEN)},${k.nadel ? 1 : 0}`;
      streifen.set(key, [...(streifen.get(key) ?? []), k]);
    }
    for (const [key, kronen] of streifen) {
      const nadel = key.endsWith(',1');
      const m = new InstancedMesh(nadel ? fichte : buche, stoff, kronen.length);
      kronen.forEach((k, i) => {
        o.position.set(k.x, relief.y(k.x, k.z) + k.r * (nadel ? 1.6 : 1.25), k.z);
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
  }, [relief, schlicht]);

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
