import type { LiveField } from '@brett-und-blatt/gelaende';
import type { DigWork } from '@brett-und-blatt/graben';
import { prefersReducedMotion, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { EffektSchicht, EffektVorrat } from '@brett-und-blatt/welt3d/effekte';
import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, type RefObject } from 'react';
import { terrainSource } from '../../abbau';
import { forestSource } from '../../forst';
import type { Welt } from '../../welt';
import { wildSource, type WildWood } from '../../wildwald';
import { Boulders } from './Boulders';
import { Heaps } from './Heaps';
import type { TueftelTafel } from '../../tueftelOrte';
import { TueftelLayer } from './TueftelLayer';
import { JobsLayer } from './JobsLayer';
import { OreRocks, Stations } from './Stations';
import { Stumps } from './Stumps';

interface Land {
  work: DigWork;
  /** Höhen für Bild und Physik, mit der Fabrik daneben. */
  ground: LiveField;
  /** Die Bäume der Welt, die man fällen darf. */
  wood: WildWood;
  welt: Welt;
  pose: RefObject<AvatarPoseRefState>;
  vr: boolean;
  /** Tafeln der Tüftelrätsel; in der gezeigten Stadt fehlen sie. */
  tafeln?: readonly TueftelTafel[] | undefined;
}

/** Was an einem Werkort anders ist als in der unberührten Welt: Boden, Wald, Abgelegtes, Werkbänke, Bauten der Aufträge. */
export function DugLand({ work, ground, wood, welt, pose, effects, vr, tafeln }: Land & { effects: EffektVorrat }) {
  useEffect(() => {
    forestSource.set(work.forest, () => work.forestNow);
    return () => forestSource.set(null);
  }, [work]);
  useEffect(() => {
    wildSource.set(wood);
    return () => wildSource.set(null);
  }, [wood]);
  useEffect(() => {
    terrainSource.set(ground);
    return () => terrainSource.set(null);
  }, [ground]);
  useFrame(() => wildSource.update(work));
  return (
    <>
      <Boulders work={work} welt={welt} />
      <Heaps work={work} welt={welt} pose={pose} />
      <Stumps welt={welt} pose={pose} />
      <JobsLayer work={work} pose={pose} vr={vr} />
      {tafeln && <TueftelLayer work={work} tafeln={tafeln} />}
      <Suspense fallback={null}>
        <Stations work={work} effects={effects} />
        <OreRocks work={work} welt={welt} />
      </Suspense>
    </>
  );
}

/** Dasselbe, wenn hier niemand gräbt: der gemeinsame Stand der Stadt zum Ansehen. */
export function ShownLand(land: Land) {
  const effects = useMemo(() => new EffektVorrat({ ruhig: prefersReducedMotion() }), []);
  return (
    <>
      <EffektSchicht vorrat={effects} />
      <DugLand {...land} effects={effects} />
    </>
  );
}
