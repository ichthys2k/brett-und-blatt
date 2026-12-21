/* Typen des Karten-Werkzeugs (Doku für Paket-Autoren: `docs/spiele/werkzeuge-karten.md`). */

/** Ein Ausschnitt, den `karte(<name>; …)` zeigt. Lage und Breite im Raster der Grundkarte. */
export interface MapViewInfo {
  /** Grundkarte, aus der gezeichnet wird (Datei unter `data/`). */
  base: string;
  title: string;
  x: number;
  y: number;
  w: number;
  /** Höhe des Bildes in Zeicheneinheiten; die Breite ist immer `MAP_WIDTH`. */
  h: number;
  /** Kennungen, die man in diesem Ausschnitt hervorheben darf, durch Leerzeichen getrennt. */
  ids: string;
}

export type MapTheme = 'staaten' | 'erdteile' | 'fluesse' | 'gebirge' | 'meere' | 'staedte';

export interface MapBoardInfo {
  view: string;
  theme: MapTheme;
  label: string;
  count: number;
}

type Paths = Readonly<Record<string, string>>;
type Spots = Readonly<Record<string, readonly number[]>>;

/** Eine Grundkarte: SVG-Pfade mit ganzen Zahlen im Raster, je Kennung einer. */
export interface GeoData {
  /** Kilometer je Rastereinheit. */
  grid: number;
  /** Staaten bzw. Länder, große zuerst. */
  land: Paths;
  /** Land ohne Kennung (Nachbarn, strittige Gebiete). */
  ground: string;
  lakes: string;
  /** Kleinstaaten, deren Fläche hier zu klein zum Zeichnen ist. */
  dots: Spots;
  names: Paths;
  /** Kontinente (nur Welt). */
  groups?: Paths;
  seas?: Paths;
  ranges?: Paths;
  rivers?: Paths;
  cities?: Spots;
  /** Rahmen um Teile in eigenem Maßstab ([x, y, Breite, Höhe], nur USA); die Karte hat dann neutralen Grund statt Meer. */
  insets?: readonly (readonly number[])[];
  /** Rand der Weltkarte. */
  outline?: string;
}

/**
 * Je Tafel die Zonen in der Reihenfolge ihrer Nummern, das Feld „Occlusion“ und die Lage der Nummern (Anteile der Bildgröße); `targets` nennt
 * für Nummern neben ihrer Zone den Punkt, zu dem eine Linie führt.
 */
export type GeoBoards = Readonly<Record<string, { zones: readonly string[]; occlusion: string; anchors: readonly (readonly number[])[]; targets?: Spots }>>;
