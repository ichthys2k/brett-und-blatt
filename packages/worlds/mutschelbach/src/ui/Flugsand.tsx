import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Points, PointsMaterial } from 'three';
import { WUESTE_GEBIET } from '../wueste';

/*
 * Ein wenig Flugsand in der Wüste (#2402): feine Körner, die knapp über dem Boden nach Osten treiben. Eine Punktwolke, also ein
 * Zeichenaufruf; nur in der Wüste sichtbar, rein zur Ansicht.
 */

/** Kante des Felds um die Figur und Tempo (m/s). */
const FELD = 48;
const TEMPO = 7;

function streu(i: number, k: number): number {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

export function Flugsand({ fokus, anzahl }: { fokus: () => readonly [number, number, number]; anzahl: number }) {
  const geometrie = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(anzahl * 3), 3));
    return g;
  }, [anzahl]);
  const material = useMemo(() => new PointsMaterial({ color: '#fbe3ac', size: 0.09, transparent: true, opacity: 0.6, depthWrite: false }), []);
  useEffect(() => () => geometrie.dispose(), [geometrie]);
  useEffect(() => () => material.dispose(), [material]);
  const ref = useRef<Points>(null);
  useFrame(({ clock }) => {
    const punkte = ref.current;
    if (!punkte) return;
    const [fx, fy, fz] = fokus();
    punkte.visible = fx > WUESTE_GEBIET.x0 + 60 && fx < WUESTE_GEBIET.x1 && fz > WUESTE_GEBIET.z0 && fz < WUESTE_GEBIET.z1;
    if (!punkte.visible) return;
    const p = geometrie.getAttribute('position') as BufferAttribute;
    const t = clock.elapsedTime;
    for (let i = 0; i < anzahl; i += 1) {
      const x = (((streu(i, 1) * FELD + t * TEMPO * (0.7 + streu(i, 4) * 0.6)) % FELD) + FELD) % FELD;
      p.setXYZ(i, fx - FELD / 2 + x, fy + 0.15 + streu(i, 2) * 1.6 + Math.sin(t * 3 + i) * 0.15, fz - FELD / 2 + streu(i, 3) * FELD + Math.sin(t + i) * 0.6);
    }
    p.needsUpdate = true;
  });
  return <points ref={ref} geometry={geometrie} material={material} frustumCulled={false} />;
}
