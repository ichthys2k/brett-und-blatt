import { BODEN_WETTER, KenneyMerged } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { Suspense, memo, useEffect, useMemo, useRef } from 'react';
import { mutschelbachParts } from '../karten/mutschelbach';
import { inArea, type Area } from '../map';

/* Häuser, Mauern und Bäume von Mutschelbach, wie die Welt sie baut; der Winter legt Schnee darauf. Den Boden zeichnet `Terrain.tsx`. */

/** So weit (m) stehen die Bausteine um die Kamera. */
const REACH = 450;
const SNOW_COVER = 0.85;

export const Stadt = memo(function Stadt({ map, area, vr }: { map: string; area: Area; vr: boolean }) {
  const focus = useRef<{ pos: [number, number, number] }>({ pos: [0, 0, 0] });
  const parts = useMemo(() => mutschelbachParts(map).filter((p) => inArea(area, { x: p.pos[0], z: p.pos[2] }, -200)), [map, area]);
  useEffect(
    () => () => {
      BODEN_WETTER.uSchneeDecke.value = BODEN_WETTER.uWetterAn.value = 0;
    },
    [],
  );
  useFrame(({ camera }) => {
    camera.position.toArray(focus.current.pos);
    BODEN_WETTER.uSchneeDecke.value = SNOW_COVER;
    BODEN_WETTER.uWetterAn.value = vr ? 0 : 1;
  });
  return (
    <Suspense fallback={null}>
      <KenneyMerged placements={parts} cellSize={96} focusRef={focus} maxDistance={REACH} />
    </Suspense>
  );
});
