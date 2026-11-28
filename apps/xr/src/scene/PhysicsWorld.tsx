/**
 * Die Kollisionswelt der Taverne (VR-Taverne T0, #907): feste Körper aus `worldColliders`
 * (Boden, Wände, Decke, Kamin, Tische). Spielsachen werden erst in T7 (#914) zu Körpern; bis
 * dahin zeigt `probe` (`?physik=1`) mit ein paar Würfeln, dass die Welt trägt.
 * Physik ist nur Darstellung: Sie schickt nie einen Zug, der Spielstand bleibt beim Server.
 */
import { CuboidCollider, CylinderCollider, Physics, RigidBody } from '@react-three/rapier';
import { useEffect } from 'react';
import { GAME_TABLE, SIDE_TABLES, worldColliders, type Vec3 } from '../world';

/** Schrittweite passend zur Bildrate der Quest (72 Hz); Rapier holt bei langsameren Bildern auf. */
export const PHYSICS_STEP = 1 / 72;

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
      <RigidBody type="fixed" colliders={false}>
        {colliders.map((c) =>
          c.kind === 'cuboid' ? (
            <CuboidCollider key={c.id} args={c.half} position={c.position} rotation={[0, c.yaw ?? 0, 0]} friction={0.8} />
          ) : (
            <CylinderCollider key={c.id} args={[c.halfHeight, c.radius]} position={c.position} friction={0.8} />
          ),
        )}
      </RigidBody>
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
