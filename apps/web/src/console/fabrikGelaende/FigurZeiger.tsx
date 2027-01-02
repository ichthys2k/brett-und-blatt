/*
 * Bauen aus der Figurensicht (#2577), Teil in der Zeichenfläche: zielt je Bild durchs Fadenkreuz und führt die Hand dorthin.
 */
import { CELL_M } from '@brett-und-blatt/gelaende';
import { gesehenesFeld } from '@brett-und-blatt/welt3d/kruemmung';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Raycaster, Vector2, type Camera } from 'three';
import { aimAt } from './figurZiel';
import type { BuildStage } from './HillBuild';
import type { Runner } from './runner';

/** So weit reicht die Figur (Meter). */
const REACH = 30;
/** Hinter der Figur steht das Fadenkreuz etwas über der Mitte (Bildkoordinate), damit sie nichts verdeckt. */
export const CROSS_Y = 0.2;
/** Auf sehr niedrigen Bildschirmen stehen oben die Leisten; dort zielt man in die Bildmitte. */
export const crossY = (): number => (window.innerHeight <= 340 ? 0 : CROSS_Y);
/** Näher als das ist die Kamera in der Ich-Ansicht (Meter). */
const FIRST_M = 1.2;
/** So oft wird gezielt (Sekunden). */
export const EVERY = 0.06;
const SPOT = new Vector2();

/** Richtet den Strahl durchs Fadenkreuz. `true`: Ich-Ansicht. */
export function throughCross(ray: Raycaster, camera: Camera, feet: { x: number; z: number }): boolean {
  const first = Math.hypot(camera.position.x - feet.x, camera.position.z - feet.z) < FIRST_M;
  camera.updateMatrixWorld();
  ray.setFromCamera(SPOT.set(0, first ? 0 : crossY()), camera);
  return first;
}

export interface AimReport {
  /** Ich-Ansicht? Dann steht das Fadenkreuz in der Mitte. */
  first: boolean;
  far: boolean;
  /** Stelle neben allen Plätzen. */
  outside: { x: number; z: number } | null;
}

export function FigurZeiger({ runner, stage, feet, onAim }: {
  runner: Runner; stage: BuildStage; feet: () => { x: number; z: number } | null; onAim: (report: AimReport) => void;
}) {
  const camera = useThree((s) => s.camera);
  const ray = useMemo(() => new Raycaster(), []);
  const wait = useRef(0);
  const told = useRef('');
  useFrame((_, dt) => {
    wait.current -= dt;
    const at = feet();
    if (wait.current > 0 || !at) return;
    wait.current = EVERY;
    const first = throughCross(ray, camera, at);
    const aim = aimAt(runner.works, ray.ray.origin, ray.ray.direction, at, REACH, gesehenesFeld(runner.works.field, ray.ray.origin, CELL_M));
    const { bauers, active, onArea, onHover, onAcross } = stage;
    // Eine angefangene Bahn führt über den Rand, statt dass der Platz wechselt.
    const goal = aim && 'cell' in aim ? { x: runner.works.hills[aim.area]!.area.corner.x + aim.x, z: runner.works.hills[aim.area]!.area.corner.z + aim.y } : aim && 'outside' in aim ? aim.outside : null;
    const across = onAcross?.(goal) ?? false;
    if (across) onHover?.(null);
    else if (aim && 'cell' in aim) {
      if (aim.area !== active) onArea(aim.area);
      bauers[aim.area]?.ziele(aim.cell);
      onHover?.(null);
    } else {
      const hand = bauers[active];
      if (hand && hand.zeiger !== null) hand.setzeZeiger(null);
      onHover?.(aim && 'outside' in aim ? aim.outside : null);
    }
    const outside = aim && 'outside' in aim ? { x: Math.floor(aim.outside.x), z: Math.floor(aim.outside.z) } : null;
    const report: AimReport = { first, far: aim !== null && 'far' in aim, outside };
    const key = JSON.stringify(report);
    if (key === told.current) return;
    told.current = key;
    onAim(report);
  });
  return null;
}
