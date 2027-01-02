import { useEffect, useMemo } from 'react';
import { Color, ConeGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, type BufferGeometry } from 'three';
import { fingerGeraet, useDetailStufe } from '@brett-und-blatt/welt3d/boden';
import { sparGeraet } from '@brett-und-blatt/welt3d/grafik';
import { wandTanne, type Guete } from '../baum/form';
import { NEUE_BAEUME } from '../baum/wahl';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { schluchtX } from '../geo/schlucht';
import type { Relief } from '../relief';
import { hash2 } from '../rng';

/*
 * Die Tannenwand des Schwarzwalds hinter der Schlucht: in vier Reihen dunkle Tannen (ein Zeichenaufruf). Auf schwachen Geräten
 * sechs Dreiecke je Baum wie der alte Kegel, nur gezackt und mit Verlauf; sonst zwei oder drei Etagen. Sie machen den Wald
 * auch auf die Entfernung dicht; nah davor stehen die Bäume der Bepflanzung.
 */

/** Abstand der Reihen westlich von der Mitte der Schlucht. */
const REIHEN = [62, 92, 140, 230] as const;
const ABSTAND = 17;

/** Etagen und Dreiecke je Etage. */
const TANNEN: Readonly<Record<Guete, readonly [number, number]>> = { spar: [1, 6], normal: [2, 8], hoch: [3, 10] };
const GRUEN = ['#223f30', '#294a34', '#1d372c', '#2f5238', '#243f36'];

function baue(relief: Pick<Relief, 'y'>, guete: Guete): InstancedMesh {
  const geo: BufferGeometry = NEUE_BAEUME ? wandTanne(...TANNEN[guete]) : new ConeGeometry(1, 1, 6, 1, true).translate(0, 0.5, 0);
  const material = new MeshLambertMaterial(NEUE_BAEUME ? { vertexColors: true } : { color: '#1f3f2c' });
  const lagen: Matrix4[] = [];
  const farben: Color[] = [];
  const hoch_ = new Vector3(0, 1, 0);
  REIHEN.forEach((w, r) => {
    for (let z = -3000, i = 0; z <= 3300; z += ABSTAND, i += 1) {
      const zz = z + 12 * (hash2(9211, i, r) - 0.5);
      const x = schluchtX(zz) - w - 26 * hash2(9212, i, r);
      const hoch = 16 + 14 * hash2(9213, i, r);
      const breit = NEUE_BAEUME ? hoch * (0.24 + 0.12 * hash2(9214, i, r)) : hoch * 0.3;
      lagen.push(new Matrix4().compose(new Vector3(x, relief.y(x, zz) - 2, zz), new Quaternion().setFromAxisAngle(hoch_, hash2(9215, i, r) * 6.3), new Vector3(breit, hoch, breit)));
      // Fleckig wie ein Mischwald, hintere Reihen bläulicher.
      farben.push(new Color(GRUEN[Math.floor(hash2(9216, Math.floor(i / 3), r) * GRUEN.length)]!).lerp(new Color('#3d5a66'), r * 0.09).multiplyScalar(0.85 + 0.3 * hash2(9217, i, r)));
    }
  });
  const mesh = new InstancedMesh(geo, material, lagen.length);
  lagen.forEach((m, i) => {
    mesh.setMatrixAt(i, m);
    if (NEUE_BAEUME) mesh.setColorAt(i, farben[i]!);
  });
  mesh.computeBoundingSphere();
  return mesh;
}

export function Tannenwand({ relief }: { relief: Pick<Relief, 'y'> }) {
  const detail = useDetailStufe();
  const guete: Guete = sparGeraet() || detail === 'schlicht' ? 'spar' : fingerGeraet() || detail !== 'voll' ? 'normal' : 'hoch';
  const mesh = useMemo(() => (NEUE_LANDSCHAFT ? baue(relief, guete) : null), [relief, guete]);
  useEffect(
    () => () => {
      mesh?.geometry.dispose();
      (mesh?.material as MeshLambertMaterial | undefined)?.dispose();
      mesh?.dispose();
    },
    [mesh],
  );
  return mesh && <primitive object={mesh} />;
}
