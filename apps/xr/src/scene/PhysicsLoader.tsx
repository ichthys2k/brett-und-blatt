/**
 * Lädt die Physik (Rapier, VR-Taverne T0 #907) erst, wenn sie gebraucht wird: sobald eine
 * VR- oder Mixed-Reality-Sitzung läuft oder die Adresse `?physik=1` trägt (zum Ansehen und Messen
 * im Browser). Ohne Brille bleibt das WASM von Rapier (gut 2 MB) so ganz außen vor – bis jemand
 * etwas umwirft (T7, #914).
 */
import { useXR } from '@react-three/xr';
import { Suspense, lazy, useState, useSyncExternalStore } from 'react';
import { knockStore } from '../knock';
import { toyStore } from '../toys';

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
  // Auch im Browser nachladen, sobald etwas umgeworfen wird (T7, „👊 Auf den Tisch hauen“).
  const knocked = useSyncExternalStore((fn) => knockStore.subscribe(fn), () => knockStore.knocked.size > 0);
  // … oder ein Spielzeug angetippt wird (T10, #917).
  const toyWanted = useSyncExternalStore((fn) => toyStore.subscribe(fn), () => toyStore.wanted);
  const [needed, setNeeded] = useState(false);
  if ((knocked || toyWanted) && !needed) setNeeded(true);
  if (!session && !probe && !needed) return null;
  return (
    <Suspense fallback={null}>
      <PhysicsWorld mixed={mixed} tableScale={tableScale} probe={probe} />
    </Suspense>
  );
}
