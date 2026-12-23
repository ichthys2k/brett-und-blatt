import type { ItemPart, ItemTileRect } from '@brett-und-blatt/welt3d';
import { BLOCK_ATLAS_TILES, computeBlockAtlasLayout, getBlockTileUv, getVoxelBlockDef, shapeBoxes } from '@brett-und-blatt/welt3d/light';
import { HAND_PARTS, handParts } from './hand';
import { KLOETZCHEN_ITEMS } from './hud';
import { ITEM_BLOCK, isToolKey, type ItemKey } from './kreislauf';
import { TOOL_TIER_COLORS, isGearKey } from './werkzeug';

/*
 * Modelle der Beute am Boden: reine Daten ohne three, React und DOM, gezeichnet von `WorldItemsFx`. Blöcke liegen als
 * kleine Würfel (oder in ihrer Form) mit ihrer echten Kachel da, Werkzeuge und Ausrüstung mit denselben Quadern wie in der
 * Hand (`hand.ts`), alles Übrige aus wenigen einfarbigen Quadern. Maße in Blöcken, Mitte im Ursprung.
 */

/** Kantenlänge eines liegenden Blocks. */
const BLOCK_SIZE = 0.3;
/** Werkzeuge stehen aufrecht und sind höchstens so groß. */
const TOOL_SIZE = 0.52;
const WOOD = '#8a5a2c';

const ATLAS = computeBlockAtlasLayout(BLOCK_ATLAS_TILES);
const rectOf = (tile: string): ItemTileRect => {
  const t = getBlockTileUv(ATLAS, tile);
  return [t.u0, t.v0, t.u1 - t.u0, t.v1 - t.v0];
};

type Rgb = readonly [number, number, number];
/** `#rrggbb` in linearen Anteilen (der Shader wandelt am Ende zurück). */
function linear(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  const one = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return [one(((n >> 16) & 255) / 255), one(((n >> 8) & 255) / 255), one((n & 255) / 255)];
}

function blockModel(blockId: number): ItemPart[] {
  const def = getVoxelBlockDef(blockId);
  const boxes = shapeBoxes(def.shape ?? 'cube', 0);
  // Flache Formen (Tür, Falltür, Halbstufe) mittig, sonst drehten sie sich um den Rand.
  const middle = [0, 1, 2].map((i) => (Math.min(...boxes.map((b) => b.min[i]!)) + Math.max(...boxes.map((b) => b.max[i]!))) / 2);
  return boxes.map((b) => {
    const size: Rgb = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
    return {
      pos: middle.map((m, i) => ((b.min[i]! + b.max[i]!) / 2 - m) * BLOCK_SIZE) as unknown as Rgb,
      size: size.map((s) => s * BLOCK_SIZE) as unknown as Rgb,
      cut: size,
      color: def.tint,
      topColor: def.topTint ?? def.tint,
      side: rectOf(def.sideTile ?? def.tile),
      top: rectOf(def.topTile ?? def.tile),
    };
  });
}

/** Einfarbiger Quader: Mitte, Maße, Farbe. */
type Box = readonly [x: number, y: number, z: number, w: number, h: number, d: number, color: string];

const SMALL: Readonly<Partial<Record<ItemKey, readonly Box[]>>> = {
  zweig: [[0, 0, 0, 0.05, 0.42, 0.05, '#7a5230'], [0.07, 0.07, 0, 0.12, 0.04, 0.04, '#7a5230'], [-0.06, 0.15, 0, 0.1, 0.04, 0.04, '#8a6238'], [0.14, 0.11, 0, 0.07, 0.07, 0.03, '#4f8f3a']],
  beere: [[0, 0, 0, 0.17, 0.16, 0.17, '#b8324a'], [0.13, -0.03, 0.07, 0.12, 0.12, 0.12, '#cf4560'], [0, 0.1, 0, 0.04, 0.06, 0.04, '#4f8f3a'], [0.05, 0.13, 0, 0.12, 0.03, 0.07, '#5fa347']],
  broesel: [[0, -0.05, 0, 0.12, 0.1, 0.12, '#e8bd78'], [0.12, -0.07, 0.05, 0.07, 0.06, 0.07, '#d9a65c'], [-0.1, -0.07, 0.07, 0.08, 0.07, 0.08, '#f0cd92'], [-0.03, -0.07, -0.12, 0.07, 0.06, 0.07, '#d9a65c']],
  gebaeck: [[0, -0.03, 0, 0.3, 0.12, 0.24, '#c98a3c'], [0, 0.05, 0, 0.22, 0.06, 0.16, '#dda255'], [-0.05, 0.09, 0.02, 0.06, 0.04, 0.06, '#b8324a'], [0.06, 0.09, -0.02, 0.06, 0.04, 0.06, '#b8324a']],
  brezel: [[0, -0.03, 0, 0.2, 0.1, 0.2, '#c98a3c'], [0.13, -0.03, 0, 0.1, 0.08, 0.1, '#b87830'], [-0.13, -0.03, 0, 0.1, 0.08, 0.1, '#b87830'], [0, -0.03, 0.13, 0.1, 0.08, 0.1, '#b87830'], [0, -0.03, -0.13, 0.1, 0.08, 0.1, '#b87830'], [0, 0.04, 0, 0.1, 0.05, 0.1, '#e3b06a']],
  pfeil: [[0, 0, 0, 0.03, 0.44, 0.03, '#a57a48'], [0, 0.24, 0, 0.08, 0.08, 0.04, '#8e949b'], [0, -0.18, 0, 0.12, 0.1, 0.02, '#f3f0e6'], [0, -0.18, 0, 0.02, 0.1, 0.12, '#f3f0e6']],
  eimer: [[0, 0, -0.12, 0.26, 0.26, 0.03, '#9aa3ad'], [0, 0, 0.12, 0.26, 0.26, 0.03, '#9aa3ad'], [-0.12, 0, 0, 0.03, 0.26, 0.24, '#8a939d'], [0.12, 0, 0, 0.03, 0.26, 0.24, '#8a939d'], [0, -0.12, 0, 0.24, 0.03, 0.24, '#6f7780']],
  'andenken-ofen': [[0, 0, 0, 0.3, 0.3, 0.26, '#a8583c'], [0, -0.05, 0.13, 0.16, 0.12, 0.02, '#ffb347'], [0.08, 0.2, -0.05, 0.08, 0.12, 0.08, '#7f3f2a']],
  'andenken-wuerfel': [[0, 0, 0, 0.28, 0.28, 0.28, '#ffcf4a'], ...([-0.07, 0.07] as const).flatMap((x) => ([-0.08, 0, 0.08] as const).map((y): Box => [x, y, 0.14, 0.05, 0.05, 0.02, '#5a3c10']))],
  'andenken-krone': [[0, -0.05, 0, 0.3, 0.12, 0.3, '#5f5088'], [-0.12, 0.08, -0.12, 0.06, 0.14, 0.06, '#7a69a8'], [0.12, 0.08, -0.12, 0.06, 0.14, 0.06, '#7a69a8'], [-0.12, 0.08, 0.12, 0.06, 0.14, 0.06, '#7a69a8'], [0.12, 0.08, 0.12, 0.06, 0.14, 0.06, '#7a69a8'], [0, -0.04, 0.15, 0.07, 0.07, 0.02, '#ffcf4a']],
};

const boxesOf = (list: readonly Box[]): ItemPart[] => list.map(([x, y, z, w, h, d, color]) => ({ pos: [x, y, z], size: [w, h, d], color: linear(color) }));

/** Handmodell aufgerichtet: Der Kopf (dort −z) zeigt nach oben, das Ganze ist auf `TOOL_SIZE` verkleinert und mittig. */
function toolModel(item: Parameters<typeof handParts>[0]): ItemPart[] {
  const { kind, tier } = handParts(item);
  const parts = HAND_PARTS[kind];
  // Bogen und Schild stehen in der Hand schon aufrecht.
  const upright = kind === 'bogen' || kind === 'schutzschild';
  const boxes = parts.map(([x, y, z, w, h, d, head]) => ({ c: upright ? [x, y, z] : [x, -z, y], s: upright ? [w, h, d] : [w, d, h], color: linear(head ? TOOL_TIER_COLORS[tier] : WOOD) }));
  const lo = [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.c[i]! - b.s[i]! / 2)));
  const hi = [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.c[i]! + b.s[i]! / 2)));
  const k = TOOL_SIZE / Math.max(...hi.map((v, i) => v - lo[i]!));
  return boxes.map((b) => ({ pos: b.c.map((v, i) => (v - (lo[i]! + hi[i]!) / 2) * k) as unknown as Rgb, size: b.s.map((v) => v * k) as unknown as Rgb, color: b.color }));
}

function build(item: string): ItemPart[] {
  const block = ITEM_BLOCK[item as ItemKey];
  if (block !== undefined) return blockModel(block);
  if (isToolKey(item) || isGearKey(item)) return toolModel(item);
  if (item === 'eimer-wasser') return boxesOf([...SMALL.eimer!, [0, 0.08, 0, 0.21, 0.03, 0.21, '#3f90ea']]);
  const small = SMALL[item as ItemKey];
  if (small) return boxesOf(small);
  // Unbekannte Art (neuere Fassung im selben Raum): schlichter Würfel in der Farbe ihres Zeichens.
  const icon = KLOETZCHEN_ITEMS.find((i) => i.id === item)?.icon;
  return boxesOf([[0, 0, 0, BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE, icon?.kind === 'swatch' ? icon.color : '#8a6a48']]);
}

const cache = new Map<string, readonly ItemPart[]>();
/** Modell einer Art am Boden (einmal gebaut, dann geteilt). */
export function groundModel(item: string): readonly ItemPart[] {
  let model = cache.get(item);
  if (!model) cache.set(item, (model = build(item)));
  return model;
}
