/**
 * Figurenkatalog für 3D-Spielfiguren im Tisch-Baukasten (P4, #1458).
 * Verbindet Katalogschlüssel (z. B. `ludo.kegel`) mit der verdichteten GLB-Datei, Zielhöhe,
 * Kollisionsform und wählbaren Figurensätzen je Spiel. Fehlt ein Schlüssel oder ist „Klassisch“
 * gewählt, fällt die Darstellung nahtlos auf Grundkörper zurück.
 */
import entries from './modelle.json';

export type CollisionSpec =
  | { form: 'cylinder'; halbhoehe: number; radius: number }
  | { form: 'capsule'; halbhoehe: number; radius: number }
  | { form: 'convex'; punkte: [number, number, number][]; anzahlPunkte: number };

export interface FigureModelSpec {
  key: string;
  title: string;
  url: string;
  lod1Url?: string;
  heightMeter: number;
  triangles: number;
  sizeKb: number;
  collision: CollisionSpec;
  /** Material-Färbung nach Spielerfarbe (Standard `true`: helle Grundtextur wird multipliziert). */
  tintable: boolean;
}

export type TableFigureSetId = 'models' | 'classic';

export interface TableFigureSetChoice {
  id: TableFigureSetId;
  label: string;
}

/** Explizite URL-Zuordnung, damit Vite nur im 3D-Chunk die zugehörigen GLBs als Asset bündelt. */
const MODEL_URLS: Record<string, { lod0: string; lod1?: string }> = {
  'ludo.kegel': {
    lod0: new URL('./modelle/ludo/kegel.glb', import.meta.url).href,
    lod1: new URL('./modelle/ludo/kegel-lod1.glb', import.meta.url).href,
  },
  'halma.murmel': {
    lod0: new URL('./modelle/halma/murmel.glb', import.meta.url).href,
    lod1: new URL('./modelle/halma/murmel-lod1.glb', import.meta.url).href,
  },
  'go.stein': {
    lod0: new URL('./modelle/go/stein.glb', import.meta.url).href,
    lod1: new URL('./modelle/go/stein-lod1.glb', import.meta.url).href,
  },
  'reversi.stein': {
    lod0: new URL('./modelle/reversi/stein.glb', import.meta.url).href,
    lod1: new URL('./modelle/reversi/stein-lod1.glb', import.meta.url).href,
  },
};

const catalogMap = new Map<string, FigureModelSpec>();
for (const entry of entries as {
  schluessel: string;
  titel: string;
  dreiecke: number;
  groesseKb: number;
  hoeheMeter: number;
  kollision: CollisionSpec;
}[]) {
  const urls = MODEL_URLS[entry.schluessel];
  if (!urls) continue;
  catalogMap.set(entry.schluessel, {
    key: entry.schluessel,
    title: entry.titel,
    url: urls.lod0,
    lod1Url: urls.lod1,
    heightMeter: entry.hoeheMeter,
    triangles: entry.dreiecke,
    sizeKb: entry.groesseKb,
    collision: entry.kollision,
    tintable: true,
  });
}

/** Alle verfügbaren 3D-Figurenmodelle im Katalog. */
export const FIGURE_CATALOG: ReadonlyMap<string, FigureModelSpec> = catalogMap;

/** Liefert die Modellbeschreibung zu einem Katalogschlüssel oder `null` (Rückfall auf Grundkörper). */
export function getFigureModel(key: string | undefined): FigureModelSpec | null {
  if (!key) return null;
  return catalogMap.get(key) ?? null;
}

/** Spiele, deren Katalogschlüssel ein eigenes Präfix nutzen (z. B. `chinese-checkers` → `halma.murmel`). */
const GAME_MODEL_ALIAS: Record<string, string> = {
  'chinese-checkers': 'halma.murmel',
};

/** Prüft, ob für das Spiel mindestens ein 3D-Figurenmodell im Katalog liegt (z. B. `ludo`, `go`). */
export function gameHasFigureModels(gameId: string): boolean {
  const alias = GAME_MODEL_ALIAS[gameId];
  if (alias && catalogMap.has(alias)) return true;
  const prefix = `${gameId}.`;
  for (const key of catalogMap.keys()) {
    if (key.startsWith(prefix)) return true;
  }
  return false;
}

/** Wählbare Figurensätze für Spiele mit 3D-Modellen (#1458). */
export const TABLE_FIGURE_SETS: readonly TableFigureSetChoice[] = [
  { id: 'models', label: '3D-Figuren' },
  { id: 'classic', label: 'Klassisch' },
];

/** Löst den Katalogschlüssel unter Berücksichtigung des gewählten Satzes auf (`null` = Grundkörper). */
export function resolveFigureModel(key: string | undefined, figureSet: TableFigureSetId = 'models'): FigureModelSpec | null {
  if (figureSet === 'classic') return null;
  return getFigureModel(key);
}
