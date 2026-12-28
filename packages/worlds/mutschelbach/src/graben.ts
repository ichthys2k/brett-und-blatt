import type { FrozenForest, Region, SpeciesId, Strata, WorldVersions } from '@brett-und-blatt/gelaende';
import { CELL_M, SLOT_CELLS, TILE_M, freezeForest, freezeGround, nearestSlot, regionIndex } from '@brett-und-blatt/gelaende';
import { DIG_ACTIONS, DIG_BAG, DIG_MODE, FOREST_CATEGORIES, FOREST_HOTBAR, FOREST_ITEMS, TOOLS_ACTION, centreOf, type Choice, type Deed, type DigWork, type Spot, type TreeSpot, type WorkPlace } from '@brett-und-blatt/graben';
import { DEFAULT_LAYOUTS, type HudLayout, type HudPlacement, type HudSpec } from '@brett-und-blatt/hud/light';
import { createWorksite, openGrove, openPit, type Bag, type Gear, type Station, type Worksite } from '@brett-und-blatt/werkort';
import { HOME_STRATA, digRefusal, groundField, orePocket } from './abbau';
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
 * Graben und Fällen von Hand in Mutschelbach (#2577, Teilprojekte D1 und D2): das Probegebiet am Hang mit Wäldchen und Felsen, sein
 * Grundgelände und das HUD dazu. Nur die
 * Web-App reicht die Anbindung herein (`#/welt/mutschelbach?graben=1`); ohne sie bleibt die Welt, wie sie ist.
 */

/** Freie Kachel am Hang, rund 17 m über dem Tal: Tiefer unten liefe jede Grube nach 1 bis 2 m voll Wasser. */
const TILE = { tx: 1, tz: -9, tw: 1, th: 1 } as const;
const MID = [(TILE.tx + 0.5) * TILE_M, (TILE.tz + 0.5) * TILE_M] as const;

/** Mitten im Gebiet, Blick nach Norden. */
export const DIG_START = { x: MID[0], z: MID[1] + 8, yaw: 0 } as const;
/** Wo die Probe an den gemeinsamen Bergen beginnt: am Fuß, Blick zum Berg. */
export const MINE_STARTS: Readonly<Record<string, { x: number; z: number; yaw: number }>> = {
  schieferberg: { x: -660, z: -76, yaw: Math.PI / 2 },
  kalkberg: { x: 440, z: 356, yaw: Math.PI },
  steinberg: { x: 928, z: -876, yaw: Math.PI / 4 },
  erzberg: { x: -1352, z: 772, yaw: Math.PI / 2 },
};
export const DIG_VERSIONS: WorldVersions = { ground: HEIGHT_VERSION, strata: HOME_STRATA.version };

/** So weit außerhalb des Gebiets bleibt der Modus an (Meter): Von dort reicht der Arm noch hinein. */
const AROUND_M = 3;

export const nearDigSite = (x: number, z: number): boolean =>
  Math.abs(x - MID[0]) < TILE_M / 2 + AROUND_M && Math.abs(z - MID[1]) < TILE_M / 2 + AROUND_M;

/** Felsige Ecke im Osten (Rasterpunkte): Im Tal gäbe es sonst nur Ölschiefer und damit keinen Stein fürs erste Werkzeug. */
const ROCKS = { i0: 53, i1: 61, j0: -278, j1: -268 } as const;
const rocky = (i: number, j: number): boolean => i >= ROCKS.i0 && i <= ROCKS.i1 && j >= ROCKS.j0 && j <= ROCKS.j1;

/** Erzader vor der Startstelle (Rasterpunkte): eine Tasche mit Lehm und Bohnerz. */
const VEIN = { i: 49, j: -281, r: 2.6 } as const;
const onVein = (i: number, j: number): boolean => Math.hypot(i - VEIN.i, j - VEIN.j) <= VEIN.r;

/** Rostrote Brocken als Zeichen der Erzader; wer dort gräbt, räumt sie weg. */
export const ORE_ROCKS: readonly Boulder[] = [[0, 0], [-2, 1], [2, 0], [1, 2], [-1, -2]].map(([a, b]) => ({ i: VEIN.i + a!, j: VEIN.j + b!, r: 0.9 + hash2(4206, a!, b!) * 0.4, turn: hash2(4207, a!, b!) * Math.PI * 2 }));

/** Unter der felsigen Ecke steht Kalkstein gleich unter dem Gras an, an der Erzader Bohnerz, sonst gilt das Gestein der Heimat. */
const SITE_STRATA: Strata = {
  version: HOME_STRATA.version,
  bands: (i, j, ground) => (rocky(i, j) ? [{ material: 1, bottom: ground - 10 }, { material: 4, bottom: ground - 600 }, { material: 5, bottom: -5_000 }] : onVein(i, j) ? orePocket(ground, HOME_STRATA.bands(i, j, ground)) : HOME_STRATA.bands(i, j, ground)),
};

export interface Boulder {
  i: number;
  j: number;
  /** Halbmesser (Meter). */
  r: number;
  turn: number;
}

/** Felsbrocken als Zeichen, wo Stein zu holen ist. Wer dort gräbt, räumt sie weg. */
export const BOULDERS: readonly Boulder[] = Array.from({ length: (ROCKS.i1 - ROCKS.i0 + 1) * (ROCKS.j1 - ROCKS.j0 + 1) }, (_, n) => {
  const i = ROCKS.i0 + (n % (ROCKS.i1 - ROCKS.i0 + 1));
  const j = ROCKS.j0 + Math.floor(n / (ROCKS.i1 - ROCKS.i0 + 1));
  return { i, j, r: 0.45 + hash2(4202, i, j) * 0.75, turn: hash2(4203, i, j) * Math.PI * 2 };
}).filter(({ i, j }) => hash2(4201, i, j) < 0.24);

/** Das Wäldchen im Westen: rund drei Dutzend Buchen und Fichten, der Rest ist Wiese. */
const groveTree = (i: number, j: number): SpeciesId | null =>
  i <= 42 && hash2(4204, i, j) < 0.55 ? (hash2(4205, i, j) < 0.6 ? 1 : 2) : null;

/** Auf sichtbaren Felsen steht keine Werkbank. */
const onRock = (i: number, j: number): boolean => [...BOULDERS, ...ORE_ROCKS].some((r) => r.i === i && r.j === j);

/** Gelände und Regeln fürs Graben; `welt` ist die gespielte Welt noch ohne Abbau. */
export function digPlace(welt: Welt): WorkPlace {
  const refusal = digRefusal(welt.relief, [welt.kollision, new Kollision(baueBiome(welt, BIOME).blocker)]);
  // Das Rutschen fragt bei jedem Schritt, und die Welt darunter steht fest: jeden Punkt nur einmal rechnen.
  const gemerkt = new Map<string, boolean>();
  const mayChange = (i: number, j: number): boolean => {
    const key = `${i},${j}`;
    let frei = gemerkt.get(key);
    if (frei === undefined) gemerkt.set(key, (frei = refusal(i, j) === null));
    return frei;
  };
  return { base: groundField(welt.relief), strata: SITE_STRATA, mayChange, cluttered: onRock };
}

/** Neuer Werkort mit dem unberührten Probegebiet. */
export function freshDigSite(welt: Welt, id: string): Worksite {
  const region: Region = { id: 'hang', layer: 'group', owner: id, ...TILE };
  return withGrove(welt, { ...createWorksite(id), pits: [openPit(region, freezeGround(region, welt.relief.y), DIG_VERSIONS)] });
}

/** Pflanzt das Wäldchen in einen Stand, der noch keines hat; wo schon gegraben wurde, bleibt es kahl. */
export function withGrove(welt: Welt, worksite: Worksite): Worksite {
  const pit = worksite.pits[0];
  if (!pit || worksite.groves.length > 0) return worksite;
  const { mayChange } = digPlace(welt);
  const dug = new Set(pit.columns.map(([index]) => index));
  const free = (i: number, j: number) => [-1, 0, 1].every((a) => [-1, 0, 1].every((b) => !dug.has(regionIndex(pit.region, i + a, j + b))));
  const natural: FrozenForest = freezeForest(pit.region, (i, j) => (mayChange!(i, j) && free(i, j) ? groveTree(i, j) : null));
  return { ...worksite, groves: [openGrove(pit.region, natural, Date.now())] };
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

/** Wohin der Einstieg bei diesem Handgriff zeigt: der nächste Baum, Felsen oder Erzbrocken, die Werkbank, der Ofen. */
export function guideTarget(step: string, work: DigWork, feet: Spot): Spot | null {
  const [, what] = step.split(':');
  const rocks = (list: readonly Boulder[]) => near(feet, list.filter((r) => work.surface(r.i, r.j) === null).map((r) => ({ x: r.i * CELL_M, z: r.j * CELL_M })));
  const station = (kind: Station['kind']) => near(feet, work.stations.filter((s) => s.kind === kind).map(centreOf));
  if (what === 'wood') return near(feet, work.forest?.trees(TILE.tx, TILE.tz, work.forestNow).filter((t) => t.stage === 3).map((t) => treePlace(t)) ?? []);
  if (what === 'limestone') return rocks(BOULDERS);
  if (what === 'clay' || what === 'bog-iron') return rocks(ORE_ROCKS) ?? { x: VEIN.i * CELL_M, z: VEIN.j * CELL_M };
  if (step === 'hoe:make' || step === 'iron:make') return station('bench');
  return step === 'iron:stoke' || step === 'iron:take' ? station('oven') : null;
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
