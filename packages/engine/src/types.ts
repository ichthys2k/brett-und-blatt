import type { PremoveSpec } from './premove';
import type { LeadHook, ReviewMark } from './lead';
import type { Rng } from './random';
import type { ReplayData } from './replay-frames';
import type { RulePacks } from './rule-packs';

/** Platz am Tisch: 0, 1, 2, … in Sitzreihenfolge. */
export type SeatId = number;

/** Wer einen Zug macht: ein Platz oder die Spielleitung selbst (Systemzug, z. B. Würfeln). */
export type Actor = SeatId | 'system';

export type Mode = 'solo' | 'hotseat' | 'online' | 'parallel';

export type Pattern = 'open' | 'hidden' | 'simultaneous' | 'parallel' | 'cooperative';

/** Eignung für die Tagesaufgabe (#2369). */
export interface GameDaily {
  /** Plätze der Tagesaufgabe: Platz 0 bist du, alle weiteren sind Computer (mittel). */
  seats: number;
  /** Ist ein höherer oder ein niedrigerer Wert besser? */
  better: 'higher' | 'lower';
  /** Einheit des Werts in der Anzeige, z. B. „Punkte“. */
  unit: string;
  /** Optionen, die nur die Darstellung ändern und nicht zum Blatt gehören. */
  ignore?: string[];
  /** Feste Vorgaben für die Tagesaufgabe, z. B. nur lösbare Patiencen. */
  force?: Options;
  /** Die Zugliste nennt Lösungen (Wörter, Rechenwege): Ein Zug aus der Zugauswahl (Eingabeart) gilt dann wie ein Tipp. */
  movesReveal?: true;
}

export interface GameInfo {
  id: string;
  name: string;
  description: string;
  emoji: string;
  players: { min: number; max: number };
  modes: Mode[];
  patterns: Pattern[];
  /** true, wenn `playerView` etwas verbirgt (Handkarten, Flotten, Würfel …). */
  hiddenInformation: boolean;
  /**
   * Sieht jeder Platz etwas anderes (eigene Handkarten)? Dann kommt beim Hot-Seat
   * vor jedem Zug der Übergabe-Bildschirm. Fehlt die Angabe, gilt `hiddenInformation`.
   * Paare finden verbirgt zwar die Karten, aber vor allen gleich – dort ist es false.
   */
  privateViews?: boolean;
  /** Wird erhöht, wenn sich Regeln so ändern, dass alte Zuglisten anders ausgehen würden. */
  ruleVersion: number;
  /**
   * Zugarten (`type` bzw. `t`) der Brettzüge, die sich mit der Geräte-Einstellung „Zug bestätigen“ erst nach „Setzen“
   * abschicken lassen (#2313) – für Spiele, in denen ein Fehlgriff teuer ist. Die Zugtexte kommen aus `describeMove`.
   */
  confirmMoves?: readonly string[];
  /**
   * Zugarten (`type` bzw. `t`), die sich mit der Geräte-Einstellung „Einzigen Zug ausführen“ von selbst abschicken lassen,
   * wenn sie der einzige erlaubte Zug sind (#2358). Nur nennen, wo damit keine Entscheidung vorweggenommen wird: keine
   * Ansage, kein Zuruf und kein Zug außerhalb von `legalMoves` darf dadurch verloren gehen.
   */
  autoMoves?: readonly string[];
  /**
   * Als Rundenserie spielbar (#2358, `round-series.ts`): Die Einrichtung bietet eine, drei oder fünf Runden an. Nur für
   * Spiele, deren Partie eine einzelne Runde ohne eigene Zählung ist.
   */
  series?: true;
  /**
   * Taugt für Tagesaufgabe, „Gleiches Blatt noch einmal“, geteilte Startwerte und eigene Bestwerte (#2369, `daily.ts`):
   * Aufbau und Verlauf hängen nur am Startwert. Dazu gehört `GameModule.dailyScore`.
   */
  daily?: GameDaily;
  /** Bietet die Oberfläche einen „Tipp“-Knopf an? Der Tipp kommt vom Standard-Bot. */
  hints?: boolean;
  /**
   * Dürfen Mitspieler auch im laufenden Betrieb an freie Plätze hinzukommen oder ihren
   * Platz verlassen, um ab der nächsten Runde mitzuspielen (z. B. Poker)?
   */
  joinMidGame?: boolean;
  /**
   * Noch in Arbeit: Das Spiel erscheint nicht auf der Startseite, nicht in der Online-Lobby und
   * nicht auf dem Spieleserver. Zum Testen bleibt es über `#/neu/<id>` erreichbar.
   */
  draft?: boolean;
  /**
   * Fertig, aber bewusst nicht angeboten (#759, Plattenjahr): Das Spiel fehlt in Bibliothek, Suche,
   * Bildschirmfotos und Online-Lobby und läuft nicht auf dem Spieleserver. Erreichbar bleibt es nur
   * über den Direktlink `#/neu/<id>`. Anders als `draft` gelten alle Prüfungen eines fertigen Spiels.
   */
  unlisted?: boolean;
  /**
   * Das Spiel bringt eigene Musik mit (z. B. Enten-Rallye): Die allgemeine Playlist läuft dann
   * nicht, und die Oberfläche spielt ihre Musik selbst (Lautstärken über `BoardProps.audio`).
   */
  ownMusic?: boolean;
  /**
   * Teamspiel: Die Lobby zeigt je Platz das Team und lässt es wechseln (`teamOption`,
   * `teamsFromOptions` in `teams.ts`). `names` sind die Anzeigenamen der Teams. Mit `when` gilt
   * das Teamspiel nur bei einer bestimmten Option und Platzzahl (Binokel: Kreuzbinokel zu viert,
   * siehe `teamsFor`); `minPerTeam` verlangt Mindestgröße je Team (Kreuzbinokel: 2).
   */
  teams?: { count: number; names: string[]; minPerTeam?: number; when?: { option: string; value: string; seats?: number }; countOption?: string };
  /**
   * Platz 0 gehört der Raumleitung (Leitungsplatz, z. B. die Lehrkraft bei „Der große Preis“, #2297): Seine Sicht enthält die
   * Lösungen. Der Raum setzt die Raumleitung auf diesen Platz, setzt Beitretende von selbst auf freie Plätze, gibt die
   * Raumleitung und diesen Platz nicht weiter, und lässt weder Bots noch die öffentliche Liste zu.
   */
  hostSeat?: boolean;
  /**
   * Frei getippter Text eines Platzes erscheint bei anderen (Hinweise, Antworten in der Auswertung). Solche Spiele gibt es nur an
   * privaten Tischen (`docs/jugendschutz.md`): Der Raum wird mit der Wahl privat, unter Fremden lehnt er sie ab.
   */
  freeText?: true;
  /** Kein Nachspielen nach der Partie, weil die Zugliste Eingaben anderer enthält (z. B. getippte Antworten von Kindern). */
  noReplay?: boolean;
  /** Mindestens so viele Menschen braucht eine Partie; ohne Gespräch unter Menschen ist sie sinnlos. Fehlt die Angabe, reicht einer. */
  minHumans?: number;
  /** Kein „Zug zurück“: Bei geheimen Rollen an einem Gerät würde das Zurücknehmen Wissen verraten. */
  noUndo?: boolean;
  /**
   * Online darf man den eigenen letzten Zug zurücknehmen, wenn alle anderen Menschen am Tisch
   * zustimmen (Raum in `packages/online`). Nur für Spiele mit offener Information: Wurde nach
   * dem Zug etwas aufgedeckt, wüsste die bittende Person schon mehr. Nie zusammen mit `noUndo`.
   */
  takeBack?: boolean;
  /**
   * Kurzspiel (#570): Ab dieser Dauer und Zugzahl gilt eine Partie für die Stufen des Spielerpasses als gewertet
   * (Vorgabe der Plattform: 60 Sekunden und 6 Züge, hier kleiner, z. B. `{ ms: 20_000, moves: 3 }`). Online zählt nur die Dauer.
   */
  ratedAfter?: { ms: number; moves: number };
  /** Das Spiel führt eine dauerhafte Rangliste (`#/rangliste`); Einrichtung und Ende-Bildschirm verweisen dorthin. */
  ranking?: boolean;
  /** Kurze Anleitung „So geht's“: die wichtigsten Regeln in wenigen Sätzen, je ein Punkt pro Eintrag. */
  howToPlay: string[];
  /**
   * Lernstoff (Lernen-Hub #790, H1 #791): Welche Lernarten das Spiel über die verborgene Option `lern` annimmt. `min`: so viele
   * Einträge braucht eine Partie mindestens; `variant`: Name der Lern-Variante (z. B. „Lern-Domino“); `hull`: das Spiel läuft nur
   * in der Quiz-Hülle mit Stoff. Der Hub findet passende Spiele über dieses Feld.
   */
  learn?: GameLearn;
}

/** Lernarten der Lernschicht (`anki/learnItems.ts`): wie ein Spiel Lernstoff versteht. */
export type LearnKind = 'pair' | 'choice' | 'cloze' | 'estimate' | 'event' | 'term' | 'profile' | 'poll' | 'task' | 'hotspot' | 'sentence';

export interface GameLearn {
  kinds: LearnKind[];
  min: number;
  variant?: string;
  hull?: boolean;
  /** Aus der Spielliste abgeleitete Quiz-Hülle (`quiz-hulls.ts`): erreichbar über „Mit Fragen“, nicht eigens aufgelistet. */
  derived?: boolean;
}

export interface OptionChoice {
  value: string;
  label: string;
}

/** Eine Variante oder Hausregel; erscheint in der Lobby als Auswahl. */
export interface OptionSpec {
  id: string;
  label: string;
  description?: string;
  choices: OptionChoice[];
  default: string;
  /** Nur zeigen, wenn andere Optionen bestimmte Werte haben, z. B. { variant: ['klondike'] }. */
  when?: Record<string, string[]>;
  /**
   * Nicht in Einrichtung und Lobby zeigen: Die Oberfläche des Spiels füllt den Wert selbst
   * (`GameUi.prepareOptions`), z. B. mit Freischaltungen dieses Geräts. Online lässt sich eine
   * verborgene Option nicht setzen, dort gilt immer der Standard.
   */
  hidden?: boolean;
  /** Wird nicht als Standard-Knopfreihe gerendert, sondern durch `GameUi.SetupExtra` dargestellt. */
  customUi?: boolean;
  /** Freier Wert statt Auswahl: erlaubt ist außer den Auswahlen jeder Text, der ganz auf dieses Muster passt (höchstens `maxLength` Zeichen). */
  pattern?: string;
  /** Höchstlänge für freie Werte (`pattern`), Standard 256 – z. B. mehr für eingefügte Partien (SGF, PGN). */
  maxLength?: number;
  /**
   * Zusätzliche Prüfung freier Werte (nach `pattern`), z. B. die Option `lern` mit `decodeLearnOption` (#791). Läuft in
   * `resolveOptions` – also im Browser wie auf dem Server mit demselben Code; ein Wert, der durchfällt, wird zum Standard.
   */
  validate?: (value: string) => boolean;
  /**
   * Geheime Option (#793): Online geht an die Clients nur, was `redact` aus dem Wert macht (etwa Name und Anzahl des Lernstoffs
   * statt der Lösungen). Nur der Server kennt den ganzen Wert; die Sichten des Spiels verbergen den Rest wie gewohnt.
   */
  redact?: (value: string) => string;
  /**
   * Nur in privaten Räumen und auf dem eigenen Gerät (#2346, Freitext): Der Raum lehnt jeden Wert außer `default` sonst ab
   * (`own-words.ts`). Für eigene Texte und für Einstellungen, mit denen andere getippte Antworten sehen.
   */
  privateOnly?: true;
  /**
   * Lernstoff-Option (`learnOptionSpec`): Statt des Stoffs nimmt der Raum auch einen Verweis auf ein mitgeliefertes Thema an
   * (`decodeLearnRef`) und setzt den Stoff dann selbst ein. Nur so gesetzte Werte gehen trotz `privateOnly` an öffentlichen Tischen.
   */
  officialLearn?: true;
  /** Eingabefeld „eines je Zeile“ (`own-words.ts`): Einrichtung und Lobby zeigen dafür ein Textfeld. */
  words?: { min: number; hint: string; count: (value: string) => number };
  /** Gilt nur für diesen einen Start: Neustart und Revanche auf diesem Gerät lassen den Wert weg (z. B. ein fortgesetzter Stand). */
  once?: boolean;
}

export type Options = Record<string, string>;

export type TimeControl =
  | { kind: 'none' }
  /**
   * Feste Zeit pro Zug, optional mit persönlicher Reserve (Zeitbank) für die ganze Partie.
   * `firstMoveMs`: eigene Zeit für den ersten Zug jedes Platzes, z. B. das Aufstellen der Flotte.
   */
  | { kind: 'perMove'; moveMs: number; bankMs?: number; firstMoveMs?: number }
  /** Schachuhr: Gesamtzeit pro Spieler, nach jedem Zug kommt der Zuschlag dazu. */
  | { kind: 'chessClock'; baseMs: number; incrementMs: number }
  /**
   * Byo-yomi (Go): Hauptzeit für die ganze Partie, danach `periods` Perioden mit je `periodMs`
   * pro Zug. Wer eine Periode überschreitet, verbraucht sie; nach der letzten ist die Zeit um.
   */
  | { kind: 'byoyomi'; mainMs: number; periods: number; periodMs: number };

export interface TimePresets {
  relaxed: TimeControl;
  normal: TimeControl;
  fast: TimeControl;
}

export type TimePresetId = keyof TimePresets;

/** Beschreibt, was passiert ist – die Oberfläche animiert danach. */
export interface GameEvent {
  type: string;
  [key: string]: unknown;
}

export interface MoveResult<S> {
  state: S;
  events: GameEvent[];
}

export type Result =
  | { kind: 'win'; winners: SeatId[]; reason?: string }
  | { kind: 'draw'; reason?: string }
  /** Niemand gewinnt – etwa ein Solitaire, das aufgegeben wurde, oder ein verlorenes kooperatives Spiel. */
  | { kind: 'loss'; reason?: string };

export type BotLevel = 'easy' | 'medium' | 'hard';

export const BOT_LEVELS: BotLevel[] = ['easy', 'medium', 'hard'];

export interface BotContext<S, M, V> {
  module: GameModule<S, M, V>;
  /** Der Bot sieht nur, was auch ein Mensch auf diesem Platz sähe. */
  view: V;
  seat: SeatId;
  level: BotLevel;
  rng: Rng;
  /** Wie lange der Bot höchstens rechnen soll; Bots ohne Suche ignorieren das. */
  timeBudgetMs: number;
  now: () => number;
}

export interface BotDefinition<S, M, V = S> {
  id: string;
  name: string;
  levels: BotLevel[];
  /** Zusatz-Bot, der in der Einrichtung neben dem Standard-Bot wählbar ist (z. B. Stockfish). */
  selectable?: boolean;
  chooseMove(ctx: BotContext<S, M, V>): M;
  /**
   * Bedenkpause in Millisekunden, bevor die Spielleitung den gewählten Zug ausführt – etwa
   * damit ein Bingo-Ansager nicht alle Zahlen auf einmal zieht. Gilt nur für Bot-Züge, nicht
   * bei Zeitablauf. Bis dahin wird der Zug geparkt und erst bei Fälligkeit noch einmal geprüft.
   * Fehlt die Funktion, zieht der Bot sofort.
   */
  delayMs?(ctx: { view: V; seat: SeatId; level: BotLevel; move: M; rng: Rng }): number;
}

/**
 * Die Schnittstelle, die jedes Spiel erfüllt. Alle Funktionen sind rein:
 * Sie verändern ihre Eingaben nicht und hängen nur von ihnen ab.
 */
/** Woher ein Spiel zusätzliche Daten holen darf, bevor es zum ersten Mal gebraucht wird. */
export interface PrepareContext {
  /** Adresse des Spieleservers – null, wenn diese Auslieferung keinen kennt. */
  serverUrl: string | null;
  /** Wurzel der ausgelieferten App (Vite `base`), immer mit abschließendem Schrägstrich. */
  baseUrl: string;
}

export interface GameModule<S, M, V = S> {
  info: GameInfo;
  options: OptionSpec[];
  timePresets: TimePresets;
  /**
   * Wird einmal vor dem ersten Gebrauch der Regeln aufgerufen (im Browser, im Bot-Worker und
   * überall dort, wo die Plattform die Regeln lädt) – für Spiele, deren Inhalte nicht im
   * JS-Bundle stecken, etwa der Fragenkatalog des Bibel-Quiz. Fehlt der Haken, ist nichts zu tun.
   */
  prepare?(context: PrepareContext): Promise<void>;
  /** Zeitvorgaben, die von den Optionen abhängen (z. B. Brettgröße bei Go). Fehlt sie, gilt `timePresets`. */
  timePresetsFor?(options: Options): TimePresets;

  /**
   * Optionswerte für gespeicherte Partien, denen die Option noch fehlt, weil sie erst später dazukam: Eine Zugliste
   * muss auch nach dem Update so ausgehen wie beim Spielen. Neue Partien nehmen den Standard der Option.
   */
  savedOptions?: Options;

  /**
   * Verborgene Optionen, die allein der Spieleserver setzt (Options-id → Name eines Freigabe-Schalters aus
   * `packages/online/src/features.ts`): Beim Start steht dort „an“, wenn der Schalter an ist, sonst der Standard. Clients
   * können sie online nicht setzen.
   */
  featureOptions?: Record<string, string>;

  /** Regelpakete (#2358, `rule-packs.ts`): Schnellwahl über die Optionen und Plaketten der abweichenden Regeln. */
  rulePacks?: RulePacks;

  setup(seats: number, options: Options, seed: string): S;
  /** Wer gerade handeln darf – auch mehrere Plätze gleichzeitig oder 'system'. */
  currentPlayers(state: S): Actor[];
  legalMoves(state: S, actor: Actor): M[];
  /**
   * Für Züge, die sich nicht vollständig aufzählen lassen (z. B. eine ganze Flotte aufstellen):
   * prüft einen Zug direkt. `legalMoves` liefert dann nur einige Beispiele. Fehlt die Funktion,
   * ist erlaubt, was `legalMoves` aufzählt.
   */
  isLegal?(state: S, actor: Actor, move: M): boolean;
  /**
   * Ist der Mensch an diesem Platz abwesend, zieht kein Computer für ihn; das Spiel wartet (auf ihn, die Spielleitung oder
   * eine Frist). Für Leitungsplätze und freiwillige Antworten.
   */
  waitsForHuman?(state: S, seat: SeatId): boolean;
  /**
   * Verdeckt in einem Zug, was er verrät, bevor die Zugliste an einen Online-Client geht
   * (Protokoll ab Version 2). Beispiel: Bei „Fix gefunden!“ steht in `legalMoves` das richtige
   * Symbol; der Client bekommt `symbol: -1` und muss selbst wählen. `isLegal` nimmt den
   * ausgefüllten Zug an. Fehlt die Funktion, geht die Liste unverändert hinaus.
   */
  redactMove?(move: M): M;
  /**
   * Züge, die ein Platz machen darf, ohne am Zug zu sein (bei „Eins!“: Dazwischenlegen). Sie hängen am Verdeckten dieses
   * Platzes, deshalb steht er nicht in `currentPlayers`: Die Spielleitung gibt die Züge nur ihm (`legalMoves`), seine Uhr
   * läuft nicht, und an seiner Stelle rechnet bei Bedarf der Bot. `isLegal` prüft jeden solchen Zug.
   */
  offTurnMoves?(state: S, seat: SeatId): M[];
  /** Wirft einen Fehler bei unerlaubten Zügen. */
  applyMove(state: S, actor: Actor, move: M): MoveResult<S>;
  /** Blendet Geheimes aus. Bei Spielen ohne Geheimnisse ist die Sicht der ganze Spielstand. */
  playerView(state: S, seat: SeatId | 'spectator'): V;
  result(state: S): Result | null;
  /** Wert dieses Platzes nach dem Ende für den eigenen Bestwert (#2369, `GameInfo.daily`); null = zählt nicht (z. B. verloren). */
  dailyScore?(state: S, seat: SeatId): number | null;

  /**
   * Vormerken (#2358): die Züge, die sich dieser Platz aus seiner Sicht schon wählen kann, während andere dran sind;
   * null, wenn gerade nichts vorzumerken ist. Nur Eigenes und Sichtbares, nichts Verdecktes.
   */
  premoves?(view: V, seat: SeatId): PremoveSpec<M> | null;

  /**
   * Aufgeben als Spielzug: Nur dieser Platz scheidet aus, die anderen spielen weiter.
   * `applyMove` muss ihn jederzeit annehmen, auch wenn der Platz nicht am Zug ist; in
   * `legalMoves` gehört er nicht (sonst wählen ihn Bots). null, wenn der Platz nicht
   * (mehr) aufgeben kann. Fehlt die Funktion, beendet Aufgeben die ganze Partie.
   * Mit `reason: 'time'` gilt dasselbe bei abgelaufener Schachuhr.
   */
  resignMove?(state: S, seat: SeatId, reason?: 'resign' | 'time'): M | null;
  /**
   * Für Spiele mit `joinMidGame`: Systemzug, mit dem ein Platz im laufenden Betrieb für die
   * nächste Runde hinzukommt (`active = true`) oder den Tisch verlässt (`active = false`).
   * Wird mit `actor = 'system'` ausgeführt und im Zugprotokoll gespeichert.
   */
  seatChangeMove?(state: S, seat: SeatId, active: boolean): M | null;
  /**
   * Wartezeit der Spielleitung vor dem nächsten Systemzug: Ist 'system' am Zug und liefert die
   * Funktion mehr als 0, führt die Spielleitung den Systemzug erst nach so vielen Millisekunden
   * aus – für Abläufe in Echtzeit wie die Strömung in der Enten-Rallye. Die anderen Plätze
   * können währenddessen weiter ziehen. Die Regeln kennen dabei keine Zeit; der fällige
   * Systemzug landet wie jeder andere im Protokoll. Fehlt die Funktion, sofort.
   */
  systemDelayMs?(state: S): number;
  /**
   * Abschnitt des verzögerten Systemzugs. Ein gestellter Wecker bleibt sonst stehen, wenn andere
   * ziehen; ändert sich dieser Wert, gilt er nicht mehr und wird neu gestellt (Klassenspiele:
   * Haben alle früher abgegeben, beginnt die Auflösung sofort mit ihrer eigenen Dauer).
   */
  systemTimerKey?(state: S): string;
  /**
   * Fester Takt: Kommt ein verzögerter Systemzug zu spät (langsames Gerät), zählt die nächste Wartezeit ab seiner
   * Fälligkeit statt ab der Ausführung, damit sich Verspätungen nicht summieren (Startzähler, `start-countdown.ts`).
   * Gilt nur, wenn die Funktion vor und nach dem Zug wahr ist.
   */
  systemKeepsPace?(state: S): boolean;
  /**
   * Die Frist des verzögerten Systemzugs ist kein Geheimnis (z. B. eine Planungszeit): Spielfelder bekommen sie als
   * `systemDueAt`, damit die angezeigte Uhr auch nach dem Neuladen stimmt. Nie setzen, wenn der Zeitpunkt selbst
   * überraschen soll (Reaktionsspiele).
   */
  publicSystemTimer?: boolean;
  /**
   * Nebenzug, der die Stellung nicht ändert und keine Uhr anhält (Antworten in der Quiz-Hülle, #2216). Ein rechnender Bot
   * behält dabei seinen Zug.
   */
  keepsClock?(move: M): boolean;
  /**
   * Diese Option (Werte `off` oder eine Dauer) schaltet eine Uhr der Spielleitung ein (Zeitrunde, #2346): Nur dann läuft
   * das Spiel in Echtzeit; die Quiz-Hülle bietet die Option nicht an.
   */
  clockOption?: string;
  /**
   * Die Zugzeit gehört zur Spielregel (Quizfragen, Erklärrunden): keine Extrazeit und kein Hinweis „Der Computer hat
   * für dich gezogen“, wenn sie abläuft (#2212).
   */
  strictTime?: boolean;
  /** Leitung einer Partie (`lead.ts`, #2346): Frage überspringen, auflösen, Antworten ändern. Mit `lead` gibt es auch Pause und mehr Zeit. */
  lead?: LeadHook<S>;
  /** Nachlese (`lead.ts`, #2346): je aufgelöster Frage, wie es ausging. Nur aus dem vollen Spielstand, nie Teil einer Sicht. */
  review?(state: S): ReviewMark[];
  /** Standardzug bei Zeitablauf; fehlt er, zieht der Bot. */
  timeoutMove?(state: S, seat: SeatId): M;
  /** Pflicht bei verdeckten Informationen: füllt Unbekanntes passend zur Sicht auf. */
  sampleHidden?(view: V, seat: SeatId, rng: Rng): S;
  /**
   * Gesetzt, wenn `playerView(sampleHidden(Sicht))` die Sicht nur ungefähr wiederherstellt –
   * mit kurzer Begründung. Die Vertragsprüfung überspringt dann diesen Vergleich.
   */
  sampleHiddenApproximate?: string;
  /** Stellungsbewertung aus Sicht von `seat` für Suchbots. */
  evaluate?(state: S, seat: SeatId): number;
  /**
   * Online: Was darf ein Platz von einem Ereignis erfahren? Fehlt die Funktion, gelten alle
   * Ereignisse als öffentlich. Ereignisse mit Geheimnissen (z. B. welche Karte gezogen wurde)
   * hier entschärfen oder mit null ganz ausblenden. Züge selbst gehen online nie an andere.
   */
  eventView?(event: GameEvent, seat: SeatId | 'spectator'): GameEvent | null;

  /**
   * Kurzer deutscher Text zu einem erlaubten Zug, etwa „Kreuz auf Mitte“ oder „Herz-Ass spielen“
   * (#335) – für fremde Clients (`GameMessage.moveLabels`) und den Bildschirmleser. Bekommt nur
   * die Sicht des ziehenden Platzes und verrät deshalb nichts Verdecktes. Die Texte aller Züge
   * aus `legalMoves` müssen nicht leer und untereinander verschieden sein (Vertragsprüfung).
   */
  describeMove?(view: V, move: M): string;

  /**
   * Nur für Spiele mit Verdecktem: War dieser Zug für alle am Tisch zu sehen? Dann darf er mit seinem Zugtext auch bei
   * den anderen im Verlauf stehen (#2338); sonst erscheint dort „verdeckter Zug“. Fehlt die Funktion, hat das Spiel
   * keinen Verlauf. Im Zweifel `false`.
   */
  publicMove?(move: M): boolean;
  /**
   * Rückblick (#2381): ein Satz zur größten verpassten Gelegenheit eines Platzes in der beendeten Partie, sonst null.
   * Nur mit dem, was der Platz damals wusste; `now` begrenzt die Suche. Läuft im Bot-Worker.
   */
  hindsight?(game: ReplayData, seat: SeatId, now: () => number): string | null;

  /**
   * Ranglisten (Tafelrunde): Platz je Sitz einer beendeten, wertbaren Partie, sonst `null`. Der Server liest ihn aus dem
   * eigenen Spielstand, damit niemand ein Ergebnis behaupten kann.
   */
  rankedPlaces?(state: S): (number | null)[] | null;

  /** Mindestens einer. Der erste ist der Standard-Bot in der Lobby. */
  bots: BotDefinition<S, M, V>[];
}

/** Ein Spielmodul mit beliebigen Typen, z. B. für Listen und die Spielleitung. */
export type AnyGameModule = GameModule<any, any, any>;
