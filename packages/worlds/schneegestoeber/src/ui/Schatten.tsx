/*
 * Weiche Flecken unter allem, was sich bewegt: Figuren, Schneebälle und Schlitten, zusammen ein Zeichenaufruf. Sie liegen
 * auf dem Boden unter dem Ding (Böden in Häusern, Hang) und werden mit der Höhe kleiner.
 */
import { fleckTeile } from '@brett-und-blatt/welt3d/stoffe';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

import { floorAt, heightAt, slopeAt, type MapSpec } from '../map';
import * as T from '../tuning';
import { WEG } from './schatten';
import type { ClientStore } from './store';

const PLATZ = T.MAX_SLOTS + 64 + 16;

export function Schatten({ store, map }: { store: ClientStore; map: MapSpec }) {
  const { mesh, teile } = useMemo(() => {
    const teile = fleckTeile(2, 2, 0.62, '#16284e');
    const mesh = new THREE.InstancedMesh(teile.form, teile.stoff, PLATZ);
    mesh.name = 'sng-schatten';
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    return { mesh, teile };
  }, []);
  useEffect(
    () => () => {
      teile.form.dispose();
      teile.stoff.dispose();
      teile.bild.dispose();
      mesh.dispose();
    },
    [mesh, teile],
  );
  const hilfe = useMemo(() => ({ o: new THREE.Object3D(), n: new THREE.Vector3(), hoch: new THREE.Vector3(0, 1, 0), q: new THREE.Quaternion() }), []);
  useFrame(() => {
    const view = store.view;
    let n = 0;
    const { o, q, hoch } = hilfe;
    const lege = (x: number, y: number, z: number, breit: number, lang: number, yaw: number): void => {
      if (n >= PLATZ) return;
      const boden = floorAt(map, x, z, y);
      const luft = Math.max(0, y - boden);
      if (luft > 14) return;
      const k = Math.max(0.3, 1 - luft * 0.09);
      const am = Math.abs(boden - heightAt(map, x, z)) < 0.1 ? slopeAt(map, x, z) : { gx: 0, gz: 0 };
      hilfe.n.set(-am.gx, 1, -am.gz).normalize();
      o.quaternion.setFromUnitVectors(hoch, hilfe.n).multiply(q.setFromAxisAngle(hoch, yaw));
      o.position.set(x + WEG[0] * 0.15, boden + 0.07, z + WEG[1] * 0.15);
      o.scale.set(breit * k, 1, lang * k);
      o.updateMatrix();
      mesh.setMatrixAt(n++, o.matrix);
    };
    for (const a of store.actors.values()) {
      // An Deck des Luftschiffs und in der eigenen Ich-Ansicht liegt nichts.
      if (a.state === 'ship' || a.ride || ((store.inside || store.firstPerson) && a.id === store.me)) continue;
      const s = a.state === 'snowed' ? 0.85 : 0.6;
      lege(a.x, a.y + 0.05, a.z, s, s, 0);
    }
    if (view) {
      const age = Math.min(0.2, (performance.now() - store.at) / 1000);
      for (const ball of view.balls) lege(ball.x + ball.vx * age, ball.y + ball.vy * age - 4.9 * age * age, ball.z + ball.vz * age, 0.28, 0.28, 0);
    }
    for (const sled of store.sleds.values()) lege(sled.x, heightAt(map, sled.x, sled.z) + 0.05, sled.z, 1, 1.7, sled.yaw);
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
