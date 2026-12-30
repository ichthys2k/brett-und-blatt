/**
 * Wertiges Schachbrett (#2498): Nussbaumrahmen mit Gold- und Ahorn-Ader und eingelegten Koordinaten, lackierte
 * Felder mit Maserung. Gemalt im Code wie die übrigen Bretter (`boards.tsx`), in Feldbreiten gerechnet.
 */
import { useEffect, useMemo } from 'react';
import type { CanvasTexture } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTexture, faceSize, grain, random, useGloss } from './boards';
import { Stoff } from './stoff';

/** Kantenlänge samt Rahmen; das Spielfeld misst 8 Feldbreiten. */
const SIZE = 9.1;
/** Oberseite des Rahmens, knapp unter den Feldern (deren Oberseite liegt bei 0). */
const TOP = -0.006;

function paintFrame(g: CanvasRenderingContext2D, size: number) {
  const px = size / SIZE;
  const centre = size / 2;
  grain(g, size, random(29), '#4b2a17', '#1a0c04', 420, 26);
  // Adern rund um das Spielfeld: heller Ahorn, dann Gold, außen an der Kante noch eine feine Goldlinie.
  for (const [half, width, color] of [[4.035, 0.05, '#e6c58c'], [4.085, 0.022, '#d8a838'], [4.47, 0.016, '#b8892f']] as const) {
    g.strokeStyle = color;
    g.lineWidth = width * px;
    g.strokeRect(centre - half * px, centre - half * px, half * 2 * px, half * 2 * px);
  }
  // Koordinaten auf allen vier Seiten, jede von ihrer Seite aus lesbar (Brett kann gedreht sein).
  g.font = `600 ${0.24 * px}px Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const label = (text: string, x: number, z: number, turn: number) => {
    g.save();
    g.translate(centre + x * px, centre + z * px);
    g.rotate(turn);
    g.fillStyle = 'rgba(10,4,0,0.8)';
    g.fillText(text, 0, 0.012 * px);
    g.fillStyle = '#e8c87c';
    g.fillText(text, 0, 0);
    g.restore();
  };
  for (let i = 0; i < 8; i++) {
    const at = i - 3.5;
    const file = 'abcdefgh'[i]!;
    const rank = String(8 - i);
    // Zeile 0 (hinten, −z) ist die achte Reihe.
    label(file, at, 4.28, 0);
    label(file, at, -4.28, Math.PI);
    label(rank, -4.28, at, 0);
    label(rank, 4.28, at, Math.PI);
  }
}

export function ChessFrame() {
  const env = useGloss();
  const face = useMemo(() => canvasTexture(faceSize(), (g) => paintFrame(g, g.canvas.width)), []);
  const slab = useMemo(() => new RoundedBoxGeometry(SIZE, 0.3, SIZE, 3, 0.07), []);
  useEffect(() => () => { face?.dispose(); slab.dispose(); }, [face, slab]);
  return (
    <group>
      <mesh position={[0, TOP - 0.151, 0]} receiveShadow castShadow geometry={slab}>
        <Stoff color="#3a2012" roughness={0.3} envMap={env} envMapIntensity={0.45} />
      </mesh>
      {/* Etwas schmaler als der Körper, damit die gefaste Kante frei bleibt. */}
      <mesh position={[0, TOP, 0]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[SIZE - 0.12, SIZE - 0.12]} />
        <Stoff map={face} roughness={0.3} envMap={env} envMapIntensity={0.35} />
      </mesh>
    </group>
  );
}

/** Helle Maserung für Felder; die Holzfarbe kommt über die Materialfarbe (so bleiben Markierungen einfärbbar). */
export function useSquareWood(seed: number, base: string): CanvasTexture | null {
  const texture = useMemo(() => canvasTexture(512, (g) => grain(g, g.canvas.width, random(seed), base, '#5a3312', 170, 8)), [seed, base]);
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}
