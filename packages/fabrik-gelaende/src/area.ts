/*
 * „Fabrik überall“ (#2577, Schritt F1): Was ergäbe ein Bauplatz auf der Kachel `(tx, tz)` der Welt? Eine reine Funktion aus der
 * Geografie: baubar oder nicht, Vorkommen, Wasser, gesperrte Felder. Ohne React, DOM, three und ohne die aufgebaute Welt
 * (`holeSpielWelt`): Der Spieleserver soll dieses Paket nutzen können.
 * Gerechnet wird aus dem unveränderten Grundgelände (ohne Welt-Editor und Abbau). Die Höhen sind Kommazahlen und je Gerät nicht
 * bitgleich: Beim Anlegen eines Platzes (F2) wird das Ergebnis festgeschrieben, nicht später neu gerechnet.
 */
import {
  BUILDING, HANG_SITE, TAL_SITE, WARE, WORK_SITES, depositSpecOf, heightsFrom,
  type DepositSpec, type DepositStage, type SiteSpec, type TerrainSite, type WareId, type WareKey,
} from '@brett-und-blatt/fabrik';
import { CELL_M, HEIGHT_MAX, TILE_CELLS, UNITS_PER_WARE, toCm, type MaterialId, type Region } from '@brett-und-blatt/gelaende';
import { SHARED_MINE_REGIONS } from '@brett-und-blatt/world-mutschelbach/abbauberge';
import { AUSSEN, INNEN, ORTSCHAFTEN, WASSER_Y, WELT_GRENZE, begrenze, buildRelief, imStausee, inDerAlb, inTuebingen, regenwaldTiefe, seeLage, type Relief } from '@brett-und-blatt/world-mutschelbach/geo';
import { bodenschatzAn, inErzalb, inWueste } from '@brett-und-blatt/world-mutschelbach/vorkommen';

/** Kantenlänge der Baufläche eines Platzes in Baufeldern, wie beim Talplatz: ringsum bleiben 4 m der Kachel frei. */
export const AREA_SIDE = TAL_SITE.side;
/** So viel Wasser führt ein Fluss oder See neben einem Platz (der Quellbach am Hang führt 8). */
export const WATER_FLOW = 16;
/** Kalkstein, den ein Platz auf der Alb ohne eigenes Lager hergibt. Startwert: Die Alb ist überall aus Kalk. */
export const ALB_LIMESTONE = 2_000;

/** Wo auf eigenen Grabungsgebieten von Hand gegraben wird (`mutschelbach/src/grabgebiete.ts`, geprüft in den Tests). */
export const DIG_TILES: readonly Pick<Region, 'tx' | 'tz' | 'tw' | 'th'>[] = [
  { tx: 1, tz: -4, tw: 4, th: 4 }, { tx: 7, tz: 3, tw: 2, th: 1 }, { tx: -2, tz: 3, tw: 2, th: 2 }, { tx: 8, tz: 4, tw: 2, th: 1 }, { tx: 5, tz: -5, tw: 3, th: 3 }, { tx: 1, tz: -9, tw: 1, th: 1 },
];

/** Waren aus dem Boden: Es gibt sie nur, wo ein Vorkommen liegt, außer dort, wo der ganze Boden daraus ist. */
const MINERALS: readonly WareKey[] = ['limestone', 'clay', 'river-sand', 'bog-iron', 'oil-shale', 'salt', 'copper-ore', 'quartz-sand'];
/** Ware je Stoff des Geländes (`gelaende/src/material.ts`); Erde (1) ist keine Ware eines Vorkommens. */
const WARE_OF: Partial<Record<MaterialId, WareKey>> = { 2: 'clay', 3: 'river-sand', 4: 'limestone', 5: 'oil-shale', 6: 'bog-iron', 7: 'quartz-sand', 8: 'copper-ore', 9: 'salt' };

export interface AreaSpec extends SiteSpec {
  /** Häuser, die es an diesem Ort nicht gibt (wie `BauSpec.gesperrt`). */
  gesperrt: readonly number[];
}

interface Placed {
  buildable: true;
  region: Pick<Region, 'tx' | 'tz' | 'tw' | 'th'>;
  /** Erster Geländepunkt der Baufläche. */
  origin: { i: number; j: number };
  side: number;
  /** Ecke der Baufläche in Metern der Welt. */
  corner: { x: number; z: number };
}

/** Ein neuer Platz. */
export interface NewArea extends Placed {
  existing: null;
  spec: AreaSpec;
  /** Vorkommen für `putDeposit`, Kennungen ab 1. */
  deposits: DepositSpec[];
  /** Waren, von denen hier der ganze Boden ist: Ihre Quellen sind unbegrenzt. */
  unlimited: WareId[];
  /** Felder unter Wasser; sie stehen als Bach in `spec.streams` und sind gesperrt. */
  water: number[];
  /** Gemeinsamer Abbauberg oder eigenes Grabungsgebiet: Bauen geht, aber die Fabrik ändert hier den Boden nicht. */
  keepGround: boolean;
  /** Wonach der Platz heißt, eines aus `PLACE_WORDS`. */
  word: string;
}

/** Hang oder Talplatz: Diese Plätze gibt es schon, ihre Angaben stehen in `hill.ts` und ändern sich nie. */
export interface ExistingArea extends Placed {
  existing: 'hang' | 'tal';
}

export type AreaResult = NewArea | ExistingArea | { buildable: false; reason: string };

/** Kennung des Werkorts im Kern für den Platz auf dieser Kachel. Steht in Ständen: nie ändern. */
export const areaSiteId = (tx: number, tz: number): number => 1_000 + (tx + 128) * 256 + (tz + 128);

const REGION_WORDS = ['Wüste', 'Hochalb', 'Alb', 'Regenwald', 'Tübingen', 'Norden', 'Osten', 'Süden', 'Westen', 'Stadt'] as const;
/** Alle Namen, die ein Platz haben kann: feste Wörter, nie frei getippt. Neue nur anhängen, sie stehen in Ständen. */
export const PLACE_WORDS: readonly string[] = [...REGION_WORDS, ...ORTSCHAFTEN.map((o) => o.name)];

function wordFor(x: number, z: number): string {
  const town = ORTSCHAFTEN.find((o) => Math.abs(x - o.x) <= o.halb + 32 && Math.abs(z - o.z) <= o.halb + 32);
  if (town) return town.name;
  const word = (w: (typeof REGION_WORDS)[number]): string => w;
  if (Math.hypot(x, z) < 220) return word('Stadt');
  if (inWueste(x, z)) return word('Wüste');
  if (inErzalb(x, z)) return word('Hochalb');
  if (inDerAlb(x, z)) return word('Alb');
  if (inTuebingen(x, z)) return word('Tübingen');
  if (regenwaldTiefe(x, z) > 0) return word('Regenwald');
  return Math.abs(x) > Math.abs(z) ? word(x > 0 ? 'Osten' : 'Westen') : word(z > 0 ? 'Süden' : 'Norden');
}

let relief: Relief | null = null;
/** Das Grundgelände, erst beim ersten Gebrauch gebaut. */
const ground = (): Relief => (relief ??= buildRelief());

function placed(tx: number, tz: number, tw: number, th: number, side: number): Placed {
  const origin = { i: tx * TILE_CELLS + 2, j: tz * TILE_CELLS + 2 };
  return { buildable: true, region: { tx, tz, tw, th }, origin, side, corner: { x: origin.i * CELL_M, z: origin.j * CELL_M } };
}

const inSite = ({ tx, tz, tw, th }: TerrainSite | Pick<Region, 'tx' | 'tz' | 'tw' | 'th'>, x: number, z: number): boolean => x >= tx && x < tx + tw && z >= tz && z < tz + th;

/** Liegt die Stelle in der begehbaren Welt (ohne die Nebenwelten)? */
export function inWorld(x: number, z: number): boolean {
  if (Math.abs(x) > WELT_GRENZE) return false;
  const [bx, bz] = begrenze(x, z);
  return bx === x && bz === z;
}

/** Im Stausee (Oberbecken) steht das Wasser über dem Gelände; alle anderen Gewässer liegen unter dem Spiegel der Echaz. */
const inReservoir = (x: number, z: number): boolean => imStausee(x, z, INNEN - AUSSEN) && seeLage(x, z).d < INNEN;

interface Found {
  ware: WareKey;
  stage: DepositStage;
  /** Säulenhöhe in Zentimetern über alle Punkte der Kachel; daraus folgt die Menge. */
  units: number;
  /** Feste Menge statt `units` (Kalk der Alb). */
  amount?: number;
  cells: Set<number>;
}

/** Was unter der Kachel liegt, je Lager bzw. Boden. Die Menge zählt die ganze Kachel, damit ein Lager nichts am Rand verliert. */
function underground(tx: number, tz: number, origin: { i: number; j: number }, dry: (cell: number) => boolean): { found: Found[]; unlimited: Set<WareKey> } {
  const found = new Map<string, Found>();
  const unlimited = new Set<WareKey>();
  for (let j = tz * TILE_CELLS; j < (tz + 1) * TILE_CELLS; j++) {
    for (let i = tx * TILE_CELLS; i < (tx + 1) * TILE_CELLS; i++) {
      const [x, z] = [i * CELL_M, j * CELL_M];
      /* Die vier Baufelder um den Punkt, soweit sie auf der Baufläche liegen und trocken sind. */
      const cells: number[] = [];
      for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) {
        const [a, b] = [(i - origin.i) * CELL_M + dx, (j - origin.j) * CELL_M + dy];
        if (a >= 0 && b >= 0 && a < AREA_SIDE && b < AREA_SIDE && dry(b * AREA_SIDE + a)) cells.push(b * AREA_SIDE + a);
      }
      const hit = bodenschatzAn(x, z);
      const lens = hit?.vorkommen;
      const ware = hit ? WARE_OF[hit.stoff] : inDerAlb(x, z) ? 'limestone' : undefined;
      if (!ware) continue;
      // Ein Boden ohne Ende zählt nur, wenn er bis auf die Baufläche reicht.
      if (hit && !lens) {
        if (cells.length > 0) unlimited.add(ware);
        continue;
      }
      const key = lens?.id ?? 'alb';
      let entry = found.get(key);
      if (!entry) found.set(key, (entry = { ware, stage: lens?.stufe ?? 'start', units: 0, cells: new Set(), ...(lens ? {} : { amount: ALB_LIMESTONE }) }));
      if (lens && hit) entry.units += Math.round(hit.anteil * lens.dicke);
      for (const cell of cells) entry.cells.add(cell);
    }
  }
  return { found: [...found.values()], unlimited };
}

/** Der Bauplatz auf der Kachel `(tx, tz)` (64 m): baubar mit allem, was der Ort hergibt, oder der technische Grund dagegen. */
export function areaAt(tx: number, tz: number): AreaResult {
  if (!Number.isInteger(tx) || !Number.isInteger(tz)) return { buildable: false, reason: 'Das ist keine Kachel der Welt.' };
  for (const [existing, site] of [['hang', HANG_SITE], ['tal', TAL_SITE]] as const) {
    if (inSite(site, tx, tz)) return { ...placed(site.tx, site.tz, site.tw, site.th, site.side), existing };
  }

  const area = placed(tx, tz, 1, 1, AREA_SIDE);
  const { origin, corner } = area;
  const points = AREA_SIDE / CELL_M + 1;
  // Erst die Weltgrenze: Dahinter muss kein Gelände gerechnet werden.
  for (let b = 0; b < points; b++) for (let a = 0; a < points; a++) {
    if (!inWorld(corner.x + a * CELL_M, corner.z + b * CELL_M)) return { buildable: false, reason: 'Hier endet die Welt.' };
  }
  const { y } = ground();
  const heights = new Int32Array(points * points);
  for (let b = 0; b < points; b++) for (let a = 0; a < points; a++) heights[b * points + a] = toCm(y(corner.x + a * CELL_M, corner.z + b * CELL_M));
  if (heights.some((cm) => cm >= HEIGHT_MAX)) return { buildable: false, reason: 'Hier ragt der Berg zu hoch hinauf.' };
  const cellHeights = heightsFrom({ cm: (i, j) => heights[(j - origin.j) * points + (i - origin.i)]! }, origin.i, origin.j, AREA_SIDE, AREA_SIDE);

  const water: number[] = [];
  for (let cell = 0; cell < AREA_SIDE * AREA_SIDE; cell++) {
    const [x, z] = [corner.x + (cell % AREA_SIDE) + 0.5, corner.z + Math.floor(cell / AREA_SIDE) + 0.5];
    if ((cellHeights?.[cell] ?? 0) < WASSER_Y * 100 || inReservoir(x, z)) water.push(cell);
  }
  if (water.length === AREA_SIDE * AREA_SIDE) return { buildable: false, reason: 'Hier ist nur Wasser. Auf dem Wasser kann man noch nicht bauen.' };

  const wet = new Set(water);
  const { found, unlimited } = underground(tx, tz, origin, (cell) => !wet.has(cell));
  const deposits: DepositSpec[] = [];
  for (const { ware, stage, units, amount = Math.floor(units / UNITS_PER_WARE), cells } of found) {
    if (unlimited.has(ware) || amount <= 0 || cells.size === 0) continue;
    deposits.push(depositSpecOf({ ware, stage, amount }, deposits.length + 1, [...cells].sort((a, b) => a - b)));
  }

  const [mx, mz] = [corner.x + AREA_SIDE / 2, corner.z + AREA_SIDE / 2];
  const onAlb = inDerAlb(mx, mz);
  const spec: AreaSpec = {
    ...WORK_SITES[0]!,
    id: areaSiteId(tx, tz),
    key: `fabrik-${tx}-${tz}`,
    name: `Bauplatz ${tx}/${tz}`,
    width: AREA_SIDE,
    height: AREA_SIDE,
    blocked: [],
    streams: water.length > 0 ? [{ cells: water, flow: WATER_FLOW }] : [],
    ...(onAlb ? { windy: true as const } : {}),
    mined: MINERALS.filter((ware) => !unlimited.has(ware)).map((ware) => WARE[ware]),
    maxMachines: 100,
    charged: false,
    gesperrt: onAlb ? [] : [BUILDING['hill-pasture']],
  };
  return {
    ...area,
    existing: null,
    spec,
    deposits,
    unlimited: [...unlimited].map((ware) => WARE[ware]),
    water,
    keepGround: [...SHARED_MINE_REGIONS, ...DIG_TILES].some((mine) => inSite(mine, tx, tz)),
    word: wordFor(mx, mz),
  };
}
