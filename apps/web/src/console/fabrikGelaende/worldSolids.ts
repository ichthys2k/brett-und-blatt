/*
 * Die Häuser der Fabrik als feste Körper für die Figur in der offenen Welt (#2577). Sie kommen erst nach dem Laden dazu; wo die
 * Figur gerade steht, wartet ein Haus, bis sie weg ist (wie `grabenFest.ts`). Bänder sind flach, über sie geht man hinweg.
 * Rein, ohne three und DOM.
 */
import { BUILDING, isHandover, levelOf } from '@brett-und-blatt/fabrik';
import type { LiveSolids } from '@brett-und-blatt/world-mutschelbach';
import { LOT } from '@brett-und-blatt/fabrik-gelaende/settlement';
import { churchSolids, sitePicture } from './cityChurch';
import { villageAt, villagesKey } from './village';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';

/** So weit steckt ein Körper im Boden. */
export const ROOT_M = 0.8;
/** Halbmesser der Figur mit etwas Luft. */
const BODY_M = 0.5;

export const heightOfType = (type: number): number => (type === BUILDING.quarry || type === BUILDING.warehouse ? 2.4 : type === BUILDING['stack-yard'] || type === BUILDING.shaft ? 0.8 : 1.5);

type Cuboid = ReturnType<LiveSolids['at']>[number] & { kind: 'cuboid' };

/** Höhe der Siedlungshäuser bis zur Traufe (Meter). */
const VILLAGE_TALL = { hut: 1.6, craft: 2.6, town: 4.5 } as const;

function villageOf(works: Works): Cuboid[] {
  return works.hills.flatMap((hill, area) => (villageAt(hill)?.houses ?? []).map(({ kind, lot }): Cuboid => {
    const { corner } = hill.area;
    const tall = (VILLAGE_TALL[kind] + ROOT_M) / 2;
    return { kind: 'cuboid', id: `siedlung-${area}-${lot.x}-${lot.y}`, position: [corner.x + lot.x + LOT / 2, lot.level / 100 - ROOT_M + tall, corner.z + lot.y + LOT / 2], half: [1.45, tall, 1.45] };
  }));
}

/** Gerüste eines Großprojekts, sobald der erste Abschnitt steht; auf den abgesteckten Platz darf man gehen. */
const PROJECT_TALL = 4;
function projectsOf(works: Works): Cuboid[] {
  return works.hills.flatMap((hill, area) => {
    const view = sitePicture(hill);
    if (!view || view.progress.section === 0) return [];
    const { corner } = hill.area;
    const tall = (PROJECT_TALL + ROOT_M) / 2;
    return view.pads.map(({ x, y, size, level }): Cuboid => ({
      kind: 'cuboid', id: `projekt-${area}-${x}-${y}`, position: [corner.x + x + size / 2, level / 100 - ROOT_M + tall, corner.z + y + size / 2], half: [size / 2 - 0.15, tall, size / 2 - 0.15],
    }));
  });
}

function cuboidsOf(works: Works): Cuboid[] {
  return works.hills.flatMap((hill, area) => [...hill.site.buildings.values()].filter((b) => b.type.id !== BUILDING.channel && !isHandover(b.type)).map((b): Cuboid => {
    const { corner, side } = hill.area;
    const [w, d] = [b.type.width / 2, b.type.height / 2];
    const floor = levelOf(hill.site, b.at, b.type) / 100;
    const tall = (heightOfType(b.type.id) + ROOT_M) / 2;
    return { kind: 'cuboid', id: `fabrik-${area}-${b.id}`, position: [corner.x + (b.at % side) + w, floor - ROOT_M + tall, corner.z + Math.floor(b.at / side) + d], half: [w - 0.05, tall, d - 0.05] };
  }));
}

/** Gleiches Haus an gleicher Stelle: Nummern werden nach „Zurück“ neu vergeben. */
const keyOf = (c: Cuboid): string => `${c.id}:${c.position.join(',')}:${c.half.join(',')}`;

/**
 * `works`: die laufende Fabrik oder noch nichts. `feet`: wo die eigene Figur steht. `size`: Kante eines Abschnitts der Physik.
 * `changes`: steigt mit jedem Umbau.
 */
export function factorySolids(works: () => Works | null, feet: () => { x: number; z: number }, size: number, changes: () => number = () => 0): LiveSolids {
  let seen: Works | null = null;
  let changed = '';
  let count = 0;
  let placed: Cuboid[] = [];
  let waiting: Cuboid[] = [];
  const sections = new Set<string>();
  const covers = ({ position: [x, , z], half }: Cuboid): boolean => {
    const at = feet();
    return Math.abs(at.x - x) < half[0] + BODY_M && Math.abs(at.z - z) < half[2] + BODY_M;
  };

  function refresh(): void {
    const now = works();
    const change = `${changes()}|${now ? villagesKey(now) : ''}`;
    if (now !== seen || change !== changed) {
      seen = now;
      changed = change;
      count++;
      const next = now ? [...cuboidsOf(now), ...villageOf(now), ...projectsOf(now), ...churchSolids(now.hills).map((c): Cuboid => ({ kind: 'cuboid', ...c }))] : [];
      const wanted = new Set(next.map(keyOf));
      placed = placed.filter((c) => wanted.has(keyOf(c)));
      const there = new Set(placed.map(keyOf));
      waiting = next.filter((c) => !there.has(keyOf(c)));
    }
    const free = waiting.filter((c) => !covers(c));
    if (free.length === 0) return;
    count++;
    waiting = waiting.filter((c) => !free.includes(c));
    placed = [...placed, ...free];
    for (const { position: [x, , z] } of free) sections.add(`${Math.floor(x / size)},${Math.floor(z / size)}`);
  }

  return {
    revision(ix, iz) {
      refresh();
      return sections.has(`${ix},${iz}`) ? count : 0;
    },
    at(ix, iz) {
      refresh();
      return placed.filter(({ position: [x, , z] }) => Math.floor(x / size) === ix && Math.floor(z / size) === iz);
    },
  };
}
