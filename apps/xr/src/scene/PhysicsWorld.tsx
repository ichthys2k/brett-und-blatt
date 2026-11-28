/**
 * Die Kollisionswelt der Taverne (VR-Taverne T0, #907): feste Körper aus `worldColliders`
 * (Boden, Wände, Decke, Kamin, Tische); `probe` (`?physik=1`) lässt ein paar Würfel fallen.
 * Seit T7 (#914): umgestoßene Spielfiguren als Kopien (`KnockedBodies`), mit Aufprallklang,
 * Zurückgleiten beim Aufräumen und automatischem Aufräumen nach einer Ruhepause.
 * Physik ist nur Darstellung: Sie schickt nie einen Zug, der Spielstand bleibt beim Server.
 */
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, CylinderCollider, Physics, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Box3, Quaternion, Vector3 } from 'three';
import { REST_MS, TIDY_SECONDS, atRest, knockStore, type Knocked } from '../knock';
import { isAutoTidy } from '../ui-state';
import { play } from '../sound';
import { HandBodies, ToyBodies } from './Toys';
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
      <KnockedBodies />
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

/** Geschwindigkeiten der Kopien (für die Ruhe-Erkennung), Id → Körper. */
const bodies = new Map<string, RapierRigidBody>();
let lastSound = 0;

/** Kopie einer umgestoßenen Figur: fällt, rollt, kippt; beim Aufräumen gleitet sie zurück. */
function KnockedBody({ k }: { k: Knocked }) {
  const rb = useRef<RapierRigidBody>(null);
  const half = useMemo(() => {
    k.object.updateMatrixWorld(true);
    const box = new Box3().setFromObject(k.object);
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    return { half: [Math.max(0.004, (size.x * k.scale[0]) / 2), Math.max(0.004, (size.y * k.scale[1]) / 2), Math.max(0.004, (size.z * k.scale[2]) / 2)] as [number, number, number], center: [center.x * k.scale[0], center.y * k.scale[1], center.z * k.scale[2]] as [number, number, number] };
  }, [k]);
  const back = useRef<{ t: number; from: Vector3; fromQ: Quaternion } | null>(null);
  const [seenTidy] = useState(knockStore.tidyRequest);
  useEffect(() => {
    const body = rb.current;
    if (!body) return;
    body.setLinvel({ x: k.linear[0], y: k.linear[1], z: k.linear[2] }, true);
    body.setAngvel({ x: k.angular[0], y: k.angular[1], z: k.angular[2] }, true);
    bodies.set(k.id, body);
    return () => {
      bodies.delete(k.id);
    };
  }, [k]);
  useFrame((_, dt) => {
    const body = rb.current;
    if (!body) return;
    if (!back.current && knockStore.tidyRequest !== seenTidy) {
      // Zurückgleiten: der Körper wird geführt (keine Physik mehr) und gleitet in seine Lage.
      const p = body.translation();
      const q = body.rotation();
      back.current = { t: 0, from: new Vector3(p.x, p.y, p.z), fromQ: new Quaternion(q.x, q.y, q.z, q.w) };
      body.setBodyType(2, true);
      knockStore.returning.add(k.id);
    }
    const b = back.current;
    if (!b) return;
    b.t = Math.min(1, b.t + dt / TIDY_SECONDS);
    const e = b.t * b.t * (3 - 2 * b.t);
    const to = new Vector3(...k.position);
    const p = b.from.clone().lerp(to, e);
    // auf halbem Weg etwas anheben, damit sie nicht durch den Tisch rutscht
    p.y += Math.sin(Math.PI * e) * 0.05;
    const q = b.fromQ.clone().slerp(new Quaternion(...k.quaternion), e);
    body.setNextKinematicTranslation(p);
    body.setNextKinematicRotation(q);
    if (b.t >= 1) knockStore.remove(k.id);
  });
  return (
    <RigidBody
      ref={rb}
      position={k.position}
      quaternion={k.quaternion}
      colliders={false}
      restitution={0.25}
      friction={0.6}
      linearDamping={0.2}
      angularDamping={0.4}
      ccd
      onCollisionEnter={({ target }) => {
        // Aufprall hörbar, aber höchstens etwa sechsmal je Sekunde (viele Figuren auf einmal).
        const now = performance.now();
        const v = target.rigidBody?.linvel();
        if (!v || now - lastSound < 160 || Math.hypot(v.x, v.y, v.z) < 0.25) return;
        lastSound = now;
        play('stein-fallen');
      }}
    >
      <CuboidCollider args={half.half} position={half.center} />
      <group scale={k.scale}>
        <primitive object={k.object} />
      </group>
    </RigidBody>
  );
}

function KnockedBodies() {
  const version = useSyncExternalStore(
    (fn) => knockStore.subscribe(fn),
    () => `${knockStore.knocked.size}:${[...knockStore.knocked.keys()].join(',')}`,
  );
  const list = useMemo(() => [...knockStore.knocked.values()], [version]);
  const calmSince = useRef<number | null>(null);
  useFrame(() => {
    if (list.length === 0 || knockStore.returning.size > 0) {
      calmSince.current = null;
      return;
    }
    const speeds = [...bodies.values()].map((b) => {
      const v = b.linvel();
      return Math.hypot(v.x, v.y, v.z);
    });
    if (!atRest(speeds)) {
      calmSince.current = null;
      return;
    }
    const now = performance.now();
    calmSince.current ??= now;
    if (isAutoTidy() && now - calmSince.current >= REST_MS) {
      calmSince.current = null;
      knockStore.tidy();
    }
  });
  return (
    <>
      {list.map((k) => (
        <KnockedBody key={k.id} k={k} />
      ))}
    </>
  );
}
