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
/**
 * Zeiger der anderen am Spieltisch: Zeichnet ein Tisch eine Zone je Platz anders (gedreht, „meine/gegner“, eigene Ablage),
 * nennt er hier die für alle gleiche Zone und Nummer. `zone: 'hand'` heißt privat: Es geht nie eine Stelle hinaus.
 * Geprüft von `tests/tisch-zeiger.test.ts`.
 */
export interface SharedSpots {
  zone?: string;
  /** Gemeinsame Nummer je Stelle dieser Zone. */
  at?: number[];
}

export interface GridZone {
  shared?: SharedSpots;
  kind: 'grid';
  id: string;
  cols: number;
  rows: number;
  /** Abstand der Felder (m). */
  cell: number;
  /** Plattengröße [x, z] (m). */
  plate: [number, number];
  /**
   * Linien: `true` bzw. `'cells'` zwischen den Feldern (Tic-Tac-Toe, Reversi), `'points'` durch die Feldmitten
   * (Go, Gomoku: Steine auf Schnittpunkten).
   */
  lines?: boolean | 'cells' | 'points';
  /** Kräftigere Linien alle `blocks` Felder (Ultimate Tic-Tac-Toe: 3). */
  blocks?: number;
  /** Farbe der Platte (`plate` [0, 0] = keine Platte, etwa für eine Überlagerung). */
  color?: string;
  lineColor?: string;
  /** Höhe der Steine über dem Brett (Überlagerung über einem anderen Raster). */
  lift?: number;
  /** Mitte des Rasters [x, z] (m), Standard (0, 0): mehrere Raster nebeneinander (Schiffe versenken, Tiefflug). */
  at?: [number, number];
  /** Felder abwechselnd in zwei Farben [hell, dunkel] (Schach, Dame); Feld 0 ist hell. */
  checkered?: [string, string];
  /** Felder, die nicht zum Brett gehören (Ecken beim Vierer-Schach). */
  holes?: number[];
  /** Gefärbte Einzelfelder (Prämienfelder beim Wortgitter): Feld → Farbe. */
  tints?: Record<number, string>;
  /** Wertiges Holzbrett im 3D-Tisch (wie beim Punktfeld). */
  finish?: BoardFinish;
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
  /** `plate[0]` ≤ 0: keine Platte. Plattenform: Rechteck (Standard), Sechseck (Sternhalma) oder rund (Nicht ärgern!); rund/sechseckig mit Durchmesser `plate[0]`. */
  shape?: 'rect' | 'hex' | 'round';
  /**
   * Farbige Felder je Punkt (Laufstrecke, Häuser, Ziele): Farbe als CSS-Wert, `ring` nur als Kreis,
   * `hex` als Sechseck mit diesem Umkreisradius (m), Spitze vorn und hinten (Sechser-Schach).
   */
  spots?: ({ color: string; ring?: boolean; hex?: number } | null)[];
  /** Jeder Punkt als Mulde (Sternhalma). */
  holes?: boolean;
  /** Abstand der Punkte (m): Figuren werden danach bemessen (sonst Mühle-Steine). */
  cell?: number;
  /** Stelle 0 ist ein Nachziehstapel: Aufschrift am 3D-Tisch (z. B. „Ziehen“). */
  takeLabel?: string;
  /** Wertiges Holzbrett im 3D-Tisch: gemalte Oberseite mit Intarsien, gefaste Kanten, Schatten. */
  finish?: BoardFinish;
  /** Statt der Platte ein gewachsener Berg: Die Punkte liegen auf seiner Oberfläche (Rübenacker). */
  hill?: HillSpec;
}

/**
 * Runder Berg als Spielfeld, Mitte in (0, 0); Maße in Metern. Am Fuß bis `plate[0] / 2` liegt eine flache Wiese.
 * Alles Veränderliche (Klappen, Maulwurfshügel, Drehung der Rübe) steht hier und damit in der Tischbeschreibung.
 */
export interface HillSpec {
  /** Radius am Fuß, Radius der Kuppe und Höhe. */
  foot: number;
  top: number;
  height: number;
  /** Punkte des Wegs in Laufrichtung; er wird als Pfad mit Trittsteinen gezeichnet (Anfang und Ende ohne Stein). */
  path: number[];
  /** Klappen über Löchern: offen zeigt das Loch. */
  doors?: { at: number; open: boolean }[];
  /** Erdhügel neben Punkten (`size` 1 = gerade aufgeworfen, kleiner = kündigt sich an). */
  mounds?: { at: number; size: number }[];
  /** Zaunpfähle neben Punkten. */
  posts?: number[];
  /** Riesenrübe auf der Kuppe, `turned` = gedrehte Zwölftel. */
  turnip?: { at: [number, number]; turned: number };
}

/** Verzierungen eines wertigen Bretts; Maße in Metern, [x, z] ab der Brettmitte. */
export interface BoardFinish {
  /** Kompassstern in der Mitte. */
  rose?: boolean;
  /** Radius einer runden Laufbahn unter den Feldern. */
  track?: number;
  /** Spielfläche aus Filz in der Brettfarbe statt aus Holz (Reversi). */
  felt?: boolean;
  /** Farbige Höfe unter Feldgruppen (Häuser). */
  patches?: { at: [number, number]; radius: number; color: string }[];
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
  /** Gestell aus Holz mit gefassten Löchern. */
  finish?: BoardFinish;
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
  style: 'bowl' | 'row' | 'single' | 'lid';
  y?: number;
  /** Nur bei `lid` (Deckel mit gefangenen Steinen, nicht greifbar): so viele Steine liegen darin. */
  count?: number;
  /** Nur bei `lid`: Farbe des Deckels (Standard Holz). */
  color?: string;
  /** Art und Aussehen der Steine, die man daraus nimmt. */
  piece: PieceLook;
}

/**
 * Knöpfe am Tisch (z. B. „Scheibe unten herausziehen“, Wunschfarbe, „Mau!“); Stelle i ist Knopf i.
 * Ohne `at` legt die Darstellung die Knöpfe in eine Reihe vor den eigenen Platz.
 */
export interface ButtonsZone {
  kind: 'buttons';
  id: string;
  buttons: { label: string; at?: [number, number, number] }[];
}

// --- Karten (S4, #967) -------------------------------------------------------

/** Die eigene Hand; Karte i liegt an Stelle i (Objekte mit `kind: 'card'`). */
export interface HandZone {
  kind: 'hand';
  id: string;
  owner: number;
}

/** Offener Stapel (Ablage); die oberste Karte ist Objekt an Stelle 0, `count` zählt alle Karten. */
export interface PileZone {
  shared?: SharedSpots;
  kind: 'pile';
  id: string;
  at: [number, number];
  count: number;
}

/** Verdeckter Nachziehstapel; Stelle 0 = „vom Stapel ziehen“. */
export interface StockZone {
  shared?: SharedSpots;
  kind: 'stock';
  id: string;
  at: [number, number];
  count: number;
  /** Aufschrift am 3D-Tisch, wenn man von hier zieht (z. B. „Ziehen“); ohne sie bleibt der Stapel unbeschriftet. */
  takeLabel?: string;
}

/** Offene Reihe in der Tischmitte (Farbreihe, Gemeinschaftskarten); Karte i an Stelle i. */
export interface RowZone {
  shared?: SharedSpots;
  kind: 'row';
  id: string;
  at: [number, number];
  /** Vergrößerung der Karten und ihres Abstands (aufgedeckte Quartettkarten); ohne Angabe 1. */
  scale?: number;
}

/**
 * Hand eines anderen Platzes: `count` Karten, verdeckt; offen gezeigte Karten sind Objekte.
 * Stelle i = i-te Karte dieser Hand (zum Ziehen aus fremder Hand, Schwarzer Peter).
 */
export interface SeatHandZone {
  kind: 'seat-hand';
  id: string;
  seat: number;
  count: number;
}

/** Der laufende Stich: Karte i liegt vor dem Platz, der sie gespielt hat (`CardObject.from`). */
export interface TrickZone {
  kind: 'trick';
  id: string;
}

/** Spielmarken (Poker): ein Stapel Holzmarken vor einem Platz bzw. in der Mitte (`seat: null` = Pot). */
export interface ChipsZone {
  kind: 'chips';
  id: string;
  seat: number | null;
  amount: number;
}

// --- Plättchen (S3d, #966) ---------------------------------------------------

/**
 * Plättchenbank vor dem eigenen Platz (Markt bei Grafschaft, Bänkchen bei Wortgitter): Plättchen i liegt
 * an Stelle i, leicht aufgestellt, damit man sie lesen kann.
 */
export interface BenchZone {
  kind: 'bench';
  id: string;
  owner: number;
  count: number;
}

// --- Würfel (S3c, #966) -----------------------------------------------------

/**
 * Würfel auf dem Tisch: Stelle i = Würfel i (antippen = halten bzw. freigeben). `null` = Wert unbekannt bzw.
 * verdeckt. `covered`: Ein Becher steht darüber (Mäxle: nur wer gewürfelt hat, sieht unter den Becher).
 * `tick` ändert sich mit jedem Wurf und löst die Rollanimation aus.
 */
export interface DiceZone {
  kind: 'dice';
  id: string;
  at: [number, number];
  values: (number | null)[];
  held?: boolean[];
  covered?: boolean;
  /**
   * Die eigenen Würfel liegen unter dem Becher: Antippen hebt ihn heimlich an (nur auf diesem Gerät, er
   * schließt sich nach ein paar Sekunden); nach jedem Wurf (`tick`) ist er kurz offen.
   */
  peek?: boolean;
  tick?: string;
  /** Kantenlänge (m), Standard 5 cm. */
  size?: number;
}

/** Würfelbecher: Stelle 0 = würfeln (antippen, oder greifen, schütteln, loslassen). */
export interface CupZone {
  kind: 'cup';
  id: string;
  at: [number, number];
  label?: string;
}

// --- Reaktionsspiele (S5, #968) ----------------------------------------------

/**
 * Glocke in der Tischmitte (Obstglocke): Stelle 0 = läuten. Sie läutet sofort beim Antippen; wer zuerst
 * kommt, entscheidet der Server nach Eingang. `label` für Bildschirmleser und Hinweise.
 */
export interface BellZone {
  kind: 'bell';
  id: string;
  at: [number, number];
  label?: string;
}

// --- Schild (S6, #969) --------------------------------------------------------

/**
 * Schild mit Text hinter der Tischmitte: Frage, Wort, Hinweis (Quiz, Galgenmännchen). Nur zum Lesen, keine Stellen.
 * Zeilen sind kurz zu halten; die Darstellung bricht nicht um.
 */
export interface SignZone {
  kind: 'sign';
  id: string;
  lines: string[];
  /** Lage [x, z] (m); Standard hinter der Tischmitte. */
  at?: [number, number];
}

// --- Anzeige (Feinheiten, #1025) -----------------------------------------------

/**
 * Messbalken auf dem Tisch (Lachmeter im Narrenhof): füllt sich von links bis `value / max`; ab `max` leuchtet er.
 * Nur zum Lesen, keine Stellen. `label` für Bildschirmleser („Lachmeter 120 von 300“).
 */
export interface MeterZone {
  kind: 'meter';
  id: string;
  at: [number, number];
  value: number;
  max: number;
  label: string;
  color?: string;
  /** Breite (m), Standard 0,4. */
  width?: number;
}

// --- Freie Eingabe (S7, #1024) ------------------------------------------------

/**
 * Freie Antwort statt Zugwahl (Schätzmeister, Zeitstrahl, Wort-Salat): Die Darstellung zeigt eine Eingabe
 * (Zahlenfeld, Textfeld, Reihenfolge); der Wert geht als `set` der Handlung (`kind: 'enter'`, Weg `[{ zone, at: 0 }]`)
 * in den Zug. `legalMoves` enthält nur ein Muster mit dem Feld (bei verratenden Spielen verdeckt, siehe `redactMove`).
 * - `number`: Zahl, optional `min`/`max`/`unit`; `fraction`: Bruch „5/12“ oder ganze Zahl, der Wert ist `{ value, den? }` (Zähler und
 *   Nenner, `parseFractionEntry`; Handlung mit `set.field` `*`); `text`: kurzes Wort; `order`: `items` der Reihe nach antippen,
 *   der Wert ist die Liste der Nummern (Index in `items`).
 */
export interface EntryZone {
  kind: 'entry';
  id: string;
  mode: 'number' | 'text' | 'order' | 'numbers' | 'calc' | 'texts' | 'fleet' | 'fraction';
  prompt: string;
  items?: string[];
  min?: number;
  max?: number;
  unit?: string;
  /**
   * `numbers` (Rechenmauer): Plätze von unten nach oben, Reihe für Reihe (`null` = einzutragen), `height` Reihen,
   * `scale` 10 = Eingabe mit Komma, gespeichert in Zehnteln. Der Wert ist die Liste aller Plätze.
   */
  slots?: (number | null)[];
  height?: number;
  scale?: number;
  /** `calc` (Zielzahl): Startzahlen; der Wert `{ steps: { a, op, b }[], finalIndex }` (Indizes in die laufende Liste). */
  cards?: number[];
  /** `texts` (Kategorien-Sprint): ein Feld je Name; der Wert `{ category, text }` je abgeschicktem Feld. */
  labels?: string[];
  /** `fleet` (Schiffe versenken): Seitenlänge des Meers, Längen der Schiffe, Berührverbot; der Wert ist die Liste der Schiffe (je eine Liste von Feldern). */
  size?: number;
  lengths?: number[];
  noTouch?: boolean;
}

// --- Kampftisch (S8, #971): Sockel mit Figuren, Helden, Mana ------------------

/**
 * Sockelreihe eines Platzes (Kampftisch): Stelle i = Sockel i. Figuren (`kind: 'figure'`) stehen auf
 * belegten Sockeln; ein freier Sockel ist Ziel, um eine Karte als Figur auszuspielen.
 */
export interface ArenaZone {
  kind: 'arena';
  id: string;
  seat: number;
  slots: number;
  /** Bildschlüssel einer gemalten Spielmatte unter dem ganzen Kampftisch (einmal gezeichnet, vom ersten Sockel mit Matte). */
  mat?: string;
}

/** Held eines Platzes als Wappenschild; Stelle 0 = der Held selbst (Angreifer oder Ziel). */
export interface HeroZone {
  kind: 'hero';
  /** Bildschlüssel eines Porträts; ohne bzw. bis es geladen ist, zeigt das Schild das Emoji. */
  image?: string;
  id: string;
  seat: number;
  emoji: string;
  health: number;
  maxHealth: number;
  armor?: number;
  /** Angriff mit Rüstzeug, falls er gerade angreifen kann. */
  attack?: number;
}

/** Mana eines Platzes als Kristalle: `mana` von `max` leuchten. Nur zum Ansehen (keine Stellen). */
export interface ManaZone {
  kind: 'mana';
  id: string;
  seat: number;
  mana: number;
  max: number;
}

export type Zone = BenchZone | GridZone | PointsZone | RackZone | SupplyZone | ButtonsZone | HandZone | PileZone | StockZone | RowZone | SeatHandZone | TrickZone | ChipsZone | ArenaZone | HeroZone | ManaZone | DiceZone | CupZone | BellZone | SignZone | EntryZone | MeterZone;

/** Aussehen eines Spielsteins; die Darstellung wählt Form und Farbe danach. */
export interface PieceLook {
  /**
   * `stone`: flacher Stein; `cross`/`ring`: X und O; `disc`: Scheibe im Gestell; Schachfiguren (`pawn` … `king`);
   * `checker`: Damestein (mit `crowned` als Dame); `marble`: Murmel (Sternhalma); `peg`: Spielfigur (Nicht ärgern!).
   * Größe nach dem Feld.
   */
  shape: 'stone' | 'cross' | 'ring' | 'disc' | 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king' | 'checker' | 'marble' | 'peg';
  /** Farbe als Name aus der Palette der Darstellung. */
  color: 'light' | 'dark' | 'red' | 'yellow' | 'green' | 'blue' | 'orange' | 'purple' | 'teal' | 'turquoise' | 'grey';
  /** Damestein als Dame (Krone obenauf). */
  crowned?: boolean;
  /**
   * Gedrechselter Stein mit Kontaktschatten, Form nach `shape` (Scheibe, Kegel, Murmel): `wood` aus hellem und
   * dunklem Holz, `gloss` lackiert in der Farbe, `lens` als linsenförmiger Go-Stein.
   */
  turned?: 'wood' | 'gloss' | 'lens';
  /** Heller Ring obenauf, damit sich ein dunkler Damestein vom dunklen Feld abhebt. Nur bei `checker`. */
  rim?: boolean;
  /** Optionaler Schlüssel im 3D-Figurenkatalog (z. B. `ludo.kegel`, #1458). Ohne Eintrag oder beim Laden: Grundkörper. */
  model?: string;
  /** Platz, dem der Stein gehört: Mit „Begleiter am Tisch“ zeigt der 3D-Tisch dort das Passtier des Platzes (#1583). */
  owner?: number;
}

/** Bild einer Kartenvorderseite (Text und Farben); die Darstellung malt daraus die Karte. */
export interface CardFace {
  /** Großes Zeichen in der Mitte, z. B. „♥“, „7“ oder „+2“. */
  center: string;
  /** Ecke oben links, z. B. „A♥“. */
  corner: string;
  color: string;
  background: string;
  /**
   * Gemaltes Motiv (Bildschlüssel, z. B. `quartett:tiere/…`): füllt die Karte, ganz zu sehen; `center` und `corner`
   * bleiben Ersatz, wo das Bild fehlt (VR, Ladefehler).
   */
  image?: string;
  /** Wertzeichen über dem Motiv (Sterne bei den Marktständen), damit es trotz Bild zu lesen ist. */
  badge?: string;
  /** Name unten auf der Karte (klein, bis zu zwei Zeilen) – als „Großansicht“ ohne eigenes Fenster. */
  caption?: string;
  /** Regeltext unter dem Namen (kurz, bis zu drei Zeilen). */
  text?: string;
  /** Quartettkarte: Kopfzeile (Gruppe) neben der Ecke. Zusammen mit `stats` zeichnet die Darstellung Kopf, Bild, Name und Werte. */
  header?: string;
  /** Quartettkarte: Werte unter dem Namen; `chosen` hebt den verglichenen hervor. */
  stats?: { label: string; value: string; chosen?: boolean }[];
  /** Sonderkarte: Die 3D-Ansicht feiert ihr Ablegen mit einem Lichtring. */
  special?: boolean;
}

/** Ein Spielstein mit fester Kennung (für Animationen, Umwerfen, Aufräumen). */
export interface PieceObject extends PieceLook {
  kind?: 'piece';
  id: string;
  spot: Spot;
  /** Hervorhebung: Gewinnreihe, zuletzt gezogen. */
  mark?: 'win' | 'last';
}

/** Eine Karte mit fester Kennung; `face: null` = Rückseite (nie ein verdeckter Wert). */
export interface CardObject {
  kind: 'card';
  id: string;
  spot: Spot;
  face: CardFace | null;
  mark?: 'win' | 'last';
  /** Im Stich: wer die Karte gespielt hat. */
  from?: number;
  /**
   * Kennung der Karte über alle Zonen hinweg (Bewegungsplan, `motion.ts`): Nur setzen, wenn die Vorderseite
   * in dieser Sicht bekannt ist – sonst verriete die Kennung, welche verdeckte Karte wandert.
   */
  card?: string;
}

/** Sichtbare Fähigkeit einer Figur (Kampftisch): Schild davor, Blase, halb durchsichtig, Funken, Eis, schläft. */
export type FigureTrait = 'taunt' | 'bubble' | 'stealth' | 'poison' | 'frozen' | 'asleep' | 'building';

/** Figur auf einem Sockel (Kampftisch, S8): Tier mit Bild, Angriff und Leben. */
export interface FigureObject {
  /** Bildschlüssel des Kartenbilds: Die Figur steht dann als gerahmte Karte auf dem Sockel. */
  image?: string;
  /** Kosten der Karte (Edelstein oben links auf der Figurenkarte). */
  cost?: number;
  kind: 'figure';
  id: string;
  spot: Spot;
  emoji: string;
  name: string;
  attack: number;
  health: number;
  maxHealth: number;
  traits?: FigureTrait[];
  mark?: 'win' | 'last';
}

/**
 * Ein Teil eines Modell-Plättchens (Kenney-Baukasten, #1851): Modell eines übernommenen Pakets, um die Hochachse
 * in 60°-Schritten gedreht (Sechseck-Raster). `offset` verschiebt in Plättchenbreiten (1 = Breite von Kante zu Kante,
 * x nach rechts, y nach oben, z zum Betrachter), z. B. ein Baum neben dem Fluss oder ein Weg auf dem Grund.
 */
export interface TileModelPart {
  kit: string;
  model: string;
  rotY?: 0 | 60 | 120 | 180 | 240 | 300;
  offset?: [number, number, number];
}

/**
 * Plättchen mit Schrift oder Bild: Zahl (Teiler-Duell), Sechseck mit Landschaft (Grafschaft), Buchstabe.
 * `ring`: Farbe des Besitzers als Rand. Liegt auf einem Feld, Punkt oder in einer Bank.
 */
export interface TileObject {
  kind: 'tile';
  id: string;
  spot: Spot;
  /**
   * `domino`: zwei Hälften nebeneinander (Augenzahlen in `halves`, Schrift `label` für Bildschirmleser).
   * `card`: gestaltete Spielkarte im Raster (Memory), mit `down` verdeckt; sie dreht sich beim Auf- und Zudecken.
   */
  shape?: 'square' | 'hex' | 'domino' | 'card';
  /** Nur `card`: Die Rückseite liegt oben; `label` und `image` sind dann leer. */
  down?: boolean;
  /** Nur `card`: Bildschlüssel des Motivs (ganz zu sehen); ohne Bild steht `label` groß auf der Karte. */
  image?: string;
  /** Nur `card`: Name unter dem Motiv. */
  caption?: string;
  halves?: [number, number];
  /** Quer zur Reihe gelegt (Doppelsteine beim Domino). */
  across?: boolean;
  label: string;
  /** Wert in der Ecke (Buchstabenpunkte beim Wortgitter). */
  points?: number;
  /** Langer Text für Bildschirmleser und Großansicht (Name und Wirkung), falls `label` nur ein Zeichen ist. */
  description?: string;
  background: string;
  color?: string;
  ring?: string;
  /**
   * Optional: Teile eines 3D-Modells (Grund plus Aufsatz), nur für den 3D-Modus der Web-App. Mit `model` ersetzt das
   * Modell Farbe und Schrift (`label` bleibt für Bildschirmleser); 2D-Oberfläche und VR-App ignorieren das Feld.
   */
  model?: TileModelPart[];
  mark?: 'win' | 'last';
}

export type TableObject = PieceObject | CardObject | FigureObject | TileObject;

export const isCard = (o: TableObject): o is CardObject => o.kind === 'card';
export const isFigure = (o: TableObject): o is FigureObject => o.kind === 'figure';
export const isTile = (o: TableObject): o is TileObject => o.kind === 'tile';
/** Spielstein (Brettspiele): weder Karte noch Figur. */
export const isPiece = (o: TableObject): o is PieceObject => o.kind === undefined || o.kind === 'piece';

/**
 * Handlungsvokabular (Plan 3.1). S1 nutzt `tap` (antippen) und `move` (ziehen und ablegen bzw.
 * nacheinander antippen); die übrigen Arten kommen mit den nächsten Schritten.
 */
export type ActionKind = 'tap' | 'move' | 'play-card' | 'take' | 'roll' | 'peek' | 'flip' | 'draw-from' | 'slap' | 'choose' | 'enter' | 'point' | 'attack';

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
  /**
   * Freie Wahl (Fix gefunden!, S5b #968): Die Handlung steht für den Zug mit diesem Wert statt des Wertes in
   * `legalMoves[move]`, etwa ein anderes Symbol als das gemeinsame. Gesendet wird `{ ...legalMoves[move], [field]: value }`.
   * Mehrere Handlungen dürfen sich dann denselben Zug teilen (je Wert eine). Nur für Spiele, die solche Züge zulassen.
   */
  set?: { field: string; value: number | string | number[] | number[][] | Record<string, unknown> };
}

/**
 * Der Zug mit dem Wert einer freien Wahl: `field` darf ein Pfad mit Punkten sein (`move.ships`, bei Hüllen);
 * ein letztes `*` mischt ein Objekt in die Stelle, sonst wird das Feld gesetzt.
 */
export function withSet(move: unknown, set: { field: string; value: unknown }): unknown {
  const path = set.field.split('.');
  const apply = (target: unknown, depth: number): unknown => {
    const key = path[depth]!;
    const object = (target ?? {}) as Record<string, unknown>;
    if (key === '*') return { ...object, ...(set.value as object) };
    if (depth === path.length - 1) return { ...object, [key]: set.value };
    return { ...object, [key]: apply(object[key], depth + 1) };
  };
  return apply(move, 0);
}

/**
 * Die Lernfrage am Tisch (#2216, Etappe 5): was das Schild nicht zeigen kann. Die Web-App legt Bild und Eingabe als 2D-Fläche über
 * den 3D-Tisch, die VR-App zeichnet das Bild auf eine Tafel. Nur aus der Sicht, nie die Lösung.
 */
export interface TableQuestion {
  text: string;
  /** Emoji, Bilddatei oder Zeichnung (`figur:…`). */
  image?: string;
  /** Getippt: Zugart der Antwort (ihr Zug trägt das Feld `text`) samt Antwort-Werkzeug. */
  typed?: { type: string; tool?: string; form?: string; hint?: string; signs?: boolean; numeric?: boolean };
}

/** Was eine Darstellung braucht, um einen Tisch zu zeichnen und bedienbar zu machen. */
export interface TableSpec {
  question?: TableQuestion;
  /** Der zuletzt eingezogene Stich (liegt für alle offen aus): Der Bewegungsplan zeigt damit die letzte Karte. */
  lastTrick?: { seat: number; card: string; face: CardFace | null }[];
  zones: Zone[];
  objects: TableObject[];
  actions: TableAction[];
  /** Kurzer Hinweis, was gerade zu tun ist, oder ein Zustand neben der Ablage („Wunschfarbe ♥“). */
  hint?: string;
  /**
   * Die Zugtexte (`describeMove`) würden die Lösung verraten (Fix gefunden!: „🐶 auf Platz 2“ nennt das gemeinsame
   * Symbol): Die Darstellung gibt sie nicht aus (Bildschirmleser, Hinweise), sondern nur „Symbol zeigen“.
   */
  secretMoves?: boolean;
  /** Sitzordnung, damit die Darstellung die anderen Plätze um den Tisch setzt (Kartenspiele). */
  seating?: { count: number; me: number | null };
  /**
   * Zonen, in denen die Reihenfolge des Antippens nicht zählt (S4c, #967): Beginnt ein Weg mit mehreren
   * Stellen einer dieser Zonen, ist nur die Menge entscheidend (eigene Hand bei Mehrkartenzügen).
   * Die Wege selbst führen diese Stellen aufsteigend.
   */
  unordered?: string[];
}

/** Tischbeschreibung eines Spiels: aus Sicht, erlaubten Zügen und eigenem Platz. */
export type TableOf<V = unknown, M = unknown> = (view: V, moves: readonly M[], seat: number | null) => TableSpec;

/** Gleiche Stelle? */
export const sameSpot = (a: Spot, b: Spot): boolean => a.zone === b.zone && a.at === b.at;

/** Schlüssel einer Stelle (für Mengen und React-Schlüssel). */
export const spotKey = (s: Spot): string => `${s.zone}:${s.at}`;
