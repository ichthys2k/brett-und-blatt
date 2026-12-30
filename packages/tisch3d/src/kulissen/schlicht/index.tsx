/**
 * Kulisse „Schlicht“ (#1498): der bisherige Holztisch des Web-3D-Modus ohne Umgebung – Rückfall für alle
 * Tischarten ohne eigene Kulisse. In der VR-App zeichnet sie nichts (dort steht der Tavernentisch).
 */
import { Tischplatte } from '../bausteine/tischplatte';
import type { Backdrop, BackdropProps } from '../types';
import { Lampe } from '../../stoff';

function Schlicht({ vr = false, worldScale = 1, yOffset = 0 }: BackdropProps) {
  if (vr) return null;
  const s = Math.max(0.1, worldScale);
  return (
    <>
      <color attach="background" args={['#24170e']} />
      <hemisphereLight args={['#fff0d8', '#3a2616', 0.55]} />
      <directionalLight position={[0.6, 1.4, 0.9]} intensity={1.7} color="#ffedd0" />
      <group position={[0, yOffset, 0]} scale={s}>
        <Lampe position={[-0.5, 0.6, -0.4]} intensity={0.6 * s * s} distance={0} color="#ffcf8a" />
        <Tischplatte radius={0.62} cloth="#3f6353" clothRadius={0.5} />
      </group>
    </>
  );
}

export const schlicht: Backdrop = {
  id: 'schlicht',
  name: 'Schlicht',
  description: 'Runder Holztisch mit Tuch, ohne Umgebung.',
  kinds: ['brett', 'stern', 'gestell', 'wuerfel', 'lege', 'plaetze', 'karten', 'kampf', 'ohne'],
  vrMaxRadius: Number.POSITIVE_INFINITY,
  budget: { pointLights: 1 },
  ersatzlicht: ['#ffe6c4', '#806048', 0.7],
  Component: Schlicht,
};
