/*
 * Die Fabrik als Teil einer Bühne: steht auf der Baufläche in Pfullingen, gleich ob in der Bauansicht oder in der offenen Welt.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PerspectiveCamera } from 'three';
import { FLAECHE } from './flaeche';
import { FabrikSzene } from './szene';
import type { Werk } from './werk';

/** Bis zu diesem Abstand (Meter, vom Rand) läuft die Fabrik beim Spazieren mit; dahinter ruht sie und ist ausgeblendet. */
const REICHWEITE = 260;
/** Näher als das gilt man als „an der Baufläche“. */
const NAH = 14;

export interface FabrikInWeltProps {
  werk: Werk;
  /** Wird gerufen, wenn die Kamera an die Baufläche kommt oder sie verlässt. */
  onNah?: (nah: boolean) => void;
  onSzene?: (szene: FabrikSzene | null) => void;
}

export function FabrikInWelt({ werk, onNah, onSzene }: FabrikInWeltProps) {
  const { sparsam } = useGrafik();
  const handy = useMemo(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, []);
  const ruhig = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const wahl = useMemo(() => ({ waren: sparsam ? 700 : handy ? 1500 : 4000, leisten: !sparsam }), [sparsam, handy]);
  const [szene, setSzene] = useState<FabrikSzene | null>(null);
  const [dabei, setDabei] = useState(false);
  const istNah = useRef(false);
  const size = useThree((s) => s.size);

  useEffect(() => {
    const neu = new FabrikSzene(FLAECHE.x1 - FLAECHE.x0, FLAECHE.z1 - FLAECHE.z0);
    neu.root.position.set(FLAECHE.x0, 0, FLAECHE.z0);
    setSzene(neu);
    onSzene?.(neu);
    return () => {
      onSzene?.(null);
      neu.dispose();
    };
  }, [onSzene]);
  useEffect(() => (dabei ? werk.nutze() : undefined), [werk, dabei]);

  useFrame(({ camera }) => {
    const abstand = Math.hypot(Math.max(FLAECHE.x0 - camera.position.x, 0, camera.position.x - FLAECHE.x1), Math.max(FLAECHE.z0 - camera.position.z, 0, camera.position.z - FLAECHE.z1));
    if (abstand < REICHWEITE !== dabei) setDabei(abstand < REICHWEITE);
    if (abstand < NAH !== istNah.current) {
      istNah.current = abstand < NAH;
      onNah?.(istNah.current);
    }
    if (!szene) return;
    szene.root.visible = dabei;
    if (!dabei || !werk.stand.bau) return;
    szene.setzeBau(werk.stand.bau);
    camera.updateMatrixWorld();
    szene.zeige(camera as PerspectiveCamera, size.height, werk.bildTakt(), werk.lauf, werk.stand.puls, wahl, ruhig);
    werk.setzeSicht(szene.nahe);
  });

  return szene ? <primitive object={szene.root} /> : null;
}
