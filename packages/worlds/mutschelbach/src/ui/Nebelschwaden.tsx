import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide } from 'three';
import { BRUECKEN_EBENE, SCHLUCHT } from '../bambus';

/*
 * Weiche Nebelschwaden in der Nebelschlucht (#2385): zwei durchscheinende Bänder unter den Hängebrücken, an den Enden
 * ausgeblendet. Ein einziges Netz, also ein Zeichenaufruf; keine Teilchen, nichts bewegt sich.
 */

/** Höhe unter der Brückenebene, halbe Breite und Deckkraft. */
const BAENDER = [
  { tief: 12.5, halb: 10.5, deckung: 0.42 },
  { tief: 8, halb: 13.5, deckung: 0.24 },
] as const;

function netz(): BufferGeometry {
  const pos: number[] = [];
  const farbe: number[] = [];
  const z = [SCHLUCHT.z0 + 40, SCHLUCHT.z0 + SCHLUCHT.rampe + 30, SCHLUCHT.z1 - SCHLUCHT.rampe - 30, SCHLUCHT.z1 - 40];
  for (const b of BAENDER) {
    const y = BRUECKEN_EBENE - b.tief;
    for (let i = 0; i + 1 < z.length; i += 1) {
      const [za, zb] = [z[i]!, z[i + 1]!];
      const [aa, ab] = [i === 0 ? 0 : b.deckung, i + 2 === z.length ? 0 : b.deckung];
      const x0 = SCHLUCHT.x - b.halb;
      const x1 = SCHLUCHT.x + b.halb;
      for (const [x, zz, a] of [[x0, za, aa], [x0, zb, ab], [x1, za, aa], [x1, za, aa], [x0, zb, ab], [x1, zb, ab]] as const) {
        pos.push(x, y, zz);
        farbe.push(0.86, 0.91, 0.9, a);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(farbe), 4));
  g.computeBoundingSphere();
  return g;
}

export function Nebelschwaden() {
  const g = useMemo(netz, []);
  useEffect(() => () => g.dispose(), [g]);
  return (
    <mesh geometry={g} renderOrder={2}>
      <meshBasicMaterial vertexColors transparent depthWrite={false} side={DoubleSide} />
    </mesh>
  );
}
