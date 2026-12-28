/**
 * Bedienung und Anzeige beim Graben als Daten für `packages/hud`. Die Welt nimmt Aktionen, Modus, Leiste und Behälter in ihre
 * eigene `HudSpec` auf; `DIG_HUD` ist dieselbe Belegung als ganzes HUD für die Probe.
 *
 * Gehalten wird überall gleich: Linksklick, F, RT, Daumenknopf oder ein ruhender Finger auf dem Boden graben; Rechtsklick, R, LT
 * oder der zweite Daumenknopf schütten den gewählten Stoff. Gewählt wird mit 1 bis 6, LB/RB oder durch Antippen.
 */
import { MATERIALS, toWares } from '@brett-und-blatt/gelaende';
import type { ActionDef, Container, ContainerDef, Hotbar, HudMode, HudSpec, ItemDef, RecipeDef } from '@brett-und-blatt/hud/light';
import type { Bag, Gear } from '@brett-und-blatt/werkort';
import { BAG_WARES, carriedUnits } from './carry';
import type { Deed } from './deeds';
import { UPGRADES, nextUpgrade, upgradeState, waresOf, type Upgrade } from './tools';
import type { Choice } from './work';

export const BAG_CONTAINER = 'beutel';

/** Farbe je Stoff (`Material.key`) für Leiste, Brocken und Boden ohne Bildtextur. */
export const MATERIAL_COLORS: Readonly<Record<string, string>> = {
  soil: '#7b5a3a', clay: '#b0683f', 'river-sand': '#e2c27c', limestone: '#d3ccb6', 'oil-shale': '#4f5257', 'bog-iron': '#8c4a2c',
};

/** Ein Platz je Stoff in fester Reihenfolge, damit Ziffern und Finger ihn immer am selben Ort finden. */
export const DIG_ITEMS: readonly ItemDef[] = MATERIALS.map(({ key, name, ware }) => ({
  id: key,
  name,
  text: ware === null ? 'Zum Aufschütten und Ebnen.' : 'Rohstoff, auch zum Aufschütten.',
  category: 'stoffe',
  icon: { kind: 'swatch', color: MATERIAL_COLORS[key]! },
  maxStack: BAG_WARES,
}));

export const DIG_ACTIONS: readonly ActionDef[] = [
  { id: 'use', label: 'Graben', verb: 'Graben', icon: { kind: 'glyph', name: 'werkzeug' }, group: 'use', worldInput: 'primary', hold: true },
  { id: 'secondary', label: 'Schütten', verb: 'Schütten', icon: { kind: 'glyph', name: 'pfeil-runter' }, group: 'build', worldInput: 'secondary', hold: true },
];

export const DIG_BAG: ContainerDef = { id: BAG_CONTAINER, label: 'Beutel', form: 'pouch', size: 0, authority: 'host' };

export const DIG_HOTBAR: Hotbar = {
  id: 'stoffe',
  label: 'Was du ausschüttest',
  slots: MATERIALS.map(({ key }) => ({ kind: 'item', item: key })),
  counts: [BAG_CONTAINER],
  editable: false,
};

export const DIG_MODE: HudMode = {
  id: 'graben', label: 'Graben', hotbar: DIG_HOTBAR.id, touchActions: ['jump', 'use', 'secondary'], pointer: 'free', crosshair: 'none', dpad: 'hud',
};

export const DIG_HUD: HudSpec = {
  world: 'graben',
  items: DIG_ITEMS,
  categories: [{ id: 'stoffe', label: 'Stoffe' }],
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

/** Der Beutel, wie ihn die Leiste zählt: ganze Waren je Stoff. Der Rest darunter bleibt im Beutel und lässt sich ausschütten. */
export const bagContainer = (bag: Bag, owner: string): Container => ({
  id: BAG_CONTAINER,
  form: 'pouch',
  slots: bag.materials.flatMap(([id, units]) => {
    const count = toWares(units).wares;
    return count > 0 ? [{ item: MATERIALS.find((m) => m.id === id)!.key, count }] : [];
  }),
  owner: { kind: 'player', id: owner },
  authority: 'host',
  rev: 0,
});

/** Balken „Beutel“ in ganzen Waren; voll zeigt er erst, wenn wirklich nichts mehr hineinpasst. */
export const bagBar = (bag: Bag): { id: string; label: string; value: number; max: number } =>
  ({ id: BAG_CONTAINER, label: 'Beutel', value: Math.min(BAG_WARES, toWares(carriedUnits(bag)).wares), max: BAG_WARES });

/** Letzter Platz der Leiste, wo es Wald gibt. */
const SAPLING_SLOT = MATERIALS.length;

export const choiceAt = (slot: number, forest: boolean): Choice | null => MATERIALS[slot]?.id ?? (forest && slot === SAPLING_SLOT ? 'sapling' : null);
export const slotOf = (choice: Choice): number => (choice === 'sapling' ? SAPLING_SLOT : MATERIALS.findIndex((m) => m.id === choice));

// Mit Wald: Setzlinge in der Leiste, Holz im Beutel, Werkzeuge zum Bauen.

const SAPLING = 'setzling';
const TOOL_ICONS = { axe: 'axt', hoe: 'spitzhacke' } as const;

export const FOREST_ITEMS: readonly ItemDef[] = [
  ...DIG_ITEMS,
  { id: SAPLING, name: 'Setzling', plural: 'Setzlinge', text: 'Daraus wächst ein neuer Baum.', category: 'wald', icon: { kind: 'glyph', name: 'keimling' }, maxStack: 999 },
  { id: 'wood', name: 'Holz', text: 'Vom gefällten Baum.', category: 'wald', icon: { kind: 'item', name: 'holz' }, maxStack: BAG_WARES },
  { id: 'iron', name: 'Eisen', text: 'Entsteht im Ofen aus Bohnerz.', category: 'wald', icon: { kind: 'item', name: 'barren' }, maxStack: BAG_WARES },
  ...UPGRADES.map(({ id, name, text, tool }): ItemDef => ({ id, name, text, category: 'werkzeug', icon: { kind: 'item', name: TOOL_ICONS[tool] }, maxStack: 1 })),
];

export const FOREST_CATEGORIES = [{ id: 'stoffe', label: 'Stoffe' }, { id: 'wald', label: 'Wald' }, { id: 'werkzeug', label: 'Werkzeuge' }] as const;

export const FOREST_HOTBAR: Hotbar = { ...DIG_HOTBAR, slots: [...DIG_HOTBAR.slots, { kind: 'item', item: SAPLING }] };

/** Knopf und Taste für das Fenster „Werkzeuge“. */
export const TOOLS_ACTION: ActionDef = { id: 'bag', label: 'Werkzeuge', verb: 'Werkzeuge', icon: { kind: 'glyph', name: 'werkzeug' }, group: 'inventory' };

/** Beutel samt Holz und Setzlingen für die Leiste. */
export const forestContainer = (bag: Bag, gear: Gear, owner: string): Container => {
  const base = bagContainer(bag, owner);
  const saplings = gear.saplings.reduce((sum, [, n]) => sum + n, 0);
  return { ...base, slots: [...base.slots, ...(saplings > 0 ? [{ item: SAPLING, count: saplings }] : [])] };
};

/** Die Werkzeuge als Rezepte fürs Rezeptbuch. Eine Stufe erscheint erst, wenn die davor gebaut ist. */
export const toolRecipes = (bag: Bag, gear: Gear): RecipeDef[] =>
  UPGRADES.filter((u) => !['before', 'owned'].includes(upgradeState(u, bag, gear))).map(({ id, name, needs }) => ({
    id, name, needs: needs.map(({ key, count }) => ({ item: key, count })), makes: [{ item: id, count: 1 }],
  }));

export const upgradeOf = (id: string): Upgrade | null => UPGRADES.find((u) => u.id === id) ?? null;

/** Warum es noch nicht geht, in Worten; `null` = es geht. */
export function upgradeBlocker(upgrade: Upgrade, bag: Bag): string | null {
  const missing = upgrade.needs.map(({ key, name, count }) => ({ key, name, lack: count - waresOf(bag, key) })).filter(({ lack }) => lack > 0);
  if (missing.length === 0) return null;
  const list = `Es ${missing.length === 1 && missing[0]!.lack === 1 ? 'fehlt' : 'fehlen'} ${missing.map(({ name, lack }) => `${lack} ${name}`).join(' und ')}.`;
  return missing.some(({ key }) => key === 'iron') ? `${list} Eisen gibt es erst mit dem Ofen.` : list;
}

/** Ein Ziel nach dem anderen, bis beide Steinwerkzeuge da sind; danach `null`. */
export function toolGoal(bag: Bag, gear: Gear): { title: string; lines: { label: string; have: number; need: number }[]; note: string } | null {
  const next = nextUpgrade(gear);
  if (!next) return null;
  const lines = next.needs.map(({ key, name, count }) => ({ label: name, have: waresOf(bag, key), need: count }));
  const note = !lines.every((l) => l.have >= l.need)
    ? lines[0]!.have < lines[0]!.need ? 'Fälle einen Baum' : 'Grabe an den Felsen'
    : 'Öffne „Werkzeuge“';
  return { title: `Baue eine ${next.name}`, lines, note };
}

export const woodOf = (bag: Bag): number => waresOf(bag, 'wood');

/** Hinweis im Ereignisband, `null` = nichts zu sagen. */
export function deedHint(deed: Deed): string | null {
  if (deed.kind === 'bagFull') return 'Dein Beutel ist zu voll. Schütte etwas aus.';
  if (deed.kind === 'felled') return `${deed.wood} Holz${deed.saplings > 0 ? ` und ${deed.saplings} ${deed.saplings === 1 ? 'Setzling' : 'Setzlinge'}` : ''} im Beutel.`;
  if (deed.kind === 'crafted') return `${deed.upgrade.name} fertig! ${deed.upgrade.text}`;
  if (deed.kind !== 'refused') return null;
  switch (deed.reason) {
    case 'far': return 'Das ist zu weit weg. Geh näher heran.';
    case 'kept': return 'Hier geht es nicht.';
    case 'empty': return 'Davon hast du nichts im Beutel.';
    case 'bounds': return 'Hier endet die Grube.';
    case 'tree': return 'Hier steht ein Baum. Fälle ihn zuerst.';
    case 'taken': return 'Hier wächst schon etwas.';
  }
}
