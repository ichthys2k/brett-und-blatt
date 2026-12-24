import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide } from 'three';
import { BRUECKEN_EBENE, SCHLUCHT } from '../bambus';
import { LAGEN, toWelt, type LandId } from '../lage';
import { FARNSCHLUCHT, FLUSS, STUFE } from '../regenwald';

/*
 * Weiche Nebelschwaden in den Schluchten (#2385, #2392): zwei durchscheinende Bänder unter den Hängebrücken, an den Enden
 * ausgeblendet. Ein einziges Netz für alle, also ein Zeichenaufruf; keine Teilchen, nichts bewegt sich.
 */

interface Schwade {
  land: LandId;
  x: number;
  z0: number;
  z1: number;
  rampe: number;
  /** Höhe, halbe Breite und Deckkraft je Band. */
  baender: readonly (readonly [y: number, halb: number, deckung: number])[];
}

const SCHWADEN: readonly Schwade[] = [
  { ...SCHLUCHT, land: 'bambus', baender: [[BRUECKEN_EBENE - 12.5, 10.5, 0.42], [BRUECKEN_EBENE - 8, 13.5, 0.24]] },
  { ...FLUSS, land: 'regen', baender: [[1.2, 11, 0.32], [STUFE.tal - 5, 14, 0.18]] },
  { ...FARNSCHLUCHT, land: 'regen', baender: [[STUFE.mitte - 10, 8, 0.4], [STUFE.mitte - 6, 11, 0.22]] },
];

function netz(): BufferGeometry {
  const pos: number[] = [];
  const farbe: number[] = [];
  for (const s of SCHWADEN) {
    const z = [s.z0 + 40, s.z0 + s.rampe + 30, s.z1 - s.rampe - 30, s.z1 - 40];
    for (const [y, halb, deckung] of s.baender) {
      for (let i = 0; i + 1 < z.length; i += 1) {
        const [za, zb] = [z[i]!, z[i + 1]!];
        const [aa, ab] = [i === 0 ? 0 : deckung, i + 2 === z.length ? 0 : deckung];
        const x0 = s.x - halb;
        const x1 = s.x + halb;
        for (const [x, zz, a] of [[x0, za, aa], [x0, zb, ab], [x1, za, aa], [x1, za, aa], [x0, zb, ab], [x1, zb, ab]] as const) {
          const [wx, wz] = toWelt(LAGEN[s.land], x, zz);
          pos.push(wx, y, wz);
          farbe.push(0.86, 0.91, 0.9, a);
        }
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
