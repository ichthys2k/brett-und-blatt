/**
 * Bedienung und Anzeige beim Graben als Daten für `packages/hud`. Die Welt nimmt Aktionen, Modus, Leiste und Behälter in ihre
 * eigene `HudSpec` auf; `DIG_HUD` ist dieselbe Belegung als ganzes HUD für die Probe.
 *
 * Gehalten wird überall gleich: Linksklick, F, RT, Daumenknopf oder ein ruhender Finger auf dem Boden graben; Rechtsklick, R, LT
 * oder der zweite Daumenknopf schütten den gewählten Stoff. Gewählt wird mit 1 bis 6, LB/RB oder durch Antippen.
 */
import { MATERIALS, toWares, type MaterialId } from '@brett-und-blatt/gelaende';
import type { ActionDef, Container, ContainerDef, Hotbar, HudMode, HudSpec, ItemDef } from '@brett-und-blatt/hud/light';
import type { Bag } from '@brett-und-blatt/werkort';
import { BAG_WARES, carriedUnits } from './carry';
import type { Deed } from './deeds';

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

export const materialAt = (slot: number): MaterialId | null => MATERIALS[slot]?.id ?? null;
export const slotOf = (material: MaterialId): number => MATERIALS.findIndex((m) => m.id === material);

/** Hinweis im Ereignisband, `null` = nichts zu sagen. */
export function deedHint(deed: Deed): string | null {
  if (deed.kind === 'bagFull') return 'Dein Beutel ist voll. Schütte etwas aus.';
  if (deed.kind !== 'refused') return null;
  switch (deed.reason) {
    case 'far': return 'Das ist zu weit weg. Geh näher heran.';
    case 'kept': return 'Hier geht es nicht.';
    case 'empty': return 'Davon hast du nichts im Beutel.';
    case 'bounds': return 'Hier endet die Grube.';
  }
}
