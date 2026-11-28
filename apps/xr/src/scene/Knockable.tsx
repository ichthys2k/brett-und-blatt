/**
 * Hülle um eine Spielfigur, die man umwerfen kann (VR-Taverne T7, #914). Eine schnelle Hand in der
 * Nähe (Brille) oder „👊 Auf den Tisch hauen“ legt eine Kopie der Figur in die Physik-Welt und blendet
 * das Original aus; nach dem Aufräumen ist es wieder da. Spielzüge laufen weiter über Antippen und
 * Greifen (das Original), nie über die Physik.
 */
import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Quaternion, Vector3, type Group } from 'three';
import { handKnocks, hands, knockStore, knockVelocity, type V3 } from '../knock';
import { tableFrame } from '../table-frame';
import { pulse } from '../haptics';

export function Knockable({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<Group>(null);
  const [knocked, setKnocked] = useState(() => knockStore.knocked.has(id));
  useEffect(() => knockStore.subscribe(() => setKnocked(knockStore.knocked.has(id))), [id]);
  const tmp = useMemo(() => ({ p: new Vector3(), q: new Quaternion(), s: new Vector3() }), []);

  const knock = useCallback(
    (linear: V3, angular: V3) => {
      const g = ref.current;
      if (!g || knockStore.knocked.has(id) || !g.parent) return;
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
      knockStore.add({ id, object, position: [tmp.p.x, tmp.p.y, tmp.p.z], quaternion: [tmp.q.x, tmp.q.y, tmp.q.z, tmp.q.w], scale: [tmp.s.x, tmp.s.y, tmp.s.z], linear, angular });
    },
    [id, tmp],
  );

  useEffect(() => {
    knockStore.pieces.set(id, knock);
    return () => {
      knockStore.pieces.delete(id);
    };
  }, [id, knock]);

  useFrame(() => {
    if (knocked || hands.points.length === 0 || !ref.current) return;
    ref.current.getWorldPosition(tmp.p);
    const at: V3 = [tmp.p.x, tmp.p.y + 0.02, tmp.p.z];
    for (const h of hands.points) {
      if (handKnocks(h.at, h.velocity, at, tableFrame.scale)) {
        knock(knockVelocity(h.velocity), [h.velocity[2] * 8, 0, -h.velocity[0] * 8]);
        pulse('move');
        break;
      }
    }
  });

  return (
    <group ref={ref} visible={!knocked}>
      {children}
    </group>
  );
}
