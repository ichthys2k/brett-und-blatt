/**
 * Spieltisch mit gemeinsamer Rapier-Physikwelt für Web-3D und Handy (#1455).
 * Baut Tischplatte, Brettrand, Fangboden und Brett-Zonen aus `tableColliders` auf und rendert
 * umgeworfene Figuren als Kopien (`KnockedBodies`). Bei `enabled = false` bleibt alles wie ohne Physik.
 */
import type { TableSpec } from '@brett-und-blatt/engine';
import { Physics } from '@react-three/rapier';
import { useMemo, type ReactNode } from 'react';
import { StaticColliders } from './StaticColliders';
import { KnockedBodies } from './KnockedBodies';
import { tableColliders, type ColliderSpec, type TableBoundsOptions, type Vec3 } from './colliders';
import type { ImpactKind, KnockStore } from './knock';

/** Schrittweite passend zur Quest-Bildrate (72 Hz); Rapier holt bei langsameren Bildern auf. */
export const PHYSICS_STEP = 1 / 72;

export interface PhysicsTableProps {
  /** Physik an/aus; bei `false` werden `children` direkt ohne `<Physics>` gerendert. */
  enabled?: boolean;
  /** Tischbeschreibung für Brett-, Gestell- und Schalen-Collider. */
  spec?: TableSpec | null;
  /** Tischmaße für Tischplatte, Rand und Fangboden. */
  table?: TableBoundsOptions;
  /** Zusätzliche feste Körper (optional). */
  extraColliders?: readonly ColliderSpec[];
  store?: KnockStore;
  /** Aufprall einer umgestoßenen Figur; `kind` nennt ihr Material (fehlt = Stein). */
  onImpact?: (kind?: ImpactKind) => void;
  autoTidy?: boolean | (() => boolean);
  timeStep?: number;
  gravity?: Vec3;
  children?: ReactNode;
}

export function PhysicsTable({
  enabled = true,
  spec,
  table,
  extraColliders,
  store,
  onImpact,
  autoTidy = true,
  timeStep = PHYSICS_STEP,
  gravity = [0, -9.81, 0],
  children,
}: PhysicsTableProps) {
  const rawColliders = enabled ? [...tableColliders(spec, table), ...(extraColliders ?? [])] : [];
  const collidersKey = JSON.stringify(rawColliders);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const colliders = useMemo(() => rawColliders, [collidersKey]);

  if (!enabled) return <>{children}</>;

  return (
    <Physics timeStep={timeStep} gravity={gravity}>
      <StaticColliders colliders={colliders} />
      <KnockedBodies store={store} onImpact={onImpact} autoTidy={autoTidy} />
      {children}
    </Physics>
  );
}
