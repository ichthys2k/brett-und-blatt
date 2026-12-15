import type { FigureSpec } from '@brett-und-blatt/engine';
import { buildFigure3d, figure3dQuality, type Figure3d } from '@brett-und-blatt/figur3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Vector3 } from 'three';

/** Kleine Bewegungen im Stehen, wenn das Tier nichts zu tun hat (wie im 2D-Brett des Rübenackers). */
const IDLE = ['schauen', 'nicken', 'huepfen', 'warten'] as const;

/**
 * Das Passtier als 3D-Spielstein (Rübenacker, #1587): Klötzchen-Tier aus `figur3d`, Unterkante bei 0, Höhe nach dem Feld.
 * Läuft auf der Stelle (Clip `gehen`), solange der Stein wandert, und zeigt sonst gelegentlich Ruhe-Bewegungen.
 * Der Ring in der Spielerfarbe zeigt, wem das Tier gehört.
 */
export function PetPiece3D({ spec, size, color, moving }: { spec: FigureSpec; size: number; color: string; moving: { current: boolean } }) {
  const text = JSON.stringify(spec);
  // Im Effekt gebaut: Der Aufräumschritt leert die Figur, ein mehrfach gemerktes Objekt wäre danach leer (Strict Mode).
  const [figure, setFigure] = useState<Figure3d | null>(null);
  useEffect(() => {
    const built = buildFigure3d(spec, { who: 'pet', quality: figure3dQuality() });
    setFigure(built);
    return () => built.dispose();
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  const fit = useMemo(() => {
    if (!figure) return null;
    const box = figure.bounds;
    const height = Math.max(1, box.max.y - box.min.y);
    const width = Math.max(1, Math.max(box.max.x - box.min.x, box.max.z - box.min.z));
    const scale = Math.min((size * 1.6) / height, (size * 1.6) / width);
    const centre = box.getCenter(new Vector3());
    return { scale, x: -centre.x * scale, y: size * 0.04 - box.min.y * scale, z: -centre.z * scale };
  }, [figure, size]);
  const state = useRef({ clip: 'stehen', start: performance.now(), next: performance.now() + 3000 + Math.random() * 6000, wasMoving: false });
  useFrame(() => {
    const st = state.current;
    const now = performance.now();
    if (moving.current) {
      if (!st.wasMoving) {
        st.clip = 'gehen';
        st.start = now;
      }
    } else if (st.wasMoving) {
      st.clip = 'stehen';
      st.start = now;
      st.next = now + 3000 + Math.random() * 6000;
    } else if (st.clip === 'stehen' && now > st.next) {
      st.clip = IDLE[Math.floor(Math.random() * IDLE.length)]!;
      st.start = now;
    }
    st.wasMoving = moving.current;
    if (!figure) return;
    const ended = figure.pose(st.clip, now - st.start);
    if (ended && st.clip !== 'stehen' && st.clip !== 'gehen') {
      st.clip = 'stehen';
      st.start = now;
      st.next = now + 3000 + Math.random() * 6000;
    }
  });
  return (
    <group>
      <mesh position={[0, size * 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[size * 0.5, size * 0.07, 8, 28]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      {figure && fit && (
        <group scale={fit.scale} position={[fit.x, fit.y, fit.z]}>
          <primitive object={figure.root} />
        </group>
      )}
    </group>
  );
}
