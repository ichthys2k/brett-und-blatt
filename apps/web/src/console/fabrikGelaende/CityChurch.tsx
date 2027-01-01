/* Die Kirche auf dem Kirchberg (`cityChurch.ts`). */
import { useFrame } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { KIRCHPLATZ } from '@brett-und-blatt/world-mutschelbach';
import { CHURCH_SCALE, churchProgress, churchView } from './cityChurch';
import { ProjectScene } from './projectScene';
import type { Runner } from './runner';

export function CityChurch({ runner, light, still }: { runner: Runner; light: boolean; still: boolean }) {
  const [scene, setScene] = useState<ProjectScene | null>(null);
  useEffect(() => {
    const made = new ProjectScene(light);
    setScene(made);
    return () => {
      setScene(null);
      made.dispose();
    };
  }, [light]);
  useFrame(() => {
    if (!scene) return;
    const progress = churchProgress(runner.works.hills);
    scene.set(progress && churchView(progress));
    scene.update(runner.works.hills[0]!.site.tick, still);
  });
  return scene && (
    <group position={[KIRCHPLATZ.x, KIRCHPLATZ.y, KIRCHPLATZ.z]} scale={CHURCH_SCALE}>
      <primitive object={scene.root} />
    </group>
  );
}
