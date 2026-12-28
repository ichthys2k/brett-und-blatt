import { CELL_M } from '@brett-und-blatt/gelaende';
import { ERZADER_URL, LEHMOFEN_URL } from '@brett-und-blatt/fabrik/modelle';
import { centreOf, secondsLeft, type DigWork } from '@brett-und-blatt/graben';
import { KenneyParts } from '@brett-und-blatt/kenney3d';
import { cornersOf, type Station } from '@brett-und-blatt/werkort';
import type { EffektVorrat } from '@brett-und-blatt/welt3d/effekte';
import { useFrame, useLoader } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Mesh, type Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { areaOf } from '../../grabgebiete';
import type { Welt } from '../../welt';

/** Die Kenney-Werkbank ist 0,33 m breit; so wird sie 1,5 m. */
const BENCH = [{ kit: 'survival-kit', model: 'workbench', pos: [0, 0, 0], scale: 4.6 }] as const;
const SMOKE_S = 0.6;

function useModel(url: string) {
  const { scene } = useLoader(GLTFLoader, url);
  return () => {
    const copy = scene.clone();
    copy.traverse((o) => {
      o.raycast = () => undefined;
      if (o instanceof Mesh) o.castShadow = o.receiveShadow = true;
    });
    return copy;
  };
}

function Oven({ url }: { url: string }) {
  const model = useModel(url);
  const copy = useMemo(model, [url]);
  return <primitive object={copy} scale={0.9} />;
}

/** Werkbank und Ofen auf dem Boden, der sich unter ihnen noch setzen kann; der Ofen raucht, solange er schmilzt. */
export function Stations({ work, effects }: { work: DigWork; effects: EffektVorrat }) {
  return (
    <>
      {work.stations.map((s) => <Place key={`${s.kind}:${s.i},${s.j}`} station={s} work={work} effects={effects} />)}
    </>
  );
}

function Place({ station, work, effects }: { station: Station; work: DigWork; effects: EffektVorrat }) {
  const group = useRef<Group>(null);
  const smoke = useRef(0);
  const { x, z } = centreOf(station);
  useFrame((_, delta) => {
    const y = Math.min(...cornersOf(station).map(([i, j]) => work.cm(i, j))) / 100;
    group.current?.position.set(x, y, z);
    if (station.kind !== 'oven' || secondsLeft(station, work.now) === null) return;
    smoke.current += delta;
    if (smoke.current < SMOKE_S) return;
    smoke.current = 0;
    effects.staub([x, y + 1.6, z], { staerke: 0.6, groesse: 0.3 });
  });
  return (
    <group ref={group} rotation-y={station.turn * (Math.PI / 2)}>
      {station.kind === 'oven' ? <Oven url={LEHMOFEN_URL} /> : <KenneyParts placements={BENCH} castShadow />}
    </group>
  );
}

/** Die Erzbrocken; sie verschwinden, wo man gräbt. */
export function OreRocks({ work, welt }: { work: DigWork; welt: Welt }) {
  const model = useModel(ERZADER_URL);
  const { oreRocks } = areaOf(work);
  const rocks = useMemo(() => oreRocks.map((rock) => {
    const copy = model();
    copy.rotation.y = rock.turn;
    copy.scale.setScalar(rock.r);
    return { ...rock, copy };
  }), [oreRocks]);
  useFrame(() => {
    for (const { i, j, copy } of rocks) {
      copy.visible = work.surface(i, j) === null;
      copy.position.set(i * CELL_M, welt.relief.y(i * CELL_M, j * CELL_M) - 0.05, j * CELL_M);
    }
  });
  return <>{rocks.map(({ i, j, copy }) => <primitive key={`${i},${j}`} object={copy} />)}</>;
}
