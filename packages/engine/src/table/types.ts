/**
 * Tisch-Baukasten (S1, #964, Plan `docs/spiele/spiele-3d-und-vr.md` Abschnitt 3): Eine
 * **Tischbeschreibung** sagt, was auf dem Tisch liegt und welche Handlungen gerade möglich sind –
 * unabhängig vom Format (2D, 3D im Browser, Handy, VR) und vom Eingabegerät.
 *
 * Jedes Spiel liefert sie über `packages/games/<id>/src/tisch.ts` **aus der Sicht und den erlaubten
 * Zügen** (nie aus dem vollen Spielstand), damit nichts Verdecktes hineingerät. Die Darstellung
 * (`packages/tisch3d`, später auch 2D) kennt keine Spielregeln.
 *
 * Maße sind in Metern auf einem Tisch, dessen Mitte bei (0, 0, 0) liegt; +z zeigt zum eigenen Platz.
 */

/** Eine Stelle in einer Zone: Feld, Spalte, Punkt oder Vorrat. */
export interface Spot {
  zone: string;
  /** Index in der Zone (Feld, Spalte, Punkt). Bei Vorräten 0. */
  at: number;
}

/** Rechteckiges Brett mit Feldern (Tic-Tac-Toe) oder Schnittpunkten. Feld i liegt in Zeile ⌊i/cols⌋, Spalte i mod cols. */
export interface GridZone {
  kind: 'grid';
  id: string;
  cols: number;
  rows: number;
  /** Abstand der Felder (m). */
  cell: number;
  /** Plattengröße [x, z] (m). */
  plate: [number, number];
  /** Linien zwischen den Feldern zeichnen. */
  lines?: boolean;
  color?: string;
}

/** Brett mit Punkten und Verbindungslinien (Mühle). */
export interface PointsZone {
  kind: 'points';
  id: string;
  /** Lage jedes Punkts [x, z] (m). */
  points: [number, number][];
  /** Linien als Punktpaare. */
  lines: [number, number][];
  plate: [number, number];
  color?: string;
}

/**
 * Aufrechtes Gestell mit Spalten (Vier in einer Reihe). Objekte liegen auf Feld i = Spalte ⌊i/rows⌋,
 * Zeile i mod rows (0 = unten); Handlungen zielen auf Spalten (`at` = Spaltennummer).
 */
export interface RackZone {
  kind: 'rack';
  id: string;
  cols: number;
  rows: number;
  cell: number;
}

/** Vorrat neben dem Brett: Schale (unbegrenzt) oder Reihe abzählbarer Steine. */
export interface SupplyZone {
  kind: 'supply';
  id: string;
  /** Wem der Vorrat gehört (Platz). */
  owner: number;
  /** Lage [x, z] (m). */
  at: [number, number];
  /**
   * `bowl`: Schale; `row`: Steine in einer Reihe (Anzahl = Objekte in der Zone); `single`: ein
   * einzelner Stein schwebt bereit (über dem Gestell), Höhe `y`.
   */
  style: 'bowl' | 'row' | 'single';
  y?: number;
  /** Art und Aussehen der Steine, die man daraus nimmt. */
  piece: PieceLook;
}

/** Knöpfe am Tisch (z. B. „Scheibe unten herausziehen“); Stelle i ist Knopf i. */
export interface ButtonsZone {
  kind: 'buttons';
  id: string;
  buttons: { label: string; at: [number, number, number] }[];
}

export type Zone = GridZone | PointsZone | RackZone | SupplyZone | ButtonsZone;

/** Aussehen eines Spielsteins; die Darstellung wählt Form und Farbe danach. */
export interface PieceLook {
  /** `stone`: flacher Stein; `cross`/`ring`: X und O; `disc`: Scheibe im Gestell. */
  shape: 'stone' | 'cross' | 'ring' | 'disc';
  /** Farbe als Name aus der Palette der Darstellung (`light`, `dark`, `red`, `yellow`, `green`). */
  color: 'light' | 'dark' | 'red' | 'yellow' | 'green';
}

/** Ein Ding auf dem Tisch mit fester Kennung (für Animationen, Umwerfen, Aufräumen). */
export interface TableObject extends PieceLook {
  id: string;
  spot: Spot;
  /** Hervorhebung: Gewinnreihe, zuletzt gezogen. */
  mark?: 'win' | 'last';
}

/**
 * Handlungsvokabular (Plan 3.1). S1 nutzt `tap` (antippen) und `move` (ziehen und ablegen bzw.
 * nacheinander antippen); die übrigen Arten kommen mit den nächsten Schritten.
 */
export type ActionKind = 'tap' | 'move' | 'play-card' | 'take' | 'roll' | 'peek' | 'flip' | 'draw-from' | 'slap' | 'choose' | 'enter' | 'point';

/**
 * Eine Handlung = genau ein erlaubter Zug. `path` sind die Stellen, die man nacheinander wählt
 * (bei `move`: erst die Herkunft, dann das Ziel, dann ggf. weitere Stellen wie zu schlagende Steine).
 * Kein Weg darf Anfang eines anderen sein, dann ist jede Auswahl eindeutig (`tableContractChecks`).
 */
export interface TableAction {
  kind: ActionKind;
  path: Spot[];
  /** Index in `legalMoves`. */
  move: number;
}

/** Was eine Darstellung braucht, um einen Tisch zu zeichnen und bedienbar zu machen. */
export interface TableSpec {
  zones: Zone[];
  objects: TableObject[];
  actions: TableAction[];
  /** Kurzer Hinweis, was gerade zu tun ist. */
  hint?: string;
}

/** Tischbeschreibung eines Spiels: aus Sicht, erlaubten Zügen und eigenem Platz. */
export type TableOf<V = unknown, M = unknown> = (view: V, moves: readonly M[], seat: number | null) => TableSpec;

/** Gleiche Stelle? */
export const sameSpot = (a: Spot, b: Spot): boolean => a.zone === b.zone && a.at === b.at;

/** Schlüssel einer Stelle (für Mengen und React-Schlüssel). */
export const spotKey = (s: Spot): string => `${s.zone}:${s.at}`;
