import { wasserStoff } from '@brett-und-blatt/welt3d/stoffe';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { DoubleSide } from 'three';
import { WASSER_Y } from '../relief';

/** Farbe des Wassers von Echaz, Neckar und Meer; auch die ferne Kulisse nimmt sie. */
export const FLUSS_FARBE = '#3d8cba';

/**
 * Die eine Wasserebene der Welt: Flüsse, Teiche und Meer liegen in den Senken des Geländes darunter. `schlicht`
 * („Sparsam“ und Brille): glattes, beleuchtetes Wasser ohne Himmelsspiegelung.
 */
export function FlussWasser({ schlicht }: { schlicht: boolean }) {
  const zeit = useMemo(() => ({ value: 0 }), []);
  const fein = useMemo(() => {
    if (schlicht) return null;
    const material = wasserStoff(FLUSS_FARBE, 0.78, zeit, { beidseitig: true, wellen: 0.9 });
    // In der Tiefe nach hinten gerückt: Sonst flimmert es in der Ferne blau über flaches Land (Tiefenpuffer).
    material.polygonOffset = true;
    material.polygonOffsetUnits = 1;
    material.forceSinglePass = true;
    return material;
  }, [schlicht, zeit]);
  useEffect(() => () => fein?.dispose(), [fein]);
  const ruhig = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useFrame((_, dt) => {
    if (!ruhig) zeit.value += Math.min(dt, 0.1);
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WASSER_Y, 0]} {...(fein ? { material: fein } : {})}>
      <planeGeometry args={[7000, 7000]} />
      {/* Durchscheinend und von beiden Seiten: So sieht man Tauchende und von unten die Oberfläche. */}
      {!fein && <meshStandardMaterial color="#4fa8d6" roughness={0.35} transparent opacity={0.72} side={DoubleSide} depthWrite={false} forceSinglePass polygonOffset polygonOffsetFactor={0} polygonOffsetUnits={1} />}
    </mesh>
  );
}
