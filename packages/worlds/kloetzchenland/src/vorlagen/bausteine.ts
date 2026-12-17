import {
  BLOCK_BRICK, BLOCK_COBBLE, BLOCK_DIRT, BLOCK_DUNKELHOLZ, BLOCK_EIS, BLOCK_GLASS, BLOCK_GRASS, BLOCK_HALF_TIMBER,
  BLOCK_LANTERN, BLOCK_LEAF, BLOCK_LEHM, BLOCK_MARMOR, BLOCK_MOOS, BLOCK_ORE, BLOCK_PLANKS, BLOCK_ROOF, BLOCK_SAND,
  BLOCK_SIGN, BLOCK_SNOW, BLOCK_STONE, BLOCK_STROH, BLOCK_WATER, BLOCK_WOLLE_BLAU, BLOCK_WOLLE_GELB,
  BLOCK_WOLLE_GRUEN, BLOCK_WOLLE_LILA, BLOCK_WOLLE_ORANGE, BLOCK_WOLLE_ROT, BLOCK_WOLLE_SCHWARZ, BLOCK_WOLLE_WEISS,
  BLOCK_WOOD,
} from '@brett-und-blatt/welt3d/light';

/** Kurznamen der Blöcke für die Vorlagen. */
export const B = {
  gras: BLOCK_GRASS, erde: BLOCK_DIRT, stein: BLOCK_STONE, holz: BLOCK_WOOD, pflaster: BLOCK_COBBLE,
  fachwerk: BLOCK_HALF_TIMBER, dach: BLOCK_ROOF, wasser: BLOCK_WATER, laub: BLOCK_LEAF, sand: BLOCK_SAND,
  schnee: BLOCK_SNOW, planken: BLOCK_PLANKS, ziegel: BLOCK_BRICK, glas: BLOCK_GLASS, erz: BLOCK_ORE,
  laterne: BLOCK_LANTERN, schild: BLOCK_SIGN, stroh: BLOCK_STROH, dunkelholz: BLOCK_DUNKELHOLZ, marmor: BLOCK_MARMOR,
  lehm: BLOCK_LEHM, moos: BLOCK_MOOS, eis: BLOCK_EIS,
  weiss: BLOCK_WOLLE_WEISS, rot: BLOCK_WOLLE_ROT, blau: BLOCK_WOLLE_BLAU, gelb: BLOCK_WOLLE_GELB,
  gruen: BLOCK_WOLLE_GRUEN, schwarz: BLOCK_WOLLE_SCHWARZ, orange: BLOCK_WOLLE_ORANGE, lila: BLOCK_WOLLE_LILA,
} as const;

/** Die acht Wollfarben mit Namen, für Farbvarianten. */
export const FARBEN: readonly (readonly [name: string, block: number])[] = [
  ['weiß', B.weiss], ['rot', B.rot], ['blau', B.blau], ['gelb', B.gelb],
  ['grün', B.gruen], ['schwarz', B.schwarz], ['orange', B.orange], ['lila', B.lila],
];
