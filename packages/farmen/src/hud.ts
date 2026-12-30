/**
 * Bedienung als Daten für `packages/hud`: Zaun, Tor und Hacke liegen als Werkzeuge in derselben Leiste wie die Stoffe. Ist eines
 * gewählt, setzt die Haupthandlung (Linksklick, F, RT, Daumenknopf, ruhender Finger) und die zweite nimmt weg. Beim Halten und Weitergehen
 * entsteht eine Reihe. Die Hacke lockert den Boden, sät gleich und erntet, was reif ist; welche Saat, wählt man durch erneutes
 * Wählen der Hacke (mehr als neun Plätze hat keine Leiste).
 */
import type { ActionDef, Hotbar, HudSpec } from '@brett-und-blatt/hud/light';
import type { Piece } from './cells';
import { CROPS, type CropKind } from './crops';

/** Was das dritte Werkzeug gerade tut: eine Saat säen oder etwas aufstellen. Durch erneutes Wählen geht es reihum. */
export type HoeChoice = CropKind | 'well' | 'hive';
export const HOE_CHOICES: readonly HoeChoice[] = [...(Object.keys(CROPS) as CropKind[]), 'well', 'hive'];
export const hoeLabel = (choice: HoeChoice): string => (choice === 'well' ? 'Brunnen' : choice === 'hive' ? 'Bienenkorb' : `Hacke: ${CROPS[choice]}`);

export interface FarmTool {
  id: string;
  piece: Piece;
  label: string;
}

export const FARM_TOOLS: readonly FarmTool[] = [
  { id: 'zaun', piece: 'fence', label: 'Zaun' },
  { id: 'tor', piece: 'gate', label: 'Tor' },
  { id: 'hacke', piece: 'field', label: 'Hacke' },
];

const ICONS: Record<Piece, ActionDef['icon']> = {
  fence: { kind: 'swatch', color: '#a9793f' },
  gate: { kind: 'swatch', color: '#6d4423' },
  field: { kind: 'glyph', name: 'werkzeug' },
  well: { kind: 'swatch', color: '#4f8fd0' },
  hive: { kind: 'swatch', color: '#f2b51d' },
};

/** Hängt die drei Werkzeuge an die erste Leiste. `holding`: Eines ist gewählt, die beiden Handlungen heißen dann anders. */
export function withFarm(base: HudSpec, holding = false, choice: HoeChoice = 'grain'): HudSpec {
  const [first, ...rest] = base.hotbars;
  const hotbar: Hotbar = { ...first!, label: 'Stoffe und Werkzeuge', slots: [...first!.slots, ...FARM_TOOLS.map((t) => ({ kind: 'action', action: t.id }) as const)] };
  const names: Readonly<Record<string, string>> = holding ? { use: 'Setzen', secondary: 'Wegnehmen' } : {};
  const actions: ActionDef[] = [
    ...base.actions.map((a) => (names[a.id] ? { ...a, label: names[a.id]!, verb: names[a.id]! } : a)),
    ...FARM_TOOLS.map((t): ActionDef => {
      const label = t.piece === 'field' ? hoeLabel(choice) : t.label;
      return { id: t.id, label, verb: label, icon: ICONS[t.piece], group: 'build' };
    }),
  ];
  return { ...base, hotbars: [hotbar, ...rest], actions };
}
