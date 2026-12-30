/** Was der gewöhnliche Stadtbesuch vom gemeinsamen Stand zeigt; geladen erst, wenn hier schon jemand gebaut hat (`useCityView.ts`). */
import { cityView } from '@brett-und-blatt/fabrik-gelaende/cityDevice';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { loadWorksite, type SavedWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, type ShownWork } from '@brett-und-blatt/world-mutschelbach';
import { useFrame } from '@react-three/fiber';
import type { ReactNode } from 'react';
import { createBuildSlot } from '../fabrikGelaende/buildSlot';
import { FACTORY_SPOT, clear } from '../fabrikGelaende/cleared';
import { FactoryInWorld } from '../fabrikGelaende/FactoryInWorld';
import { composeGround } from '../fabrikGelaende/ground';
import { Runner } from '../fabrikGelaende/runner';

export { factorySolids } from '../fabrikGelaende/worldSolids';

type Feet = () => { x: number; z: number } | null;

export interface CityScene extends ShownWork {
  works: Works | null;
  inhalt: ReactNode;
  frei: ReturnType<typeof clear>[];
  travel: { id: string; label: string; x: number; z: number; yaw: number }[];
}

const slot = createBuildSlot();
const nothing = (): void => undefined;

/** Merkt, ob gerade in VR gespielt wird: Dort ist die Fabrik nicht zu sehen und darf deshalb nicht im Weg stehen. */
function SeeVr({ vr }: { vr: { current: boolean } }) {
  useFrame(({ gl }) => {
    vr.current = gl.xr.isPresenting;
  });
  return null;
}

/** Steht auf dem Platz schon etwas? */
const built = ({ site }: Hill): boolean => site.buildings.size > 0 || site.lanes.some((lane) => lane !== 0);

/** `null`: Der Stand kommt von einer neueren App oder ist nicht lesbar; dann bleibt die Stadt, wie sie ist. */
export function cityScene(entries: SavedWorksite, feet: Feet, vr: { current: boolean }): CityScene | null {
  const read = loadWorksite(entries, DIG_VERSIONS);
  if (!read.ok) return null;
  const { work, works } = cityView(read.worksite);
  if (!works) return { work, ground: work, works, inhalt: null, frei: [], travel: [] };
  return {
    work, works,
    ground: composeGround(work, works.field),
    frei: works.hills.filter((hill) => hill.area.plot || built(hill)).map(({ area }) => clear(area)),
    travel: built(works.hills[0]!) ? [{ id: 'fabrik', label: 'Gemeinsame Fabrik', ...FACTORY_SPOT }] : [],
    inhalt: (
      <>
        <SeeVr vr={vr} />
        <FactoryInWorld runner={new Runner(works, 'Hier kannst du nur zusehen.')} feet={feet} onHere={nothing} slot={slot} ownsGround={false} />
      </>
    ),
  };
}
