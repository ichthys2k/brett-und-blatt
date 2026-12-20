/*
 * Miniatur-Wunderland: Anordnung der Kenney-Teile (alle CC0, `@brett-und-blatt/kenney3d`) als reine Daten ohne three und DOM.
 * Einheit „u“ = Kantenlänge einer Kenney-Kachel (die Szene rechnet 1 u = `WUNDER_U` Meter). Ursprung = Tischmitte,
 * +z zeigt zum eigenen Platz (vorn, niedrig gehalten), −z nach hinten (Skyline, Berge). Aufbau von innen nach außen:
 *   Platz unter dem Tisch (±4) → Ringstraße mit Autos (±5,5) → Häuserband → Eisenbahn mit Zug (±8) → Landschaften
 *   (hinten Hochhäuser und Berge, rechts Bauernhof, links Hafen mit Schiffen, vorn Wiese mit Wald und Zeltplatz).
 */
import type { KenneyPlacement, KenneyRotY } from '@brett-und-blatt/kenney3d/light';

/** Meter je Einheit: ein Haus (1 u) ist dann gut 12 cm breit, die Welt reicht bis 1,4 m um den Tisch. */
export const WUNDER_U = 0.12;
/** Halbe Kantenlänge der Welt in u. */
export const WUNDER_HALF = 12;
/** Radius des freien Platzes um den Tisch in u (0,48 m). */
export const WUNDER_PLAZA = 4;

const ROADS = 'city-kit-roads';
const NATURE = 'nature-kit';
const TRAIN = 'train-kit';
const COMMERCIAL = 'city-kit-commercial';
const SUBURBAN = 'city-kit-suburban';
const CASTLE = 'castle-kit';
const TOWN = 'fantasy-town-kit';
const WATER = 'watercraft-kit';
const PIRATE = 'pirate-kit';
const CARS = 'car-kit';

/** Deterministischer Zufall, damit jede Partie dieselbe Landschaft zeigt. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rot = (deg: number): KenneyRotY => ((((Math.round(deg / 90) * 90) % 360) + 360) % 360) as KenneyRotY;

/* ------------------------------------------------------------------------------------------------------------ */
/* Wege: Rechteck mit runden Ecken, im Uhrzeigersinn (von oben, +z nach unten) – für Zug und Autos                  */
/* ------------------------------------------------------------------------------------------------------------ */

export interface PathPose {
  x: number;
  z: number;
  /** Drehung um die Hochachse (three.js `rotation.y`), so dass +z des Modells in Fahrtrichtung zeigt. */
  heading: number;
}

export interface LoopPath {
  length: number;
  at(s: number): PathPose;
}

/**
 * Weg um ein Quadrat mit halber Kantenlänge `half` und Eckenradius `radius`, im Uhrzeigersinn (von oben gesehen, +z
 * unten): rechts abwärts, unten nach links, links aufwärts, oben nach rechts. Mit `reverse` in Gegenrichtung.
 */
export function loopPath(half: number, radius: number, reverse = false): LoopPath {
  const side = 2 * (half - radius);
  const arc = (Math.PI / 2) * radius;
  const quarter = side + arc;
  const length = 4 * quarter;
  const at = (sRaw: number): PathPose => {
    const s = ((sRaw % length) + length) % length;
    const k = Math.min(3, Math.floor(s / quarter));
    const t = s - k * quarter;
    // Grundlage (k = 0): rechte Seite von (half, −(half−R)) nach unten, dann Bogen um (half−R, half−R) nach links unten.
    let x: number;
    let z: number;
    let heading: number;
    if (t <= side) {
      x = half;
      z = -(half - radius) + t;
      heading = 0;
    } else {
      const alpha = (t - side) / radius;
      x = half - radius + radius * Math.cos(alpha);
      z = half - radius + radius * Math.sin(alpha);
      heading = -alpha;
    }
    // Um k Viertelumdrehungen im Uhrzeigersinn weiterdrehen: (x, z) → (−z, x), Blickrichtung −90° je Schritt.
    for (let i = 0; i < k; i += 1) [x, z] = [-z, x];
    return { x, z, heading: heading - (k * Math.PI) / 2 };
  };
  if (!reverse) return { length, at };
  return {
    length,
    at: (s) => {
      const p = at(length - (((s % length) + length) % length));
      return { x: p.x, z: p.z, heading: p.heading + Math.PI };
    },
  };
}

/** Wege der Szene: Zug auf den Schienen, Autos auf der Ringstraße (Rechtsverkehr: innere Spur im Uhrzeigersinn). */
export const TRAIN_PATH = loopPath(8, 4);
export const CAR_PATH_INNER = loopPath(5.5 - 0.25, 0.5 - 0.25);
export const CAR_PATH_OUTER = loopPath(5.5 + 0.25, 0.5 + 0.25, true);

/* ------------------------------------------------------------------------------------------------------------ */
/* Bereiche, die frei bleiben müssen                                                                               */
/* ------------------------------------------------------------------------------------------------------------ */

const ring = (x: number, z: number): number => Math.max(Math.abs(x), Math.abs(z));
/** Liegt der Punkt auf Gleis, Straße oder Platz? Dort wachsen keine Bäume. */
export const blocked = (x: number, z: number): boolean => {
  const r = ring(x, z);
  return r < WUNDER_PLAZA + 0.9 || (r > 4.9 && r < 6.15) || (r > 7.35 && r < 8.65);
};

/* ------------------------------------------------------------------------------------------------------------ */
/* Starre Teile (instanziert)                                                                                       */
/* ------------------------------------------------------------------------------------------------------------ */

const inSea = (x: number, z: number): boolean => x < -9.5 && z > -5 && z < 9.5;
const inLake = (x: number, z: number): boolean => x > 2.5 && x < 7.5 && z > 9.6 && z < 11.9;

/** Wasserflächen (Mitte x, Mitte z, Breite, Tiefe in u) für `inSea` und `inLake` (Kenney-Wasserkacheln sind blass, daher eine Farbfläche in Kenney-Blau). */
export const WUNDER_WATER: ReadonlyArray<readonly [number, number, number, number]> = [
  [-11, 2, 2, 14],
  [5, 11, 4, 2],
];

/** Boden: Wiese, Wasserflächen für Meer und See, Platz unter dem Tisch. */
function ground(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  for (let i = -WUNDER_HALF; i < WUNDER_HALF; i += 1) {
    for (let j = -WUNDER_HALF; j < WUNDER_HALF; j += 1) {
      const x = i + 0.5;
      const z = j + 0.5;
      if (ring(x, z) < WUNDER_PLAZA) continue;
      if (inSea(x, z) || inLake(x, z)) continue; // Wasser: Fläche in `WUNDER_WATER`
      out.push({ kit: NATURE, model: 'ground_grass', pos: [x, 0.05, z] });
    }
  }
  // Platz unter dem Tisch
  for (let i = -WUNDER_PLAZA; i < WUNDER_PLAZA; i += 1) {
    for (let j = -WUNDER_PLAZA; j < WUNDER_PLAZA; j += 1) out.push({ kit: ROADS, model: 'tile-low', pos: [i + 0.5, 0, j + 0.5] });
  }
  return out;
}

/** Ringstraße um den Platz (halbe Kante 5,5 u; Kacheln 1 × 1). */
function roads(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  for (let i = -6; i <= 5; i += 1) {
    for (let j = -6; j <= 5; j += 1) {
      const x = i + 0.5;
      const z = j + 0.5;
      if (ring(x, z) < 5.4 || ring(x, z) > 5.6) continue;
      const cornerX = Math.abs(x) > 5.4;
      const cornerZ = Math.abs(z) > 5.4;
      if (cornerX && cornerZ) {
        // Kurve: Grundstellung verbindet laut Kenney Süden und Osten (nach Sicht prüfen, `BEND_ROT` zum Korrigieren).
        const idx = x > 0 ? (z > 0 ? 0 : 1) : z > 0 ? 3 : 2;
        out.push({ kit: ROADS, model: 'road-bend', pos: [x, 0, z], rotY: rot((idx * 90 + BEND_ROT) % 360) });
      } else if (cornerZ) {
        out.push({ kit: ROADS, model: 'road-straight', pos: [x, 0, z], rotY: rot(STRAIGHT_ROT + 90) });
      } else {
        out.push({ kit: ROADS, model: 'road-straight', pos: [x, 0, z], rotY: rot(STRAIGHT_ROT) });
      }
    }
  }
  return out;
}

/** Drehung der Straßenteile in der Grundstellung (an der Szene nachjustiert). */
const STRAIGHT_ROT = 90;
const BEND_ROT = 90;

/** Gleise: acht gerade Stücke und vier große Kurven, im Uhrzeigersinn wie `TRAIN_PATH`. */
function rails(): KenneyPlacement[] {
  const y = 1.0; // Kenney-Gleise liegen bei y = −1 … −0,9
  const line: Array<[number, number, number]> = [
    // [x, z, Drehung] Startpunkt, Fahrtrichtung +z (0°), −x (270°), −z (180°), +x (90°)
    [8, -4, 0],
    [8, 0, 0],
    [4, 8, 270],
    [0, 8, 270],
    [-8, 4, 180],
    [-8, 0, 180],
    [-4, -8, 90],
    [0, -8, 90],
  ];
  const curves: Array<[number, number, number]> = [
    [8, 4, 0],
    [-4, 8, 270],
    [-8, -4, 180],
    [4, -8, 90],
  ];
  return [
    ...line.map(([x, z, r]): KenneyPlacement => ({ kit: TRAIN, model: 'railroad-straight', pos: [x, y, z], rotY: rot(r) })),
    ...curves.map(([x, z, r]): KenneyPlacement => ({ kit: TRAIN, model: 'railroad-corner-large', pos: [x, y, z], rotY: rot(r) })),
  ];
}

/** Hochhäuser hinten, Häuserband innen. */
function city(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const low = ['building-a', 'building-b', 'building-c', 'building-d', 'building-e', 'building-f', 'building-g', 'building-h'];
  const rnd = seeded(11);
  // Nördliches Häuserband (zur Straße, Blick nach +z)
  for (let x = -6.4; x <= 6.5; x += 1.08) out.push({ kit: COMMERCIAL, model: low[Math.floor(rnd() * low.length)]!, pos: [x, 0, -6.75], scale: 0.9 });
  // Skyline hinter den Schienen
  const tall = ['building-skyscraper-d', 'building-skyscraper-b', 'building-n', 'building-skyscraper-c', 'building-m', 'building-l', 'building-skyscraper-e', 'building-j', 'building-skyscraper-a', 'building-i', 'building-skyscraper-d', 'building-k', 'building-skyscraper-b', 'building-skyscraper-c'];
  let x = -11;
  for (const [i, model] of tall.entries()) {
    out.push({ kit: COMMERCIAL, model, pos: [x, 0, i % 2 ? -10.9 : -9.7], scale: 1.0 });
    x += 1.42;
    if (x > 5) break;
  }
  // Niedrige Reihe davor
  for (let xx = -11; xx <= 4.5; xx += 1.1) out.push({ kit: COMMERCIAL, model: low[Math.floor(rnd() * low.length)]!, pos: [xx + 0.5, 0, -8.95], scale: 0.85 });
  return out;
}

/** Vorstadt rechts innen: Einfamilienhäuser mit Zäunen und Bäumen, Blick nach −x zur Straße. */
function suburb(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const types = 'abcdefghijklmnopqrstu'.split('');
  const rnd = seeded(23);
  for (let z = -5.2; z <= 5.3; z += 1.45) {
    const t = types[Math.floor(rnd() * types.length)]!;
    out.push({ kit: SUBURBAN, model: `building-type-${t}`, pos: [6.95, 0, z], rotY: 270, scale: 0.78 });
    out.push({ kit: SUBURBAN, model: rnd() > 0.5 ? 'tree-large' : 'tree-small', pos: [7.1, 0, z + 0.7], scale: 1.1 });
  }
  return out;
}

/** Burg links innen: Mauer mit zwei Türmen und Tor, Fahnen. */
function castle(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const x = -6.8;
  for (let z = -4.6; z <= 4.7; z += 1) {
    if (Math.abs(z) < 0.6) out.push({ kit: CASTLE, model: 'wall-doorway', pos: [x, 0, z], rotY: 90, scale: 0.9 });
    else out.push({ kit: CASTLE, model: 'wall', pos: [x, 0, z], rotY: 90, scale: 0.9 });
  }
  for (const z of [-5.4, 5.4]) {
    out.push({ kit: CASTLE, model: 'tower-square-base', pos: [x, 0, z], scale: 0.9 });
    out.push({ kit: CASTLE, model: 'tower-square-mid-windows', pos: [x, 0.9, z], scale: 0.9 });
    out.push({ kit: CASTLE, model: 'tower-square-top-roof-high', pos: [x, 1.8, z], scale: 0.9 });
    out.push({ kit: CASTLE, model: 'flag-pennant', pos: [x, 3.0, z], scale: 0.9 });
  }
  return out;
}

/** Südlicher Streifen innen: Blumenbeete, Hecken, kleine Laternen – niedrig, damit der Blick frei bleibt. */
function frontPark(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const rnd = seeded(5);
  const flowers = ['flower_redA', 'flower_yellowB', 'flower_purpleA', 'flower_redC', 'flower_yellowA', 'flower_purpleC'];
  for (let x = -6.4; x <= 6.5; x += 0.5) {
    if (Math.abs(x) < 0.01) continue;
    out.push({ kit: NATURE, model: flowers[Math.floor(rnd() * flowers.length)]!, pos: [x + (rnd() - 0.5) * 0.2, 0.05, 6.7 + (rnd() - 0.5) * 0.5], scale: 1.6 });
  }
  for (const x of [-6, -3, 0, 3, 6]) out.push({ kit: ROADS, model: 'light-curved', pos: [x, 0, 6.35], rotY: 180, scale: 0.9 });
  // Hecken um den Platz
  for (let x = -3.5; x <= 3.5; x += 1) {
    out.push({ kit: NATURE, model: 'plant_bushLarge', pos: [x, 0.05, 4.5], scale: 1.1 });
    out.push({ kit: NATURE, model: 'plant_bushLarge', pos: [x, 0.05, -4.5], scale: 1.1 });
  }
  for (let z = -3.5; z <= 3.5; z += 1) {
    out.push({ kit: NATURE, model: 'plant_bushSmall', pos: [4.5, 0.05, z], scale: 1.1 });
    out.push({ kit: NATURE, model: 'plant_bushSmall', pos: [-4.5, 0.05, z], scale: 1.1 });
  }
  return out;
}

/** Berge hinten rechts. */
function mountains(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const peaks: Array<[string, number, number, number, number]> = [
    ['rock_tallA', 9.3, -10.4, 4.2, 0],
    ['rock_tallB', 7.1, -10.9, 3.4, 90],
    ['rock_tallH', 11.0, -9.4, 3.0, 180],
    ['rock_tallC', 5.7, -9.8, 2.8, 270],
    ['rock_largeD', 8.2, -9.6, 2.6, 0],
    ['rock_tallJ', 10.6, -11.1, 3.2, 90],
  ];
  for (const [model, x, z, s, r] of peaks) out.push({ kit: NATURE, model, pos: [x, 0, z], scale: s, rotY: rot(r) });
  for (const [x, z] of [[-9.5, -10.6]] as const) void x, z;
  const rnd = seeded(3);
  const pines = ['tree_pineTallA', 'tree_pineTallB', 'tree_pineDefaultA', 'tree_pineRoundA', 'tree_pineTallC', 'tree_pineSmallA'];
  for (let i = 0; i < 34; i += 1) {
    const x = 4.8 + rnd() * 7;
    const z = -9.1 - rnd() * 2.9;
    out.push({ kit: NATURE, model: pines[Math.floor(rnd() * pines.length)]!, pos: [x, 0.05, z], scale: 0.9 + rnd() * 0.6 });
  }
  return out;
}

/** Bauernhof rechts außen: Felder, Windmühle, Traktor, Zäune. */
function farm(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const rnd = seeded(31);
  // Felder (Reihen laufen in z): drei Streifen
  const fields: Array<[number, number, number, string]> = [
    [9.6, -2.5, 4.5, 'crops_cornStageD'],
    [10.8, -2.5, 4.5, 'crops_wheatStageB'],
    [9.6, 3.5, 3.5, 'crops_leafsStageB'],
    [10.8, 3.5, 3.5, 'crops_wheatStageA'],
  ];
  for (const [x, z0, len, crop] of fields) {
    for (let z = z0; z < z0 + len; z += 1) {
      out.push({ kit: NATURE, model: 'crops_dirtRow', pos: [x, 0.1, z + 0.5], rotY: 90 });
      for (const dx of [-0.2, 0.2]) out.push({ kit: NATURE, model: crop, pos: [x + dx, 0.1, z + 0.5], scale: 0.9 });
    }
  }
  out.push({ kit: TOWN, model: 'windmill', pos: [9.4, 1.6, -4.7], scale: 0.9 });
  out.push({ kit: CARS, model: 'tractor', pos: [11.1, 0, 0.6], rotY: 270, scale: 0.55 });
  for (let z = -4; z < 8; z += 1) out.push({ kit: NATURE, model: 'fence_simple', pos: [8.9, 0.05, z + 0.5], rotY: 90, scale: 1 });
  for (let i = 0; i < 6; i += 1) out.push({ kit: NATURE, model: 'tree_oak', pos: [9 + rnd() * 3, 0.05, 8.9 + rnd() * 2.6], scale: 0.8 });
  return out;
}

/** Hafen links außen: Kai, Container, Schiffe vor Anker. */
function harbor(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  // Kai am Ufer
  for (let z = -4; z <= 8.5; z += 1.2) out.push({ kit: PIRATE, model: 'structure-platform-dock', pos: [-9.55, 0, z], rotY: 90, scale: 0.42 });
  const boxes = ['cargo-container-a', 'cargo-container-b', 'cargo-container-c'];
  for (let i = 0; i < 8; i += 1) out.push({ kit: WATER, model: boxes[i % 3]!, pos: [-8.9, 0.1, -3.4 + i * 0.95 + (i > 3 ? 0.6 : 0)], rotY: 0, scale: 0.4 });
  out.push({ kit: WATER, model: 'cargo-pile-a', pos: [-8.95, 0.1, 5.3], scale: 0.4 });
  out.push({ kit: WATER, model: 'boat-house-a', pos: [-9.9, 0.1, 9.2], scale: 0.28 });
  // Statische Schiffe (die beweglichen kommen aus `HARBOR_SHIPS`)
  out.push({ kit: WATER, model: 'buoy-flag', pos: [-11.3, 0.1, -3.4], scale: 0.3 });
  out.push({ kit: WATER, model: 'buoy', pos: [-11.2, 0.1, 6.2], scale: 0.3 });
  out.push({ kit: WATER, model: 'buoy', pos: [-10.6, 0.1, 8.7], scale: 0.3 });
  out.push({ kit: PIRATE, model: 'rocks-sand-c', pos: [-11.2, 0.1, 2.6], scale: 0.2 });
  out.push({ kit: PIRATE, model: 'palm-bend', pos: [-8.9, 0.05, 9.6], scale: 0.28 });
  return out;
}

/** Vorn: Wiese mit Wäldchen, Zeltplatz und Booten am See. */
function meadow(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const rnd = seeded(77);
  const trees = ['tree_default', 'tree_oak', 'tree_detailed', 'tree_fat', 'tree_pineTallA', 'tree_pineRoundA', 'tree_tall'];
  for (let i = 0; i < 90; i += 1) {
    const x = (rnd() - 0.5) * 22.5;
    const z = 8.9 + rnd() * 3;
    if (blocked(x, z) || inSea(x, z) || inLake(x, z) || (Math.abs(x) < 1.6 && z < 10.4)) continue;
    out.push({ kit: NATURE, model: trees[Math.floor(rnd() * trees.length)]!, pos: [x, 0.05, z], scale: 0.55 + rnd() * 0.45 });
  }
  // Zeltplatz links vorn
  out.push({ kit: NATURE, model: 'tent_detailedOpen', pos: [-5.6, 0.05, 10.1], rotY: 180, scale: 0.8 });
  out.push({ kit: NATURE, model: 'tent_smallClosed', pos: [-4.4, 0.05, 10.4], rotY: 180, scale: 0.8 });
  out.push({ kit: NATURE, model: 'campfire_logs', pos: [-5, 0.05, 11.2], scale: 0.9 });
  out.push({ kit: NATURE, model: 'log_stack', pos: [-3.5, 0.05, 11.1], rotY: 90, scale: 0.8 });
  // See mit Kanu und Seerosen
  out.push({ kit: NATURE, model: 'canoe', pos: [5, 0.1, 10.8], rotY: 90, scale: 0.9 });
  out.push({ kit: NATURE, model: 'lily_large', pos: [3.6, 0.1, 10.5], scale: 1 });
  out.push({ kit: NATURE, model: 'lily_small', pos: [6.6, 0.1, 11.0], scale: 1 });
  out.push({ kit: NATURE, model: 'bridge_wood', pos: [4.5, 0.1, 9.9], scale: 1 });
  // Findlinge und Blumen
  for (let i = 0; i < 24; i += 1) {
    const x = (rnd() - 0.5) * 22;
    const z = 8.7 + rnd() * 3.2;
    if (blocked(x, z) || inSea(x, z) || inLake(x, z)) continue;
    out.push({ kit: NATURE, model: i % 3 ? 'plant_bush' : 'rock_smallA', pos: [x, 0.05, z], scale: 1.1 });
  }
  return out;
}

/** Ein paar Bäume zwischen den Bändern (nicht auf Straße und Schienen). */
function fillTrees(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const rnd = seeded(101);
  for (const [x, z] of [
    [-7.0, -7.2],
    [7.1, -7.1],
    [-7.1, 7.0],
    [7.0, 7.1],
    [-5.0, 7],
    [5.0, 7.1],
  ] as const)
    out.push({ kit: SUBURBAN, model: rnd() > 0.5 ? 'tree-large' : 'tree-small', pos: [x, 0, z], scale: 1.3 });
  return out;
}

/** Alle starren Teile der Szene. */
export const WUNDERLAND_STATIC: readonly KenneyPlacement[] = [
  ...ground(),
  ...roads(),
  ...rails(),
  ...city(),
  ...suburb(),
  ...castle(),
  ...frontPark(),
  ...mountains(),
  ...farm(),
  ...harbor(),
  ...meadow(),
  ...fillTrees(),
];

/* ------------------------------------------------------------------------------------------------------------ */
/* Bewegtes                                                                                                         */
/* ------------------------------------------------------------------------------------------------------------ */

/** Zug: Lok vorn, dann Wagen; `gap` ist der Abstand der Mitten in u. */
export const TRAIN_CARS: ReadonlyArray<{ kit: string; model: string; scale: number }> = [
  { kit: TRAIN, model: 'train-locomotive-a', scale: 0.72 },
  { kit: TRAIN, model: 'train-carriage-box', scale: 0.72 },
  { kit: TRAIN, model: 'train-carriage-coal', scale: 0.72 },
  { kit: TRAIN, model: 'train-carriage-tank', scale: 0.72 },
  { kit: TRAIN, model: 'train-carriage-container-red', scale: 0.72 },
  { kit: TRAIN, model: 'train-carriage-lumber', scale: 0.72 },
];
export const TRAIN_GAP = 2.1;
export const TRAIN_SPEED = 2.4;

/** Autos mit Startabstand auf dem Weg (u), Geschwindigkeit (u/s) und Spur. */
export const TRAFFIC: ReadonlyArray<{ model: string; path: 'inner' | 'outer'; offset: number; speed: number; scale: number }> = [
  { model: 'taxi', path: 'inner', offset: 0, speed: 1.1, scale: 0.34 },
  { model: 'sedan', path: 'inner', offset: 11, speed: 1.1, scale: 0.34 },
  { model: 'firetruck', path: 'inner', offset: 22, speed: 1.1, scale: 0.34 },
  { model: 'police', path: 'inner', offset: 33, speed: 1.1, scale: 0.34 },
  { model: 'delivery', path: 'outer', offset: 4, speed: 0.9, scale: 0.34 },
  { model: 'suv', path: 'outer', offset: 15, speed: 0.9, scale: 0.34 },
  { model: 'ambulance', path: 'outer', offset: 26, speed: 0.9, scale: 0.34 },
  { model: 'garbage-truck', path: 'outer', offset: 38, speed: 0.9, scale: 0.34 },
];

/** Schiffe im Meer: pendeln auf einer Linie in z (u) und schaukeln leicht. */
export const HARBOR_SHIPS: ReadonlyArray<{ kit: string; model: string; x: number; z: [number, number]; speed: number; scale: number; phase: number }> = [
  { kit: WATER, model: 'ship-small', x: -11.2, z: [-3, 7], speed: 0.35, scale: 0.2, phase: 0 },
  { kit: WATER, model: 'boat-sail-a', x: -10.4, z: [-3.5, 8.5], speed: 0.6, scale: 0.34, phase: 2 },
  { kit: WATER, model: 'boat-tug-a', x: -10.6, z: [-2, 8.5], speed: 0.5, scale: 0.34, phase: 4 },
  { kit: WATER, model: 'boat-speed-d', x: -11.6, z: [-3, 8], speed: 1.1, scale: 0.28, phase: 1 },
];

/** Kenney-Modelle, die die Szene braucht (für die Aufnahme ins Manifest und den Test). */
export function wunderlandRefs(): Array<{ kit: string; model: string }> {
  const seen = new Map<string, { kit: string; model: string }>();
  const add = (r: { kit: string; model: string }) => seen.set(`${r.kit}/${r.model}`, { kit: r.kit, model: r.model });
  for (const p of WUNDERLAND_STATIC) add(p);
  for (const c of TRAIN_CARS) add(c);
  for (const c of TRAFFIC) add({ kit: CARS, model: c.model });
  for (const s of HARBOR_SHIPS) add(s);
  return [...seen.values()];
}

export { CARS as WUNDER_CAR_KIT };
