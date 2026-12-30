import { TILE_M, locate, tileKey, type Cm, type FirmBand, type Region, type SpeciesId, type Strata } from '@brett-und-blatt/gelaende';
import { jobSite, type DigWork, type JobSite } from '@brett-und-blatt/graben';
import { HOME_STRATA } from './abbau';
import { hash2 } from './rng';

/*
 * Wo in Mutschelbach von Hand gegraben wird (#2577): auf den Lagern nahe der Stadt (`DEPOSITS`, `vorkommen.ts`) und, für frühere
 * Probestände und die Probe an den gemeinsamen Bergen, auf der ersten Kachel am Hang (`SLOPE`). Welches gilt, folgt aus dem Stand.
 */

export interface Boulder {
  i: number;
  j: number;
  /** Halbmesser (Meter). */
  r: number;
  turn: number;
}

export interface DigArea {
  /** Gebiete; im ersten stehen Wäldchen und Werkstatt. */
  sites: readonly (Pick<Region, 'id' | 'tx' | 'tz' | 'tw' | 'th'>)[];
  /** In welchem Gebiet das Bohnerz liegt. */
  oreSite: string;
  start: { x: number; z: number; yaw: number };
  strata: Strata;
  /** Felsbrocken über Kalk und rostrote Brocken über Bohnerz (Rasterpunkte); wer dort gräbt, räumt sie weg. */
  boulders: readonly Boulder[];
  oreRocks: readonly Boulder[];
  /** Wohin die Fahne beim Lehm zeigt, eine Stelle nach der anderen. */
  claySpots: readonly Pick<Boulder, 'i' | 'j'>[];
  /** Aufträge der Leute, in der Reihenfolge der Kapitel. */
  jobs: readonly JobSite[];
  /** Das Wäldchen. */
  tree(i: number, j: number): SpeciesId | null;
}

function scattered(i0: number, i1: number, j0: number, j1: number): Boulder[] {
  const wide = i1 - i0 + 1;
  return Array.from({ length: wide * (j1 - j0 + 1) }, (_, n) => {
    const i = i0 + (n % wide);
    const j = j0 + Math.floor(n / wide);
    return { i, j, r: 0.45 + hash2(4202, i, j) * 0.75, turn: hash2(4203, i, j) * Math.PI * 2 };
  }).filter(({ i, j }) => hash2(4201, i, j) < 0.24);
}
const oreAround = (i: number, j: number, spots: readonly (readonly [number, number])[]): Boulder[] =>
  spots.map(([a, b]) => ({ i: i + a, j: j + b, r: 0.9 + hash2(4206, a, b) * 0.4, turn: hash2(4207, a, b) * Math.PI * 2 }));
const grown = (i: number, j: number, share: number): SpeciesId | null => (hash2(4204, i, j) < share ? (hash2(4205, i, j) < 0.6 ? 1 : 2) : null);

const boulders = scattered(92, 102, -29, -18);
const oreRocks = oreAround(247, 113, [[0, 0], [3, 1], [-3, 2], [1, -4], [-2, -3], [4, -2], [0, 4]]);
const claySpots = [{ i: 74, j: -74 }, { i: 70, j: -72 }, { i: 78, j: -78 }, { i: 66, j: -78 }];
/** Wo Brocken liegen, reicht das Lager fast bis ans Gras: Sonst füllt beim ersten Werkzeug vor allem Erde den Beutel. */
const outcrop = new Set([...boulders, ...oreRocks, ...claySpots].flatMap(({ i, j }) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => `${i + a!},${j + b!}`)));

/**
 * Kalk- und Lehmlager am Ostrand der Stadt samt Wäldchen, das Bohnerz auf der Kuppe dahinter, der Flusssand auf den Wiesen im Süden
 * ein steiler Hang und östlich davon das Werkfeld für die großen Aufträge. Neue Gebiete nur anhängen: Ältere Stände bekommen sie beim Öffnen dazu (`withArea`).
 */
export const DEPOSITS: DigArea = {
  sites: [{ id: 'kalk-lehm', tx: 1, tz: -4, tw: 4, th: 4 }, { id: 'erz', tx: 7, tz: 3, tw: 2, th: 1 }, { id: 'sand', tx: -2, tz: 3, tw: 2, th: 2 }, { id: 'steilhang', tx: 8, tz: 4, tw: 2, th: 1 }, { id: 'werkfeld', tx: 5, tz: -5, tw: 3, th: 3 }],
  oreSite: 'erz',
  // Zwischen Wäldchen (rechts) und Kalkfelsen (links), Blick nach Süden auf beide.
  start: { x: 178, z: -78, yaw: Math.PI },
  strata: {
    version: HOME_STRATA.version,
    bands(i, j, ground) {
      const [soil, ...below] = HOME_STRATA.bands(i, j, ground);
      return [outcrop.has(`${i},${j}`) ? { ...soil!, bottom: ground - 10 } : soil!, ...below];
    },
  },
  boulders,
  oreRocks,
  claySpots,
  /*
   * Zuerst alles, was ohne Fabrikwaren geht. Diese Plätze nicht mehr verschieben: Sobald Kinder dort gebaut haben, läge ihr
   * Bauwerk sonst neben dem Auftrag.
   */
  jobs: [
    jobSite('first-hut', 96, -54, 1),
    jobSite('village-well', 56, -46, 0),
    jobSite('dry-feet', 92, -70, 1),
    jobSite('rain-around', 110, -68, 2),
    jobSite('duck-pond', 96, -74, 2),
    jobSite('threshing-floor', 130, -60, 2),
    jobSite('sand-box', -12, 100, 0),
    jobSite('cart-track', 301, 142, 2),
    jobSite('wind-hedge', 38, -56, 0),
    jobSite('herb-terraces', 89, -20, 1),
    jobSite('flood-bank', 151, -111, 2),
    jobSite('town-park', 128, -86, 2),
    // Von hier an meist mit Waren aus der Fabrik; ohne Fabrik bleiben diese Plätze leer (`needsFactory`).
    jobSite('shady-bench', 74, -54, 2),
    jobSite('wash-place', 68, -34, 1),
    jobSite('ditch-bridge', 52, -38, 2),
    jobSite('sheep-wash', 60, -20, 1),
    jobSite('woodpecker-grove', 88, -88, 3),
    jobSite('market-lane', 50, -60, 2),
    jobSite('news-hill', 132, -86, 3),
    jobSite('rubble-hill', 84, -104, 2),
    jobSite('tanner-water', 110, -110, 2),
    jobSite('clear-water', 46, -76, 2),
    jobSite('bell-pit', 124, -38, 3),
    jobSite('sun-dial', 48, -34, 1),
    jobSite('pancake-feast', 46, -14, 1),
    jobSite('handcart-ramp', 48, -104, 3),
    jobSite('two-gutters', 132, -112, 2),
    jobSite('school-yard', 46, -126, 1),
    jobSite('guild-feast', 158, -108, 1),
    jobSite('inn-cellar', 122, -74, 2),
    jobSite('glass-garden', 66, -2, 3),
    // Das Werkfeld: die großen Aufträge der späteren Kapitel.
    jobSite('three-steps', 194, -140, 1),
    jobSite('engine-water', 178, -158, 1),
    jobSite('railway-feast', 230, -148, 1),
    jobSite('lookout-path', 174, -140, 1),
    jobSite('reading-garden', 238, -156, 0),
    jobSite('engine-shed', 174, -118, 1),
    jobSite('platform', 230, -106, 0),
    jobSite('jester-hill', 238, -130, 0),
    jobSite('fire-pond', 174, -80, 2),
    jobSite('crane-base', 186, -96, 1),
    jobSite('smoke-house', 206, -132, 1),
  ],
  tree: (i, j) => (i >= 70 && i <= 84 && j >= -52 && j <= -24 ? grown(i, j, 0.45) : null),
};

const rocky = (i: number, j: number): boolean => i >= 53 && i <= 61 && j >= -278 && j <= -268;
const VEIN = { i: 49, j: -281, r: 2.6 } as const;

/** Bohnerztasche unter dünnem Gras: rostroter Lehm, darunter Erz, darunter wieder das gewöhnliche Gestein. */
function orePocket(ground: Cm, below: readonly FirmBand[]): FirmBand[] {
  const ore = ground - 260;
  return [{ material: 1, bottom: ground - 10 }, { material: 2, bottom: ground - 60 }, { material: 6, bottom: ore }, ...below.filter((b) => b.bottom < ore)];
}

const veinRocks = oreAround(VEIN.i, VEIN.j, [[0, 0], [-2, 1], [2, 0], [1, 2], [-1, -2]]);

/**
 * Die erste Probe vom 28.12.2026: eine Kachel am Hang mit erfundenem Kalk und erfundener Erzader. Nichts hier ändern, sonst
 * passt das Gestein nicht mehr zu den Gruben, die Kinder dort schon gegraben haben.
 */
export const SLOPE: DigArea = {
  sites: [{ id: 'hang', tx: 1, tz: -9, tw: 1, th: 1 }],
  oreSite: 'hang',
  start: { x: 96, z: -536, yaw: 0 },
  strata: {
    version: HOME_STRATA.version,
    bands(i, j, ground) {
      if (rocky(i, j)) return [{ material: 1, bottom: ground - 10 }, { material: 4, bottom: ground - 600 }, { material: 5, bottom: -5_000 }];
      const home = HOME_STRATA.bands(i, j, ground);
      return Math.hypot(i - VEIN.i, j - VEIN.j) <= VEIN.r ? orePocket(ground, home) : home;
    },
  },
  boulders: scattered(53, 61, -278, -268),
  oreRocks: veinRocks,
  claySpots: veinRocks,
  jobs: [],
  tree: (i, j) => (i <= 42 ? grown(i, j, 0.55) : null),
};

/** In welchem der beiden dieser Stand gegraben wird. */
export const areaOf = (work: Pick<DigWork, 'covers'>): DigArea => (work.covers(SLOPE.sites[0]!.tx, SLOPE.sites[0]!.tz) ? SLOPE : DEPOSITS);

/** So weit außerhalb eines Gebiets bleibt der Modus an (Meter): Von dort reicht der Arm noch hinein. */
const AROUND_M = 3;

/** Abstand zum Rand eines Gebiets (Meter), drinnen 0. */
export function siteDistance(area: DigArea, id: string, x: number, z: number): number {
  const { tx, tz, tw, th } = area.sites.find((s) => s.id === id)!;
  return Math.hypot(Math.max(tx * TILE_M - x, 0, x - (tx + tw) * TILE_M), Math.max(tz * TILE_M - z, 0, z - (tz + th) * TILE_M));
}

/** An welchem Gebiet die Figur steht. */
export const digSiteAt = (area: DigArea, x: number, z: number): string | null => area.sites.find((s) => siteDistance(area, s.id, x, z) < AROUND_M)?.id ?? null;

/** An welchem Gebiet dieser Handgriff des Einstiegs geschieht. */
export const guideSite = (area: DigArea, step: string): string => (step === 'iron:bog-iron' ? area.oreSite : area.sites[0]!.id);

/** Steigt, sobald in einer Kachel mit Felsen oder Erzbrocken gegraben wird. */
export function rockRevision(work: DigWork): number {
  const { boulders: stones, oreRocks: ore } = areaOf(work);
  const seen = new Set<string>();
  let sum = 0;
  for (const { i, j } of [...stones, ...ore]) {
    const { tx, tz } = locate(i, j);
    const key = tileKey(tx, tz);
    if (seen.has(key)) continue;
    seen.add(key);
    sum += work.revision(tx, tz);
  }
  return sum;
}
