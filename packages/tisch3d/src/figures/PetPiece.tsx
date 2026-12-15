/**
 * Passtier als Spielstein im 3D-Tisch (#1583, „Begleiter am Tisch“): die Klötzchen-Figur aus `@brett-und-blatt/figur3d`
 * statt Kegel oder Hase. Unterwegs spielt sie `laufen` und schaut in Laufrichtung (`PieceWalkContext` aus
 * `AnimatedPiece`), sonst Leerlauf: atmen und ab und zu eine Bewegung aus `FIGURE_IDLE`, dabei dreht sie sich wieder
 * zur Kamera. Bei „Bewegung reduzieren“ steht sie still.
 */
import { FIGURE_IDLE, figureClip, serializePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import { buildFigure3d, type Figure3d } from '@brett-und-blatt/figur3d';
import { useFrame } from '@react-three/fiber';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Vector3, type Group } from 'three';

export interface PieceWalkState {
  walking: boolean;
  /** Blickrichtung um die Hochachse, 0 = zur Kamera (+z). */
  yaw: number;
}

/** Von `AnimatedPiece` gefüllt, solange ein Lauf-Stein unterwegs ist. */
export const PieceWalkContext = createContext<MutableRefObject<PieceWalkState> | null>(null);

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const pause = () => 6000 + Math.random() * 8000;
const RUN_MS = figureClip('laufen')?.ms ?? 500;

/** Kürzester Weg zwischen zwei Winkeln. */
const turnTowards = (from: number, to: number, step: number) => {
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return Math.abs(delta) <= step ? to : from + Math.sign(delta) * step;
};

export function PetPiece({ spec, size }: { spec: FigureSpec; size: number }) {
  const walk = useContext(PieceWalkContext);
  const text = serializePlayerFigure(spec);
  // Im Effekt bauen und wieder abbauen (nicht in `useMemo`): sonst räumt der doppelte Effektlauf im Strict Mode die
  // gerade gebaute Figur ab. `spec` steckt vollständig in `text`.
  const [figure, setFigure] = useState<Figure3d | null>(null);
  useEffect(() => {
    const built = buildFigure3d(spec, { who: 'pet', quality: 'einfach' });
    setFigure(built);
    return () => built.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  const fit = useMemo(() => {
    if (!figure) return null;
    const box = figure.bounds.getSize(new Vector3());
    const centre = figure.bounds.getCenter(new Vector3());
    const scale = (size * 1.7) / Math.max(1e-6, box.y);
    return { scale, offset: [-centre.x * scale, -figure.bounds.min.y * scale, -centre.z * scale] as [number, number, number] };
  }, [figure, size]);
  const turn = useRef<Group>(null);
  const st = useRef({ clip: 'stehen', start: performance.now(), next: performance.now() + pause(), last: '' });

  useFrame((_, delta) => {
    if (!figure) return;
    const s = st.current;
    const now = performance.now();
    const walking = walk?.current.walking ?? false;
    if (reduced()) {
      figure.pose('stehen', 0);
      return;
    }
    if (walking && s.clip !== 'laufen') Object.assign(s, { clip: 'laufen', start: now });
    if (!walking && s.clip === 'laufen') Object.assign(s, { clip: 'stehen', start: now, next: now + pause() });
    if (s.clip === 'stehen' && now > s.next) {
      const pool = FIGURE_IDLE.pet.filter((id) => id !== s.last);
      const clip = pool[Math.floor(Math.random() * pool.length)] ?? 'umschauen';
      Object.assign(s, { clip, start: now, last: clip });
    }
    const elapsed = now - s.start;
    const done = figure.pose(s.clip, s.clip === 'laufen' ? elapsed % RUN_MS : elapsed);
    if (done && s.clip !== 'stehen' && s.clip !== 'laufen') Object.assign(s, { clip: 'stehen', start: now, next: now + pause() });
    const g = turn.current;
    if (g) g.rotation.y = walking ? (walk?.current.yaw ?? 0) : turnTowards(g.rotation.y, 0, delta * 3);
  });

  return (
    <group ref={turn}>{figure && fit && <primitive object={figure.root} scale={fit.scale} position={fit.offset} />}</group>
  );
}
