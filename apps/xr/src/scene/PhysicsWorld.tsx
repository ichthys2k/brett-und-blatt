/**
 * Die Kollisionswelt der Taverne (VR-Taverne T0, #907): feste Körper aus `worldColliders`
 * (Boden, Wände, Decke, Kamin, Tische); `probe` (`?physik=1`) lässt ein paar Würfel fallen.
 * Nutzt `StaticColliders` und `KnockedBodies` aus `@brett-und-blatt/physik3d` (#1455);
 * Spielsachen der Nebentische und Hände bleiben hier in `apps/xr`.
 * Physik ist nur Darstellung: Sie schickt nie einen Zug, der Spielstand bleibt beim Server.
 */
import { KnockedBodies, PHYSICS_STEP, StaticColliders } from '@brett-und-blatt/physik3d';
import { Physics, RigidBody } from '@react-three/rapier';
import { useEffect } from 'react';
import { play } from '../sound';
import { isAutoTidy } from '../ui-state';
import { GAME_TABLE, SIDE_TABLES, worldColliders, type Vec3 } from '../world';
import { HandBodies, ToyBodies } from './Toys';

export { PHYSICS_STEP };

/** Status für Messungen und Tests im Browser (`apps/xr/test/leistung.mjs`). */
declare global {
  interface Window {
    __xrPhysik?: { ready: boolean; colliders: number };
  }
}

function probeDrops(): Vec3[] {
  const above = (c: Vec3, dx: number, dz: number, h: number): Vec3 => [c[0] + dx, c[1] + h, c[2] + dz];
  return [above(GAME_TABLE.center, 0.25, -0.2, 0.6), above(GAME_TABLE.center, -0.2, -0.25, 0.9), ...SIDE_TABLES.map((t, i) => above(t.center, 0.1, -0.05, 0.5 + i * 0.2))];
}

export default function PhysicsWorld({ mixed, tableScale, probe }: { mixed: boolean; tableScale: number; probe: boolean }) {
  const colliders = worldColliders({ onlyGameTable: mixed, tableScale: mixed ? tableScale : 1 });
  useEffect(() => {
    window.__xrPhysik = { ready: true, colliders: colliders.length };
    return () => {
      window.__xrPhysik = { ready: false, colliders: 0 };
    };
  }, [colliders.length]);
  return (
    <Physics timeStep={PHYSICS_STEP} gravity={[0, -9.81, 0]}>
      <StaticColliders colliders={colliders} />
      <KnockedBodies onImpact={() => play('stein-fallen')} autoTidy={isAutoTidy} />
      {/* Spielsachen und Hände (T10, #917): nur in der ganzen Taverne, nicht im Mixed-Reality-Modus. */}
      {!mixed && <ToyBodies />}
      <HandBodies />
      {probe &&
        probeDrops().map((p, i) => (
          <RigidBody key={i} position={p} rotation={[0.4 * i, 0.7 * i, 0.2]} colliders="cuboid" restitution={0.3} friction={0.7}>
            <mesh>
              <boxGeometry args={[0.05, 0.05, 0.05]} />
              <meshStandardMaterial color="#f3e7c9" roughness={0.6} />
            </mesh>
          </RigidBody>
        ))}
    </Physics>
  );
}
