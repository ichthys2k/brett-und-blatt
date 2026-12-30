/*
 * Höfe in der Fabrik (#2577): Wie viele Tiere oder Ackerstücke ein Hof hat, ergibt sich allein aus dem Bau. Gehege sind Flächen,
 * die Zäune (samt Häusern) ganz umschließen; Äcker sind die Ackerstücke, die am Haus und aneinander hängen. Rein und nur mit ganzen
 * Zahlen, damit jedes Gerät aus demselben Bau dieselbe Zahl liest.
 */
import { BUILDING, RECIPES, applyFactoryCommand, neighbour, type BuildingNode, type Factory, type Site } from '@brett-und-blatt/fabrik';

/** Felder Weide je Tier. Unter zwei Tieren zieht keines ein. */
export const PEN_SPACE: Readonly<Record<number, number>> = {
  [BUILDING['hen-run']]: 2,
  [BUILDING['sheep-pen']]: 6,
  [BUILDING['goat-pen']]: 6,
  [BUILDING['cow-pen']]: 12,
  [BUILDING.ranch]: 12,
};
const FEWEST = 2;

export const ANIMAL_WORDS: Readonly<Record<number, string>> = {
  [BUILDING['hen-run']]: 'Hühner',
  [BUILDING['sheep-pen']]: 'Schafe',
  [BUILDING['goat-pen']]: 'Ziegen',
  [BUILDING['cow-pen']]: 'Kühe',
  [BUILDING.ranch]: 'Rinder',
};

export const isYard = (type: number): boolean => type === BUILDING['farm-field'] || PEN_SPACE[type] !== undefined;

export interface Yard {
  /** Tiere oder Ackerstücke, die zählen. */
  herd: number;
  /** Die Weide oder die Ackerstücke dazu, für das Bild. */
  cells: readonly number[];
  /** Ein Gehege ist da, aber ein anderer Hof nutzt es schon. */
  taken: boolean;
}

function around(site: Site, b: BuildingNode): number[] {
  const out: number[] = [];
  const { width, height } = b.type;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const cell = b.at + y * site.width + x;
    for (let dir = 0; dir < 4; dir++) {
      const next = neighbour(cell, dir, site.width, site.height);
      if (next >= 0 && site.owner[next] !== b.id) out.push(next);
    }
  }
  return out;
}

const typeAt = (site: Site, cell: number): number => site.buildings.get(site.owner[cell]!)?.type.id ?? -1;
const atEdge = (site: Site, cell: number): boolean => {
  const [x, y] = [cell % site.width, Math.floor(cell / site.width)];
  return x === 0 || y === 0 || x === site.width - 1 || y === site.height - 1;
};

/** Alles, was von `start` aus über Felder erreichbar ist, für die `passes` gilt. */
function flood(site: Site, start: number, passes: (cell: number) => boolean, seen: Set<number>): number[] {
  const found = [start];
  seen.add(start);
  for (let i = 0; i < found.length; i++) for (let dir = 0; dir < 4; dir++) {
    const next = neighbour(found[i]!, dir, site.width, site.height);
    if (next >= 0 && !seen.has(next) && passes(next)) {
      seen.add(next);
      found.push(next);
    }
  }
  return found;
}

const open = (site: Site) => (cell: number): boolean => !site.owner[cell] && !site.blocked[cell];

/** Je Hof seine Zahl und Fläche. Wer zuerst gebaut wurde, bekommt eine geteilte Fläche. */
export function yards(site: Site): Map<number, Yard> {
  const houses = [...site.buildings.values()].filter((b) => isYard(b.type.id)).sort((a, b) => a.id - b.id);
  const out = new Map<number, Yard>();
  const tilled = new Set<number>();
  const grazed = new Set<number>();
  for (const b of houses) {
    const most = RECIPES[b.recipe?.id ?? -1]?.herd ?? 0;
    const cells: number[] = [];
    let taken = false;
    if (b.type.id === BUILDING['farm-field']) {
      const plot = (cell: number): boolean => typeAt(site, cell) === BUILDING['field-plot'];
      for (const start of around(site, b)) if (plot(start) && !tilled.has(start)) cells.push(...flood(site, start, plot, tilled));
      out.set(b.id, { herd: Math.min(most, cells.length), cells: cells.slice(0, most), taken });
      continue;
    }
    const seen = new Set<number>();
    for (const start of around(site, b)) {
      if (!open(site)(start) || seen.has(start)) continue;
      const region = flood(site, start, open(site), seen);
      // Ein Gehege: nirgends offen bis zum Rand, und mindestens ein Zaun gehört dazu.
      if (region.some((cell) => atEdge(site, cell))) continue;
      if (!region.some((cell) => [0, 1, 2, 3].some((dir) => typeAt(site, neighbour(cell, dir, site.width, site.height)) === BUILDING.fence))) continue;
      if (grazed.has(start)) {
        taken = true;
        continue;
      }
      for (const cell of region) {
        grazed.add(cell);
        // Über Bahnen steigen die Tiere, Platz geben sie keinen.
        if (!site.lanes[cell * 2] && !site.lanes[cell * 2 + 1]) cells.push(cell);
      }
    }
    const fits = Math.floor(cells.length / PEN_SPACE[b.type.id]!);
    out.set(b.id, { herd: fits < FEWEST ? 0 : Math.min(most, fits), cells, taken: taken && cells.length === 0 });
  }
  return out;
}

/** Trägt die Zahlen in die Häuser ein. Nach jedem Umbau aufrufen. */
export function settleYards(factory: Factory, site: Site): void {
  if (![...site.buildings.values()].some((b) => isYard(b.type.id))) return;
  for (const [id, { herd }] of yards(site)) {
    if (site.buildings.get(id)!.herd !== herd) applyFactoryCommand(factory, { site: site.id, command: { kind: 'configure', id, herd } });
  }
}
