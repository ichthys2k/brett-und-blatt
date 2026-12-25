import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide } from 'three';
import { BRUECKEN_EBENE, SCHLUCHT, schluchtX } from '../bambus';
import { LAGEN, toWelt, type LandId } from '../lage';
import { FARNSCHLUCHT, FLUSS, STUFE, farnX, flussX } from '../regenwald';

/*
 * Weiche Nebelschwaden in den Schluchten (#2385, #2392): zwei durchscheinende Bänder unter den Hängebrücken, an den Enden
 * ausgeblendet. Ein einziges Netz für alle, also ein Zeichenaufruf; keine Teilchen, nichts bewegt sich.
 */

interface Schwade {
  land: LandId;
  /** Mitte der Schlucht bei `z`. */
  mitte: (z: number) => number;
  z0: number;
  z1: number;
  rampe: number;
  /** Höhe, halbe Breite und Deckkraft je Band. */
  baender: readonly (readonly [y: number, halb: number, deckung: number])[];
}

const SCHWADEN: readonly Schwade[] = [
  { ...SCHLUCHT, mitte: schluchtX, land: 'bambus', baender: [[BRUECKEN_EBENE - 12.5, 10.5, 0.42], [BRUECKEN_EBENE - 8, 13.5, 0.24]] },
  { ...FLUSS, mitte: flussX, land: 'regen', baender: [[1.2, 11, 0.32], [STUFE.tal - 5, 14, 0.18]] },
  { ...FARNSCHLUCHT, mitte: farnX, land: 'regen', baender: [[STUFE.mitte - 10, 8, 0.4], [STUFE.mitte - 6, 11, 0.22]] },
];

function netz(): BufferGeometry {
  const pos: number[] = [];
  const farbe: number[] = [];
  for (const s of SCHWADEN) {
    const [von, bis] = [s.z0 + 40, s.z1 - 40];
    // In kurzen Stücken, damit die Bänder den Bögen folgen; an den Enden ausgeblendet.
    const n = Math.ceil((bis - von) / 30);
    const z = Array.from({ length: n + 1 }, (_, i) => von + ((bis - von) * i) / n);
    const sicht = (zz: number) => Math.min(1, Math.max(0, Math.min(zz - von, bis - zz) / (s.rampe - 10)));
    for (const [y, halb, deckung] of s.baender) {
      for (let i = 0; i + 1 < z.length; i += 1) {
        const [za, zb] = [z[i]!, z[i + 1]!];
        const [aa, ab] = [deckung * sicht(za), deckung * sicht(zb)];
        const [ma, mb] = [s.mitte(za), s.mitte(zb)];
        for (const [x, zz, a] of [[ma - halb, za, aa], [mb - halb, zb, ab], [ma + halb, za, aa], [ma + halb, za, aa], [mb - halb, zb, ab], [mb + halb, zb, ab]] as const) {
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
