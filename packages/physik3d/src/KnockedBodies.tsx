/**
 * Kopien umgestoßener Spielfiguren in der Rapier-Physikwelt: fallen, kippen, prallen hörbar
 * ab (`onImpact`), gleiten beim Aufräumen zurück an ihren Platz und melden sich nach einer
 * Ruhepause automatisch zum Aufräumen (`autoTidy`).
 */
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type MutableRefObject } from 'react';
import { Box3, Quaternion, Vector3 } from 'three';
import { REST_MS, TIDY_SECONDS, atRest, knockStore, type ImpactKind, type KnockStore, type Knocked, type V3 } from './knock';

export interface KnockedBodiesProps {
  store?: KnockStore;
  /** Aufprallklang-Callback (gedrosselt auf max. ~6/s, ab Geschwindigkeit 0,25 m/s). */
  onImpact?: (kind?: ImpactKind) => void;
  /** Automatisches Aufräumen nach Ruhepause (`REST_MS`), Standard `true`. */
  autoTidy?: boolean | (() => boolean);
}

/** Kopie einer umgestoßenen Figur: fällt, rollt, kippt; beim Aufräumen gleitet sie zurück. */
function KnockedBody({
  k,
  store,
  bodies,
  lastSound,
  onImpact,
}: {
  k: Knocked;
  store: KnockStore;
  bodies: MutableRefObject<Map<string, RapierRigidBody>>;
  lastSound: MutableRefObject<number>;
  onImpact?: (kind?: ImpactKind) => void;
}) {
  const rb = useRef<RapierRigidBody>(null);
  const half = useMemo(() => {
    k.object.updateMatrixWorld(true);
    const box = new Box3().setFromObject(k.object);
    if (box.isEmpty()) return { half: [0.015, 0.015, 0.015] as V3, center: [0, 0, 0] as V3 };
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const sx = Math.abs(k.scale[0]);
    const sy = Math.abs(k.scale[1]);
    const sz = Math.abs(k.scale[2]);
    return {
      half: [
        Math.max(0.004, (size.x * sx) / 2),
        Math.max(0.004, (size.y * sy) / 2),
        Math.max(0.004, (size.z * sz) / 2),
      ] as V3,
      center: [center.x * k.scale[0], center.y * k.scale[1], center.z * k.scale[2]] as V3,
    };
  }, [k]);
  const back = useRef<{ t: number; from: Vector3; fromQ: Quaternion } | null>(null);
  const [seenTidy] = useState(store.tidyRequest);

  useEffect(() => {
    const body = rb.current;
    if (!body) return;
    body.setLinvel({ x: k.linear[0], y: k.linear[1], z: k.linear[2] }, true);
    body.setAngvel({ x: k.angular[0], y: k.angular[1], z: k.angular[2] }, true);
    const map = bodies.current;
    map.set(k.id, body);
    return () => {
      map.delete(k.id);
    };
  }, [bodies, k]);

  useFrame((_, dt) => {
    const body = rb.current;
    if (!body) return;
    if (!back.current && store.tidyRequest !== seenTidy) {
      // Zurückgleiten: der Körper wird geführt (keine Physik mehr) und gleitet in seine Lage.
      const p = body.translation();
      const q = body.rotation();
      back.current = { t: 0, from: new Vector3(p.x, p.y, p.z), fromQ: new Quaternion(q.x, q.y, q.z, q.w) };
      body.setBodyType(2, true);
      store.returning.add(k.id);
    }
    const b = back.current;
    if (!b) return;
    b.t = Math.min(1, b.t + dt / TIDY_SECONDS);
    const e = b.t * b.t * (3 - 2 * b.t);
    const to = new Vector3(...k.position);
    const p = b.from.clone().lerp(to, e);
    // Auf halbem Weg etwas anheben, damit die Figur nicht durch den Tisch rutscht.
    p.y += Math.sin(Math.PI * e) * 0.05;
    const q = b.fromQ.clone().slerp(new Quaternion(...k.quaternion), e);
    body.setNextKinematicTranslation(p);
    body.setNextKinematicRotation(q);
    if (b.t >= 1) store.remove(k.id);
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
        if (!onImpact) return;
        // Aufprall hörbar, aber höchstens etwa sechsmal je Sekunde (viele Figuren auf einmal).
        const now = performance.now();
        const v = target.rigidBody?.linvel();
        if (!v || now - lastSound.current < 160 || Math.hypot(v.x, v.y, v.z) < 0.25) return;
        lastSound.current = now;
        onImpact(k.impact);
      }}
    >
      <CuboidCollider args={half.half} position={half.center} />
      <group scale={k.scale}>
        <primitive object={k.object} />
      </group>
    </RigidBody>
  );
}

export function KnockedBodies({ store = knockStore, onImpact, autoTidy = true }: KnockedBodiesProps) {
  const version = useSyncExternalStore(
    (fn) => store.subscribe(fn),
    () => `${store.knocked.size}:${[...store.knocked.keys()].join(',')}`,
  );
  const list = useMemo(() => [...store.knocked.values()], [store, version]);
  const bodies = useRef(new Map<string, RapierRigidBody>());
  const lastSound = useRef(0);
  const calmSince = useRef<number | null>(null);

  useFrame(() => {
    if (list.length === 0 || store.returning.size > 0) {
      calmSince.current = null;
      return;
    }
    const speeds = [...bodies.current.values()].map((b) => {
      const p = b.translation();
      if (p.y < -5) return 0;
      const v = b.linvel();
      return Math.hypot(v.x, v.y, v.z);
    });
    if (!atRest(speeds)) {
      calmSince.current = null;
      return;
    }
    const now = performance.now();
    calmSince.current ??= now;
    const allowAutoTidy = typeof autoTidy === 'function' ? autoTidy() : autoTidy;
    if (allowAutoTidy && now - calmSince.current >= REST_MS) {
      calmSince.current = null;
      store.tidy();
    }
  });

  return (
    <>
      {list.map((k) => (
        <KnockedBody key={k.id} k={k} store={store} bodies={bodies} lastSound={lastSound} onImpact={onImpact} />
      ))}
    </>
  );
}
