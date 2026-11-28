/**
 * Lädt die Physik (Rapier, VR-Taverne T0 #907) erst, wenn sie gebraucht wird: sobald eine
 * VR- oder Mixed-Reality-Sitzung läuft oder die Adresse `?physik=1` trägt (zum Ansehen und Messen
 * im Browser). Ohne Brille bleibt das WASM von Rapier (gut 2 MB) so ganz außen vor.
 */
import { useXR } from '@react-three/xr';
import { Suspense, lazy } from 'react';

const PhysicsWorld = lazy(() => import('./PhysicsWorld'));

/** `?physik=1`: Physik auch ohne Brille, mit Probewürfeln, die auf die Tische fallen. */
export const physicsProbe = (): boolean => {
  try {
    return new URLSearchParams(window.location.search).get('physik') === '1';
  } catch {
    return false;
  }
};

export function PhysicsLoader({ mixed, tableScale }: { mixed: boolean; tableScale: number }) {
  const session = useXR((s) => s.session);
  const probe = physicsProbe();
  if (!session && !probe) return null;
  return (
    <Suspense fallback={null}>
      <PhysicsWorld mixed={mixed} tableScale={tableScale} probe={probe} />
    </Suspense>
  );
}
