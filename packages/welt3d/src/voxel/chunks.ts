import { CHUNK_SIZE, CHUNK_VOLUME, type ChunkCoord, type ChunkData } from '../light/types';
import type { BlockAtlasTileId } from './atlas';
import { hashVoxelSeed } from './generators';
import { terrainForSeed } from './terrain';
import { gen2Column, terrainShift, type Gen2Column, type VoxelBiome, type VoxelGeneratorVersion } from './biome';
import { applyDungeons } from './dungeons';
import { applyHoehlen } from './hoehlen';
import { applyStrukturen, strukturBedeckt } from './strukturen';

/*
 * Voxel-Chunk-Verwaltung & deterministischer Seed-Terrain-Generator (#1611, W8 #1620).
 * 16×16×16-Chunks als `Uint8Array`, strikt frei von `three`, React und DOM (`./light`).
 */

export const VOXEL_MIN_CX = -1;
export const VOXEL_MAX_CX = 1;
export const VOXEL_MIN_CY = 0;
/** Höchste Chunk-Ebene (Welthöhe 48 Blöcke seit Welten-Ausbau 3.W2; vorher 1 = 32 Blöcke). */
export const VOXEL_MAX_CY = 2;
export const VOXEL_MIN_CZ = -1;
export const VOXEL_MAX_CZ = 1;

export const VOXEL_MIN_X = VOXEL_MIN_CX * CHUNK_SIZE; // -16
export const VOXEL_MAX_X = (VOXEL_MAX_CX + 1) * CHUNK_SIZE; // 32 (exklusiv)
export const VOXEL_MIN_Y = VOXEL_MIN_CY * CHUNK_SIZE; // 0
export const VOXEL_MAX_Y = (VOXEL_MAX_CY + 1) * CHUNK_SIZE; // 48 (exklusiv)
/**
 * Obergrenze (exklusiv) für alle Entscheidungen des Generators (Haus- und Strukturplätze). Sie bleibt bei 32, auch seit die Welt
 * 48 Blöcke hoch ist: so erzeugt jede gespeicherte Welt dasselbe Gelände wie vorher, die dritte Ebene ist Bauraum über dem Land.
 */
export const VOXEL_GEN_MAX_Y = 32;
export const VOXEL_MIN_CZ_BLOCK = VOXEL_MIN_CZ * CHUNK_SIZE; // -16
export const VOXEL_MAX_Z = (VOXEL_MAX_CZ + 1) * CHUNK_SIZE; // 32 (exklusiv)

export const VOXEL_WATER_LEVEL = 7;
/** Ab dieser Oberflächenhöhe liegt Schnee auf den Gipfeln. */
export const VOXEL_SNOW_LEVEL = 13;

export const BLOCK_AIR = 0;
export const BLOCK_GRASS = 1;
export const BLOCK_DIRT = 2;
export const BLOCK_STONE = 3;
export const BLOCK_WOOD = 4;
export const BLOCK_COBBLE = 5;
export const BLOCK_HALF_TIMBER = 6;
export const BLOCK_ROOF = 7;
export const BLOCK_WATER = 8;
export const BLOCK_LEAF = 9;
export const BLOCK_SAND = 10;
export const BLOCK_SNOW = 11;
export const BLOCK_PLANKS = 12;
export const BLOCK_BRICK = 13;
export const BLOCK_GLASS = 14;
export const BLOCK_ORE = 15;
export const BLOCK_TABLE = 16;
export const BLOCK_LANTERN = 17;
export const BLOCK_SIGN = 18;
export const BLOCK_WOLLE_WEISS = 19;
export const BLOCK_WOLLE_ROT = 20;
export const BLOCK_WOLLE_BLAU = 21;
export const BLOCK_WOLLE_GELB = 22;
export const BLOCK_WOLLE_GRUEN = 23;
export const BLOCK_WOLLE_SCHWARZ = 24;
export const BLOCK_WOLLE_ORANGE = 25;
export const BLOCK_WOLLE_LILA = 26;
export const BLOCK_STROH = 27;
export const BLOCK_DUNKELHOLZ = 28;
export const BLOCK_MARMOR = 29;
export const BLOCK_LEHM = 30;
export const BLOCK_MOOS = 31;
export const BLOCK_EIS = 32;
/** Bewegungs-Blöcke (Welten M7): Sprungpilz, Förderbänder (Laufrichtung auf der Oberseite) und Leiter. */
export const BLOCK_PILZ = 33;
export const BLOCK_BAND_OST = 34; // +X
export const BLOCK_BAND_WEST = 35; // -X
export const BLOCK_BAND_SUED = 36; // +Z
export const BLOCK_BAND_NORD = 37; // -Z
export const BLOCK_LEITER = 38;
/** Werkbank (Welten-Ausbau 3.D, #1841): Station für Werkzeug-Rezepte und Reparatur. */
export const BLOCK_WERKBANK = 39;
/** Leuchtblöcke (Welten-Ausbau 3.A, #1842): Leuchtstein (Licht 15) und Glühpilz (Licht 8). */
export const BLOCK_LEUCHTSTEIN = 40;
export const BLOCK_GLUEHPILZ = 41;
/** Blockformen (Welten-Ausbau 3.C, #1843): je Form und Material eine Kennung, Ausrichtung und Zustand im `meta`. */
export const BLOCK_HALBSTUFE_PLANKEN = 42;
export const BLOCK_TREPPE_PLANKEN = 43;
export const BLOCK_HALBSTUFE_PFLASTER = 44;
export const BLOCK_TREPPE_PFLASTER = 45;
export const BLOCK_HALBSTUFE_DUNKELHOLZ = 46;
export const BLOCK_TREPPE_DUNKELHOLZ = 47;
export const BLOCK_HALBSTUFE_BACKSTEIN = 48;
export const BLOCK_TREPPE_BACKSTEIN = 49;
export const BLOCK_ZAUN_HOLZ = 50;
export const BLOCK_ZAUNTOR_HOLZ = 51;
export const BLOCK_TUER_HOLZ = 52;
export const BLOCK_FALLTUER_HOLZ = 53;
/** Kiste (Welten-Ausbau 3.C, #1843): ganzer Block mit Inhalt (9 Plätze), den die Welt in einer eigenen Liste hält; kein Zustand im `meta`. */
export const BLOCK_KISTE = 54;
/** Kaktus (Welten-Ausbau 3.F, #1847): wächst in der Wüste der Generator-Version 2; tut niemandem weh. */
export const BLOCK_KAKTUS = 55;
/** Kerzenblock (Welten-Ausbau 3.W2): kleine, warme Lichtquelle (Licht 10), mit der Kachel „schnee“ gelblich getönt. */
export const BLOCK_KERZE = 56;
/**
 * Schild (Welten-Ausbau 3.W2): der Zustand im `meta` wählt einen Textbaustein aus einer festen Liste (0 = leer, n = Baustein n − 1);
 * nie Freitext. Die Liste liegt in der Welt (Klötzchenland: `schilder.ts`), hier steht nur der Block.
 */
export const BLOCK_SCHILD = 57;
/** Öfen (#1802): Brennofen und Backofen; Aufträge hält die Welt außerhalb der Chunks, kein Zustand im `meta`. */
export const BLOCK_BRENNOFEN = 58;
export const BLOCK_BACKOFEN = 59;

/** Block-Kennung (0 = Luft); gültig sind die Einträge von `VOXEL_BLOCK_DEFS`. */
export type VoxelBlockId = number;

export type VoxelFaceDir = 0 | 1 | 2 | 3 | 4 | 5; // +X, -X, +Y, -Y, +Z, -Z

/**
 * Form eines Blocks (#1843): `cube` ist der ganze Würfel (Standard). Die übrigen bestehen aus Teilquadern (`shapes.ts`),
 * laufen im Mesher durch einen eigenen Durchgang und zählen als nicht undurchsichtig (Licht geht hindurch).
 */
export type VoxelShape = 'cube' | 'slab' | 'stairs' | 'fence' | 'gate' | 'door' | 'trapdoor';

export interface VoxelBlockDef {
  id: VoxelBlockId;
  key: string;
  name: string;
  tile: BlockAtlasTileId;
  topTile?: BlockAtlasTileId;
  sideTile?: BlockAtlasTileId;
  bottomTile?: BlockAtlasTileId;
  tint: readonly [number, number, number];
  topTint?: readonly [number, number, number];
  handColor: string;
  solid: boolean;
  liquid: boolean;
  opaque: boolean;
  placeable: boolean;
  /** Oberflächen-Eigenschaft beim Daraufstehen (gleiche Form wie `SurfaceProps` der Charakterphysik). */
  surface?: VoxelSurface;
  /** Kletterbar (Leiter): wer seitlich davor steht und nach vorn steuert, steigt hoch. */
  climbable?: boolean;
  /** Eigenes Licht 0..15 (Laterne 14, Leuchtstein 15); Rechnung in `light.ts` (#1842). */
  emits?: number;
  /**
   * Licht geht hindurch, mit dieser zusätzlichen Dämpfung je Block (0 = klar wie Luft). Nicht undurchsichtige Blöcke
   * (Glas, Wasser) lassen Licht immer durch; bei undurchsichtigen (Laub) schaltet erst `lightPass` das Durchlassen ein.
   */
  lightPass?: number;
  /** Form (#1843); fehlt = ganzer Würfel. */
  shape?: VoxelShape;
  /** Beschriftbar aus festen Bausteinen (Schild, 3.W2): `meta` wählt den Baustein, „Benutzen“ schaltet weiter. Nie Freitext. */
  sign?: true;
  /** Behälterblock (Kiste, #1843): „Benutzen“ öffnet ein Fenster mit Inhalt, den die Welt außerhalb der Chunks hält. */
  container?: true;
}

/** Eigenschaften einer Blockoberfläche: Eis `friction`, Pilz `bounce`, Förderband `conveyor`. */
export interface VoxelSurface {
  /** Faktor auf Boden-Beschleunigen und -Bremsen (1 = normal). */
  friction?: number;
  /** Bandtempo `[vx, vz]` in m/s. */
  conveyor?: readonly [number, number];
  /** Absprunggeschwindigkeit (m/s) beim Landen von oben. */
  bounce?: number;
}

/** Tempo der Förderbänder (m/s) und Absprung des Sprungpilzes (m/s, ≈ 3,5 Blöcke Höhe). */
export const VOXEL_BAND_SPEED = 2.6;
export const VOXEL_PILZ_BOUNCE = 13;

export const VOXEL_BLOCK_DEFS: readonly VoxelBlockDef[] = [
  {
    id: BLOCK_AIR,
    key: 'luft',
    name: 'Luft',
    tile: 'gras',
    tint: [1, 1, 1],
    handColor: '#ffffff',
    solid: false,
    liquid: false,
    opaque: false,
    placeable: false,
  },
  {
    id: BLOCK_GRASS,
    key: 'gras',
    name: 'Gras',
    tile: 'gras',
    topTile: 'gras',
    sideTile: 'erde',
    bottomTile: 'erde',
    tint: [1, 1, 1],
    topTint: [0.56, 0.88, 0.45],
    handColor: '#63a844',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: BLOCK_DIRT,
    key: 'erde',
    name: 'Erde',
    tile: 'erde',
    tint: [1, 1, 1],
    handColor: '#8d613e',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: BLOCK_STONE,
    key: 'stein',
    name: 'Stein',
    tile: 'stein',
    tint: [1, 1, 1],
    handColor: '#8b9097',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: BLOCK_WOOD,
    key: 'holz',
    name: 'Holz',
    tile: 'holz',
    tint: [1, 1, 1],
    handColor: '#9b6d3f',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: BLOCK_COBBLE,
    key: 'pflaster',
    name: 'Pflaster',
    tile: 'pflaster',
    tint: [1, 1, 1],
    handColor: '#9d978e',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: BLOCK_HALF_TIMBER,
    key: 'fachwerk',
    name: 'Fachwerk',
    tile: 'fachwerk',
    tint: [1, 1, 1],
    handColor: '#e2d6c1',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: BLOCK_ROOF,
    key: 'dachziegel',
    name: 'Dachziegel',
    tile: 'dachziegel',
    tint: [1, 1, 1],
    handColor: '#c9563f',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: BLOCK_WATER,
    key: 'wasser',
    name: 'Wasser',
    tile: 'wasser',
    tint: [0.85, 0.94, 1],
    handColor: '#3f90ea',
    solid: false,
    liquid: true,
    opaque: false,
    placeable: true,
    lightPass: 1,
  },
  {
    id: BLOCK_LEAF,
    key: 'laub',
    name: 'Laub',
    tile: 'gras',
    tint: [0.36, 0.72, 0.34],
    handColor: '#3d7e38',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    lightPass: 1,
  },
  {
    id: BLOCK_SAND,
    key: 'sand',
    name: 'Sand',
    tile: 'sand',
    tint: [1, 1, 1],
    handColor: '#dcc283',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: BLOCK_SNOW,
    key: 'schnee',
    name: 'Schnee',
    tile: 'schnee',
    tint: [1, 1, 1],
    handColor: '#eef4fb',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: BLOCK_PLANKS,
    key: 'planken',
    name: 'Planken',
    tile: 'planken',
    tint: [1, 1, 1],
    handColor: '#c28f58',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: BLOCK_BRICK,
    key: 'backstein',
    name: 'Backstein',
    tile: 'backstein',
    tint: [1, 1, 1],
    handColor: '#a8503a',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: BLOCK_GLASS,
    key: 'glas',
    name: 'Glas',
    tile: 'glas',
    tint: [1, 1, 1],
    handColor: '#bfe3f0',
    solid: true,
    liquid: false,
    opaque: false,
    placeable: true,
  },
  {
    id: BLOCK_ORE,
    key: 'erz',
    name: 'Erz',
    tile: 'erz',
    tint: [1, 1, 1],
    handColor: '#d6a834',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    // Spieltisch im Dorf (#1640): nicht baubar und nicht abbaubar, nur an festen Plätzen der Welt.
    id: BLOCK_TABLE,
    key: 'tisch',
    name: 'Spieltisch',
    tile: 'planken',
    topTile: 'tisch',
    sideTile: 'planken',
    bottomTile: 'planken',
    tint: [1, 1, 1],
    handColor: '#b07a43',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: false,
  },
  {
    // Laterne im Dorf (#1640): leuchtender Block auf einem Pfosten, nicht baubar.
    id: BLOCK_LANTERN,
    key: 'laterne',
    name: 'Laterne',
    tile: 'laterne',
    tint: [1, 1, 1],
    handColor: '#ffd36a',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: false,
    emits: 14,
  },
  {
    // Wegweiser im Dorf (#1640): Schild auf einem Pfosten am Platz, nicht baubar.
    id: BLOCK_SIGN,
    key: 'wegweiser',
    name: 'Wegweiser',
    tile: 'wegweiser',
    tint: [1, 1, 1],
    handColor: '#b07a43',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: false,
  },
  {
    id: 19,
    key: 'wolle-weiss',
    name: 'Wolle weiß',
    tile: 'wolle-weiss',
    tint: [1, 1, 1],
    handColor: '#f0eee6',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 20,
    key: 'wolle-rot',
    name: 'Wolle rot',
    tile: 'wolle-rot',
    tint: [1, 1, 1],
    handColor: '#c4382f',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 21,
    key: 'wolle-blau',
    name: 'Wolle blau',
    tile: 'wolle-blau',
    tint: [1, 1, 1],
    handColor: '#3a6fc4',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 22,
    key: 'wolle-gelb',
    name: 'Wolle gelb',
    tile: 'wolle-gelb',
    tint: [1, 1, 1],
    handColor: '#e8c43a',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 23,
    key: 'wolle-gruen',
    name: 'Wolle grün',
    tile: 'wolle-gruen',
    tint: [1, 1, 1],
    handColor: '#4ea04a',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 24,
    key: 'wolle-schwarz',
    name: 'Wolle schwarz',
    tile: 'wolle-schwarz',
    tint: [1, 1, 1],
    handColor: '#2c2c32',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 25,
    key: 'wolle-orange',
    name: 'Wolle orange',
    tile: 'wolle-orange',
    tint: [1, 1, 1],
    handColor: '#e8832e',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 26,
    key: 'wolle-lila',
    name: 'Wolle lila',
    tile: 'wolle-lila',
    tint: [1, 1, 1],
    handColor: '#8a4cc0',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 27,
    key: 'stroh',
    name: 'Stroh',
    tile: 'stroh',
    tint: [1, 1, 1],
    handColor: '#d8b84a',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 28,
    key: 'dunkelholz',
    name: 'Dunkelholz',
    tile: 'dunkelholz',
    tint: [1, 1, 1],
    handColor: '#5a3a22',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 29,
    key: 'marmor',
    name: 'Marmor',
    tile: 'marmor',
    tint: [1, 1, 1],
    handColor: '#e6e4e8',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 30,
    key: 'lehm',
    name: 'Lehm',
    tile: 'lehm',
    tint: [1, 1, 1],
    handColor: '#b8704a',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 31,
    key: 'moos',
    name: 'Moos-Pflaster',
    tile: 'moos',
    tint: [1, 1, 1],
    handColor: '#6c8a58',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    id: 32,
    key: 'eis',
    name: 'Eis',
    tile: 'eis',
    tint: [1, 1, 1],
    handColor: '#a8d8f0',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    surface: { friction: 0.15 },
  },
  {
    id: 33,
    key: 'pilz',
    name: 'Sprungpilz',
    tile: 'pilz',
    topTile: 'pilz',
    sideTile: 'pilz',
    bottomTile: 'dunkelholz',
    tint: [1, 1, 1],
    handColor: '#d9503f',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    surface: { bounce: VOXEL_PILZ_BOUNCE },
  },
  {
    id: 34,
    key: 'band-ost',
    name: 'Förderband Ost',
    tile: 'band-ost',
    topTile: 'band-ost',
    sideTile: 'dunkelholz',
    bottomTile: 'dunkelholz',
    tint: [1, 1, 1],
    handColor: '#6e6a74',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    surface: { conveyor: [VOXEL_BAND_SPEED, 0] },
  },
  {
    id: 35,
    key: 'band-west',
    name: 'Förderband West',
    tile: 'band-west',
    topTile: 'band-west',
    sideTile: 'dunkelholz',
    bottomTile: 'dunkelholz',
    tint: [1, 1, 1],
    handColor: '#6e6a74',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    surface: { conveyor: [-VOXEL_BAND_SPEED, 0] },
  },
  {
    id: 36,
    key: 'band-sued',
    name: 'Förderband Süd',
    tile: 'band-sued',
    topTile: 'band-sued',
    sideTile: 'dunkelholz',
    bottomTile: 'dunkelholz',
    tint: [1, 1, 1],
    handColor: '#6e6a74',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    surface: { conveyor: [0, VOXEL_BAND_SPEED] },
  },
  {
    id: 37,
    key: 'band-nord',
    name: 'Förderband Nord',
    tile: 'band-nord',
    topTile: 'band-nord',
    sideTile: 'dunkelholz',
    bottomTile: 'dunkelholz',
    tint: [1, 1, 1],
    handColor: '#6e6a74',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    surface: { conveyor: [0, -VOXEL_BAND_SPEED] },
  },
  {
    id: 38,
    key: 'leiter',
    name: 'Leiterblock',
    tile: 'leiter',
    tint: [1, 1, 1],
    handColor: '#b98a52',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    climbable: true,
  },
  {
    // Werkbank (#1841): eigene Kacheln „werkbank-oben“ und „werkbank-seite“ (#1851). Baubar und abbaubar.
    id: BLOCK_WERKBANK,
    key: 'werkbank',
    name: 'Werkbank',
    tile: 'werkbank-seite',
    topTile: 'werkbank-oben',
    sideTile: 'werkbank-seite',
    bottomTile: 'planken',
    tint: [1, 1, 1],
    handColor: '#7a5230',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    // Leuchtstein (#1842): hellste Lichtquelle, eigene Kachel „leuchtstein“ auf allen Seiten (#1851), keine Tönung mehr.
    id: BLOCK_LEUCHTSTEIN,
    key: 'leuchtstein',
    name: 'Leuchtstein',
    tile: 'leuchtstein',
    tint: [1, 1, 1],
    handColor: '#f4d35e',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    emits: 15,
  },
  {
    // Glühpilz (#1842): sanftes Licht für Höhlen, kein Sprungpilz (keine Federung). Bis eigene Kacheln da sind, bläulich getönter Pilz.
    id: BLOCK_GLUEHPILZ,
    key: 'gluehpilz',
    name: 'Glühpilz',
    tile: 'pilz',
    tint: [0.62, 0.86, 1],
    handColor: '#8fd3f4',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    emits: 8,
  },
  ...shapeBlockDefs(),
  {
    // Kiste (#1843): eigene Kacheln (#1851): Deckel und Boden „kiste-oben“, Seiten „kiste-seite“.
    id: BLOCK_KISTE,
    key: 'kiste',
    name: 'Kiste',
    tile: 'kiste-seite',
    topTile: 'kiste-oben',
    sideTile: 'kiste-seite',
    bottomTile: 'kiste-oben',
    tint: [1, 1, 1],
    handColor: '#7a5230',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    container: true,
  },
  {
    // Kaktus (#1847): Wüstenpflanze, ganzer Block mit der vorhandenen Kachel „moos“ (grün getönt, keine neuen Bilder).
    id: BLOCK_KAKTUS,
    key: 'kaktus',
    name: 'Kaktus',
    tile: 'moos',
    tint: [0.62, 0.95, 0.55],
    topTint: [0.78, 1, 0.66],
    handColor: '#5f9e4a',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    // Kerzenblock (3.W2): warmes, kleines Licht; keine neue Kachel (der Atlas hat nur noch 2 freie Plätze), Schnee gelblich getönt.
    id: BLOCK_KERZE,
    key: 'kerze',
    name: 'Kerzenblock',
    tile: 'schnee',
    tint: [1, 0.93, 0.62],
    handColor: '#f1dc9a',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    emits: 10,
  },
  {
    // Schild (3.W2): Kachel des Wegweisers; der Text kommt aus einer festen Liste (`meta`), nie aus freier Eingabe.
    id: BLOCK_SCHILD,
    key: 'schild',
    name: 'Schild',
    tile: 'wegweiser',
    tint: [1, 1, 1],
    handColor: '#b07a43',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
    sign: true,
  },
  {
    // Brennofen (#1802): dunkel getöntes Pflaster, keine neue Kachel.
    id: BLOCK_BRENNOFEN,
    key: 'brennofen',
    name: 'Brennofen',
    tile: 'pflaster',
    tint: [0.62, 0.58, 0.6],
    topTint: [0.45, 0.42, 0.44],
    handColor: '#6f6660',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
  {
    // Backofen (#1802): warm getönter Backstein, keine neue Kachel.
    id: BLOCK_BACKOFEN,
    key: 'backofen',
    name: 'Backofen',
    tile: 'backstein',
    tint: [1, 0.86, 0.66],
    topTint: [0.86, 0.66, 0.5],
    handColor: '#c9784a',
    solid: true,
    liquid: false,
    opaque: true,
    placeable: true,
  },
];

/**
 * Formblöcke (#1843), Kennungen 42–53. Bis eigene Kacheln da sind, tragen sie die Kacheln ihres Materials (Planken,
 * Pflaster, Dunkelholz, Backstein); Tür und Falltür sind dunkler getönte Planken.
 */
function shapeBlockDefs(): VoxelBlockDef[] {
  const base = { liquid: false, opaque: false, solid: true, placeable: true } as const;
  const materials = [
    { key: 'planken', name: 'Planken', tile: 'planken', handColor: '#c28f58', slab: BLOCK_HALBSTUFE_PLANKEN, stairs: BLOCK_TREPPE_PLANKEN },
    { key: 'pflaster', name: 'Pflaster', tile: 'pflaster', handColor: '#9d978e', slab: BLOCK_HALBSTUFE_PFLASTER, stairs: BLOCK_TREPPE_PFLASTER },
    { key: 'dunkelholz', name: 'Dunkelholz', tile: 'dunkelholz', handColor: '#5a3a22', slab: BLOCK_HALBSTUFE_DUNKELHOLZ, stairs: BLOCK_TREPPE_DUNKELHOLZ },
    { key: 'backstein', name: 'Backstein', tile: 'backstein', handColor: '#a8503a', slab: BLOCK_HALBSTUFE_BACKSTEIN, stairs: BLOCK_TREPPE_BACKSTEIN },
  ] as const;
  const out: VoxelBlockDef[] = [];
  for (const m of materials) {
    out.push({ ...base, id: m.slab, key: `halbstufe-${m.key}`, name: `Halbstufe ${m.name}`, tile: m.tile, tint: [1, 1, 1], handColor: m.handColor, shape: 'slab' });
    out.push({ ...base, id: m.stairs, key: `treppe-${m.key}`, name: `Treppe ${m.name}`, tile: m.tile, tint: [1, 1, 1], handColor: m.handColor, shape: 'stairs' });
  }
  out.push({ ...base, id: BLOCK_ZAUN_HOLZ, key: 'zaun-holz', name: 'Zaun', tile: 'planken', tint: [0.92, 0.86, 0.78], handColor: '#b3824e', shape: 'fence' });
  out.push({ ...base, id: BLOCK_ZAUNTOR_HOLZ, key: 'zauntor-holz', name: 'Zauntor', tile: 'planken', tint: [0.92, 0.86, 0.78], handColor: '#a8784a', shape: 'gate' });
  out.push({ ...base, id: BLOCK_TUER_HOLZ, key: 'tuer-holz', name: 'Tür', tile: 'planken', tint: [0.78, 0.64, 0.5], handColor: '#8f6640', shape: 'door' });
  out.push({ ...base, id: BLOCK_FALLTUER_HOLZ, key: 'falltuer-holz', name: 'Falltür', tile: 'planken', tint: [0.84, 0.7, 0.56], handColor: '#9a6e44', shape: 'trapdoor' });
  return out.sort((a, b) => a.id - b.id);
}


/**
 * Spielplatz (Welten M7): Erlebnis-Ecke östlich vom Dorf mit Eisteich, Pilzwiese, Förderbändern und Leiterturm.
 * Nur in neu erzeugten Weltteilen: der Grundriss (x, z, Breite, Tiefe) liegt außerhalb von Dorf und Häusern, gespeicherte
 * Änderungen (Deltas) gelten weiter und gewinnen vor den Blöcken des Spielplatzes.
 */
export const VOXEL_PLAYGROUND = { x: 21, z: 3, w: 10, d: 12 } as const;
const PLAYGROUND_MIN_FLOOR = VOXEL_WATER_LEVEL + 2;
const PLAYGROUND_MAX_FLOOR = 13;
/** Höhe (Blöcke) über dem Spielplatzboden, die freigeräumt wird. */
const PLAYGROUND_CLEAR = 9;

/**
 * Oberste Bodenschicht (Gras) des Spielplatzes: Höhe des Geländes direkt westlich der Mitte (vom Dorf her bündig begehbar),
 * begrenzt, damit er immer trocken liegt.
 */
export function playgroundFloorY(seedHash: number): number {
  const west = terrainColumnHeight(VOXEL_PLAYGROUND.x - 1, VOXEL_PLAYGROUND.z + (VOXEL_PLAYGROUND.d >> 1), seedHash);
  return Math.max(PLAYGROUND_MIN_FLOOR, Math.min(PLAYGROUND_MAX_FLOOR, west));
}

/** Block des Spielplatzes an (dx, dy, dz) relativ zur Westnordecke; `dy` 0 = Bodenschicht (Gras). */
export function playgroundBlockAt(dx: number, dy: number, dz: number): VoxelBlockId {
  if (dy < 0) return BLOCK_DIRT;
  // Eisteich (5 × 6): bündig im Boden
  if (dx <= 4 && dz <= 5) return dy === 0 ? BLOCK_EIS : BLOCK_AIR;
  // Pilzwiese: Schachbrett aus Sprungpilzen, dahinter ein gelbes Podest in 3 m Höhe
  if (dx >= 6 && dz <= 4) return dy === 0 && (dx + dz) % 2 === 0 ? BLOCK_PILZ : dy === 0 ? BLOCK_GRASS : BLOCK_AIR;
  if (dx >= 6 && dz >= 5 && dz <= 6 && dy === 2) return BLOCK_WOLLE_GELB;
  // Förderbänder: Ost-Bahn und West-Bahn, dazwischen Gras
  if (dx <= 4 && dz === 8) return dy === 0 ? BLOCK_BAND_OST : BLOCK_AIR;
  if (dx <= 4 && dz === 10) return dy === 0 ? BLOCK_BAND_WEST : BLOCK_AIR;
  // Leiterturm: 2 × 2 Planken, sechs hoch, davor die Leiterspalte
  if (dx >= 7 && dx <= 8 && dz >= 8 && dz <= 9) return dy === 0 ? BLOCK_GRASS : dy <= 6 ? BLOCK_PLANKS : BLOCK_AIR;
  if (dx === 7 && dz === 10) return dy === 0 ? BLOCK_GRASS : dy <= 6 ? BLOCK_LEITER : BLOCK_AIR;
  return dy === 0 ? BLOCK_GRASS : BLOCK_AIR;
}

/** Plätze der Spieltische im Dorf (x, z) in Blöcken, nahe dem Startpunkt (8, 8). */
export const VOXEL_TABLE_SITES: readonly (readonly [number, number])[] = [
  [13, 5],
  [13, 8],
  [13, 11],
];

/** Ecken (Westen, Norden) der kleinen Häuser im Dorf (5 × 5 Blöcke), in einer Reihe nördlich des Dorfplatzes mit den Tischen (Hochland, Türen nach Süden). */
export const VOXEL_HOUSE_SITES: readonly (readonly [number, number, boolean])[] = [
  [2, -3, true],
  [9, -3, true],
  [16, -3, true],
];

export const VOXEL_HOUSE_SIZE = 5;
const HOUSE_MAX_SLOPE = 3;

/**
 * Bodenhöhe eines Hauses (Höhe der Mitte) oder `null`, wenn es hier nicht stehen soll
 * (Wasser, zu steil, zu hoch). Hängt nur von Seed und Ort ab, nie vom Chunk.
 */
export function houseFloorY(site: readonly [number, number, ...unknown[]], seedHash: number): number | null {
  const [hx, hz] = site;
  const e = VOXEL_HOUSE_SIZE - 1;
  const heights = [
    terrainColumnHeight(hx + 2, hz + 2, seedHash),
    terrainColumnHeight(hx, hz, seedHash),
    terrainColumnHeight(hx + e, hz, seedHash),
    terrainColumnHeight(hx, hz + e, seedHash),
    terrainColumnHeight(hx + e, hz + e, seedHash),
  ];
  const floor = heights[0]!;
  if (floor <= VOXEL_WATER_LEVEL + 1 || floor + 7 >= VOXEL_GEN_MAX_Y) return null;
  if (heights.some((h) => Math.abs(h - floor) > HOUSE_MAX_SLOPE)) return null;
  return floor;
}

/** Liegt (wx, wz) auf einem Dorfweg? Ein Weg vor den Haustüren und einer zu den Spieltischen. */
export function isVillagePath(wx: number, wz: number): boolean {
  if (wz === 2 && wx >= 2 && wx <= 20) return true;
  if (wx === 12 && wz >= 2 && wz <= 11) return true;
  return wz >= 5 && wz <= 11 && wx >= 12 && wx <= 13 && (wz - 5) % 3 === 0;
}

/** Plätze der Laternenpfosten (x, z): am Weg vor den Häusern und am Tischweg. */
export const VOXEL_LANTERN_SITES: readonly (readonly [number, number])[] = [
  [5, 3],
  [12, 3],
  [19, 3],
  [11, 6],
  [11, 10],
];

/** Plätze der Wegweiser (x, z) am Dorfplatz, jeweils ein Schild auf einem Pfosten. */
export const VOXEL_SIGN_SITES: readonly (readonly [number, number])[] = [
  [10, 3],
  [15, 3],
];

/** Kleine Dorfbauten ohne eigenen Block: Brunnen (3 × 3) und Marktstand (5 × 3), je mit Westnordecke und Größe. */
export const VOXEL_VILLAGE_PROPS = [
  { kind: 'well', x: 16, z: 7, w: 3, d: 3 },
  { kind: 'stall', x: 2, z: 6, w: 5, d: 3 },
] as const;

/** Block eines Dorfbaus an (dx, dy, dz) relativ zur Westnordecke; `dy` 0 = Bodenhöhe der Mitte. */
export function propBlockAt(kind: 'well' | 'stall', dx: number, dy: number, dz: number): VoxelBlockId {
  if (dy < 0) return dy === -1 && kind === 'well' && dx === 1 && dz === 1 ? BLOCK_WATER : BLOCK_DIRT;
  const w = kind === 'well' ? 3 : 5;
  const corner = (dx === 0 || dx === w - 1) && (dz === 0 || dz === 2);
  if (kind === 'well') {
    const centre = dx === 1 && dz === 1;
    if (dy === 0) return centre ? BLOCK_WATER : BLOCK_COBBLE;
    if (dy === 1) return centre ? BLOCK_AIR : corner ? BLOCK_WOOD : BLOCK_COBBLE;
    if (dy === 2) return corner ? BLOCK_WOOD : BLOCK_AIR;
    if (dy === 3) return BLOCK_ROOF;
    return BLOCK_AIR;
  }
  if (dy === 0) return BLOCK_PLANKS;
  if (dy === 1) return corner ? BLOCK_WOOD : dz === 2 && dx >= 1 && dx <= w - 2 ? BLOCK_PLANKS : BLOCK_AIR;
  if (dy === 2) return corner ? BLOCK_WOOD : BLOCK_AIR;
  if (dy === 3) return BLOCK_ROOF;
  return BLOCK_AIR;
}

/** Block eines Hauses an (dx, dy, dz) relativ zur Westnordecke und Bodenhöhe; `dy` 0 = Fußboden. */
export function houseBlockAt(dx: number, dy: number, dz: number, doorSouth = false): VoxelBlockId {
  const e = VOXEL_HOUSE_SIZE - 1;
  const edge = dx === 0 || dx === e || dz === 0 || dz === e;
  if (dy < 0) return BLOCK_DIRT;
  if (dy === 0) return BLOCK_PLANKS;
  if (dy <= 3) {
    if (!edge) return BLOCK_AIR;
    if (dz === (doorSouth ? e : 0) && dx === 2 && dy <= 2) return BLOCK_AIR; // Tür zum Dorfplatz
    if (dy === 2 && ((dx === 0 && dz === 2) || (dx === e && dz === 2) || (dz === (doorSouth ? 0 : e) && dx === 2))) return BLOCK_GLASS;
    if (dx % e === 0 && dz % e === 0) return BLOCK_WOOD; // Eckpfosten
    return dy === 3 ? BLOCK_PLANKS : BLOCK_HALF_TIMBER;
  }
  if (dy === 4) return BLOCK_ROOF;
  if (dy === 5) return dx >= 1 && dx <= e - 1 && dz >= 1 && dz <= e - 1 ? BLOCK_ROOF : BLOCK_AIR;
  return BLOCK_AIR;
}

/** Index des Spieltisches, an dem man steht (Abstand in der Ebene ≤ `radius` Blöcke), sonst `null`. */
export function nearestTableSite(x: number, z: number, radius = 2.6): number | null {
  let best: number | null = null;
  let bestD = radius * radius;
  VOXEL_TABLE_SITES.forEach(([sx, sz], i) => {
    const d = (x - (sx + 0.5)) ** 2 + (z - (sz + 0.5)) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

export const PLACEABLE_VOXEL_BLOCKS: readonly VoxelBlockDef[] = VOXEL_BLOCK_DEFS.filter((b) => b.placeable);

/**
 * Kompaktes Chunk-Delta `[cx, cy, cz, idx, blockType]` für WorldNet & Persistenz, optional mit Zustand `meta` (0..255,
 * z. B. Tür offen, Treppe gedreht). Ein 5er-Tupel bedeutet `meta = 0`.
 */
export type VoxelDeltaTuple = readonly [number, number, number, number, number, number?];

export interface VoxelWorldBounds {
  minCx: number;
  maxCx: number;
  minCy: number;
  maxCy: number;
  minCz: number;
  maxCz: number;
}

/**
 * Weite Welt für das Chunk-Streaming (#1639): ±32 Chunks, also gut 1000 × 1000 Blöcke.
 * Sie ist zugleich die Grenze, bis zu der Deltas aus Speicher und Netz gültig sind – so bleibt
 * eine Welt auch lesbar, wenn Gäste ohne Streaming mitspielen (sie ignorieren Fernes).
 */
export const STREAMING_VOXEL_WORLD_BOUNDS: VoxelWorldBounds = {
  minCx: -32,
  maxCx: 32,
  minCy: VOXEL_MIN_CY,
  maxCy: VOXEL_MAX_CY,
  minCz: -32,
  maxCz: 32,
};

export const DEFAULT_VOXEL_WORLD_BOUNDS: VoxelWorldBounds = {
  minCx: VOXEL_MIN_CX,
  maxCx: VOXEL_MAX_CX,
  minCy: VOXEL_MIN_CY,
  maxCy: VOXEL_MAX_CY,
  minCz: VOXEL_MIN_CZ,
  maxCz: VOXEL_MAX_CZ,
};

/** Oberste Chunk-Lage einer Generator-Version: Version 3 ist 64 statt 48 Blöcke hoch. */
export const maxCyFor = (gen: VoxelGeneratorVersion): number => (gen === 3 ? 3 : VOXEL_MAX_CY);

/** Grenzen einer Welt nach Generator-Version, mit oder ohne Streaming. Bis Version 2 genau die bisherigen. */
export function voxelBoundsFor(gen: VoxelGeneratorVersion, streaming: boolean): VoxelWorldBounds {
  const base = streaming ? STREAMING_VOXEL_WORLD_BOUNDS : DEFAULT_VOXEL_WORLD_BOUNDS;
  return gen === 3 ? { ...base, maxCy: maxCyFor(gen) } : base;
}

export function isValidVoxelBlockId(id: number): id is VoxelBlockId {
  return Number.isInteger(id) && id >= 0 && id < VOXEL_BLOCK_DEFS.length;
}

export function getVoxelBlockDef(id: number): VoxelBlockDef {
  return VOXEL_BLOCK_DEFS[isValidVoxelBlockId(id) ? id : 0]!;
}

export function getVoxelFaceAppearance(
  id: number,
  face: VoxelFaceDir,
): { tile: BlockAtlasTileId; tint: readonly [number, number, number] } {
  const def = getVoxelBlockDef(id);
  if (face === 2) {
    return {
      tile: def.topTile ?? def.tile,
      tint: def.topTint ?? def.tint,
    };
  }
  if (face === 3) {
    return {
      tile: def.bottomTile ?? def.tile,
      tint: def.tint,
    };
  }
  return {
    tile: def.sideTile ?? def.tile,
    tint: def.tint,
  };
}

export function chunkIndex(lx: number, ly: number, lz: number): number {
  return (ly << 8) | (lz << 4) | lx;
}

export function indexToLocal(idx: number): readonly [number, number, number] {
  const lx = idx & 15;
  const lz = (idx >> 4) & 15;
  const ly = (idx >> 8) & 15;
  return [lx, ly, lz];
}

export function chunkKey(coord: ChunkCoord): string {
  return `${coord[0]},${coord[1]},${coord[2]}`;
}

export function worldToChunkCoord(wx: number, wy: number, wz: number): {
  coord: ChunkCoord;
  lx: number;
  ly: number;
  lz: number;
  idx: number;
} {
  const ix = Math.floor(wx);
  const iy = Math.floor(wy);
  const iz = Math.floor(wz);
  const cx = Math.floor(ix / CHUNK_SIZE);
  const cy = Math.floor(iy / CHUNK_SIZE);
  const cz = Math.floor(iz / CHUNK_SIZE);
  const lx = ix - cx * CHUNK_SIZE;
  const ly = iy - cy * CHUNK_SIZE;
  const lz = iz - cz * CHUNK_SIZE;
  return {
    coord: [cx, cy, cz],
    lx,
    ly,
    lz,
    idx: chunkIndex(lx, ly, lz),
  };
}

export function enumerateChunkCoords(bounds: VoxelWorldBounds = DEFAULT_VOXEL_WORLD_BOUNDS): ChunkCoord[] {
  const out: ChunkCoord[] = [];
  for (let cy = bounds.minCy; cy <= bounds.maxCy; cy += 1) {
    for (let cz = bounds.minCz; cz <= bounds.maxCz; cz += 1) {
      for (let cx = bounds.minCx; cx <= bounds.maxCx; cx += 1) {
        out.push([cx, cy, cz]);
      }
    }
  }
  return out;
}

function hashInt2(x: number, z: number, seedHash: number): number {
  let h = seedHash ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hashInt3(x: number, y: number, z: number, seedHash: number): number {
  let h = seedHash ^ Math.imul(x, 374761393) ^ Math.imul(y, 1442695041) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Deterministischer Hash einer Spalte in `[0, 1)` (für Biome, Strukturen und Bepflanzung). */
export function voxelHash2D(x: number, z: number, seedHash: number): number {
  return hashInt2(x, z, seedHash);
}

const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Deterministisches, glattes 2D-Rauschen in `[0, 1]`. */
export function voxelNoise2D(x: number, z: number, seedHash: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fz = fade(z - iz);
  const n00 = hashInt2(ix, iz, seedHash);
  const n10 = hashInt2(ix + 1, iz, seedHash);
  const n01 = hashInt2(ix, iz + 1, seedHash);
  const n11 = hashInt2(ix + 1, iz + 1, seedHash);
  return lerp(lerp(n00, n10, fx), lerp(n01, n11, fx), fz);
}

export function voxelFbm2D(x: number, z: number, seedHash: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * voxelNoise2D(x * freq, z * freq, seedHash + i * 1013);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return norm > 0 ? sum / norm : 0;
}

/** Deterministisches, glattes 3D-Rauschen in `[0, 1]` für Höhlen. */
export function voxelNoise3D(x: number, y: number, z: number, seedHash: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);
  const c000 = hashInt3(ix, iy, iz, seedHash);
  const c100 = hashInt3(ix + 1, iy, iz, seedHash);
  const c010 = hashInt3(ix, iy + 1, iz, seedHash);
  const c110 = hashInt3(ix + 1, iy + 1, iz, seedHash);
  const c001 = hashInt3(ix, iy, iz + 1, seedHash);
  const c101 = hashInt3(ix + 1, iy, iz + 1, seedHash);
  const c011 = hashInt3(ix, iy + 1, iz + 1, seedHash);
  const c111 = hashInt3(ix + 1, iy + 1, iz + 1, seedHash);
  const x00 = lerp(c000, c100, fx);
  const x10 = lerp(c010, c110, fx);
  const x01 = lerp(c001, c101, fx);
  const x11 = lerp(c011, c111, fx);
  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
}

/** Ungerundete Grundhöhe (Hügel und Seen) ohne Startlichtung; Grundlage beider Generator-Versionen. */
export function terrainBaseHeight(wx: number, wz: number, seedHash: number): number {
  const baseNoise = voxelFbm2D(wx * 0.055, wz * 0.055, seedHash, 3);
  const lakeDip = voxelNoise2D((wx - 2) * 0.09, (wz + 12) * 0.09, seedHash ^ 0x51a7);
  return 5 + baseNoise * 10 - (lakeDip < 0.28 ? (0.28 - lakeDip) * 14 : 0);
}

/** Oberflächenhöhe der Spalten `(wx, wz)` in Blockkoordinaten (Generator-Version 1, bleibt unverändert). */
export function terrainColumnHeight(wx: number, wz: number, seedHash: number): number {
  const dxSpawn = wx - 8;
  const dzSpawn = wz - 8;
  const spawnDist = Math.hypot(dxSpawn, dzSpawn);
  let h = terrainBaseHeight(wx, wz, seedHash);
  // Sanfte Startlichtung bei (8, 8) über dem Wasserspiegel garantieren
  if (spawnDist < 5.5) {
    const flatten = 1 - spawnDist / 5.5;
    h = lerp(h, 9.6, flatten * 0.9);
  }
  return Math.max(2, Math.min(20, Math.round(h)));
}

function treeCrownAt(
  wx: number,
  wz: number,
  seedHash: number,
  bounds: VoxelWorldBounds = DEFAULT_VOXEL_WORLD_BOUNDS,
): number | null {
  const distSpawn = Math.hypot(wx - 8, wz - 8);
  if (distSpawn < 4.5) return null;
  if (
    wx <= bounds.minCx * CHUNK_SIZE + 1 ||
    wx >= (bounds.maxCx + 1) * CHUNK_SIZE - 2 ||
    wz <= bounds.minCz * CHUNK_SIZE + 1 ||
    wz >= (bounds.maxCz + 1) * CHUNK_SIZE - 2
  ) {
    return null;
  }
  // Gitterabstand >= 4 verhindert ineinanderwachsende Baumstämme
  if (((wx % 4) + 4) % 4 !== 1 || ((wz % 4) + 4) % 4 !== 2) return null;
  const roll = hashInt2(wx, wz, seedHash ^ 0x7e31);
  if (roll < 0.56) return null;
  const h = terrainColumnHeight(wx, wz, seedHash);
  if (h <= VOXEL_WATER_LEVEL + 1 || h >= 18) return null;
  return h;
}

/** Generiert exakt einen 16×16×16-Chunk deterministisch (inkl. Hügel, Wasser, Höhlen & Bäume über Grenzen). */
export function generateVoxelChunk(
  coord: ChunkCoord,
  seed: string | number = 'kloetzchenland',
  bounds: VoxelWorldBounds = DEFAULT_VOXEL_WORLD_BOUNDS,
  options: { playground?: boolean; gen?: VoxelGeneratorVersion } = {},
): ChunkData {
  const fixed = terrainForSeed(seed);
  if (fixed) return fixed.generate(coord);
  const seedHash = typeof seed === 'number' ? seed >>> 0 : hashVoxelSeed(seed);
  const [cx, cy, cz] = coord;
  if (options.gen === 3) {
    // Version 3 (#2230): die Welt der Version 2 eine Lage höher, darunter Fels; dann die Höhlen hineingraben.
    const chunk: ChunkData =
      cy >= 1
        ? { ...generateVoxelChunk([cx, cy - 1, cz], seed, bounds, { ...options, gen: 2 }), coord }
        : { coord, blocks: new Uint8Array(CHUNK_VOLUME), revision: 1 };
    if (cy === 0) fillDeepRock(chunk.blocks, cx * CHUNK_SIZE, cz * CHUNK_SIZE, seedHash);
    applyHoehlen(chunk.blocks, cx, cy, cz, seedHash);
    applyDungeons(chunk.blocks, cx, cy, cz, seedHash);
    return chunk;
  }
  const blocks = new Uint8Array(CHUNK_VOLUME);
  const baseX = cx * CHUNK_SIZE;
  const baseY = cy * CHUNK_SIZE;
  const baseZ = cz * CHUNK_SIZE;
  const gen2 = options.gen === 2;

  // Generator-Version 2 (3.F): Biome und Bepflanzung; Version 1 läuft unverändert weiter (gespeicherte Welten).
  if (gen2) fillTerrainGen2(blocks, baseX, baseY, baseZ, seedHash, bounds);
  else for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
    const wz = baseZ + lz;
    for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
      const wx = baseX + lx;
      const surfaceY = terrainColumnHeight(wx, wz, seedHash);
      const distSpawn = Math.hypot(wx - 8, wz - 8);

      for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
        const wy = baseY + ly;
        let block: VoxelBlockId = BLOCK_AIR;

        if (wy === 0) {
          block = BLOCK_STONE;
        } else if (wy <= surfaceY) {
          const isCave =
            wy >= 2 &&
            wy <= surfaceY - 2 &&
            distSpawn > 5.5 &&
            voxelNoise3D(wx * 0.14, wy * 0.17, wz * 0.14, seedHash ^ 0xcafe) > 0.72;
          if (!isCave) {
            if (wy === surfaceY) {
              block =
                surfaceY <= VOXEL_WATER_LEVEL ? BLOCK_SAND : surfaceY >= VOXEL_SNOW_LEVEL ? BLOCK_SNOW : BLOCK_GRASS;
            } else if (wy >= surfaceY - 2) {
              block = BLOCK_DIRT;
            } else {
              block =
                wy < surfaceY - 4 && voxelNoise3D(wx * 0.31, wy * 0.37, wz * 0.31, seedHash ^ 0x0e2) > 0.9
                  ? BLOCK_ORE
                  : BLOCK_STONE;
            }
          }
        } else if (wy <= VOXEL_WATER_LEVEL && surfaceY < VOXEL_WATER_LEVEL) {
          block = BLOCK_WATER;
        }

        if (block !== BLOCK_AIR) {
          blocks[chunkIndex(lx, ly, lz)] = block;
        }
      }
    }
  }

  // Bäume (Stamm + 3×3-Krone), auch über Chunk-Grenzen hinweg
  if (!gen2) for (let tz = baseZ - 2; tz <= baseZ + CHUNK_SIZE + 1; tz += 1) {
    for (let tx = baseX - 2; tx <= baseX + CHUNK_SIZE + 1; tx += 1) {
      const groundY = treeCrownAt(tx, tz, seedHash, bounds);
      if (groundY === null) continue;
      const trunkTop = groundY + 3;
      const crownBase = groundY + 3;

      for (let dy = 1; dy <= 3; dy += 1) {
        const wy = groundY + dy;
        if (tx >= baseX && tx < baseX + CHUNK_SIZE && tz >= baseZ && tz < baseZ + CHUNK_SIZE && wy >= baseY && wy < baseY + CHUNK_SIZE) {
          blocks[chunkIndex(tx - baseX, wy - baseY, tz - baseZ)] = BLOCK_WOOD;
        }
      }

      for (let wy = crownBase; wy <= trunkTop + 2; wy += 1) {
        if (wy < baseY || wy >= baseY + CHUNK_SIZE) continue;
        const r = wy === trunkTop + 2 ? 0 : 1;
        for (let dz = -r; dz <= r; dz += 1) {
          const wz = tz + dz;
          if (wz < baseZ || wz >= baseZ + CHUNK_SIZE) continue;
          for (let dx = -r; dx <= r; dx += 1) {
            const wx = tx + dx;
            if (wx < baseX || wx >= baseX + CHUNK_SIZE) continue;
            if (wy === trunkTop && dx === 0 && dz === 0) continue;
            const idx = chunkIndex(wx - baseX, wy - baseY, wz - baseZ);
            if (blocks[idx] === BLOCK_AIR) {
              blocks[idx] = BLOCK_LEAF;
            }
          }
        }
      }
    }
  }

  // Häuser im Dorf: Boden einebnen, Wände, Fenster, Dach; freier Raum darüber
  for (const site of VOXEL_HOUSE_SITES) {
    const [hx, hz, doorSouth] = site;
    if (hx + VOXEL_HOUSE_SIZE <= baseX || hx >= baseX + CHUNK_SIZE || hz + VOXEL_HOUSE_SIZE <= baseZ || hz >= baseZ + CHUNK_SIZE) continue;
    const floorY = houseFloorY(site, seedHash);
    if (floorY === null) continue;
    for (let dz = 0; dz < VOXEL_HOUSE_SIZE; dz += 1) {
      for (let dx = 0; dx < VOXEL_HOUSE_SIZE; dx += 1) {
        const wx = hx + dx;
        const wz = hz + dz;
        if (wx < baseX || wx >= baseX + CHUNK_SIZE || wz < baseZ || wz >= baseZ + CHUNK_SIZE) continue;
        for (let rel = -3; rel <= 7; rel += 1) {
          const wy = floorY + rel;
          if (wy < baseY || wy >= baseY + CHUNK_SIZE || wy <= 0) continue;
          blocks[chunkIndex(wx - baseX, wy - baseY, wz - baseZ)] = houseBlockAt(dx, rel, dz, doorSouth);
        }
      }
    }
  }

  // Dorfwege: nur Grasflächen werden zu Pflaster, nie Wasser, Bäume oder Häuser
  for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
    for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
      if (!isVillagePath(baseX + lx, baseZ + lz)) continue;
      const ground = terrainColumnHeight(baseX + lx, baseZ + lz, seedHash);
      const ly = ground - baseY;
      if (ly < 0 || ly >= CHUNK_SIZE) continue;
      const idx = chunkIndex(lx, ly, lz);
      if (blocks[idx] === BLOCK_GRASS) blocks[idx] = BLOCK_COBBLE;
    }
  }

  // Laternen: zwei Pfosten aus Holz mit leuchtendem Block obenauf, nur auf trockenem Land
  for (const [lx0, lz0] of VOXEL_LANTERN_SITES) {
    if (lx0 < baseX || lx0 >= baseX + CHUNK_SIZE || lz0 < baseZ || lz0 >= baseZ + CHUNK_SIZE) continue;
    const ground = terrainColumnHeight(lx0, lz0, seedHash);
    if (ground <= VOXEL_WATER_LEVEL) continue;
    const column = [BLOCK_WOOD, BLOCK_WOOD, BLOCK_LANTERN, BLOCK_AIR];
    column.forEach((id, k) => {
      const wy = ground + 1 + k;
      if (wy >= baseY && wy < baseY + CHUNK_SIZE) blocks[chunkIndex(lx0 - baseX, wy - baseY, lz0 - baseZ)] = id;
    });
  }

  // Wegweiser: Pfosten mit Schild obenauf, nur auf trockenem Land
  for (const [sx0, sz0] of VOXEL_SIGN_SITES) {
    if (sx0 < baseX || sx0 >= baseX + CHUNK_SIZE || sz0 < baseZ || sz0 >= baseZ + CHUNK_SIZE) continue;
    const ground = terrainColumnHeight(sx0, sz0, seedHash);
    if (ground <= VOXEL_WATER_LEVEL) continue;
    [BLOCK_WOOD, BLOCK_SIGN, BLOCK_AIR].forEach((id, k) => {
      const wy = ground + 1 + k;
      if (wy >= baseY && wy < baseY + CHUNK_SIZE) blocks[chunkIndex(sx0 - baseX, wy - baseY, sz0 - baseZ)] = id;
    });
  }

  // Brunnen und Marktstand: Boden einebnen, Bau aufsetzen, nie ins Wasser
  for (const prop of VOXEL_VILLAGE_PROPS) {
    if (prop.x + prop.w <= baseX || prop.x >= baseX + CHUNK_SIZE || prop.z + prop.d <= baseZ || prop.z >= baseZ + CHUNK_SIZE) continue;
    const floorY = terrainColumnHeight(prop.x + (prop.w >> 1), prop.z + 1, seedHash);
    if (floorY <= VOXEL_WATER_LEVEL + 1) continue;
    for (let dz = 0; dz < prop.d; dz += 1) {
      for (let dx = 0; dx < prop.w; dx += 1) {
        const wx = prop.x + dx;
        const wz = prop.z + dz;
        if (wx < baseX || wx >= baseX + CHUNK_SIZE || wz < baseZ || wz >= baseZ + CHUNK_SIZE) continue;
        for (let rel = -3; rel <= 6; rel += 1) {
          const wy = floorY + rel;
          if (wy < baseY || wy >= baseY + CHUNK_SIZE || wy <= 0) continue;
          blocks[chunkIndex(wx - baseX, wy - baseY, wz - baseZ)] = propBlockAt(prop.kind, dx, rel, dz);
        }
      }
    }
  }

  // Spieltische im Dorf: ein Tisch auf dem Boden, darunter Planken, darüber frei
  for (const [sx, sz] of VOXEL_TABLE_SITES) {
    if (sx < baseX || sx >= baseX + CHUNK_SIZE || sz < baseZ || sz >= baseZ + CHUNK_SIZE) continue;
    const ground = terrainColumnHeight(sx, sz, seedHash);
    if (ground <= VOXEL_WATER_LEVEL) continue;
    const put = (wy: number, id: VoxelBlockId) => {
      if (wy >= baseY && wy < baseY + CHUNK_SIZE) blocks[chunkIndex(sx - baseX, wy - baseY, sz - baseZ)] = id;
    };
    put(ground, BLOCK_PLANKS);
    put(ground + 1, BLOCK_TABLE);
    put(ground + 2, BLOCK_AIR);
    put(ground + 3, BLOCK_AIR);
  }

  // Strukturen (3.F): erst hinter dem Startbereich, je Region höchstens eine
  if (gen2) applyStrukturen(blocks, baseX, baseY, baseZ, seedHash);

  if (options.playground !== false) applyPlayground(blocks, baseX, baseY, baseZ, seedHash);

  return { coord, blocks, revision: 1 };
}

/**
 * Bäume je Biom der Version 2: Gitter und Wurf wie Version 1, Dichte und Form nach Biom. `known` liefert Höhe und
 * Oberflächenbiom schon gerechneter Spalten (eigener Chunk), sonst wird die Spalte neu gerechnet.
 */
function treeAtGen2(
  wx: number,
  wz: number,
  seedHash: number,
  bounds: VoxelWorldBounds,
  known?: (wx: number, wz: number) => Gen2Column | null,
): { ground: number; tanne: boolean } | null {
  if (Math.hypot(wx - 8, wz - 8) < 4.5) return null;
  if (
    wx <= bounds.minCx * CHUNK_SIZE + 1 ||
    wx >= (bounds.maxCx + 1) * CHUNK_SIZE - 2 ||
    wz <= bounds.minCz * CHUNK_SIZE + 1 ||
    wz >= (bounds.maxCz + 1) * CHUNK_SIZE - 2
  ) {
    return null;
  }
  if (((wx % 4) + 4) % 4 !== 1 || ((wz % 4) + 4) % 4 !== 2) return null;
  const roll = hashInt2(wx, wz, seedHash ^ 0x7e31);
  if (roll < 0.14) return null; // dichtester Wald; alle anderen Biome verlangen mehr
  const col = known?.(wx, wz) ?? gen2Column(wx, wz, seedHash, TREE_COLUMN);
  const biome = col.surface;
  const need = biome === 'wiese' ? 0.56 : biome === 'wald' ? 0.14 : biome === 'schnee' ? 0.42 : biome === 'sumpf' ? 0.72 : 2;
  if (roll < need) return null;
  const h = col.height;
  if (h <= VOXEL_WATER_LEVEL + 1 || h >= (biome === 'wiese' ? 18 : 24)) return null;
  if (biome !== 'wiese' && strukturBedeckt(wx, wz, seedHash, 2)) return null;
  if (biome === 'wiese' && Math.hypot(wx, wz) > 46 && strukturBedeckt(wx, wz, seedHash, 2)) return null;
  const tanne = biome === 'schnee' || (biome === 'wald' && hashInt2(wx, wz, seedHash ^ 0x7a22e) < 0.45);
  return { ground: h, tanne };
}

/** Ein vom Generator gesetzter Baum (Stamm bei `x`, `z`, Boden bei `ground`); K6 #1851 zeichnet ihn auf Wunsch als Kenney-Modell. */
export interface VoxelGeneratedTree {
  x: number;
  z: number;
  ground: number;
  /** Tanne (Version 2: Schnee und Wald) statt Laubbaum. */
  tanne: boolean;
  /** Oberflächenbiom am Stamm (Version 1: immer `wiese`). */
  biome: VoxelBiome;
}

/**
 * Bäume, die der Generator an die Stämme `x0 <= x <= x1`, `z0 <= z <= z1` setzt (ohne spätere Überbauung durch Dorf,
 * Spielplatz oder Strukturen: das prüft, wer die Stämme mit den erzeugten Chunks vergleicht). Rein und deterministisch.
 */
export function voxelGeneratedTrees(
  seed: string | number,
  gen: VoxelGeneratorVersion,
  bounds: VoxelWorldBounds,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
): VoxelGeneratedTree[] {
  if (terrainForSeed(seed)) return [];
  const seedHash = typeof seed === 'number' ? seed >>> 0 : hashVoxelSeed(seed);
  const out: VoxelGeneratedTree[] = [];
  // Stämme stehen nur auf dem Gitter (x mod 4 = 1, z mod 4 = 2).
  const sx = x0 + ((((1 - x0) % 4) + 4) % 4);
  const sz = z0 + ((((2 - z0) % 4) + 4) % 4);
  for (let z = sz; z <= z1; z += 4) {
    for (let x = sx; x <= x1; x += 4) {
      if (gen >= 2) {
        const t = treeAtGen2(x, z, seedHash, bounds);
        if (t) out.push({ x, z, ground: t.ground + terrainShift(gen), tanne: t.tanne, biome: gen2Column(x, z, seedHash).surface });
      } else {
        const g = treeCrownAt(x, z, seedHash, bounds);
        if (g !== null) out.push({ x, z, ground: g, tanne: false, biome: 'wiese' });
      }
    }
  }
  return out;
}

const TREE_COLUMN: Gen2Column = { height: 0, biome: 'wiese', surface: 'wiese', mix: { wiese: 1, wald: 0, wueste: 0, schnee: 0, sumpf: 0 } };
const FILL_COLUMN: Gen2Column = { height: 0, biome: 'wiese', surface: 'wiese', mix: { wiese: 1, wald: 0, wueste: 0, schnee: 0, sumpf: 0 } };

const BIOME_CODES = ['wiese', 'wald', 'wueste', 'schnee', 'sumpf'] as const;

/** Spalten eines Chunk-Turms (Höhe, Oberflächenbiom): beide Chunks übereinander teilen sie (Streaming erzeugt sie nacheinander). */
interface Gen2Columns {
  height: Int16Array;
  biome: Uint8Array;
  /** Bäume mit Stamm im Chunk oder bis 2 Blöcke daneben (Kronen reichen über die Grenze). */
  trees: { x: number; z: number; ground: number; tanne: boolean }[];
}
const gen2ColumnCache = new Map<string, Gen2Columns>();

function gen2ColumnsOf(baseX: number, baseZ: number, seedHash: number, bounds: VoxelWorldBounds): Gen2Columns {
  const key = `${seedHash}:${baseX},${baseZ}:${bounds.minCx},${bounds.maxCx},${bounds.minCz},${bounds.maxCz}`;
  const have = gen2ColumnCache.get(key);
  if (have) return have;
  const out: Gen2Columns = { height: new Int16Array(CHUNK_SIZE * CHUNK_SIZE), biome: new Uint8Array(CHUNK_SIZE * CHUNK_SIZE), trees: [] };
  const col = FILL_COLUMN;
  for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
    for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
      gen2Column(baseX + lx, baseZ + lz, seedHash, col);
      out.height[lz * CHUNK_SIZE + lx] = col.height;
      out.biome[lz * CHUNK_SIZE + lx] = BIOME_CODES.indexOf(col.surface);
    }
  }
  const known = (wx: number, wz: number): Gen2Column | null => {
    const lx = wx - baseX;
    const lz = wz - baseZ;
    if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE) return null;
    TREE_COLUMN.height = out.height[lz * CHUNK_SIZE + lx]!;
    TREE_COLUMN.surface = BIOME_CODES[out.biome[lz * CHUNK_SIZE + lx]!]!;
    return TREE_COLUMN;
  };
  for (let tz = baseZ - 2; tz <= baseZ + CHUNK_SIZE + 1; tz += 1) {
    for (let tx = baseX - 2; tx <= baseX + CHUNK_SIZE + 1; tx += 1) {
      const tree = treeAtGen2(tx, tz, seedHash, bounds, known);
      if (tree) out.trees.push({ x: tx, z: tz, ...tree });
    }
  }
  if (gen2ColumnCache.size >= 96) {
    const first = gen2ColumnCache.keys().next().value;
    if (first !== undefined) gen2ColumnCache.delete(first);
  }
  gen2ColumnCache.set(key, out);
  return out;
}

/**
 * Höhlen und Erz wie Version 1, aber schneller: eine Rauschgitter-Zelle, deren acht Ecken alle unter der Schwelle liegen,
 * kann nirgends darüber liegen (die Interpolation bleibt zwischen den Ecken) – dann entfällt das teure 3D-Rauschen.
 */
function noiseAbove(baseX: number, baseY: number, baseZ: number, freqXZ: number, freqY: number, seed: number, limit: number): (wx: number, wy: number, wz: number, over?: number) => boolean {
  const x0 = Math.floor(baseX * freqXZ);
  const y0 = Math.floor(baseY * freqY);
  const z0 = Math.floor(baseZ * freqXZ);
  const nx = Math.floor((baseX + CHUNK_SIZE - 1) * freqXZ) - x0 + 1;
  const ny = Math.floor((baseY + CHUNK_SIZE - 1) * freqY) - y0 + 1;
  const nz = Math.floor((baseZ + CHUNK_SIZE - 1) * freqXZ) - z0 + 1;
  const max = new Float64Array(nx * ny * nz).fill(-1);
  return (wx, wy, wz, over = limit) => {
    const x = wx * freqXZ;
    const y = wy * freqY;
    const z = wz * freqXZ;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const i = ((ix - x0) * ny + (iy - y0)) * nz + (iz - z0);
    let m = max[i]!;
    if (m < 0) {
      m = 0;
      for (let k = 0; k < 8; k += 1) m = Math.max(m, hashInt3(ix + (k & 1), iy + ((k >> 1) & 1), iz + ((k >> 2) & 1), seed));
      max[i] = m;
    }
    return m >= over - 1e-9 && voxelNoise3D(x, y, z, seed) > over;
  };
}

/** Unterste Lage der Version 3: Fels mit Blasen und Erz, je tiefer, desto mehr. */
function fillDeepRock(blocks: Uint8Array, baseX: number, baseZ: number, seedHash: number): void {
  const isCaveAt = noiseAbove(baseX, 0, baseZ, 0.14, 0.17, seedHash ^ 0xdee9, 0.78);
  const isOreAt = noiseAbove(baseX, 0, baseZ, 0.31, 0.37, seedHash ^ 0x0e3, 0.86);
  for (let y = 0; y < CHUNK_SIZE; y += 1) {
    const ore = 0.76 + y * 0.008;
    for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
      for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
        const [wx, wz] = [baseX + lx, baseZ + lz];
        if (y >= 2 && y <= 13 && isCaveAt(wx, y, wz)) continue;
        blocks[chunkIndex(lx, y, lz)] = y > 0 && isOreAt(wx, y, wz, ore) ? BLOCK_ORE : BLOCK_STONE;
      }
    }
  }
}

/** Gelände, Pflanzen und Bäume der Version 2 in einen Chunk; im Startbereich genau wie Version 1. */
function fillTerrainGen2(blocks: Uint8Array, baseX: number, baseY: number, baseZ: number, seedHash: number, bounds: VoxelWorldBounds): void {
  const columns = gen2ColumnsOf(baseX, baseZ, seedHash, bounds);
  const isCaveAt = noiseAbove(baseX, baseY, baseZ, 0.14, 0.17, seedHash ^ 0xcafe, 0.72);
  const isOreAt = noiseAbove(baseX, baseY, baseZ, 0.31, 0.37, seedHash ^ 0x0e2, 0.9);
  const put = (wx: number, wy: number, wz: number, id: VoxelBlockId, onlyAir = false) => {
    if (wx < baseX || wx >= baseX + CHUNK_SIZE || wz < baseZ || wz >= baseZ + CHUNK_SIZE || wy < baseY || wy >= baseY + CHUNK_SIZE) return;
    const idx = chunkIndex(wx - baseX, wy - baseY, wz - baseZ);
    if (!onlyAir || blocks[idx] === BLOCK_AIR) blocks[idx] = id;
  };
  for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
    const wz = baseZ + lz;
    for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
      const wx = baseX + lx;
      const surfaceY = columns.height[lz * CHUNK_SIZE + lx]!;
      const biome = BIOME_CODES[columns.biome[lz * CHUNK_SIZE + lx]!]!;
      const distSpawn = Math.hypot(wx - 8, wz - 8);
      let top: VoxelBlockId;
      if (biome === 'wueste') top = BLOCK_SAND;
      else if (biome === 'schnee') top = surfaceY <= VOXEL_WATER_LEVEL ? BLOCK_SAND : BLOCK_SNOW;
      else if (biome === 'sumpf') top = surfaceY <= VOXEL_WATER_LEVEL ? BLOCK_DIRT : hashInt2(wx, wz, seedHash ^ 0x3005) < 0.6 ? BLOCK_MOOS : BLOCK_GRASS;
      else top = surfaceY <= VOXEL_WATER_LEVEL ? BLOCK_SAND : surfaceY >= VOXEL_SNOW_LEVEL ? BLOCK_SNOW : BLOCK_GRASS;

      for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
        const wy = baseY + ly;
        let block: VoxelBlockId = BLOCK_AIR;
        if (wy === 0) {
          block = BLOCK_STONE;
        } else if (wy <= surfaceY) {
          const isCave = wy >= 2 && wy <= surfaceY - 2 && distSpawn > 5.5 && isCaveAt(wx, wy, wz);
          if (!isCave) {
            if (wy === surfaceY) block = top;
            else if (wy >= surfaceY - 2) block = biome === 'wueste' ? BLOCK_SAND : BLOCK_DIRT;
            else if (biome === 'wueste' && wy >= surfaceY - 4) block = BLOCK_LEHM;
            else block = wy < surfaceY - 4 && isOreAt(wx, wy, wz) ? BLOCK_ORE : BLOCK_STONE;
          }
        } else if (wy <= VOXEL_WATER_LEVEL && surfaceY < VOXEL_WATER_LEVEL) {
          // Im Schneeland frieren Seen oben zu
          block = biome === 'schnee' && wy === VOXEL_WATER_LEVEL ? BLOCK_EIS : BLOCK_WATER;
        }
        if (block !== BLOCK_AIR) blocks[chunkIndex(lx, ly, lz)] = block;
      }

      // Pflanzen: Kakteen in der Wüste, Glühpilze auf Moos im Sumpf (nicht an Strukturen)
      if (biome === 'wueste' && surfaceY > VOXEL_WATER_LEVEL && ((wx % 5) + 5) % 5 === 2 && ((wz % 5) + 5) % 5 === 3) {
        const r = hashInt2(wx, wz, seedHash ^ 0xcac7);
        if (r < 0.4 && !strukturBedeckt(wx, wz, seedHash, 1)) {
          const tall = 1 + Math.floor(hashInt2(wx, wz, seedHash ^ 0xca5) * 3);
          for (let k = 1; k <= tall; k += 1) put(wx, surfaceY + k, wz, BLOCK_KAKTUS);
        }
      } else if (top === BLOCK_MOOS && hashInt2(wx, wz, seedHash ^ 0x9105) < 0.015 && !strukturBedeckt(wx, wz, seedHash, 1)) {
        put(wx, surfaceY + 1, wz, BLOCK_GLUEHPILZ);
      }
    }
  }

  // Bäume: Laubbaum (Stamm + 3×3-Krone wie Version 1) oder Tanne (höher, schmale Spitze)
  {
    for (const tree of columns.trees) {
      const tx = tree.x;
      const tz = tree.z;
      const g = tree.ground;
      if (tree.tanne) {
        for (let dy = 1; dy <= 4; dy += 1) put(tx, g + dy, tz, BLOCK_WOOD);
        for (let dz = -1; dz <= 1; dz += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (dx === 0 && dz === 0) continue;
            put(tx + dx, g + 3, tz + dz, BLOCK_LEAF, true);
            if (dx === 0 || dz === 0) put(tx + dx, g + 4, tz + dz, BLOCK_LEAF, true);
          }
        }
        put(tx, g + 5, tz, BLOCK_LEAF, true);
        put(tx, g + 6, tz, BLOCK_LEAF, true);
        continue;
      }
      const trunkTop = g + 3;
      for (let dy = 1; dy <= 3; dy += 1) put(tx, g + dy, tz, BLOCK_WOOD);
      for (let wy = trunkTop; wy <= trunkTop + 2; wy += 1) {
        const r = wy === trunkTop + 2 ? 0 : 1;
        for (let dz = -r; dz <= r; dz += 1) {
          for (let dx = -r; dx <= r; dx += 1) {
            if (wy === trunkTop && dx === 0 && dz === 0) continue;
            put(tx + dx, wy, tz + dz, BLOCK_LEAF, true);
          }
        }
      }
    }
  }
}

/** Setzt den Spielplatz (Boden einebnen, Bau aufsetzen, Platz darüber freiräumen) in einen Chunk. */
function applyPlayground(blocks: Uint8Array, baseX: number, baseY: number, baseZ: number, seedHash: number): void {
  const pg = VOXEL_PLAYGROUND;
  if (pg.x + pg.w <= baseX || pg.x >= baseX + CHUNK_SIZE || pg.z + pg.d <= baseZ || pg.z >= baseZ + CHUNK_SIZE) return;
  const floorY = playgroundFloorY(seedHash);
  for (let dz = 0; dz < pg.d; dz += 1) {
    for (let dx = 0; dx < pg.w; dx += 1) {
      const wx = pg.x + dx;
      const wz = pg.z + dz;
      if (wx < baseX || wx >= baseX + CHUNK_SIZE || wz < baseZ || wz >= baseZ + CHUNK_SIZE) continue;
      for (let rel = -floorY + 1; rel <= PLAYGROUND_CLEAR; rel += 1) {
        const wy = floorY + rel;
        if (wy < baseY || wy >= baseY + CHUNK_SIZE || wy <= 0) continue;
        blocks[chunkIndex(wx - baseX, wy - baseY, wz - baseZ)] = playgroundBlockAt(dx, rel, dz);
      }
    }
  }
}

/** Blockabfrage mit Zustand (#1843): wie `VoxelBlockQuery` in `voxelPhysics.ts`, hier immer mit `meta`. */
export type VoxelGridQuery = ((wx: number, wy: number, wz: number) => number) & {
  meta: (wx: number, wy: number, wz: number) => number;
  /** Abgeleitetes Fließwasser (3.B, #1848), 0 ohne Wasserfeld. */
  fluid: (wx: number, wy: number, wz: number) => number;
};

export function isValidVoxelMeta(meta: unknown): meta is number {
  return typeof meta === 'number' && Number.isInteger(meta) && meta >= 0 && meta <= 255;
}

/** Schreibt Kennung und Zustand einer Zelle; das `meta`-Feld entsteht erst beim ersten Zustand ≠ 0 (#1843). */
export function writeVoxelCell(chunk: ChunkData, idx: number, blockType: number, meta = 0): void {
  chunk.blocks[idx] = blockType;
  if (meta !== 0) {
    if (!chunk.meta) chunk.meta = new Uint8Array(CHUNK_VOLUME);
    chunk.meta[idx] = meta;
  } else if (chunk.meta) {
    chunk.meta[idx] = 0;
  }
}

/** Hält eine begrenzte Voxel-Welt aus 16×16×16-Chunks plus angewandte Deltas. */
export class VoxelWorldGrid {
  readonly seed: string;
  readonly bounds: VoxelWorldBounds;
  readonly chunks = new Map<string, ChunkData>();
  /** Mit Streaming entstehen Chunks erst bei Bedarf (`ensureChunk`) und können wieder weichen (`evict`). */
  readonly streaming: boolean;
  /** Generator-Version (3.F, #1847): 1 = wie bisher, 2 = Biome und Strukturen, 3 = dazu tiefe Höhlen (#2230). */
  readonly gen: VoxelGeneratorVersion;
  private readonly deltaMap = new Map<string, VoxelDeltaTuple>();
  private readonly chunkDeltas = new Map<string, Map<number, VoxelDeltaTuple>>();

  constructor(
    seed = 'kloetzchenland',
    bounds: VoxelWorldBounds = DEFAULT_VOXEL_WORLD_BOUNDS,
    deltas: readonly VoxelDeltaTuple[] = [],
    options: { streaming?: boolean; gen?: VoxelGeneratorVersion } = {},
  ) {
    this.seed = seed;
    this.bounds = { ...bounds };
    this.streaming = options.streaming === true;
    this.gen = options.gen === 2 || options.gen === 3 ? options.gen : 1;
    if (!this.streaming) {
      for (const coord of enumerateChunkCoords(this.bounds)) {
        this.chunks.set(chunkKey(coord), generateVoxelChunk(coord, this.seed, this.bounds, { gen: this.gen }));
      }
    }
    this.applyDeltas(deltas);
  }

  private recordDelta(delta: VoxelDeltaTuple): void {
    const [cx, cy, cz, idx] = delta;
    this.deltaMap.set(`${cx},${cy},${cz}:${idx}`, delta);
    const key = chunkKey([cx, cy, cz]);
    let perChunk = this.chunkDeltas.get(key);
    if (!perChunk) {
      perChunk = new Map();
      this.chunkDeltas.set(key, perChunk);
    }
    perChunk.set(idx, delta);
  }

  /** Lädt (erzeugt) einen Chunk samt gespeicherter Änderungen; außerhalb der Grenzen `undefined`. */
  ensureChunk(coord: ChunkCoord): ChunkData | undefined {
    const key = chunkKey(coord);
    const have = this.chunks.get(key);
    if (have) return have;
    if (!this.streaming || !this.hasChunk(coord)) return undefined;
    const chunk = generateVoxelChunk(coord, this.seed, this.bounds, { gen: this.gen });
    const perChunk = this.chunkDeltas.get(key);
    if (perChunk) {
      for (const d of perChunk.values()) writeVoxelCell(chunk, d[3], d[4], d[5] ?? 0);
    }
    this.chunks.set(key, chunk);
    return chunk;
  }

  /** Wirft geladene Chunks weg, die `keep` nicht behält; Änderungen bleiben gespeichert. */
  evict(keep: (coord: ChunkCoord) => boolean): ChunkCoord[] {
    const removed: ChunkCoord[] = [];
    for (const [key, chunk] of this.chunks) {
      if (!keep(chunk.coord)) {
        this.chunks.delete(key);
        this.fluidFields.delete(key);
        removed.push(chunk.coord);
      }
    }
    return removed;
  }

  hasChunk(coord: ChunkCoord): boolean {
    const [cx, cy, cz] = coord;
    return (
      cx >= this.bounds.minCx &&
      cx <= this.bounds.maxCx &&
      cy >= this.bounds.minCy &&
      cy <= this.bounds.maxCy &&
      cz >= this.bounds.minCz &&
      cz <= this.bounds.maxCz
    );
  }

  getChunk(coord: ChunkCoord): ChunkData | undefined {
    return this.chunks.get(chunkKey(coord));
  }

  getBlock(wx: number, wy: number, wz: number): number {
    const { coord, idx } = worldToChunkCoord(wx, wy, wz);
    const chunk = this.chunks.get(chunkKey(coord)) ?? this.ensureChunk(coord);
    if (!chunk) {
      // Boden unter y=0 und Außenränder wirken wie feste unsichtbare Grenze
      return wy < this.bounds.minCy * CHUNK_SIZE ||
        wx < this.bounds.minCx * CHUNK_SIZE ||
        wx >= (this.bounds.maxCx + 1) * CHUNK_SIZE ||
        wz < this.bounds.minCz * CHUNK_SIZE ||
        wz >= (this.bounds.maxCz + 1) * CHUNK_SIZE
        ? BLOCK_STONE
        : BLOCK_AIR;
    }
    return chunk.blocks[idx]!;
  }

  /** Zustand (`meta`, #1843) des Blocks an `(wx, wy, wz)`; 0 ohne Zustand oder außerhalb geladener Chunks. */
  getMeta(wx: number, wy: number, wz: number): number {
    const { coord, idx } = worldToChunkCoord(wx, wy, wz);
    const chunk = this.chunks.get(chunkKey(coord)) ?? this.ensureChunk(coord);
    return chunk?.meta?.[idx] ?? 0;
  }

  /**
   * Abgeleitete Wasserfelder je Chunk (3.B, #1848; 18³ mit Rand wie `ChunkFluidField`), nur für Chunks mit Fließwasser.
   * Kommen aus dem Mesher-Worker; nicht gespeichert, nicht im Netz.
   */
  private readonly fluidFields = new Map<string, Uint8Array>();

  setFluidField(coord: ChunkCoord, field: Uint8Array | null | undefined): void {
    const key = chunkKey(coord);
    if (field) this.fluidFields.set(key, field);
    else this.fluidFields.delete(key);
  }

  getFluidField(coord: ChunkCoord): Uint8Array | undefined {
    return this.fluidFields.get(chunkKey(coord));
  }

  clearFluidFields(): void {
    this.fluidFields.clear();
  }

  /** Wasserbyte (Stufe, Bit 4 fällt) an einer Weltzelle; 0 ohne Fließwasser. */
  getFluid(wx: number, wy: number, wz: number): number {
    if (this.fluidFields.size === 0) return 0;
    const { coord, idx } = worldToChunkCoord(wx, wy, wz);
    const field = this.fluidFields.get(chunkKey(coord));
    if (!field) return 0;
    const lx = idx & 15;
    const lz = (idx >> 4) & 15;
    const ly = (idx >> 8) & 15;
    const n = CHUNK_SIZE + 2;
    return field[((ly + 1) * n + (lz + 1)) * n + (lx + 1)] ?? 0;
  }

  private query: VoxelGridQuery | null = null;

  /**
   * Blockabfrage für Physik, Raycast und Mesher-Nachbarn: eine Funktion `(x, y, z) => Kennung` mit `meta` für den Zustand
   * (Tür offen, Treppe gedreht). Einmal erzeugt und wiederverwendet.
   */
  blockQuery(): VoxelGridQuery {
    if (!this.query) {
      const q = ((wx: number, wy: number, wz: number) => this.getBlock(wx, wy, wz)) as VoxelGridQuery;
      q.meta = (wx: number, wy: number, wz: number) => this.getMeta(wx, wy, wz);
      q.fluid = (wx: number, wy: number, wz: number) => this.getFluid(wx, wy, wz);
      this.query = q;
    }
    return this.query;
  }

  isInsideWorld(wx: number, wy: number, wz: number): boolean {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);
    return (
      ix >= this.bounds.minCx * CHUNK_SIZE &&
      ix < (this.bounds.maxCx + 1) * CHUNK_SIZE &&
      iy >= this.bounds.minCy * CHUNK_SIZE &&
      iy < (this.bounds.maxCy + 1) * CHUNK_SIZE &&
      iz >= this.bounds.minCz * CHUNK_SIZE &&
      iz < (this.bounds.maxCz + 1) * CHUNK_SIZE
    );
  }

  private bumpChunkAndNeighbors(coord: ChunkCoord, lx: number, ly: number, lz: number): ChunkCoord[] {
    const dirty: ChunkCoord[] = [coord];
    const ch = this.chunks.get(chunkKey(coord));
    if (ch) ch.revision += 1;

    const nudge = (dcx: number, dcy: number, dcz: number) => {
      const nc: ChunkCoord = [coord[0] + dcx, coord[1] + dcy, coord[2] + dcz];
      const nch = this.chunks.get(chunkKey(nc));
      if (nch) {
        nch.revision += 1;
        dirty.push(nc);
      }
    };
    if (lx === 0) nudge(-1, 0, 0);
    if (lx === CHUNK_SIZE - 1) nudge(1, 0, 0);
    if (ly === 0) nudge(0, -1, 0);
    if (ly === CHUNK_SIZE - 1) nudge(0, 1, 0);
    if (lz === 0) nudge(0, 0, -1);
    if (lz === CHUNK_SIZE - 1) nudge(0, 0, 1);
    return dirty;
  }

  /**
   * Setzt einen Block an `(wx, wy, wz)` mit Zustand `meta` (0..255, #1843), zeichnet Delta auf und gibt betroffene Chunks
   * zurück. Gleicher Block mit anderem Zustand (Tür öffnen) ist eine Änderung; das Delta trägt `meta` nur, wenn es nicht 0 ist.
   */
  setBlock(wx: number, wy: number, wz: number, blockType: number, meta = 0): { delta: VoxelDeltaTuple; dirty: ChunkCoord[] } | null {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);
    if (iy <= 0) return null; // Grundgestein bei y=0 bleibt unzerstörbar
    if (!this.isInsideWorld(ix, iy, iz)) return null;
    if (!isValidVoxelBlockId(blockType)) return null;
    if (!isValidVoxelMeta(meta)) return null;

    const { coord, lx, ly, lz, idx } = worldToChunkCoord(ix, iy, iz);
    const chunk = this.chunks.get(chunkKey(coord)) ?? this.ensureChunk(coord);
    if (!chunk) return null;
    if (chunk.blocks[idx] === blockType && (chunk.meta?.[idx] ?? 0) === meta) return null;

    writeVoxelCell(chunk, idx, blockType, meta);
    const delta: VoxelDeltaTuple = meta ? [coord[0], coord[1], coord[2], idx, blockType, meta] : [coord[0], coord[1], coord[2], idx, blockType];
    this.recordDelta(delta);
    const dirty = this.bumpChunkAndNeighbors(coord, lx, ly, lz);
    return { delta, dirty };
  }

  applyDelta(incoming: VoxelDeltaTuple): ChunkCoord[] {
    const [cx, cy, cz, idx, blockType] = incoming;
    const meta = incoming[5] ?? 0;
    if (!this.hasChunk([cx, cy, cz])) return [];
    if (!Number.isInteger(idx) || idx < 0 || idx >= CHUNK_VOLUME) return [];
    if (!isValidVoxelBlockId(blockType)) return [];
    if (!isValidVoxelMeta(meta)) return [];
    const [lx, ly, lz] = indexToLocal(idx);
    const wy = cy * CHUNK_SIZE + ly;
    if (wy <= 0) return [];

    const coord: ChunkCoord = [cx, cy, cz];
    const delta: VoxelDeltaTuple = meta ? [cx, cy, cz, idx, blockType, meta] : [cx, cy, cz, idx, blockType];
    if (this.streaming) this.recordDelta(delta);
    const chunk = this.chunks.get(chunkKey(coord));
    if (!chunk) return [];
    writeVoxelCell(chunk, idx, blockType, meta);
    if (!this.streaming) this.recordDelta(delta);
    return this.bumpChunkAndNeighbors(coord, lx, ly, lz);
  }

  applyDeltas(deltas: readonly VoxelDeltaTuple[]): ChunkCoord[] {
    const touched = new Map<string, ChunkCoord>();
    for (const d of deltas) {
      for (const c of this.applyDelta(d)) {
        touched.set(chunkKey(c), c);
      }
    }
    return [...touched.values()];
  }

  getDeltas(): VoxelDeltaTuple[] {
    return [...this.deltaMap.values()];
  }

  /** Findet einen trockenen Startpunkt in der Mitte der Welt. */
  findSpawnPoint(cx = 8, cz = 8): readonly [number, number, number] {
    for (let radius = 0; radius <= 10; radius += 1) {
      for (let dz = -radius; dz <= radius; dz += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          const x = cx + dx;
          const z = cz + dz;
          if (!this.isInsideWorld(x, 2, z)) continue;
          for (let y = (this.bounds.maxCy + 1) * CHUNK_SIZE - 3; y >= 1; y -= 1) {
            const here = this.getBlock(x, y, z);
            if (!getVoxelBlockDef(here).solid) continue;
            if (
              this.getBlock(x, y + 1, z) === BLOCK_AIR &&
              this.getBlock(x, y + 2, z) === BLOCK_AIR
            ) {
              return [x + 0.5, y + 1, z + 0.5];
            }
          }
        }
      }
    }
    return [8.5, 11 + terrainShift(this.gen), 8.5];
  }
}

export function isValidVoxelDelta(
  raw: unknown,
  bounds: VoxelWorldBounds = DEFAULT_VOXEL_WORLD_BOUNDS,
): raw is VoxelDeltaTuple {
  if (!Array.isArray(raw) || (raw.length !== 5 && raw.length !== 6)) return false;
  const [cx, cy, cz, idx, block, meta] = raw;
  if (
    typeof cx !== 'number' ||
    typeof cy !== 'number' ||
    typeof cz !== 'number' ||
    typeof idx !== 'number' ||
    typeof block !== 'number'
  ) {
    return false;
  }
  if (
    !Number.isInteger(cx) ||
    !Number.isInteger(cy) ||
    !Number.isInteger(cz) ||
    !Number.isInteger(idx) ||
    !Number.isInteger(block)
  ) {
    return false;
  }
  if (
    cx < bounds.minCx ||
    cx > bounds.maxCx ||
    cy < bounds.minCy ||
    cy > bounds.maxCy ||
    cz < bounds.minCz ||
    cz > bounds.maxCz
  ) {
    return false;
  }
  if (idx < 0 || idx >= CHUNK_VOLUME) return false;
  if (!isValidVoxelBlockId(block)) return false;
  if (raw.length === 6 && !(typeof meta === 'number' && Number.isInteger(meta) && meta >= 0 && meta <= 255)) return false;
  const [, ly] = indexToLocal(idx);
  if (cy * CHUNK_SIZE + ly <= 0) return false;
  return true;
}

export function serializeVoxelDeltas(deltas: readonly VoxelDeltaTuple[]): string {
  return JSON.stringify(deltas);
}

export function parseVoxelDeltas(
  raw: string,
  bounds: VoxelWorldBounds = DEFAULT_VOXEL_WORLD_BOUNDS,
  maxDeltas = 4096,
): VoxelDeltaTuple[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: VoxelDeltaTuple[] = [];
    for (const item of parsed) {
      if (out.length >= maxDeltas) break;
      if (isValidVoxelDelta(item, bounds)) {
        // Das 6. Element (Zustand) bleibt nur, wenn es nicht 0 ist.
        out.push(item[5] ? [item[0], item[1], item[2], item[3], item[4], item[5]] : [item[0], item[1], item[2], item[3], item[4]]);
      }
    }
    return out;
  } catch {
    return [];
  }
}
