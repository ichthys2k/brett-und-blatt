import type { Region, Tree, WorldVersions } from '@brett-und-blatt/gelaende';
import { CELL_M, SLOT_CELLS, checkRegion, freezeForest, freezeGround, nearestSlot, regionIndex, type LiveField } from '@brett-und-blatt/gelaende';
import { type Depot, DIG_ACTIONS, DIG_BAG, DIG_MODE, FOREST_CATEGORIES, FOREST_HOTBAR, FOREST_ITEMS, TOOLS_ACTION, centreOf, type Choice, type Deed, type DigWork, type Spot, type TreeSpot, type WorkPlace } from '@brett-und-blatt/graben';
import { DEFAULT_LAYOUTS, type HudLayout, type HudPlacement, type HudSpec } from '@brett-und-blatt/hud/light';
import { createWorksite, openGrove, openPit, type Bag, type Gear, type Station, type Worksite } from '@brett-und-blatt/werkort';
import { HOME_STRATA, digRefusal, groundField } from './abbau';
import { aufSchauplatz } from './schauplaetze';
import { baueBiome } from './biome'
import { BIOME } from './biome/index';
import { forestSource, treePlace } from './forst';
import { HEIGHT_VERSION } from './geo/hoehe';
import { DEPOSITS, areaOf, type Boulder, type DigArea } from './grabgebiete';
import { MUTSCHEL_HUD } from './hud';
import { Kollision } from './kollision';
import type { Welt } from './welt';
import { wildSource, type WildStand } from './wildwald';
import type { TueftelTafel } from './tueftelOrte';

/*
 * Graben und Fällen von Hand in Mutschelbach (#2577, Teilprojekte D1 bis D3): Werkort, Einstieg und HUD; wo gegraben wird, steht in
 * `grabgebiete.ts`. Nur die Web-App reicht die Anbindung herein
 * (`#/welt/mutschelbach?graben=1`); ohne sie bleibt die Welt, wie sie ist.
 */

const spots = (yaw: number, at: readonly (readonly [x: number, z: number])[]) => at.map(([x, z]) => ({ x, z, yaw }));

/**
 * Wo es an den gemeinsamen Bergen losgeht: unten am Hang, Blick zum Berg. Mehrere Plätze nebeneinander, damit nicht alle dieselbe
 * Stelle leer graben; rund um jeden liegt genug für viele Minuten.
 */
export const MINE_STARTS: Readonly<Record<string, readonly { x: number; z: number; yaw: number }[]>> = {
  schieferberg: spots(Math.PI / 2, [[-678, -74], [-678, -66], [-674, -82], [-672, -58], [-682, -82], [-680, -90]]),
  kalkberg: spots(Math.PI, [[446, 370], [438, 374], [454, 370], [430, 376], [432, 368], [456, 362]]),
  steinberg: spots(Math.PI / 4, [[924, -880], [918, -874], [928, -888], [916, -882], [910, -876], [934, -894]]),
  erzberg: spots(Math.PI / 2, [[-1362, 772], [-1360, 780], [-1362, 764], [-1352, 788], [-1368, 778], [-1360, 756]]),
};
export const DIG_VERSIONS: WorldVersions = { ground: HEIGHT_VERSION, strata: HOME_STRATA.version };

/** Gelände und Regeln fürs Graben; `welt` ist die gespielte Welt noch ohne Abbau. */
export function digPlace(welt: Welt, area: DigArea = DEPOSITS): WorkPlace {
  // Die Hindernisse der Länder kosten rund eine halbe Sekunde; wer nur zusieht, fragt nie danach.
  let refusal: ReturnType<typeof digRefusal> | null = null;
  // Auf sichtbaren Felsen steht keine Werkbank.
  const cluttered = (i: number, j: number) => [...area.boulders, ...area.oreRocks].some((r) => r.i === i && r.j === j);
  // Das Rutschen fragt bei jedem Schritt, und die Welt darunter steht fest: jeden Punkt nur einmal rechnen.
  const gemerkt = new Map<string, boolean>();
  const mayChange = (i: number, j: number): boolean => {
    const key = `${i},${j}`;
    let frei = gemerkt.get(key);
    if (frei === undefined) gemerkt.set(key, (frei = (refusal ??= digRefusal(welt.relief, [welt.kollision, new Kollision(baueBiome(welt, BIOME).blocker)]))(i, j) === null));
    return frei;
  };
  return { base: groundField(welt.relief), strata: area.strata, mayChange, guarded: aufSchauplatz, cluttered, jobs: area.jobs, wildTree: (x, z) => wildSource.species(x, z) };
}

/** Neuer Werkort mit den unberührten Gebieten und dem Wäldchen. */
export function freshDigSite(welt: Welt, id: string, area: DigArea = DEPOSITS): Worksite {
  return withArea(welt, createWorksite(id), area);
}

/** Ergänzt, was es in diesem Gebiet inzwischen gibt: neue Gruben, unberührt, und das Wäldchen. Was da ist, bleibt, wie es ist. */
export function withArea(welt: Welt, worksite: Worksite, area: DigArea): Worksite {
  const pits = [...worksite.pits];
  for (const { id, ...at } of area.sites) {
    const region: Region = { id, layer: 'group', owner: worksite.id, ...at };
    if (checkRegion(pits.map((p) => p.region), region) === null) pits.push(openPit(region, freezeGround(region, welt.relief.y), DIG_VERSIONS));
  }
  return withGrove(welt, pits.length > worksite.pits.length ? { ...worksite, pits } : worksite, area);
}

/** Pflanzt das Wäldchen in einen Stand, der noch keines hat (die ersten Proben am Hang); wo schon gegraben wurde, bleibt es kahl. */
function withGrove(welt: Welt, worksite: Worksite, area: DigArea): Worksite {
  const pit = worksite.pits.find((p) => p.region.id === area.sites[0]!.id);
  if (!pit || worksite.groves.length > 0) return worksite;
  const { mayChange } = digPlace(welt, area);
  const dug = new Set(pit.columns.map(([index]) => index));
  const free = (i: number, j: number) => [-1, 0, 1].every((a) => [-1, 0, 1].every((b) => !dug.has(regionIndex(pit.region, i + a, j + b))));
  const natural = freezeForest(pit.region, (i, j) => (mayChange!(i, j) && free(i, j) ? area.tree(i, j) : null));
  return { ...worksite, groves: [openGrove(pit.region, natural, Date.now())] };
}

/** Fällbare Bäume um die Figur, so wie sie gezeichnet werden: die der Welt und die im Wäldchen. */
export function treesAround(work: DigWork, height: (x: number, z: number) => number, feet: Spot, reach: number): (TreeSpot & { stand?: WildStand })[] {
  const { forest } = work;
  const out: (TreeSpot & { stand?: WildStand })[] = wildSource.spots(feet, reach);
  if (!forest) return out;
  const now = work.forestNow;
  const mid = nearestSlot(feet.x, feet.z);
  const n = Math.ceil(reach / (CELL_M * SLOT_CELLS)) + 1;
  for (let b = -n; b <= n; b += 1) {
    for (let a = -n; a <= n; a += 1) {
      const tree = forest.at(mid.i + a * SLOT_CELLS, mid.j + b * SLOT_CELLS, now);
      if (!tree || tree.stage < 2 || forestSource.hides(tree)) continue;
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

/** Wohin der Einstieg bei diesem Handgriff zeigt: der nächste Baum, Felsen oder Erzbrocken, der Lehm, die Werkbank, der Ofen. */
export function guideTarget(step: string, work: DigWork, feet: Spot): Spot | null {
  const area = areaOf(work);
  const [, what] = step.split(':');
  // Sind alle Zeichen weggegraben, bleibt die erste Stelle: Das Lager reicht viel tiefer.
  const dig = (list: readonly Pick<Boulder, 'i' | 'j'>[]) => {
    const fresh = list.filter((r) => work.surface(r.i, r.j) === null);
    return near(feet, (fresh.length > 0 ? fresh : list.slice(0, 1)).map((r) => ({ x: r.i * CELL_M, z: r.j * CELL_M })));
  };
  const station = (kind: Station['kind']) => near(feet, work.stations.filter((s) => s.kind === kind).map(centreOf));
  if (what === 'wood') return near(feet, treesOf(work).filter((t) => t.stage === 3).map((t) => treePlace(t)));
  if (what === 'limestone') return dig(area.boulders);
  if (what === 'clay') return dig(area.claySpots);
  if (what === 'bog-iron') return dig(area.oreRocks);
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
  /** Höhen für Bild und Physik, wenn neben der Grube noch etwas den Boden formt (Fabrik). Ohne Angabe die von `work`. */
  ground?: LiveField | undefined;
  bag: Bag;
  gear: Gear;
  chosen: Choice;
  /** Baut, was `make` am Werkort tut, und meldet es mit Klang; `null` = es ging nicht. */
  onMake(make: (work: DigWork) => Deed | null): Deed | null;
  /** Die eigene Fabrik: Aus ihren Lagern lässt sich für Aufträge abgeben. Ohne Fabrik fehlt sie. */
  depot?: Depot | undefined;
  /** Platz der Leiste wählen. */
  onChoose(slot: number): void;
  onStep(delta: -1 | 1): void;
  onDeeds(deeds: readonly Deed[]): void;
  /** Stellt Gelände, Wald, Beutel und Werkzeug auf Anfang, nach einer Rückfrage. Fehlt in einer Gruppe. */
  onRestart?: (() => void) | undefined;
  /** Der andere Stand dieser Probe, wenn es einen gibt: Eintrag im Weltmenü. */
  other?: { label: string; hint: string; onSelect(): void } | undefined;
  /** Öffentliche Stadt: meldet, was an dieser Stelle (Meter) gebaut oder gegraben ist. */
  onReport?: ((x: number, z: number) => void) | undefined;
  /** Gilt hier die Bedienung zum Graben? Ohne Angabe nur am Probegebiet. Wird einmal je Bild gefragt. */
  near?(x: number, z: number): boolean;
  /** Der Einstieg: Bild der Figur und ihre Stimme. `onSay` bekommt jeden neuen Satz, `onRepeat` fehlt, wenn nicht vorgelesen wird. */
  guide?: { portrait: string; onSay(line: string): void; onRepeat?: (() => void) | undefined } | undefined;
  /** Die Tüftelrätsel: ihre Tafeln stehen beim Graben in der Stadt, `open` führt zum Rätsel. */
  riddles?: { list: readonly TueftelTafel[]; open(id: string): void } | undefined;
  /** Bild zum Namen einer Figur, für die Aufträge der Leute. */
  portrait?(name: string): string | undefined;
  /** Die Stimmen der Aufträge: `show` bekommt, was im Fenster gesagt wird (leer = still); `repeat` fehlt, wenn nicht vorgelesen wird. */
  voice?: { show(lines: readonly { speaker: string; text: string }[]): void; repeat?: (() => void) | undefined } | undefined;
  /** Geländeaufträge planen (`?auftrag=1`): Eintrag im Weltmenü. */
  planning?: boolean | undefined;
  /** Trägt die Welt ein, solange geplant werden darf: öffnet „Gelände planen“ auch von außerhalb des Menüs. */
  planOpener?: { current: (() => void) | null };
  /** Kommen Arbeiter der Fabrik an diesen Rasterpunkt? `null` oder ohne Angabe: Hier arbeiten keine. */
  helpers?: ((i: number, j: number) => boolean | null) & { dran?: (order: string) => number };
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

/** Abseits vom Graben vor einer Tafel der Tüftelrätsel: Die Karte braucht den Platz oben, dafür darf die Minikarte weichen. */
export const MUTSCHEL_TUEFTEL_HUD: HudSpec = { ...MUTSCHEL_HUD, widgets: [...MUTSCHEL_HUD.widgets, 'goal'], softWidgets: ['minimap', 'goal'], layouts: LAYOUTS };

/** Was die Grabetaste gerade tut. */
export type UseVerb = 'dig' | 'chop' | 'pick';

const variants = (use: UseVerb) => [false, true].map((plant): HudSpec => ({
  ...MUTSCHEL_DIG_HUD,
  actions: MUTSCHEL_DIG_HUD.actions.map((a) => {
    if (a.id === 'use' && use === 'pick') return { ...a, label: 'Aufheben', verb: 'Aufheben', icon: { kind: 'glyph', name: 'hand' } };
    if (a.id === 'use' && use === 'chop') return { ...a, label: 'Fällen', verb: 'Fällen', icon: { kind: 'item', name: 'axt' } };
    if (a.id === 'secondary' && plant) return { ...a, label: 'Pflanzen', verb: 'Pflanzen' };
    return a;
  }),
}));
const VARIANTS = { dig: variants('dig'), chop: variants('chop'), pick: variants('pick') };

/** Dasselbe HUD, aber die Knöpfe sagen, was sie gerade tun; immer dasselbe Objekt je Lage. */
export const digHud = (use: UseVerb, plant: boolean): HudSpec => VARIANTS[use][Number(plant)]!;

/** Von Hand bleibt die Hand leer. */
const HEADS = [null, '#8f8d84', '#cfd6dd'] as const;

/** Was die Figur in der Hand hält: am Baum die Axt, sonst die Hacke. */
export function toolInHand(gear: Gear, tree: boolean): { kind: 'axt' | 'spitzhacke'; headColor: string } | null {
  const headColor = HEADS[gear.tools[tree ? 'axe' : 'hoe']];
  return headColor && { kind: tree ? 'axt' : 'spitzhacke', headColor };
}
