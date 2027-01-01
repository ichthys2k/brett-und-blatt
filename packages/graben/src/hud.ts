/**
 * Bedienung und Anzeige beim Graben als Daten für `packages/hud`. Die Welt nimmt Aktionen, Modus, Leiste und Behälter in ihre
 * eigene `HudSpec` auf; `DIG_HUD` ist dieselbe Belegung als ganzes HUD für die Probe.
 *
 * Gehalten wird überall gleich: Linksklick, F, RT, Daumenknopf oder ein ruhender Finger auf dem Boden graben; Rechtsklick, R, LT
 * oder der zweite Daumenknopf schütten den gewählten Stoff. Gewählt wird mit 1 bis 6, LB/RB oder durch Antippen.
 */
import { WARES, type WareKey } from '@brett-und-blatt/fabrik';
import { MATERIALS, toWares, type MaterialId } from '@brett-und-blatt/gelaende';
import type { ActionDef, Container, ContainerDef, Hotbar, HudMode, HudSpec, ItemDef } from '@brett-und-blatt/hud/light';
import { HEAP_DAYS, amountOf, type Bag, type Gear } from '@brett-und-blatt/werkort';
import { BAG_WARES, carriedUnits } from './carry';
import { RAIL_KEEPS } from './orders';
import type { Deed } from './deeds';
import { lackText, waresOf } from './recipes';
import { BUILDINGS } from './stations';
import { UPGRADES, type Upgrade, type UpgradeState } from './tools';
import type { Choice } from './work';

export const BAG_CONTAINER = 'beutel';

/** Farbe je Stoff (`Material.key`) für Leiste, Brocken und Boden ohne Bildtextur. */
export const MATERIAL_COLORS: Readonly<Record<string, string>> = {
  soil: '#7b5a3a', clay: '#b0683f', 'river-sand': '#e2c27c', limestone: '#d3ccb6', 'oil-shale': '#4f5257', 'bog-iron': '#8c4a2c', 'quartz-sand': '#f0dcae', 'copper-ore': '#3f8a72', salt: '#e8dde0',
};

/** So viele Waren liegen höchstens auf einem Platz. */
const BAG_STACK = 10;

/** Waren mit passendem farbigem Mini-Icon; alle übrigen zeigen bis auf Weiteres ein Paket. */
const WARE_ICONS: Partial<Record<WareKey, string>> = {
  grain: 'weizen', water: 'wasser', wood: 'holz', wool: 'wolle', flour: 'mehl', mutschel: 'brezel', brick: 'backstein', board: 'planken',
  pouch: 'beutel', charcoal: 'kohle', iron: 'barren', nails: 'nagel', glass: 'glas', copper: 'kupfer', rope: 'seil', eggs: 'ei', milk: 'milch',
};

/** Ein Eintrag je Stoff und je Ware. Gleicher Schlüssel heißt dasselbe (`waresOf`), er steht nur einmal beim Stoff. */
export const DIG_ITEMS: readonly ItemDef[] = [
  ...MATERIALS.map(({ key, name, ware }): ItemDef => ({
    id: key,
    name,
    text: ware === null ? 'Zum Aufschütten und Ebnen.' : 'Rohstoff, auch zum Aufschütten.',
    category: 'stoffe',
    icon: { kind: 'swatch', color: MATERIAL_COLORS[key]! },
    maxStack: BAG_STACK,
  })),
  ...WARES.filter(({ key }) => !MATERIALS.some((m) => m.key === key)).map(({ key, name }): ItemDef => {
    const icon = WARE_ICONS[key];
    return { id: key, name, category: 'waren', icon: icon ? { kind: 'item', name: icon } : { kind: 'glyph', name: 'paket' }, maxStack: BAG_STACK };
  }),
];

export const DIG_CATEGORIES = [{ id: 'stoffe', label: 'Stoffe' }, { id: 'waren', label: 'Waren' }] as const;

/**
 * Die Stoffe der Heimat haben je einen festen Platz, damit Ziffern und Finger sie immer am selben Ort finden. Quarzsand,
 * Kupfererz und Salz teilen sich dahinter einen Platz, der erst erscheint, wenn man etwas davon trägt.
 */
export const BAR_MATERIALS = MATERIALS.filter((m) => m.id <= 6);

export const DIG_ACTIONS: readonly ActionDef[] = [
  { id: 'use', label: 'Graben', verb: 'Graben', icon: { kind: 'item', name: 'spitzhacke' }, group: 'use', worldInput: 'primary', hold: true },
  { id: 'secondary', label: 'Schütten', verb: 'Schütten', icon: { kind: 'glyph', name: 'pfeil-runter' }, group: 'build', worldInput: 'secondary', hold: true },
];

export const DIG_BAG: ContainerDef = { id: BAG_CONTAINER, label: 'Beutel', form: 'pouch', size: 0, authority: 'host' };

export const DIG_HOTBAR: Hotbar = {
  id: 'stoffe',
  label: 'Was du ausschüttest',
  slots: BAR_MATERIALS.map(({ key }) => ({ kind: 'item', item: key })),
  counts: [BAG_CONTAINER],
  editable: false,
  wrap: true,
};

export const DIG_MODE: HudMode = {
  id: 'graben', label: 'Graben', hotbar: DIG_HOTBAR.id, touchActions: ['jump', 'use', 'secondary'], pointer: 'free', crosshair: 'none', dpad: 'hud',
};

export const DIG_HUD: HudSpec = {
  world: 'graben',
  items: DIG_ITEMS,
  categories: DIG_CATEGORIES,
  containers: [DIG_BAG],
  hotbars: [DIG_HOTBAR],
  actions: [
    { id: 'jump', label: 'Springen', verb: 'Springen', icon: { kind: 'glyph', name: 'pfeil-lang' }, group: 'use', worldInput: 'jump' },
    ...DIG_ACTIONS,
  ],
  bindings: [],
  modes: [DIG_MODE],
  widgets: ['hotbar', 'status', 'feed', 'touchMove', 'touchActions', 'menuButton', 'keyLegend'],
  menu: { sections: ['back', 'touch', 'layout', 'restart', 'world'] },
  transfer: [],
  allowDrop: false,
};

/** Alles im Beutel in ganzen Waren, gegrabene Stoffe und Waren gleichen Schlüssels zusammen. */
export const bagContainer = (bag: Bag, owner: string): Container => ({
  id: BAG_CONTAINER,
  form: 'pouch',
  slots: DIG_ITEMS.flatMap(({ id }) => {
    const count = waresOf(bag, id);
    return count > 0 ? [{ item: id, count }] : [];
  }),
  owner: { kind: 'player', id: owner },
  authority: 'host',
  rev: 0,
});

/** Der Beutel, wie ihn die Leiste zählt: nur Gegrabenes, denn nur das lässt sich ausschütten. */
export const pourContainer = (bag: Bag, owner: string): Container =>
  bagContainer({ materials: bag.materials, wares: [] }, owner);

/** Balken „Beutel“ in ganzen Waren; voll zeigt er erst, wenn wirklich nichts mehr hineinpasst. */
export const bagBar = (bag: Bag): { id: string; label: string; value: number; max: number } =>
  ({ id: BAG_CONTAINER, label: 'Beutel', value: Math.min(BAG_WARES, toWares(carriedUnits(bag)).wares), max: BAG_WARES });

/** Hinter den Stoffen der Heimat, wo es Wald gibt; danach der geteilte Platz der fernen Stoffe. */
const SAPLING_SLOT = BAR_MATERIALS.length;
const FAR_SLOT = SAPLING_SLOT + 1;

const isFar = (choice: Choice): choice is MaterialId => choice !== 'sapling' && !BAR_MATERIALS.some((m) => m.id === choice);
/** Ferne Stoffe im Beutel; der gewählte bleibt dabei, auch wenn er gerade ausging. */
const farMaterials = (bag: Bag, chosen: Choice): MaterialId[] =>
  MATERIALS.filter((m) => isFar(m.id) && (m.id === chosen || amountOf(bag.materials, m.id) > 0)).map((m) => m.id);

/** Was auf diesem Platz liegt. Wer den Platz der fernen Stoffe noch einmal wählt, bekommt den nächsten davon. */
export function choiceAt(slot: number, forest: boolean, bag: Bag, chosen: Choice): Choice | null {
  if (slot === FAR_SLOT) {
    const far = farMaterials(bag, chosen);
    return far[(far.indexOf(chosen as MaterialId) + 1) % far.length] ?? null;
  }
  return BAR_MATERIALS[slot]?.id ?? (forest && slot === SAPLING_SLOT ? 'sapling' : null);
}

export const slotOf = (choice: Choice): number =>
  (choice === 'sapling' ? SAPLING_SLOT : isFar(choice) ? FAR_SLOT : BAR_MATERIALS.findIndex((m) => m.id === choice));

/** LB/RB läuft durch alles, was sich ausschütten oder pflanzen lässt. */
export function stepChoice(chosen: Choice, delta: -1 | 1, forest: boolean, bag: Bag): Choice {
  const all: Choice[] = [...BAR_MATERIALS.map((m) => m.id), ...(forest ? ['sapling' as const] : []), ...farMaterials(bag, chosen)];
  return all[(all.indexOf(chosen) + delta + all.length) % all.length]!;
}

// Mit Wald: Setzlinge in der Leiste, Werkzeuge zum Bauen.

const SAPLING = 'setzling';

export const FOREST_ITEMS: readonly ItemDef[] = [
  ...DIG_ITEMS,
  { id: SAPLING, name: 'Setzling', plural: 'Setzlinge', text: 'Daraus wächst ein neuer Baum.', category: 'wald', icon: { kind: 'glyph', name: 'keimling' }, maxStack: 999 },
];

export const FOREST_CATEGORIES = [...DIG_CATEGORIES, { id: 'wald', label: 'Wald' }] as const;

export const FOREST_HOTBAR: Hotbar = { ...DIG_HOTBAR, slots: [...DIG_HOTBAR.slots, { kind: 'item', item: SAPLING }] };

/** Die Leiste mit Wald, dazu der ferne Stoff, den man gewählt hat oder trägt. */
export function forestHotbar(bag: Bag, chosen: Choice): Hotbar {
  const far = isFar(chosen) ? chosen : farMaterials(bag, chosen)[0];
  if (far === undefined) return FOREST_HOTBAR;
  return { ...FOREST_HOTBAR, slots: [...FOREST_HOTBAR.slots, { kind: 'item', item: MATERIALS.find((m) => m.id === far)!.key }] };
}

/** Knopf und Taste für das Fenster „Werkstatt“. */
export const TOOLS_ACTION: ActionDef = { id: 'bag', label: 'Werkstatt', verb: 'Werkstatt', icon: { kind: 'glyph', name: 'werkzeug' }, group: 'inventory' };

/** Beutel samt Setzlingen für die Leiste. */
export const forestContainer = (bag: Bag, gear: Gear, owner: string): Container => {
  const base = pourContainer(bag, owner);
  const saplings = gear.saplings.reduce((sum, [, n]) => sum + n, 0);
  return { ...base, slots: [...base.slots, ...(saplings > 0 ? [{ item: SAPLING, count: saplings }] : [])] };
};

/** Was man als Nächstes bauen könnte; eine Stufe erscheint erst, wenn die davor gebaut ist. */
export const openUpgrades = (gear: Gear): Upgrade[] => UPGRADES.filter((u) => gear.tools[u.tool] === u.tier - 1);

export const upgradeOf = (id: string): Upgrade | null => UPGRADES.find((u) => u.id === id) ?? null;

/** Warum es noch nicht geht, in Worten; `null` = es geht. */
export function upgradeBlocker(upgrade: Upgrade, state: UpgradeState, bag: Bag): string | null {
  if (state === 'bench') return 'Geh dafür zur Werkbank.';
  const lack = lackText(upgrade.needs, bag);
  return lack && upgrade.bench ? `${lack} Gebaut wird an der Werkbank.` : lack;
}

/** Gute Nachrichten, alles andere sind Hinweise. */
export const isGood = (deed: Deed): boolean => ['felled', 'dropped', 'discarded', 'picked', 'crafted', 'built', 'stoked', 'smelted', 'brought', 'helped'].includes(deed.kind);

/** Hinweis im Ereignisband, `null` = nichts zu sagen. */
export function deedHint(deed: Deed): string | null {
  if (deed.kind === 'bagFull') return 'Dein Beutel ist zu voll. Schütte etwas aus oder leg in der Werkstatt etwas ab.';
  if (deed.kind === 'felled' || deed.kind === 'wildFelled') return `${deed.wood} Holz${deed.saplings > 0 ? ` und ${deed.saplings} ${deed.saplings === 1 ? 'Setzling' : 'Setzlinge'}` : ''} im Beutel.`;
  if (deed.kind === 'dropped') return `${deed.wares} ${WARES[deed.ware]!.name} ${deed.wares === 1 ? 'liegt' : 'liegen'} neben dir und ${deed.wares === 1 ? 'bleibt' : 'bleiben'} ${HEAP_DAYS} Tage da.`;
  if (deed.kind === 'picked') return `${deed.wares} ${WARES[deed.ware]!.name} aufgehoben.${deed.left > 0 ? ` ${deed.left} ${deed.left === 1 ? 'passt' : 'passen'} nicht mehr in den Beutel.` : ''}`;
  if (deed.kind === 'discarded') return `${deed.wares} ${WARES[deed.ware]!.name} weggeworfen.`;
  if (deed.kind === 'heapsFull') return 'Es liegt schon zu viel am Boden. Heb erst etwas auf.';
  if (deed.kind === 'crafted') return `${deed.upgrade.name} fertig! ${deed.upgrade.text}`;
  if (deed.kind === 'built') return `${BUILDINGS[deed.station].name} steht! ${BUILDINGS[deed.station].text}`;
  if (deed.kind === 'noRoom') return deed.reason === 'steep' ? 'Hier ist es zu schief. Grabe den Boden erst eben.' : 'Vor dir ist kein Platz. Dreh dich um oder geh ein Stück weiter.';
  if (deed.kind === 'stoked') return `Der Ofen brennt und schmilzt ${deed.iron} Eisen.`;
  if (deed.kind === 'smelted') return `${deed.iron} Eisen im Beutel.`;
  if (deed.kind === 'brought') return `${deed.wares} ${deed.wares === 1 ? 'Ware' : 'Waren'} abgegeben.`;
  if (deed.kind === 'helped') return `Geschafft: ${deed.title}!`;
  if (deed.kind !== 'refused') return null;
  switch (deed.reason) {
    case 'far': return 'Das ist zu weit weg. Geh näher heran.';
    case 'kept': return 'Hier geht es nicht.';
    case 'empty': return 'Davon hast du nichts im Beutel.';
    case 'bounds': return 'Hier endet die Grube.';
    case 'tree': return 'Hier steht ein Baum. Fälle ihn zuerst.';
    case 'hard': return 'Dieses Erz ist zu hart für die Hände. Baue erst eine Steinhacke.';
    case 'job': return 'Das hast du für jemanden gebaut. Es bleibt, wie es ist.';
    case 'rail': return RAIL_KEEPS;
    case 'station': return 'Hier steht schon etwas. Wegräumen kannst du es in der Werkstatt.';
    case 'floor': return 'Hier geht es nicht tiefer.';
    case 'cleared': return 'Hier ist alles abgetragen. Geh ein Stück weiter in den Berg hinein.';
    case 'shared': return 'An diesem Berg graben alle. Schütten kannst du nur am eigenen Hang.';
    case 'offline': return 'Der Berg ist gerade nicht erreichbar.';
    case 'taken': return 'Hier wächst schon etwas.';
    case 'plot': return 'Hier ist ein Bauplatz der Fabrik. Von Hand gräbst du nur daneben.';
  }
}
