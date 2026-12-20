import type { KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';

/*
 * Motive der Kenney-Optik von „Brezelbach 3D“ (K5 #1851): EINE Tabelle, welche Katalogart (`BuildingCatalogSpec.id`) mit
 * welchen Kenney-Modellen gezeichnet wird. Die Platzierungslogik (`kenney.ts`) kennt weder Namen noch Texte der Welt; wird
 * die Welt umbenannt oder umgebaut (Vorhaben Mutschelland, #2081), ändert sich nur diese Datei (und der Katalog). Rein,
 * ohne three und DOM. Maße in Metern im Ortsrahmen des Bauwerks: Mitte des Grundrisses bei (0, 0), Boden bei y = 0,
 * Vorderseite (Tür) bei +z, unabhängig von der Drehung im Dorf.
 */

export const TOWN = 'fantasy-town-kit';
export const CASTLE = 'castle-kit';
export const PLATFORMER = 'platformer-kit';

/** Ein Kenney-Teil im Ortsrahmen. */
export interface MotivTeil {
  kit: string;
  model: string;
  pos: KenneyVec3;
  rotY?: KenneyRotY;
  scale?: number | KenneyVec3;
}

/** Dachfirst (Kappe entlang des Firsts, hebt die zwei Dachflächen von oben ab) und Schornstein der Häuser (Fantasy Town Kit). */
export const DACH_FIRST = 'roof-high-gable-top';
export const DACH_SCHORNSTEIN = 'chimney';

/** Wandmodelle eines Hausstils (Fantasy Town Kit). */
export interface HausStil {
  wand: string;
  fenster: string;
  oben: string;
  tuer: string;
  giebel: string;
}

export const STIL_HOLZ: HausStil = {
  wand: 'wall-wood',
  fenster: 'wall-wood-window-shutters',
  oben: 'wall-wood-detail-cross',
  tuer: 'wall-wood-doorway-round',
  giebel: 'wall-wood-slope',
};
export const STIL_STEIN: HausStil = {
  wand: 'wall',
  fenster: 'wall-window-glass',
  oben: 'wall-window-stone',
  tuer: 'wall-doorway-round',
  giebel: 'wall-slope',
};

/** Haus aus Wandplatten: Grundriss `breite` × `tiefe`, `stockwerke` Stockwerke, zusammen `wandHoehe` hoch, Satteldach. */
export interface HausMotiv {
  art: 'haus';
  stil: HausStil;
  breite: number;
  tiefe: number;
  wandHoehe: number;
  stockwerke: number;
  /** Zusatzteile (Fahnen, Schornstein …) im Ortsrahmen. */
  zusatz?: readonly MotivTeil[];
}

/** Burgturm (Castle Kit): Sockel, zwei Fenstergeschosse und spitzes Dach. */
export interface TurmMotiv {
  art: 'turm';
  breite: number;
  /** Höhe eines Geschosses. */
  geschoss: number;
  dach: number;
}

/** Freie Zusammenstellung aus Einzelteilen. */
export interface TeileMotiv {
  art: 'teile';
  teile: readonly MotivTeil[];
}

export type Motiv = HausMotiv | TurmMotiv | TeileMotiv;

const t = (kit: string, model: string, pos: KenneyVec3, scale?: number | KenneyVec3, rotY?: KenneyRotY): MotivTeil => ({ kit, model, pos, scale, rotY });

/**
 * Zuordnung Katalogart → Motiv. Arten ohne Eintrag bleiben in der bisherigen Darstellung (Modell bzw. Klötzchen).
 * Zielhöhen folgen `heightMeters` bzw. `modelHeight` des Katalogs, damit Kollision und Bild zusammenpassen.
 */
export const MOTIVE: Readonly<Record<string, Motiv>> = {
  // --- Wege ---
  'weg-pflaster': { art: 'teile', teile: [t(TOWN, 'road-edge', [0, 0.01, 0], [2, 1, 2]), t(PLATFORMER, 'stones', [0, 0.05, 0], [2.7, 1, 2.7], 90)] },
  'weg-holz': { art: 'teile', teile: [t(TOWN, 'planks', [0, 0.0, 0], [2, 0.8, 2])] },

  // --- Häuser ---
  'haus-giebel': { art: 'haus', stil: STIL_STEIN, breite: 3.4, tiefe: 3.4, wandHoehe: 2.6, stockwerke: 1 },
  'haus-laden': {
    art: 'haus',
    stil: STIL_HOLZ,
    breite: 3.4,
    tiefe: 3.0,
    wandHoehe: 2.4,
    stockwerke: 1,
    zusatz: [t(TOWN, 'banner-red', [1.2, 1.4, 1.52], 1.6), t(TOWN, 'cart', [0.0, 0, 1.9], 0.9, 90)],
  },
  'haus-taverne': {
    art: 'haus',
    stil: STIL_HOLZ,
    breite: 3.6,
    tiefe: 3.2,
    wandHoehe: 3.4,
    stockwerke: 2,
    zusatz: [t(TOWN, 'lantern', [-1.5, 0, 1.75], 1.3), t(TOWN, 'stall-bench', [1.0, 0, 1.85], [2, 2, 2])],
  },
  'haus-turm': { art: 'turm', breite: 2.8, geschoss: 1.35, dach: 1.4 },
  'haus-fachwerk': { art: 'haus', stil: STIL_HOLZ, breite: 3.4, tiefe: 3.0, wandHoehe: 3.6, stockwerke: 2 },

  // --- Markt ---
  marktstand: {
    art: 'teile',
    teile: [t(TOWN, 'stall-red', [-1.0, 0, 0], 2), t(TOWN, 'stall-green', [1.0, 0, 0], 2)],
  },
  brunnen: { art: 'teile', teile: [t(TOWN, 'fountain-round-detail', [0, 0, 0], 0.95), t(TOWN, 'lantern', [0, 0.3, 0], 1.0)] },
  kisten: {
    art: 'teile',
    teile: [t(PLATFORMER, 'crate-strong', [-0.35, 0, 0.2], 1.5), t(PLATFORMER, 'crate', [0.45, 0, -0.1], 1.3), t(PLATFORMER, 'crate-item', [-0.35, 0.9, 0.2], 1.1, 90)],
  },

  // --- Natur ---
  'baum-eiche': { art: 'teile', teile: [t(TOWN, 'tree-high', [0, 0, 0], 1.3)] },
  'baum-tanne': { art: 'teile', teile: [t(PLATFORMER, 'tree-pine', [0, 0, 0], 1.8)] },
  busch: { art: 'teile', teile: [t(TOWN, 'hedge-large-curved', [0, 0, 0], 1.5)] },
  blumenbeet: { art: 'teile', teile: [t(PLATFORMER, 'flowers', [0, 0, 0], 2), t(PLATFORMER, 'flowers-tall', [0.4, 0, -0.3], 1.6)] },

  // --- Deko ---
  laterne: { art: 'teile', teile: [t(TOWN, 'lantern', [0, 0, 0], 1.7)] },
  bank: { art: 'teile', teile: [t(TOWN, 'stall-bench', [0, 0, 0], [2.4, 2.4, 2.4], 90)] },
  fass: { art: 'teile', teile: [t(PLATFORMER, 'barrel', [0, 0, 0], 2)] },
  zaun: { art: 'teile', teile: [t(PLATFORMER, 'fence-straight', [0, 0, 0], [1.9, 2.2, 2.5])] },
  'brezel-denkmal': {
    art: 'teile',
    teile: [t(TOWN, 'pillar-stone', [0, 0, 0], [3, 0.8, 3]), t(PLATFORMER, 'coin-gold', [0, 0.85, 0], 2)],
  },
};

/**
 * Gelände der Insel in Kenney-Optik (K5, zweite Stufe): Modelle für Boden, Randbäume, Strand und Steg. Die Voxel-Platte
 * bleibt für Höhe und Kollision (`b3d-island-floor`), die Optik legt sich nur darüber (`kenney.ts`, `kenneyGelaende`).
 */
export const GELAENDE = {
  /** Flache Wiese über der ganzen Platte (eine Fläche, auf die Platte gestreckt). */
  boden: { kit: CASTLE, model: 'ground' },
  /** Bäume am Rand der Platte, abwechselnd. */
  randBaeume: [
    { kit: PLATFORMER, model: 'tree', scale: 1.5 },
    { kit: PLATFORMER, model: 'tree-pine', scale: 1.7 },
    { kit: CASTLE, model: 'tree-large', scale: 1.9 },
  ],
  /** Kleinkram am Rand der Wiese (Gräser, Blumen, Pilze). */
  randKraut: [
    { kit: PLATFORMER, model: 'grass', scale: 1.6 },
    { kit: PLATFORMER, model: 'flowers', scale: 1.6 },
    { kit: PLATFORMER, model: 'plant', scale: 1.8 },
    { kit: PLATFORMER, model: 'mushrooms', scale: 1.4 },
  ],
  /** Steine am Strand. */
  strand: [
    { kit: CASTLE, model: 'rocks-small', scale: 1.1 },
    { kit: PLATFORMER, model: 'rocks', scale: 1.6 },
    { kit: TOWN, model: 'rock-small', scale: 0.9 },
    { kit: PLATFORMER, model: 'stones', scale: 2.2 },
  ],
  /** Steg ins Wasser (nur Zierde, keine Kollision). */
  stegBrett: { kit: TOWN, model: 'planks' },
  stegPfahl: { kit: TOWN, model: 'pillar-wood' },
  stegSchild: { kit: PLATFORMER, model: 'sign' },
} as const;
