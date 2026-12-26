/*
 * Die Sonne der kleineren 3D-Welten: ein gerichtetes Licht aus fester Richtung, das auf hohen Grafikstufen am Rechner
 * echte Schatten rund um den Blickpunkt wirft (`Sonnenschatten`). Am Handy, in VR und auf Grafik, die dabei abstürzt,
 * bleibt es beim bloßen Licht.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Vector3, type DirectionalLight, type Group } from 'three';
import { useGrafik } from '../grafik';
import { Sonnenschatten } from './Sonnenschatten';

/** So weit vor der Kamera liegt die Mitte des beschatteten Feldes. */
const VORAUS = 14;
/** Abstand des Lichts von der Mitte: weit genug, dass auch hohe Werfer vor der Schattenkamera liegen. */
const ABSTAND = 250;

export function Sonne({ richtung, intensity, color }: { richtung: readonly [number, number, number]; intensity: number; color?: string }) {
  const licht = useRef<DirectionalLight>(null);
  const traeger = useRef<Group>(null);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const stufe = useGrafik().stufe;
  const [handy] = useState(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  const [vr, setVr] = useState(false);
  const [x, y, z] = richtung;
  const ort = useMemo(() => new Vector3(x, y, z).setLength(ABSTAND), [x, y, z]);
  const blick = useMemo(() => new Vector3(), []);
  const fokus = useCallback((): [number, number, number] => {
    camera.getWorldDirection(blick).multiplyScalar(VORAUS).add(camera.position);
    return [blick.x, blick.y, blick.z];
  }, [camera, blick]);

  useFrame(() => {
    if (gl.xr.isPresenting !== vr) setVr(gl.xr.isPresenting);
  });

  return (
    <>
      <group ref={traeger}>
        <directionalLight ref={licht} position={ort} intensity={intensity} {...(color ? { color } : {})} />
      </group>
      {!handy && !vr && stufe >= 3 && <Sonnenschatten sonne={licht} traeger={traeger} fokus={fokus} />}
    </>
  );
}
