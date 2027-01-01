/*
 * Zeichnet das Tübinger Tor der neuen Stadt (`tor/bauen.ts`, Testschalter `stadt=neu`): ein Netz, ein Zeichenaufruf.
 */
import { mitWetter } from '@brett-und-blatt/kenney3d';
import { useEffect, useMemo } from 'react';
import { DoubleSide, MeshStandardMaterial } from 'three';
import { NEUE_TORE } from '../stadtNeu/plan';
import { bauTor } from '../tor/bauen';
import { fachwerkAtlas } from './fachwerkAtlas';
import { geometrie } from './Fachwerk';

const ORT = NEUE_TORE.find((t) => t.id === 'tuebinger-tor')!;

export function TuebingerTor() {
  const { netz, stoff } = useMemo(
    () => ({
      netz: geometrie([bauTor(ORT.x, ORT.z)]),
      stoff: mitWetter(new MeshStandardMaterial({ map: fachwerkAtlas(), vertexColors: true, side: DoubleSide, roughness: 1 })),
    }),
    [],
  );
  useEffect(
    () => () => {
      netz.dispose();
      stoff.dispose();
    },
    [netz, stoff],
  );
  return <mesh name="tuebinger-tor" geometry={netz} material={stoff} castShadow receiveShadow />;
}
