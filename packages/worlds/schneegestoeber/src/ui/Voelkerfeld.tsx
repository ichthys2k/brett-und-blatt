import { memo, useMemo } from 'react';

import { heightAt, type MapSpec } from '../map';
import { VB_BROOK, VB_END, VB_HALF_W, VB_OUT_FROM, VB_OUT_TO } from '../modi';

/*
 * Das Völkerballfeld auf der Wiese im Schneekessel: der Bach in der Mitte, die Linien um beide Hälften und die beiden getönten
 * Außenstreifen. Die Wiese ist eben, darum liegen alle Flächen in einer Höhe knapp über dem Schnee.
 */

const LINE = 0.22;
/** Farbige Rechtecke: Mitte x, z, Breite, Tiefe, Farbe. */
type Patch = readonly [number, number, number, number, string];

function patches(): Patch[] {
  const wide = 2 * VB_HALF_W;
  const out: Patch[] = [[0, 0, wide + 3, 2 * VB_BROOK - 0.3, '#3d8fd1']];
  for (const side of [1, -1]) {
    // Feldhälfte: Grundlinie, Uferlinie und die beiden Seiten.
    for (const z of [VB_BROOK, VB_END]) out.push([0, side * z, wide + LINE, LINE, '#1f4f8a']);
    for (const x of [-VB_HALF_W, VB_HALF_W]) {
      out.push([x, side * ((VB_BROOK + VB_END) / 2), LINE, VB_END - VB_BROOK, '#1f4f8a']);
      out.push([x, side * ((VB_OUT_FROM + VB_OUT_TO) / 2), LINE, VB_OUT_TO - VB_OUT_FROM, '#b4531f']);
    }
    for (const z of [VB_OUT_FROM, VB_OUT_TO]) out.push([0, side * z, wide + LINE, LINE, '#b4531f']);
  }
  return out;
}

export const Voelkerfeld = memo(function Voelkerfeld({ map }: { map: MapSpec }) {
  const y = useMemo(() => heightAt(map, 0, 0) + 0.05, [map]);
  return (
    <group>
      {patches().map(([x, z, w, d, color], i) => (
        <mesh key={i} position={[x, y, z]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial color={color} />
        </mesh>
      ))}
    </group>
  );
});
