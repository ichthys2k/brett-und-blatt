import type { MaterialId, Region, WorldVersions } from '@brett-und-blatt/gelaende';
import { TILE_M, freezeGround } from '@brett-und-blatt/gelaende';
import { DIG_ACTIONS, DIG_BAG, DIG_HOTBAR, DIG_ITEMS, DIG_MODE, type Deed, type DigWork, type WorkPlace } from '@brett-und-blatt/graben';
import type { HudLayout, HudPlacement, HudSpec } from '@brett-und-blatt/hud/light';
import { createWorksite, openPit, type Bag, type Worksite } from '@brett-und-blatt/werkort';
import { HOME_STRATA, digRefusal, groundField } from './abbau';
import { baueBiome } from './biome'
import { BIOME } from './biome/index';
import { HEIGHT_VERSION } from './geo/hoehe';
import { MUTSCHEL_HUD } from './hud';
import { Kollision } from './kollision';
import type { Welt } from './welt';

/*
 * Graben von Hand in Mutschelbach (#2577, Teilprojekt D1): das Probegebiet am Hang, sein Grundgelände und das HUD dazu. Nur die
 * Web-App reicht die Anbindung herein (`#/welt/mutschelbach?graben=1`); ohne sie bleibt die Welt, wie sie ist.
 */

/** Freie Kachel am Hang, rund 17 m über dem Tal: Tiefer unten liefe jede Grube nach 1 bis 2 m voll Wasser. */
const TILE = { tx: 1, tz: -9, tw: 1, th: 1 } as const;
const MID = [(TILE.tx + 0.5) * TILE_M, (TILE.tz + 0.5) * TILE_M] as const;

/** Mitten im Gebiet, Blick nach Norden. */
export const DIG_START = { x: MID[0], z: MID[1] + 8, yaw: 0 } as const;
export const DIG_VERSIONS: WorldVersions = { ground: HEIGHT_VERSION, strata: HOME_STRATA.version };

/** So weit außerhalb des Gebiets bleibt der Modus an (Meter): Von dort reicht der Arm noch hinein. */
const AROUND_M = 3;

export const nearDigSite = (x: number, z: number): boolean =>
  Math.abs(x - MID[0]) < TILE_M / 2 + AROUND_M && Math.abs(z - MID[1]) < TILE_M / 2 + AROUND_M;

/** Gelände und Regeln fürs Graben; `welt` ist die gespielte Welt noch ohne Abbau. */
export function digPlace(welt: Welt): WorkPlace {
  const refusal = digRefusal(welt.relief, [welt.kollision, new Kollision(baueBiome(welt, BIOME).blocker)]);
  return { base: groundField(welt.relief), strata: HOME_STRATA, mayChange: (i, j) => refusal(i, j) === null };
}

/** Neuer Werkort mit dem unberührten Probegebiet. */
export function freshDigSite(welt: Welt, id: string): Worksite {
  const region: Region = { id: 'hang', layer: 'group', owner: id, ...TILE };
  return { ...createWorksite(id), pits: [openPit(region, freezeGround(region, welt.relief.y), DIG_VERSIONS)] };
}

/** Was die Web-App hereinreicht: Grube, Beutel und der Stoff zum Schütten. */
export interface DigBinding {
  work: DigWork;
  bag: Bag;
  chosen: MaterialId;
  /** Platz der Leiste wählen. */
  onChoose(slot: number): void;
  onStep(delta: -1 | 1): void;
  onDeeds(deeds: readonly Deed[]): void;
  /** Leert Grube und Beutel, nach einer Rückfrage. */
  onRestart(): void;
  /** Bleibt im Ereignisband stehen, etwa wenn nichts gesichert wird. */
  warning?: string | undefined;
}

const OTHER_MODES = MUTSCHEL_HUD.modes.map((m) => m.id);

/** Handy quer: der Beutelbalken neben der Minikarte statt an ihrem Platz, die Meldungen rechts daneben. */
const LAYOUTS = MUTSCHEL_HUD.layouts?.map((layout): HudLayout => layout.form !== 'phone-landscape' ? layout : {
  ...layout,
  places: layout.places.flatMap((place): HudPlacement[] => {
    if (place.widget === 'status' && !place.dy) return [{ ...place, dx: 0.34, dy: 0.16 }];
    if (place.widget === 'feed' && place.anchor === 'top-left') return [{ widget: 'feed', anchor: 'top', dx: 0.2, dy: 0.16 }, place];
    return [place];
  }),
});

/**
 * HUD im Grabungsgebiet, die Bühne nimmt es nur dort: Leiste und Beutelbalken statt der Laufleiste der Spiele. LT und R schütten
 * hier, statt zu benutzen.
 */
export const MUTSCHEL_DIG_HUD: HudSpec = {
  ...MUTSCHEL_HUD,
  items: DIG_ITEMS,
  categories: [{ id: 'stoffe', label: 'Stoffe' }],
  containers: [DIG_BAG],
  hotbars: [DIG_HOTBAR],
  actions: [...MUTSCHEL_HUD.actions, ...DIG_ACTIONS],
  bindings: MUTSCHEL_HUD.bindings.map((b) => (b.action === 'wahl' ? { ...b, modes: OTHER_MODES } : b)),
  modes: [...MUTSCHEL_HUD.modes, { ...DIG_MODE, noContext: true }],
  widgets: [...MUTSCHEL_HUD.widgets.filter((w) => w !== 'run' && w !== 'result'), 'hotbar', 'status'],
  // Auf flachen Handys mit großem HUD fehlt der Platz für den Balken; die Leiste zählt weiter, und „Beutel voll“ kommt als Meldung.
  softWidgets: ['status'],
  ...(LAYOUTS ? { layouts: LAYOUTS } : {}),
};
