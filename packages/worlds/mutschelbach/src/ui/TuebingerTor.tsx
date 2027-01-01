/*
 * Zeichnet das Tübinger Tor der neuen Stadt (`tor/bauen.ts`, #2577): das Bauwerk als ein Netz, dazu die Uhrzeiger, die jede Minute neu
 * nach deutscher Zeit gestellt werden (zwei Zeichenaufrufe).
 */
import { mitWetter } from '@brett-und-blatt/kenney3d';
import { useEffect, useMemo, useState } from 'react';
import { DoubleSide, MeshStandardMaterial } from 'three';
import { NEUE_TORE } from '../stadtNeu/plan';
import { bauTor, bauZeiger, deutscheZeit } from '../tor/bauen';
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

  const [minuten, setMinuten] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    const takt = setInterval(() => setMinuten(Math.floor(Date.now() / 60_000)), 1000);
    return () => clearInterval(takt);
  }, []);
  const zeiger = useMemo(() => {
    const { stunde, minute } = deutscheZeit(minuten * 60_000);
    return geometrie([bauZeiger(ORT.x, ORT.z, stunde, minute)]);
  }, [minuten]);
  useEffect(() => () => zeiger.dispose(), [zeiger]);
  return (
    <>
      <mesh name="tuebinger-tor" geometry={netz} material={stoff} castShadow receiveShadow />
      <mesh name="tuebinger-tor-zeiger" geometry={zeiger} material={stoff} />
    </>
  );
}
