/**
 * Kulisse „Schlicht“ (#1498): der bisherige Holztisch des Web-3D-Modus ohne Umgebung – Rückfall für alle
 * Tischarten ohne eigene Kulisse. In der VR-App zeichnet sie nichts (dort steht der Tavernentisch).
 */
import { useSurfaceMaps } from '../bausteine/platten';
import type { Backdrop, BackdropProps } from '../types';

function Schlicht({ vr = false, worldScale = 1, yOffset = 0 }: BackdropProps) {
  const wood = useSurfaceMaps('eiche');
  // Ruhiges Tuch in der Tischmitte (#1562).
  const cloth = useSurfaceMaps('tuch', 8);
  if (vr) return null;
  const s = Math.max(0.1, worldScale);
  return (
    <>
      <color attach="background" args={['#2a1c12']} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[0.6, 1.4, 0.9]} intensity={1.6} />
      <group position={[0, yOffset, 0]} scale={s}>
        <pointLight position={[-0.5, 0.6, -0.4]} intensity={0.6 * s * s} distance={0} color="#ffcf8a" />
        {/* Tischplatte */}
        <mesh rotation={[0, Math.PI / 2, 0]} position={[0, -0.01, 0]} receiveShadow>
          <cylinderGeometry args={[0.62, 0.62, 0.02, 64]} />
          <meshStandardMaterial {...wood} color="#9a8272" roughness={0.9} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0004, 0]} receiveShadow>
          <circleGeometry args={[0.4, 64]} />
          <meshStandardMaterial {...cloth} color="#5d6b62" roughness={0.95} />
        </mesh>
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
  Component: Schlicht,
};
