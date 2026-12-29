import { useEffect, useMemo } from 'react';
import { ConeGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { schluchtX } from '../geo/schlucht';
import type { Relief } from '../relief';
import { hash2 } from '../rng';

/*
 * Die Tannenwand des Schwarzwalds hinter der Schlucht: in vier Reihen schlichte dunkle Kegel (ein Zeichenaufruf, rund
 * zehntausend Dreiecke). Sie machen den Wald auch auf die Entfernung dicht; nah davor stehen die Bäume der Bepflanzung.
 */

/** Abstand der Reihen westlich von der Mitte der Schlucht. */
const REIHEN = [62, 92, 140, 230] as const;
const ABSTAND = 17;

function baue(relief: Pick<Relief, 'y'>): InstancedMesh {
  const geo = new ConeGeometry(1, 1, 6, 1, true).translate(0, 0.5, 0);
  const material = new MeshLambertMaterial({ color: '#1f3f2c' });
  const lagen: Matrix4[] = [];
  REIHEN.forEach((w, r) => {
    for (let z = -3000, i = 0; z <= 3300; z += ABSTAND, i += 1) {
      const zz = z + 12 * (hash2(9211, i, r) - 0.5);
      const x = schluchtX(zz) - w - 26 * hash2(9212, i, r);
      const hoch = 16 + 14 * hash2(9213, i, r);
      lagen.push(new Matrix4().compose(new Vector3(x, relief.y(x, zz) - 2, zz), new Quaternion(), new Vector3(hoch * 0.3, hoch, hoch * 0.3)));
    }
  });
  const mesh = new InstancedMesh(geo, material, lagen.length);
  lagen.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.computeBoundingSphere();
  return mesh;
}

export function Tannenwand({ relief }: { relief: Pick<Relief, 'y'> }) {
  const mesh = useMemo(() => (NEUE_LANDSCHAFT ? baue(relief) : null), [relief]);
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
