/**
 * Statische Kollisionskörper (Tisch, Wände, Bretter, Schalen) für `@react-three/rapier`.
 */
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier';
import type { ColliderSpec } from './colliders';

export function StaticColliders({ colliders, friction = 0.8 }: { colliders: readonly ColliderSpec[]; friction?: number }) {
  return (
    <RigidBody type="fixed" colliders={false}>
      {colliders.map((c) =>
        c.kind === 'cuboid' ? (
          <CuboidCollider key={c.id} args={c.half} position={c.position} rotation={[0, c.yaw ?? 0, 0]} friction={friction} />
        ) : (
          <CylinderCollider key={c.id} args={[c.halfHeight, c.radius]} position={c.position} friction={friction} />
        ),
      )}
    </RigidBody>
  );
}
