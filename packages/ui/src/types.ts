import type { ClockReading, CompanionReaction, FigureSpec, GameEvent, LessonSet, Options, Result, SeatId } from '@brett-und-blatt/engine';
import type { ComponentType, ReactNode } from 'react';
import type { HapticMap, SoundMap } from './audio/sound';
import type { CardCosmetics } from './cards/CardCosmeticsContext';
import type { InspectContent } from './inspect/CardInspect';

/** Stand eines Kurses auf der Spielseite (`GameUi.course`). */
export interface CourseView {
  /** Beschriftung des großen Knopfs und Zeile darunter. */
  label: string;
  sub: string;
  /** Optionen des nächsten Schritts; `null`: Kurs abgeschlossen, dann steht `sub` als Abschlusstext da. */
  next: Options | null;
  /** Weitere Einstiege, etwa Übersprungenes nachholen. */
  more: { label: string; options: Options }[];
  /** „Von vorn“ mit Rückfrage; fehlt, solange es nichts zurückzusetzen gibt. */
  restart?: { label: string; question: string; run: () => void };
}

export interface BoardProps<V, M> {
  /** Aus der Partie führen, für Bretter, die im Vollbild Kopfzeile und Menü verdecken. */
  leave?: { label: string; onLeave: () => void };
  view: V;
  /** Erlaubte Züge des Menschen, der gerade am Gerät dran ist – leer, wenn niemand eingreifen darf. */
  legalMoves: M[];
  onMove: (move: M) => void;
  /** Ereignisse des letzten Zugs, z. B. für Animationen. */
  events: GameEvent[];
  /** Wer gerade am Zug ist (für Vorschau-Steine), oder null. */
  activeSeat: SeatId | null;
  /** Vorgeschlagener Zug nach Druck auf „Tipp“ – die Oberfläche hebt ihn hervor. */
  hint: M | null;
  /** Uhr des Platzes am Zug, wenn die Partie eine Zeitvorgabe hat. */
  clock?: ClockReading | null;
  /** Bis wann die Spielleitung wartet (`Date.now()`-Zeit), bei Spielen mit `publicSystemTimer`; sonst null. */
  systemDueAt?: number | null;
  /** Aus wessen Sicht gezeigt wird (bei Handkarten: wessen Hand offen liegt). */
  viewer: SeatId | 'spectator';
  /** Namen der Plätze, z. B. für Spielfelder mit mehreren Mitspielern. */
  seatNames: string[];
  /**
   * Spielfiguren je Platz (nur das Passtier wird gebraucht), wenn das Spiel `GameUi.companionPieces` setzt und
   * „Begleiter am Tisch“ an ist; sonst fehlt das Feld und das Spiel zeichnet seine eigenen Steine.
   */
  seatFigures?: FigureSpec[];
  /**
   * Nur lokal mit mehreren Menschen ohne Geheimnisse: alle Menschen am Gerät mit ihren Zügen.
   * Für Spiele, in denen alle gleichzeitig handeln (Bingo: mehrere Karten nebeneinander).
   */
  humanSeats?: { seat: SeatId; legalMoves: M[]; onMove: (move: M) => void }[];
  /**
   * Lautstärken aus den Ton-Einstellungen (0–1) für Spiele mit eigener Musik (`GameInfo.ownMusic`).
   * `music` ist 0, wenn auf diesem Gerät keine Musik laufen soll (online nur bei der Raumleitung).
   */
  audio?: { muted: boolean; music: number; effects: number };
  /** Nur online: Raumcode und Einladungslink, z. B. für eine Tafel mit QR-Code am Beamer. */
  invite?: { code: string; link: string };
  /** Für Spiele mit laufendem Ein- und Ausstieg (`joinMidGame`): freie Plätze einnehmen oder den eigenen Platz verlassen. */
  canJoinSeat?: (seat: SeatId) => boolean;
  onJoinSeat?: (seat: SeatId, kind?: 'human' | 'bot', name?: string) => void;
  canLeaveSeat?: (seat: SeatId) => boolean;
  onLeaveSeat?: (seat: SeatId) => void;
  /**
   * Nur bei `GameUi.seatsAround` und genug Platz: Die Spieler sitzen am Tisch, die Spielerleiste ist
   * ausgeblendet. Das Spiel zeigt seine Plätze dann mit `SeatRing` und diesem Chip.
   */
  table?: { seatChip: (seat: SeatId) => ReactNode; status: ReactNode };
  /**
   * Hand-Ansicht (#100): Online, am Handy neben einem Tisch-Bildschirm. Das Spiel zeigt nur die eigene Hand,
   * die Aktionsknöpfe und eine kleine Zusammenfassung des Tisches (Ablage, aktuelle Farbe, Kartenzahlen).
   * Nur Spiele mit `GameUi.handView` bekommen das gesetzt.
   */
  handOnly?: boolean;
  /**
   * Das Brett zeigt eine Lektion (#2384): Das Spiel speichert nichts (kein Lauf, keine Sammlung, keine Fortschritte)
   * und blendet eigene Erstlauf-Hinweise aus.
   */
  practice?: boolean;
  /**
   * Das Spielfeld läuft auf einem Tisch-Bildschirm (#100): Es gibt keinen eigenen Platz und keine eigene Hand,
   * alle Plätze sollen gleich aussehen (statt des ersten Platzes als „Ich“ wie bei Zuschauern).
   */
  display?: boolean;
  /**
   * Märchenstammtisch (#1069): Was die Figuren gerade sagen. `seats` je Platz eine Sprechblase, `host` die Zeile des
   * Gastgebers für die Tischmitte. Nur gesetzt, wenn Figuren am Tisch sitzen; Spiele zeigen es, wo es passt.
   */
  chatter?: {
    seats: Partial<Record<SeatId, string>>;
    host: string | null;
    speaking?: SeatId | 'host' | null;
    /** Läuft gerade eine Aufnahme: Mundformen je Bild (`mouthTrack`) ab `startedAt` (`performance.now()`). */
    voice?: { seat: SeatId; track: Uint8Array; startedAt: number } | null;
    /** So heißt der Gastgeber gerade (F6: bis das Geheimnis gelüftet ist „Der Gastgeber“). */
    hostName?: string;
    table?: QuietTable;
  };
}

/** Eine Figur am ruhigen Tisch des Märchenstammtischs: Name und Porträt (Adresse). */
export interface QuietTableFigure {
  figure: string;
  name: string;
  portrait?: string;
}

/**
 * Ruhiger Tisch des Märchenstammtischs (#1069, Abschnitt 6a): Ein Mensch gegen höchstens vier Figuren, auf diesem Gerät,
 * oder online mit Mitspielern und Figuren (höchstens fünf Plätze).
 * Spiele mit `GameUi.quietTable` zeigen dann eine eigene, schlanke Darstellung. Zwischen den Händen hält die Partie an
 * (`dealPending`), bis der Mensch „Tippen zum Geben“ wählt – außer bei „automatisch weiter“.
 */
export interface QuietTable {
  figures: Partial<Record<SeatId, QuietTableFigure>>;
  dealPending: boolean;
  deal: () => void;
  settings: { chatter: 'chatty' | 'sometimes' | 'quiet'; voices: boolean; autoDeal: boolean };
  setSettings: (next: Partial<{ chatter: 'chatty' | 'sometimes' | 'quiet'; voices: boolean; autoDeal: boolean }>) => void;
  /**
   * Kakao beim Wirt (F3): kostet Brezeln aus Brezelbach, gilt für den Abend und macht die Figuren gesprächiger und
   * ihre Marotten häufiger. Fehlt, wenn es auf diesem Gerät nichts zu bestellen gibt.
   */
  cocoa?: { cost: number; balance: number; served: boolean; order: () => void };
  /** Raum-Themen (F6): gewählter Raum mit Hintergrundbild und optionalem Loop-Video, alle Räume mit Stand, Wechseln. */
  room?: { id: string; image?: string; video?: string; rooms: { id: string; name: string; unlocked: boolean }[]; choose: (id: string) => void };
  /** Geheimnis des Gastgebers (F6): erreichte Schritte, Siege bis zum nächsten (`null` = gelüftet). */
  secret?: { steps: number; total: number; nextIn: number | null };
  /**
   * Online-Runde: Der Server bestimmt das Tempo, es gibt kein „Tippen zum Geben“ und keine Einstellung „automatisch
   * weiter“. Weitere Menschen am Tisch stehen in `people` (Name, gemaltes Bild oder Emoji ihres Avatars).
   */
  online?: boolean;
  people?: Partial<Record<SeatId, { name: string; portrait?: string; emoji: string }>>;
}

/** Ein Eintrag im Sammelalbum eines Spiels (Vorhaben #135, Schritt #148). */
export interface AlbumItem {
  /** Kennung im Kapitel, stabil über Versionen. */
  id: string;
  /** Kurzer Name für die Anzeige (höchstens etwa 30 Zeichen). */
  label: string;
  /** Unterteilung im Kapitel, z. B. ein Kartensatz oder ein Themenbereich. */
  group?: string;
  /** Ein Zeichen oder Emoji als Bild des Eintrags. */
  icon?: string;
  /** Gemaltes Bild des Eintrags (Adresse); ersetzt das Emoji, sobald gefunden. */
  image?: string;
  /** Ein Satz zum Eintrag, erscheint beim Antippen bzw. als Titel. */
  text?: string;
}

/**
 * Das Kapitel eines Spiels im Sammelalbum des Passes. Freiwillig: Spiele ohne `album` machen nicht mit.
 * Die Kapitelkennung ist die Spiel-ID. Funde dürfen nichts Geheimes verraten: Das Spiel sieht nur die
 * Sicht des eigenen Platzes und die Ereignisse, die auch die Klänge bekommen.
 */
export interface AlbumSpec<V = unknown> {
  title: string;
  /** Alle Einträge des Kapitels; zeigt die leeren Plätze und die Gesamtzahl. */
  catalog(): AlbumItem[];
  /** Neu gefundene Einträge nach einer Änderung (Sicht des Platzes, Ereignisse, Ergebnis); leer, wenn nichts neu ist. */
  finds?(context: { view: V; events: readonly GameEvent[]; seat: SeatId; result: Result | null }): string[];
}

/** Was ein Spiel der Oberfläche liefert. Die Plattform findet es über den Export `gameUi`. */
export interface GameUi<V = unknown, M = unknown> {
  /**
   * Startzähler (#2313): Wie weit wird gerade angezählt? 0 = fertig, null = diese Partie zählt nicht an. Der Spieltisch
   * legt die Zahl über das Spielfeld (auch in 3D) und verdeckt es so lange; gesperrt sind die Züge durch die Regeln.
   */
  startCountdown?: (view: V) => number | null;
  /**
   * Eigene Tastatur-Kürzel des Spiels (#1887, Tastenregel „zu jedem Kurzbefehl ein sichtbarer Weg“): Das Anleitungsfenster
   * (Knopf „?“) listet sie unter „Tastatur“. Jede Taste hat zusätzlich einen sichtbaren Knopf im Spiel.
   */
  keys?: readonly { keys: string; label: string }[];
  /** Zusätzliche Knöpfe im Anleitungsfenster, z. B. „Führung erneut zeigen“; das Fenster schließt danach. */
  helpActions?: readonly { label: string; run: () => void }[];
  Board: ComponentType<BoardProps<V, M>>;
  /**
   * Eigene Leiste über dem 3D-Tisch statt der allgemeinen Handleiste (Quartett): dieselben Angaben wie `Board`.
   * Der Tisch (`tisch.ts`) zeigt die Karten, hier liegen Lesbares und Bedienung.
   */
  Hud3D?: ComponentType<BoardProps<V, M>>;
  /**
   * Eigene Karte in der Handleiste unter dem 3D-Tisch: das Spiel zeichnet seine richtige Karte (DOM, samt Großansicht) statt
   * des allgemeinen Kartenbilds. Antippen, Ziehen und Auswahl bleiben bei der Leiste. `card` ist `CardObject.card`.
   */
  HandCard3D?: ComponentType<{ view: V; card: string }>;
  /** Großansicht einer Figur am 3D-Tisch (`TableObject.id`), nur aus der Sicht. */
  figureInspect?: (view: V, figure: string, cosmetics: CardCosmetics) => InspectContent | undefined;
  /** Kurze Zeilen in der Siegerehrung, etwa wie gezählt wurde (#2381). Nur aus der Sicht; `null` = nichts. */
  resultNote?: (view: V, seatNames: string[]) => string[] | null;
  /** Kleines Zeichen für einen Platz, z. B. Kreuz oder roter Stein. */
  /** `seats` = Zahl der Plätze am Tisch, falls die Farbe davon abhängt (z. B. Gegenüber bei zwei Spielern). */
  SeatSymbol: ComponentType<{ seat: SeatId; seats?: number; className?: string }>;
  /** Name der Farbe bzw. des Zeichens eines Platzes, z. B. „Rot“. */
  seatLabel: (seat: SeatId, seats?: number) => string;
  /** Zusatz in der Spielerleiste aus der öffentlichen Sicht, z. B. „12 Punkte“ oder „5 Karten“. */
  seatDetail?: (view: V, seat: SeatId) => string | null;
  /**
   * Begleiter am Tisch (#1600): Was ein Platz gerade erlebt hat, aus zwei aufeinanderfolgenden öffentlichen Sichten
   * (nichts Verdecktes). `undefined` = nichts Besonderes. Das Begleittier neben dem Spielerchip spielt die Bewegung dazu.
   */
  companionReaction?: (prev: V, view: V, seat: SeatId) => CompanionReaction | undefined;
  /** Das Passtier des Spielers ist der Spielstein (Rübenacker): `BoardProps.seatFigures` wird gefüllt. */
  companionPieces?: boolean;
  /** Im 3D-Modus steht die Restzeit einer öffentlichen Frist (`systemDueAt`) über dem Tisch. */
  showDeadlineIn3D?: boolean;
  /** Punktestand eines Platzes, der in der Spielerleiste immer sichtbar bleibt (auch bei laufender Uhr). */
  seatScore?: (view: V, seat: SeatId) => number | string | null;
  /**
   * Nur für Serienspiele (eine Sitzung = mehrere Runden, z. B. Skat-Serie): Zahl der bereits beendeten Runden.
   * Endet die Sitzung durch Aufgeben oder Zeitablauf, bevor eine Runde fertig war, zählt sie im Partiebuch nicht
   * (#560); erst das Ergebnis der ganzen Serie oder einer angefangenen Serie wird erfasst.
   */
  seriesRoundsDone?: (view: V) => number;
  /** Ranglisten: Platz eines Sitzes am Ende einer wertbaren Partie, sonst null (Gegenstück zu `GameModule.rankedPlaces`). */
  seatPlace?: (view: V, seat: SeatId) => number | null;
  /**
   * Gerade verbergen, wer noch handeln muss? Dann zeigt die Spielerleiste keine Markierung und
   * kein „denkt nach“ – etwa nachts bei geheimen Rollen, wo sich sonst jemand durch Zögern verrät.
   */
  concealTurns?: (view: V) => boolean;
  /**
   * Musik je Zustand (#51): ein Schlüssel wie `light`/`dark`, zu dem der Musikkatalog eine eigene Playlist führen kann
   * (`Playlist.variant`). Ändert sich der Schlüssel, blendet die Musik über. `null`: die gewöhnliche Playlist.
   */
  musicVariant?: (view: V) => string | null;
  /** Kapitel im Sammelalbum des Passes (#148). */
  album?: AlbumSpec<V>;
  /**
   * Lernen beim Spielen (#223): was die Partie über das Wissen eines Platzes zeigt, je Karte der Bibliothek „sicher“ oder „unsicher“.
   * Die Web-App wertet das nach Partieende für den eigenen Platz aus (als Wiederholung mit niedrigem Gewicht).
   */
  /** Lernstand je Karteikarte; `trap`: Kennung des typischen Fehlers einer falschen Auswahl (#1128). */
  learning?: { report: (view: V, seat: SeatId) => { row: string; sure: boolean; trap?: string }[] };
  /** Das Spiel unterstützt `BoardProps.handOnly`; online erscheint dann der Schalter „Hand-Ansicht“. */
  handView?: boolean;
  /** Das Spiel kann seine Plätze mit `SeatRing` um den Tisch setzen, wenn `BoardProps.table` gesetzt ist. */
  seatsAround?: boolean;
  /**
   * Die Spieler stehen schon auf dem Spielfeld (z. B. Poker). Auf das Layout wirkt das seit #486 nicht mehr:
   * Im Handy-Querformat (unter 600 px Höhe) ersetzt die schmale Schiene mit ☰ die Seitenleiste für alle Spiele (#378).
   */
  seatsOnBoard?: boolean;
  /** Das Spiel zeigt gerade eine eigene 3D-Bühne (Poker-Testlink): Dann übernimmt nicht der allgemeine 3D-Tisch. */
  ownStage?: () => boolean;
  /**
   * Das Spielfeld bekommt die ganze Fläche (#430, Drachenspiel): Im Querformat und am Desktop ist die
   * Seitenleiste immer zum Menüknopf ☰ eingeklappt (Spieler, Status, Tipp, Neu starten …). Das Spielfeld hat keinen
   * Innenrand. Das Einklappen zur schmalen Zeile oben mit ☰, Status und Uhr gilt im Hochformat für alle Spiele (#485).
   */
  fullBleed?: boolean;
  /**
   * Das Spiel kennt den ruhigen Tisch des Märchenstammtischs (`BoardProps.chatter.table`, #1069): Sitzt ein Mensch
   * allein mit Figuren am Tisch, bekommt das Spielfeld die ganze Fläche wie bei `fullBleed`.
   */
  quietTable?: boolean;
  /**
   * Märchenstammtisch, Marotten (#1069, F3): Stärke der eigenen Hand eines Platzes zwischen 0 und 1, nur aus seiner
   * eigenen Sicht. Daraus zeigt eine Figur ab und zu eine Geste (`pickTell`); nur lokal, weil nur dort die Sicht des
   * Bots vorliegt. `null`, wenn sich gerade nichts sagen lässt.
   */
  figureStrength?: (view: V, seat: SeatId) => number | null;
  /** Online: Schnellnachrichten an diesem Tisch statt der üblichen, z. B. die Tierrufe des Drachenspiels. */
  phrases?: readonly string[];
  /** Klänge zu den Ereignissen, z. B. `{ placed: 'stein-setzen' }`. Sieg, Niederlage und Zeit vertont die Plattform selbst. */
  sounds?: SoundMap;
  /** Spielspezifische Vibrationsmuster (z. B. je Kreatur oder Zauber); hat Vorrang vor der klangbasierten Vibration. */
  haptics?: HapticMap;
  /**
   * Alle spielen gleichzeitig und unabhängig (z. B. Narrenhof): Klänge zu Ereignissen anderer Plätze
   * bleiben stumm, man hört nur die eigenen. Ereignisse ohne Platz (Rundenstart, Spielende) klingen weiter.
   */
  ownSoundsOnly?: boolean;
  /**
   * Vor dem Start einer Partie auf diesem Gerät: Optionen ergänzen, etwa verborgene Optionen mit
   * Freischaltungen füllen. Online wird das nicht aufgerufen.
   */
  prepareOptions?: (options: Options) => Options;
  /**
   * Am Ende einer Partie auf diesem Gerät: Knopf, der „Revanche“ ersetzt und zum nächsten Schritt führt,
   * etwa dem nächsten Kampf einer Wanderschaft. `null`: gewöhnliche Revanche.
   */
  endAction?: (view: V) => { label: string; path: string } | null;
  /**
   * Siegerehrung nach eigenen Seiten statt nach Plätzen (Der große Preis: Teams, die auch ohne eigenen Platz spielen).
   * Aus der öffentlichen Sicht; `null` = gewöhnliche Ehrung der Plätze. `result.winners` zeigt auf die Stellen in `entries`,
   * `title` steht auch in der Statuszeile. `seatNames`: Namen je Platz (Der große Preis, Battle Royale).
   */
  ceremony?: (view: V, seatNames: string[]) => { title: string; result: Result; entries: { name: string; score: number; symbol: ReactNode }[] } | null;
  /**
   * Zusätzlicher Abschnitt in der Einrichtung, z. B. Atelier und Album eines Spiels oder eine
   * eingefügte Partie. `options` ist nur zum Lesen; Werte setzt der Abschnitt über `setOption`.
   */
  SetupExtra?: ComponentType<{ options: Options; seats: number; setOption: (id: string, value: string) => void }>;
  /**
   * Kurs statt freier Auswahl (#2606): Die Spielseite zeigt statt „Spielen“ und der Einrichtung einen Startknopf,
   * der beim nächsten Schritt weitermacht. Wird beim Zeichnen vom Gerät gelesen.
   */
  course?: () => CourseView;
  /** Geführter Einstieg mit vorbereiteten Stellungen (#2384); je Eintrag ein Knopf auf der Spielseite. */
  lessons?: readonly LessonSet[];
}
