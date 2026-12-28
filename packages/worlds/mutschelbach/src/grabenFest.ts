/*
 * Was im Grabungsgebiet fest steht (#2577): Bäume, Felsen, Erzbrocken, Werkbank und Ofen als Quader für die Physik. Sie ändern sich
 * beim Spielen und kommen deshalb mit dem veränderlichen Boden (`weltAbschnitte`). Rein, ohne three und Rapier.
 */
import { CELL_M, TILE_M } from '@brett-und-blatt/gelaende';
import { centreOf, type DigWork, type Spot } from '@brett-und-blatt/graben';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { treePlace } from './forst';
import { BOULDERS, ORE_ROCKS, type Boulder } from './graben';

type Cuboid = Extract<WorldStaticColliderSpec, { kind: 'cuboid' }>;

interface Solid {
  id: string;
  x: number;
  z: number;
  /** Halbe Kantenlänge und Höhe über dem Boden. */
  half: number;
  height: number;
}

/** So weit steckt ein Hindernis im Boden, damit es auch am Hang keine Lücke lässt. */
const ROOT_M = 0.8;
/** Halbmesser der Figur mit etwas Luft: Was näher an ihr neu entsteht, wartet, bis sie weg ist. */
const BODY_M = 0.5;

const rock = (kind: string, { i, j, r }: Boulder): Solid => ({ id: `${kind}-${i},${j}`, x: i * CELL_M, z: j * CELL_M, half: r * 0.65, height: r });

function* solidsOf(work: DigWork): Generator<Solid> {
  const { forest, forestNow: now } = work;
  if (forest) {
    const { tx, tz, tw, th } = forest.region;
    for (let b = tz; b < tz + th; b += 1) {
      for (let a = tx; a < tx + tw; a += 1) {
        for (const tree of forest.trees(a, b, now)) {
          // Über Stümpfe und Setzlinge steigt man hinweg.
          if (tree.stage < 2) continue;
          const { x, z, r } = treePlace(tree);
          yield { id: `baum-${tree.i},${tree.j}`, x, z, half: r * 0.1, height: r * 1.5 };
        }
      }
    }
  }
  // Wo gegraben ist, sind die Brocken weg.
  for (const r of BOULDERS) if (work.surface(r.i, r.j) === null) yield rock('fels', r);
  for (const r of ORE_ROCKS) if (work.surface(r.i, r.j) === null) yield rock('erz', r);
  for (const s of work.stations) yield { id: `${s.kind}-${s.i},${s.j}`, ...centreOf(s), half: s.kind === 'oven' ? 0.85 : 0.65, height: s.kind === 'oven' ? 1.3 : 1.05 };
}

/** Hindernisse je Abschnitt der Physik; `revision` steigt, sobald sich dort etwas ändert. */
export interface LiveSolids {
  revision(ix: number, iz: number): number;
  at(ix: number, iz: number): readonly WorldStaticColliderSpec[];
}

/** `work`: das gespielte Gelände oder nichts. `feet`: wo die eigene Figur gerade steht. */
export function digSolids(work: () => DigWork | null, feet: () => Spot, height: (x: number, z: number) => number, size: number): LiveSolids {
  let seen: { work: DigWork | null; key: string } = { work: null, key: '' };
  let count = 0;
  let placed = new Map<string, Cuboid>();
  let waiting: Solid[] = [];
  /** Abschnitte, in denen je etwas stand; alle anderen lässt eine Änderung in Ruhe. */
  const sections = new Set<string>();

  const covers = ({ x, z, half }: Solid, at: Spot) => Math.abs(at.x - x) < half + BODY_M && Math.abs(at.z - z) < half + BODY_M;

  function refresh(): void {
    const now = work();
    const at = feet();
    const key = now ? keyOf(now) : '';
    if (now === seen.work && key === seen.key && !waiting.some((s) => !covers(s, at))) return;
    const same = now === seen.work;
    seen = { work: now, key };
    count += 1;
    const next = new Map<string, Cuboid>();
    waiting = [];
    for (const solid of now ? solidsOf(now) : []) {
      const old = placed.get(solid.id);
      if (!(old && same) && covers(solid, at)) {
        waiting.push(solid);
        continue;
      }
      const top = height(solid.x, solid.z) + solid.height;
      const tall = (solid.height + ROOT_M) / 2;
      const spec: Cuboid = { kind: 'cuboid', id: `graben-${solid.id}`, position: [solid.x, top - tall, solid.z], half: [solid.half, tall, solid.half] };
      // Unverändertes bleibt dasselbe Objekt, dann tauscht die Physik es nicht.
      next.set(solid.id, old && old.position[1] === spec.position[1] && old.half[0] === spec.half[0] && old.half[1] === spec.half[1] ? old : spec);
    }
    placed = next;
    for (const { position: [x, , z] } of next.values()) sections.add(`${Math.floor(x / size)},${Math.floor(z / size)}`);
  }

  const inside = (v: number, n: number) => Math.floor(v / size) === n;
  return {
    revision(ix, iz) {
      refresh();
      return sections.has(`${ix},${iz}`) ? count : 0;
    },
    at(ix, iz) {
      refresh();
      return [...placed.values()].filter(({ position: [x, , z] }) => inside(x, ix) && inside(z, iz));
    },
  };
}

function keyOf(work: DigWork): string {
  const { forest, stations } = work;
  const parts: unknown[] = stations.map((s) => `${s.kind}${s.i},${s.j}`);
  if (forest) {
    const { tx, tz, tw, th } = forest.region;
    for (let b = tz; b < tz + th; b += 1) for (let a = tx; a < tx + tw; a += 1) parts.push(forest.revision(a, b, work.forestNow));
  }
  const rocks = BOULDERS[0]!;
  const tile = (n: number) => Math.floor((n * CELL_M) / TILE_M);
  parts.push(work.revision(tile(rocks.i), tile(rocks.j)));
  return parts.join('|');
}
