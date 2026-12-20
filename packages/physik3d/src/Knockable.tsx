/**
 * Hülle um eine Spielfigur, die man umwerfen kann (ohne Rapier-Import, für Web-3D und VR).
 * Ein Stoß legt eine **Kopie** der Figur in den `KnockStore` und blendet das Original aus;
 * nach dem Aufräumen erscheint das Original wieder. Spielzüge laufen weiter über das Original,
 * nie über die Physik.
 */
import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Quaternion, Vector3, type Group } from 'three';
import { handKnocks, hands, knockStore, knockVelocity, type ImpactKind, type KnockStore, type V3 } from './knock';

export interface KnockableProps {
  id: string;
  children: ReactNode;
  enabled?: boolean;
  store?: KnockStore;
  /** Material für den Aufprallklang (Standard: Stein). */
  impact?: ImpactKind;
  /** Nur für VR: schnelle Hand aus `hands.points` stößt Figur um. */
  handKnock?: { scale: () => number; onKnock?: () => void };
}

export function Knockable({ id, children, enabled = true, store = knockStore, handKnock, impact }: KnockableProps) {
  const ref = useRef<Group>(null);
  const [knocked, setKnocked] = useState(() => enabled && store.knocked.has(id));
  useEffect(() => {
    setKnocked(enabled && store.knocked.has(id));
    if (!enabled) return;
    return store.subscribe(() => setKnocked(store.knocked.has(id)));
  }, [enabled, id, store]);
  const tmp = useMemo(() => ({ p: new Vector3(), q: new Quaternion(), s: new Vector3() }), []);

  const knock = useCallback(
    (linear: V3, angular: V3) => {
      const g = ref.current;
      if (!enabled || !g || store.knocked.has(id) || !g.parent) return;
      g.updateWorldMatrix(true, false);
      g.matrixWorld.decompose(tmp.p, tmp.q, tmp.s);
      // Kopie ohne eigene Lage: Lage, Drehung und Größe bekommt der Körper in der Physik-Welt.
      const object = g.clone(true);
      object.position.set(0, 0, 0);
      object.quaternion.identity();
      object.scale.set(1, 1, 1);
      object.visible = true;
      object.traverse((o) => {
        o.raycast = () => undefined;
      });
      store.add({
        id,
        object,
        position: [tmp.p.x, tmp.p.y, tmp.p.z],
        quaternion: [tmp.q.x, tmp.q.y, tmp.q.z, tmp.q.w],
        scale: [tmp.s.x, tmp.s.y, tmp.s.z],
        linear,
        angular,
        impact,
      });
    },
    [enabled, id, impact, store, tmp],
  );

  useEffect(() => {
    if (!enabled) return;
    store.pieces.set(id, knock);
    store.positions.set(id, () => {
      const g = ref.current;
      if (!g || !g.parent) return null;
      g.getWorldPosition(tmp.p);
      return [tmp.p.x, tmp.p.y, tmp.p.z];
    });
    return () => {
      store.pieces.delete(id);
      store.positions.delete(id);
    };
  }, [enabled, id, knock, store, tmp]);

  useFrame(() => {
    if (!enabled || !handKnock || knocked || hands.points.length === 0 || !ref.current) return;
    ref.current.getWorldPosition(tmp.p);
    const at: V3 = [tmp.p.x, tmp.p.y + 0.02, tmp.p.z];
    const scale = handKnock.scale();
    for (const h of hands.points) {
      if (handKnocks(h.at, h.velocity, at, scale)) {
        knock(knockVelocity(h.velocity), [h.velocity[2] * 8, 0, -h.velocity[0] * 8]);
        handKnock.onKnock?.();
        break;
      }
    }
  });

  return (
    <group ref={ref} visible={!enabled || !knocked}>
      {children}
    </group>
  );
}
