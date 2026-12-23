/*
 * Die Otterrutsche (#2254): nasse Bahn mit zwei Randleisten, entlang desselben Linienzugs wie ihr Körper (`auenOrte.ts`).
 * Alles liegt in einem Netz mit Eckfarben (ein Zeichenaufruf, wichtig für das VR-Budget).
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Rutsche } from '../auenOrte';

function baue({ x, breit, bahn }: Rutsche): THREE.BufferGeometry {
  const stuecke = bahn.slice(1).flatMap(([z1, y1], i) => {
    const [z0, y0] = bahn[i]!;
    const lang = Math.hypot(z1 - z0, y1 - y0) + 0.05;
    const lage = new THREE.Matrix4().makeRotationX(Math.atan2(y0 - y1, z1 - z0)).setPosition(x, (y0 + y1) / 2, (z0 + z1) / 2);
    const kasten = (dx: number, dy: number, b: number, h: number, farbe: string) => {
      const g = new THREE.BoxGeometry(b, h, lang).translate(dx, dy, 0).applyMatrix4(lage);
      const f = new THREE.Color(farbe);
      const farben = Array.from({ length: g.getAttribute('position').count }, () => [f.r, f.g, f.b]).flat();
      g.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
      return g;
    };
    return [kasten(0, -0.06, breit, 0.12, '#7cc7e8'), ...[-1, 1].map((s) => kasten(s * (breit / 2 + 0.1), 0.05, 0.2, 0.3, '#8a5a34'))];
  });
  const netz = mergeGeometries(stuecke);
  for (const g of stuecke) g.dispose();
  return netz;
}

export function Rutschbahn({ rutsche }: { rutsche: Rutsche }) {
  const netz = useMemo(() => baue(rutsche), [rutsche]);
  useEffect(() => () => netz.dispose(), [netz]);
  return (
    <mesh geometry={netz}>
      <meshStandardMaterial vertexColors roughness={0.45} />
    </mesh>
  );
}
