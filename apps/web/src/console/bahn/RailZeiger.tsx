/*
 * Gleise aus der Figurensicht, Teil in der Zeichenfläche: Das Fadenkreuz führt die Strecke wie sonst der Zeiger von oben.
 */
import { CELL_M, type LiveField } from '@brett-und-blatt/gelaende';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { gesehenesFeld } from '@brett-und-blatt/welt3d/kruemmung';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Raycaster } from 'three';
import { EVERY, throughCross } from '../fabrikGelaende/FigurZeiger';
import type { Point } from './railAim';
import { railTarget } from './railFigur';
import type { RailStore } from './railStore';

export function RailZeiger({ works, field, arrows, feet, store }: { works: Works; field: LiveField; arrows: readonly Point[]; feet: () => Point | null; store: RailStore }) {
  const camera = useThree((s) => s.camera);
  const ray = useMemo(() => new Raycaster(), []);
  const wait = useRef(0);
  useFrame((_, dt) => {
    wait.current -= dt;
    const at = feet();
    if (wait.current > 0 || !at) return;
    wait.current = EVERY;
    const first = throughCross(ray, camera, at);
    const target = railTarget(works, gesehenesFeld(field, ray.ray.origin, CELL_M), arrows, ray.ray.origin, ray.ray.direction, at);
    const spot = target === 'far' ? null : target;
    store.sight.set(spot, { first, far: target === 'far' });
    store.aim.set(spot);
  });
  useEffect(() => () => {
    store.sight.set(null, null);
    store.aim.set(null);
  }, [store]);
  return null;
}
