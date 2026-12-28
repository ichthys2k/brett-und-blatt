import type { Region, SpeciesId, Strata, Tree, WorldVersions } from '@brett-und-blatt/gelaende';
import { CELL_M, SLOT_CELLS, TILE_M, freezeForest, freezeGround, locate, nearestSlot, tileKey } from '@brett-und-blatt/gelaende';
import { DIG_ACTIONS, DIG_BAG, DIG_MODE, FOREST_CATEGORIES, FOREST_HOTBAR, FOREST_ITEMS, TOOLS_ACTION, centreOf, type Choice, type Deed, type DigWork, type Spot, type TreeSpot, type WorkPlace } from '@brett-und-blatt/graben';
import { DEFAULT_LAYOUTS, type HudLayout, type HudPlacement, type HudSpec } from '@brett-und-blatt/hud/light';
import { createWorksite, openGrove, openPit, type Bag, type Gear, type Station, type Worksite } from '@brett-und-blatt/werkort';
import { HOME_STRATA, digRefusal, groundField } from './abbau';
import { baueBiome } from './biome'
import { BIOME } from './biome/index';
import { treePlace } from './forst';
import { HEIGHT_VERSION } from './geo/hoehe';
import { MUTSCHEL_HUD } from './hud';
import { Kollision } from './kollision';
import { hash2 } from './rng';
import type { Welt } from './welt';
import type { HeldToolSpec } from '@brett-und-blatt/welt3d';

/*
 * Graben und Fällen von Hand in Mutschelbach (#2577, Teilprojekte D1 bis D3): zwei Grabgebiete auf den echten Lagern nahe der Stadt
 * (`vorkommen.ts`), Wäldchen, Felsen und Erzbrocken als Zeichen, und das HUD dazu. Nur die Web-App reicht die Anbindung herein
 * (`#/welt/mutschelbach?graben=1`); ohne sie bleibt die Welt, wie sie ist.
 */

export type DigSiteId = 'kalk-lehm' | 'erz';

/** `kalk-lehm` umfasst das Kalk- und das Lehmlager am Ostrand der Stadt samt Wäldchen, `erz` das Bohnerz auf der Kuppe dahinter. */
const SITES: Readonly<Record<DigSiteId, Pick<Region, 'tx' | 'tz' | 'tw' | 'th'>>> = {
  'kalk-lehm': { tx: 1, tz: -4, tw: 4, th: 4 },
  erz: { tx: 7, tz: 3, tw: 2, th: 1 },
};
const SITE_IDS = Object.keys(SITES) as DigSiteId[];

/** Zwischen Wäldchen (rechts) und Kalkfelsen (links), Blick nach Süden auf beide. */
export const DIG_START = { x: 178, z: -78, yaw: Math.PI } as const;
/** Wo die Probe an den gemeinsamen Bergen beginnt: am Fuß, Blick zum Berg. */
export const MINE_STARTS: Readonly<Record<string, { x: number; z: number; yaw: number }>> = {
  schieferberg: { x: -660, z: -76, yaw: Math.PI / 2 },
  kalkberg: { x: 440, z: 356, yaw: Math.PI },
  steinberg: { x: 928, z: -876, yaw: Math.PI / 4 },
  erzberg: { x: -1352, z: 772, yaw: Math.PI / 2 },
};
export const DIG_VERSIONS: WorldVersions = { ground: HEIGHT_VERSION, strata: HOME_STRATA.version };

/** So weit außerhalb eines Gebiets bleibt der Modus an (Meter): Von dort reicht der Arm noch hinein. */
const AROUND_M = 3;

/** Abstand zum Rand eines Gebiets (Meter), drinnen 0. */
export function siteDistance(id: DigSiteId, x: number, z: number): number {
  const { tx, tz, tw, th } = SITES[id];
  return Math.hypot(Math.max(tx * TILE_M - x, 0, x - (tx + tw) * TILE_M), Math.max(tz * TILE_M - z, 0, z - (tz + th) * TILE_M));
}

/** An welchem Gebiet die Figur steht. */
export const digSiteAt = (x: number, z: number): DigSiteId | null => SITE_IDS.find((id) => siteDistance(id, x, z) < AROUND_M) ?? null;
export const nearDigSite = (x: number, z: number): boolean => digSiteAt(x, z) !== null;

export interface Boulder {
  i: number;
  j: number;
  /** Halbmesser (Meter). */
  r: number;
  turn: number;
}

/** Felsbrocken auf dem Kalklager (Rasterpunkte), nah an der Startstelle. Wer dort gräbt, räumt sie weg. */
const ROCKS = { i0: 92, i1: 102, j0: -29, j1: -18 } as const;
export const BOULDERS: readonly Boulder[] = Array.from({ length: (ROCKS.i1 - ROCKS.i0 + 1) * (ROCKS.j1 - ROCKS.j0 + 1) }, (_, n) => {
  const i = ROCKS.i0 + (n % (ROCKS.i1 - ROCKS.i0 + 1));
  const j = ROCKS.j0 + Math.floor(n / (ROCKS.i1 - ROCKS.i0 + 1));
  return { i, j, r: 0.45 + hash2(4202, i, j) * 0.75, turn: hash2(4203, i, j) * Math.PI * 2 };
}).filter(({ i, j }) => hash2(4201, i, j) < 0.24);

/** Rostrote Brocken mitten auf dem Bohnerzlager. */
export const ORE_ROCKS: readonly Boulder[] = [[0, 0], [3, 1], [-3, 2], [1, -4], [-2, -3], [4, -2], [0, 4]].map(([a, b]) => ({ i: 247 + a!, j: 113 + b!, r: 0.9 + hash2(4206, a!, b!) * 0.4, turn: hash2(4207, a!, b!) * Math.PI * 2 }));

const ROCK_TILES = [...new Map([...BOULDERS, ...ORE_ROCKS].map(({ i, j }) => locate(i, j)).map(({ tx, tz }) => [tileKey(tx, tz), { tx, tz }])).values()];
/** Steigt, sobald in einer Kachel mit Felsen oder Erzbrocken gegraben wird. */
export const rockRevision = (work: DigWork): number => ROCK_TILES.reduce((sum, { tx, tz }) => sum + work.revision(tx, tz), 0);

/** Wohin die Fahne beim Lehm zeigt: Stellen am nahen Rand des Lagers, eine nach der anderen. */
const CLAY_SPOTS = [[74, -74], [70, -72], [78, -78], [66, -78]].map(([i, j]) => ({ i: i!, j: j! }));

/** Wo Brocken liegen, reicht das Lager fast bis ans Gras: Sonst füllt beim ersten Werkzeug vor allem Erde den Beutel. */
const OUTCROP = new Set([...BOULDERS, ...ORE_ROCKS, ...CLAY_SPOTS].flatMap(({ i, j }) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => `${i + a!},${j + b!}`)));
const SITE_STRATA: Strata = {
  version: HOME_STRATA.version,
  bands(i, j, ground) {
    const [soil, ...below] = HOME_STRATA.bands(i, j, ground);
    return OUTCROP.has(`${i},${j}`) ? [{ ...soil!, bottom: ground - 10 }, ...below] : [soil!, ...below];
  },
};

/** Das Wäldchen neben der Startstelle: rund vier Dutzend Buchen und Fichten, ringsum ist Wiese. */
const groveTree = (i: number, j: number): SpeciesId | null =>
  i >= 70 && i <= 84 && j >= -52 && j <= -24 && hash2(4204, i, j) < 0.45 ? (hash2(4205, i, j) < 0.6 ? 1 : 2) : null;

/** Auf sichtbaren Felsen steht keine Werkbank. */
const onRock = (i: number, j: number): boolean => [...BOULDERS, ...ORE_ROCKS].some((r) => r.i === i && r.j === j);

/** Gelände und Regeln fürs Graben; `welt` ist die gespielte Welt noch ohne Abbau. */
export function digPlace(welt: Welt): WorkPlace {
  const refusal = digRefusal(welt.relief, [welt.kollision, new Kollision(baueBiome(welt, BIOME).blocker)]);
  return { base: groundField(welt.relief), strata: SITE_STRATA, mayChange: (i, j) => refusal(i, j) === null, cluttered: onRock };
}

/** Neuer Werkort mit den beiden unberührten Gebieten und dem Wäldchen. */
export function freshDigSite(welt: Welt, id: string): Worksite {
  const regions = SITE_IDS.map((site): Region => ({ id: site, layer: 'group', owner: id, ...SITES[site] }));
  const { mayChange } = digPlace(welt);
  const home = regions[0]!;
  const natural = freezeForest(home, (i, j) => (mayChange!(i, j) ? groveTree(i, j) : null));
  return {
    ...createWorksite(id),
    pits: regions.map((region) => openPit(region, freezeGround(region, welt.relief.y), DIG_VERSIONS)),
    groves: [openGrove(home, natural, Date.now())],
  };
}

/** Fällbare Bäume um die Figur, so wie sie gezeichnet werden. */
export function treesAround(work: DigWork, height: (x: number, z: number) => number, feet: Spot, reach: number): TreeSpot[] {
  const { forest } = work;
  if (!forest) return [];
  const now = work.forestNow;
  const mid = nearestSlot(feet.x, feet.z);
  const n = Math.ceil(reach / (CELL_M * SLOT_CELLS)) + 1;
  const out: TreeSpot[] = [];
  for (let b = -n; b <= n; b += 1) {
    for (let a = -n; a <= n; a += 1) {
      const tree = forest.at(mid.i + a * SLOT_CELLS, mid.j + b * SLOT_CELLS, now);
      if (!tree || tree.stage < 2) continue;
      const { x, z, r } = treePlace(tree);
      if (Math.hypot(x - feet.x, z - feet.z) > reach) continue;
      const y = height(x, z);
      out.push({ i: tree.i, j: tree.j, x, z, y, r, crown: y + r * (tree.species === 2 ? 1.6 : 1.25) });
    }
  }
  return out;
}

const near = <T extends Spot>(from: Spot, spots: readonly T[]): T | null =>
  spots.reduce<T | null>((best, s) => (best && Math.hypot(best.x - from.x, best.z - from.z) <= Math.hypot(s.x - from.x, s.z - from.z) ? best : s), null);

/** An welchem Gebiet dieser Handgriff geschieht. */
export const guideSite = (step: string): DigSiteId => (step === 'iron:bog-iron' ? 'erz' : 'kalk-lehm');

/** Wohin der Einstieg bei diesem Handgriff zeigt: der nächste Baum, Felsen oder Erzbrocken, der Lehm, die Werkbank, der Ofen. */
export function guideTarget(step: string, work: DigWork, feet: Spot): Spot | null {
  const [, what] = step.split(':');
  // Sind alle Zeichen weggegraben, bleibt die erste Stelle: Das Lager reicht viel tiefer.
  const dig = (list: readonly Pick<Boulder, 'i' | 'j'>[]) => {
    const fresh = list.filter((r) => work.surface(r.i, r.j) === null);
    return near(feet, (fresh.length > 0 ? fresh : list.slice(0, 1)).map((r) => ({ x: r.i * CELL_M, z: r.j * CELL_M })));
  };
  const station = (kind: Station['kind']) => near(feet, work.stations.filter((s) => s.kind === kind).map(centreOf));
  if (what === 'wood') return near(feet, treesOf(work).filter((t) => t.stage === 3).map((t) => treePlace(t)));
  if (what === 'limestone') return dig(BOULDERS);
  if (what === 'clay') return dig(CLAY_SPOTS);
  if (what === 'bog-iron') return dig(ORE_ROCKS);
  if (step === 'hoe:make' || step === 'iron:make') return station('bench');
  return step === 'iron:stoke' || step === 'iron:take' ? station('oven') : null;
}

/** Alle Bäume des Wäldchens, auch gepflanzte. */
export function treesOf({ forest, forestNow }: DigWork): Tree[] {
  if (!forest) return [];
  const { tx, tz, tw, th } = forest.region;
  return Array.from({ length: tw * th }, (_, n) => forest.trees(tx + (n % tw), tz + Math.floor(n / tw), forestNow)).flat();
}

/** Was die Web-App hereinreicht: Grube und Wald, Beutel, Werkzeug und was man ausschüttet oder pflanzt. */
export interface DigBinding {
  work: DigWork;
  bag: Bag;
  gear: Gear;
  chosen: Choice;
  /** Baut, was `make` am Werkort tut, und meldet es mit Klang; `null` = es ging nicht. */
  onMake(make: (work: DigWork) => Deed | null): Deed | null;
  /** Legt so viel Holz ab, damit im Beutel Platz wird. */
  onDropWood(wares: number): void;
  /** Platz der Leiste wählen. */
  onChoose(slot: number): void;
  onStep(delta: -1 | 1): void;
  onDeeds(deeds: readonly Deed[]): void;
  /** Stellt Gelände, Wald, Beutel und Werkzeug auf Anfang, nach einer Rückfrage. */
  onRestart(): void;
  /** Gilt hier die Bedienung zum Graben? Ohne Angabe nur am Probegebiet. Wird einmal je Bild gefragt. */
  near?(x: number, z: number): boolean;
  /** Der Einstieg: Bild der Figur und ihre Stimme. `onSay` bekommt jeden neuen Satz, `onRepeat` fehlt, wenn nicht vorgelesen wird. */
  guide?: { portrait: string; onSay(line: string): void; onRepeat?: (() => void) | undefined } | undefined;
  /** Bleibt im Ereignisband stehen, etwa wenn nichts gesichert wird. */
  warning?: string | undefined;
}

const OTHER_MODES = MUTSCHEL_HUD.modes.map((m) => m.id);

/**
 * Handy quer: der Beutelbalken neben der Minikarte statt an ihrem Platz, das Ziel in der Kopfreihe, die Meldungen darunter. Das
 * Ziel kommt am Handy zuletzt und nimmt nur, was übrig bleibt.
 */
const LAYOUTS = (['phone-portrait', 'phone-landscape'] as const).map((form): HudLayout => {
  const layout = MUTSCHEL_HUD.layouts?.find((l) => l.form === form) ?? DEFAULT_LAYOUTS[form]!;
  const goal: HudPlacement[] = layout.places.filter((place) => place.widget === 'goal');
  const places = layout.places.filter((place) => place.widget !== 'goal');
  if (form === 'phone-portrait') return { ...layout, places: [...places, ...goal] };
  return {
    ...layout,
    places: [
      ...places.flatMap((place): HudPlacement[] => {
        if (place.widget === 'status' && !place.dy) return [{ ...place, dx: 0.34, dy: 0.16 }];
        if (place.widget === 'feed' && place.anchor === 'top-left') return [{ widget: 'feed', anchor: 'top', dx: 0.24, dy: 0.22 }, place];
        return [place];
      }),
      { widget: 'goal', anchor: 'top', dx: 0.15, dy: 0 },
    ],
  };
});

/**
 * HUD im Grabungsgebiet, die Bühne nimmt es nur dort: Leiste und Beutelbalken statt der Laufleiste der Spiele. LT und R schütten
 * hier, statt zu benutzen.
 */
export const MUTSCHEL_DIG_HUD: HudSpec = {
  ...MUTSCHEL_HUD,
  items: FOREST_ITEMS,
  categories: FOREST_CATEGORIES,
  containers: [DIG_BAG],
  hotbars: [FOREST_HOTBAR],
  actions: [...MUTSCHEL_HUD.actions, ...DIG_ACTIONS, TOOLS_ACTION],
  bindings: MUTSCHEL_HUD.bindings.map((b) => (b.action === 'wahl' ? { ...b, modes: OTHER_MODES } : b)),
  modes: [...MUTSCHEL_HUD.modes, { ...DIG_MODE, noContext: true }],
  widgets: [...MUTSCHEL_HUD.widgets.filter((w) => w !== 'run' && w !== 'result'), 'hotbar', 'status', 'goal', 'bagButton'],
  // Auf flachen Handys mit großem HUD fehlt der Platz für den Balken; die Leiste zählt weiter, und „Beutel voll“ kommt als Meldung.
  softWidgets: ['status', 'goal'],
  layouts: LAYOUTS,
};

const VARIANTS = [false, true].map((tree) => [false, true].map((plant): HudSpec => ({
  ...MUTSCHEL_DIG_HUD,
  actions: MUTSCHEL_DIG_HUD.actions.map((a) => {
    if (a.id === 'use' && tree) return { ...a, label: 'Fällen', verb: 'Fällen', icon: { kind: 'item', name: 'axt' } };
    if (a.id === 'secondary' && plant) return { ...a, label: 'Pflanzen', verb: 'Pflanzen' };
    return a;
  }),
})));

/** Dasselbe HUD, aber die Knöpfe sagen, was sie gerade tun; immer dasselbe Objekt je Lage. */
export const digHud = (tree: boolean, plant: boolean): HudSpec => VARIANTS[Number(tree)]![Number(plant)]!;

/** Von Hand bleibt die Hand leer. */
const HEADS = [null, '#8f8d84', '#cfd6dd'] as const;

/** Was die Figur in der Hand hält: am Baum die Axt, sonst die Hacke. */
export function toolInHand(gear: Gear, tree: boolean): HeldToolSpec | null {
  const headColor = HEADS[gear.tools[tree ? 'axe' : 'hoe']];
  return headColor && { kind: tree ? 'axt' : 'spitzhacke', headColor };
}
