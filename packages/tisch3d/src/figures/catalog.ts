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
const MODEL_URLS: Record<string, { lod0: string; lod1?: string; tintable?: boolean }> = {
  'ludo.kegel': {
    lod0: new URL('./modelle/ludo/kegel.glb', import.meta.url).href,
    lod1: new URL('./modelle/ludo/kegel-lod1.glb', import.meta.url).href,
  },
  'dice.becher': {
    lod0: new URL('./modelle/dice/becher.glb', import.meta.url).href,
    lod1: new URL('./modelle/dice/becher-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'mill.stein-hell': {
    lod0: new URL('./modelle/mill/stein-hell.glb', import.meta.url).href,
    lod1: new URL('./modelle/mill/stein-hell-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'mill.stein-dunkel': {
    lod0: new URL('./modelle/mill/stein-dunkel.glb', import.meta.url).href,
    lod1: new URL('./modelle/mill/stein-dunkel-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'checkers.stein': {
    lod0: new URL('./modelle/checkers/stein.glb', import.meta.url).href,
    lod1: new URL('./modelle/checkers/stein-lod1.glb', import.meta.url).href,
  },
  'checkers.dame': {
    lod0: new URL('./modelle/checkers/dame.glb', import.meta.url).href,
    lod1: new URL('./modelle/checkers/dame-lod1.glb', import.meta.url).href,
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
  'turnip-patch.hase': {
    lod0: new URL('./modelle/turnip-patch/hase.glb', import.meta.url).href,
    lod1: new URL('./modelle/turnip-patch/hase-lod1.glb', import.meta.url).href,
  },
  'mole-tunnels.maulwurf': {
    lod0: new URL('./modelle/mole-tunnels/maulwurf.glb', import.meta.url).href,
    lod1: new URL('./modelle/mole-tunnels/maulwurf-lod1.glb', import.meta.url).href,
  },
  'dragon-towers.turm': {
    lod0: new URL('./modelle/dragon-towers/turm.glb', import.meta.url).href,
    lod1: new URL('./modelle/dragon-towers/turm-lod1.glb', import.meta.url).href,
  },
  'arena.laterne': {
    lod0: new URL('./modelle/arena/laterne.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/laterne-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.fass': {
    lod0: new URL('./modelle/arena/fass.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/fass-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.rabe': {
    lod0: new URL('./modelle/arena/rabe.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/rabe-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.pfeiler': {
    lod0: new URL('./modelle/arena/pfeiler.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/pfeiler-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.haus-taverne': {
    lod0: new URL('./modelle/arena/haus-taverne.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/haus-taverne-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.haus-giebel': {
    lod0: new URL('./modelle/arena/haus-giebel.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/haus-giebel-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.haus-laden': {
    lod0: new URL('./modelle/arena/haus-laden.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/haus-laden-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.haus-turm': {
    lod0: new URL('./modelle/arena/haus-turm.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/haus-turm-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.marktstand': {
    lod0: new URL('./modelle/arena/marktstand.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/marktstand-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.brunnen': {
    lod0: new URL('./modelle/arena/brunnen.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/brunnen-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.baum': {
    lod0: new URL('./modelle/arena/baum.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/baum-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.busch': {
    lod0: new URL('./modelle/arena/busch.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/busch-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'arena.kisten': {
    lod0: new URL('./modelle/arena/kisten.glb', import.meta.url).href,
    lod1: new URL('./modelle/arena/kisten-lod1.glb', import.meta.url).href,
    tintable: false,
  },  // Kulisse Wirtsstube (#1498 K4)
  'wirtsstube.brotzeit': {
    lod0: new URL('./modelle/wirtsstube/brotzeit.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/brotzeit-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.hund': {
    lod0: new URL('./modelle/wirtsstube/hund.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/hund-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.kessel': {
    lod0: new URL('./modelle/wirtsstube/kessel.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/kessel-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.truhe': {
    lod0: new URL('./modelle/wirtsstube/truhe.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/truhe-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.brezel': {
    lod0: new URL('./modelle/wirtsstube/brezel.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/brezel-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.katze': {
    lod0: new URL('./modelle/wirtsstube/katze.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/katze-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.krug': {
    lod0: new URL('./modelle/wirtsstube/krug.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/krug-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.regal': {
    lod0: new URL('./modelle/wirtsstube/regal.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/regal-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.bank': {
    lod0: new URL('./modelle/wirtsstube/bank.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/bank-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.kamin': {
    lod0: new URL('./modelle/wirtsstube/kamin.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/kamin-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.kerze': {
    lod0: new URL('./modelle/wirtsstube/kerze.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/kerze-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.kraeuter': {
    lod0: new URL('./modelle/wirtsstube/kraeuter.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/kraeuter-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.leuchter': {
    lod0: new URL('./modelle/wirtsstube/leuchter.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/leuchter-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.stuhl': {
    lod0: new URL('./modelle/wirtsstube/stuhl.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/stuhl-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.tresen': {
    lod0: new URL('./modelle/wirtsstube/tresen.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/tresen-lod1.glb', import.meta.url).href,
    tintable: false,
  },
  'wirtsstube.wanduhr': {
    lod0: new URL('./modelle/wirtsstube/wanduhr.glb', import.meta.url).href,
    lod1: new URL('./modelle/wirtsstube/wanduhr-lod1.glb', import.meta.url).href,
    tintable: false,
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
    tintable: urls.tintable ?? true,
  });
}

/** Alle verfügbaren 3D-Figurenmodelle im Katalog. */
export const FIGURE_CATALOG: ReadonlyMap<string, FigureModelSpec> = catalogMap;

/** Liefert die Modellbeschreibung zu einem Katalogschlüssel oder `null` (Rückfall auf Grundkörper). */
export function getFigureModel(key: string | undefined): FigureModelSpec | null {
  if (!key) return null;
  return catalogMap.get(key) ?? null;
}

/** Spiele mit eigenem Katalogpräfix oder gemeinsamen 3D-Requisiten (z. B. `chinese-checkers`, `maexle`). */
const GAME_MODEL_ALIAS: Record<string, string> = {
  'chinese-checkers': 'halma.murmel',
  kniffel: 'dice.becher',
  maexle: 'dice.becher',
};

/** Prüft, ob für das Spiel mindestens ein 3D-Figurenmodell im Katalog liegt (z. B. `ludo`, `go`, `maexle`). */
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
