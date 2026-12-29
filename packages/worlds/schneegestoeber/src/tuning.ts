/* Alle Stellschrauben der Regeln an einem Ort. Längen in Metern, Zeiten in Sekunden. Begründungen im Plan. */

/** Fester Rechenschritt (20 je Sekunde). */
export const TICK_HZ = 20;
export const DT = 1 / TICK_HZ;

export const MAX_SLOTS = 32;
export const LOBBY_SECONDS = 5;

/* ---- Luftschiff und Gleitflug ---- */
export const FLIGHT_SECONDS = 30;
/** Die Route beginnt und endet so weit (Anteil der Kantenlänge) vor und hinter der Kartenmitte. */
export const FLIGHT_HALF_SHARE = 0.55;
/** Größter seitlicher Abstand der Route von der Kartenmitte (Anteil der Kantenlänge). */
export const FLIGHT_OFFSET_SHARE = 0.2;
/** Größte Gleitweite auf großen Karten. */
export const GLIDE_RANGE = 600;
/** Auf kleinen Karten höchstens dieser Anteil der Kantenlänge (1-km-Karte: 250 m). */
export const GLIDE_RANGE_SHARE = 0.25;
export const GLIDE_SPEED = 25;
export const GLIDE_MIN_SECONDS = 3;
export const GLIDE_HEIGHT = 80;
/** Beim Lenken im Gleitflug: höchstens so viele Meter weit je Meter Höhe über dem Boden und dem Landepunkt, mindestens `GLIDE_LOW_REACH` Meter. */
export const GLIDE_STEER_RATIO = 12;
export const GLIDE_LOW_REACH = 10;
/** So kurz vor dem Aufsetzen nimmt der Gleitflug kein neues Ziel mehr an. */
export const GLIDE_FINAL_SECONDS = 0.6;

/** Startet der Gleitflug höher als `GLIDE_HEIGHT` über dem Boden, wächst die Gleitweite je Meter um so viel, höchstens auf das `GLIDE_GAIN_MAX`-fache. */
export const GLIDE_GAIN = 1;
export const GLIDE_GAIN_MAX = 1.6;

/* ---- Gelände ---- */
/** Echte Höhen werden auf diesen Anteil gestaucht: Täler bleiben erkennbar, Aufstiege dauern nicht zu lang. */
export const HEIGHT_SCALE = 0.6;
/** Größte begehbare Steigung (Höhe je Meter Weg, nach der Stauchung; 0,9 sind 42°). Steiler geht es nur rutschend abwärts. */
export const MAX_SLOPE = 0.9;
export const SLIDE_SPEED = 5;
/** Halber Abstand (m), über den die Steigung gemessen wird. */
export const SLOPE_SPAN = 4;
/** Bergauf: Tempo geteilt durch `1 + UPHILL * s + UPHILL_STEEP * s²`, bergab bis `DOWNHILL_MAX`-fach. Das Quadrat macht Steigen lohnend: Steil geradeaus ist langsamer als der Weg. */
export const UPHILL = 1.6;
export const UPHILL_STEEP = 6;
export const DOWNHILL_MAX = 1.15;
/** Auf Wegen (halbe Breite `PATH_HALF`) läuft man schneller. */
export const PATH_FACTOR = 1.25;
export const PATH_HALF = 4;

/* ---- Gleitschirm: Absprung von einer Kante ---- */
/** Kante heißt: `GLIDER_EDGE` Meter voraus liegt der Boden mindestens `GLIDER_DROP` Meter tiefer. */
export const GLIDER_EDGE = 20;
export const GLIDER_DROP = 7;
export const GLIDER_LIFT = 4;
export const GLIDER_RANGE = 300;
/** Meter nach vorn je Meter Höhe. */
export const GLIDER_RATIO = 4;
export const GLIDER_SPEED = 14;
export const GLIDER_COOLDOWN = 25;

/* ---- Ausschnitt ---- */
/** Auf großen Karten spielt eine Runde in einem Quadrat dieser Kantenlänge mit mindestens so vielen Orten. */
export interface Section {
  size: number;
  places: number;
}
export const SECTION_SLOTS = 16;
export const SECTION_SIZE = 2000;
export const SECTION_PLACES = 4;
/** Bis `SECTION_SLOTS` Plätze 2 × 2 km, darüber gut die doppelte Fläche, damit je Figur gleich viel Platz bleibt. */
export const SECTION_SIZE_LARGE = 2800;
export const SECTION_PLACES_LARGE = 6;
export const sectionFor = (slots: number): Section =>
  slots <= SECTION_SLOTS ? { size: SECTION_SIZE, places: SECTION_PLACES } : { size: SECTION_SIZE_LARGE, places: SECTION_PLACES_LARGE };

/* ---- Sturm ---- */
/** Faktor auf Warte- und Zuziehzeiten nach Kantenlänge: bis 1 km, bis 2 km, bis 3 km, größer. */
export const stormTimeFactor = (size: number): number => (size <= 1000 ? 1 : size <= 2000 ? 1.15 : size <= 3000 ? 1.2 : 1.3);
export interface StormStep {
  wait: number;
  shrink: number;
  /** Durchmesser nach dem Zuziehen als Anteil der Kantenlänge. */
  diameter: number;
  /** Außerhalb geht alle so viele Sekunden eine Wärmestufe verloren. */
  cold: number;
}
export const STORM_STEPS: readonly StormStep[] = [
  { wait: 155, shrink: 55, diameter: 0.6, cold: 24 },
  { wait: 110, shrink: 40, diameter: 0.35, cold: 18 },
  { wait: 95, shrink: 35, diameter: 0.175, cold: 13 },
  { wait: 80, shrink: 30, diameter: 0.075, cold: 9 },
  { wait: 65, shrink: 25, diameter: 0.025, cold: 7 },
  { wait: 45, shrink: 25, diameter: 0, cold: 5 },
];
/** Radius vor dem ersten Zuziehen (Anteil der Kantenlänge, deckt die Ecken ab). */
export const STORM_START_SHARE = 0.75;
/** Eingeschneite verlieren außerhalb der Zone ihre Wartezeit so viel schneller. */
export const STORM_SNOWED_FACTOR = 2;

/* ---- Figur ---- */
export const WALK_SPEED = 5.5;
export const SPRINT_SPEED = 9.5;
export const DUCK_SPEED = 2;
/** Bauchrutschen (Ducken beim Rennen): ab diesem Tempo, Reibung und Hangabtrieb (m/s², je Steigung 1), bis das Tempo unter das Ende fällt. */
export const BELLY_MIN_SPEED = 6;
export const BELLY_END_SPEED = 3;
export const BELLY_MAX_SPEED = 12;
export const BELLY_FRICTION = 4;
export const BELLY_GRAVITY = 14;
/** So schnell (Bogenmaß je Sekunde) lenkt man beim Rutschen. */
export const BELLY_TURN = 1.5;
/** Bewegungsschritte je Rechenschritt: 60 je Sekunde wie in den 3D-Welten. */
export const MOVE_SUBSTEPS = 3;
/** Geduckt: Oberkante der Trefferkapsel, Wurf- und Augenhöhe. */
export const CAPSULE_HIGH_DUCK = 0.8;
export const HAND_HEIGHT_DUCK = 1;
export const EYE_HEIGHT_DUCK = 0.9;
export const SNOWED_SPEED = 1.2;
export const PACKING_SPEED = 0;
export const FIGURE_RADIUS = 0.35;
/** Kapsel für Treffer: Achse von `CAPSULE_LOW` bis `CAPSULE_HIGH` über dem Boden. */
export const CAPSULE_LOW = 0.35;
export const CAPSULE_HIGH = 1.45;
/** So hohe Kanten steigt eine Figur ohne Sprung hinauf; so viel Platz braucht sie nach oben. */
export const STEP_HEIGHT = 0.5;
export const BODY_HEIGHT = 1.6;
/** Tempo beim Sturz von einer Kante (m/s). */
export const FALL_SPEED = 9;
export const HAND_HEIGHT = 1.5;
export const EYE_HEIGHT = 1.5;
/** Steigung eines Wurfs (Bogenmaß): bergab bis −57°, bergauf bis 69° (Grenze des Wurf-Bausteins). */
export const THROW_PITCH_MIN = -1;
export const THROW_PITCH_MAX = 1.2;
/**
 * Schwerkraft auf Schneebälle (m/s²): weniger als die echte, damit der Bogen flacher wird und man auf Sichtweite besser trifft.
 * Das Tempo der Bälle bleibt, also auch die Zeit zum Ausweichen und Fangen.
 */
export const BALL_GRAVITY = 5.6;

export const MAX_WARMTH = 3;
export const THAW_SECONDS = 5;
export const THAW_REACH = 2;
export const THAW_WARMTH = 1;
export const SNOWED_SECONDS = 30;

/* ---- Rückkehr ---- */
/** Nur in den ersten so vielen Sturmschritten. */
export const RETURN_STEPS = 3;
export const REDEEM_SECONDS = 3;
export const REDEEM_REACH = 3;
export const RETURN_WARMTH = 2;
export const RETURN_HEIGHT = 40;

/* ---- Schneebälle ---- */
export const BAG_MAX = 12;
export const START_BALLS = 3;
export const PACK_SECONDS = 1;
export const CATCH_WINDOW = 0.35;
export const CATCH_COOLDOWN = 1.5;
/** Fangen geht nur, wenn der Ball höchstens so weit (Bogenmaß) neben der Blickrichtung ankommt. */
export const CATCH_CONE = 1.25;
export const UMBRELLA_CONE = 1.05;
export const SLUSH_SECONDS = 3;
export const SLUSH_FACTOR = 0.5;
export const ICE_SPEED_FACTOR = 1.25;
export const CLOUD_RADIUS = 4;
export const CLOUD_SECONDS = 6;
/** So tief unter ihrem Fuß verdeckt sie noch (Hang), aber nicht mehr das Geschoss darunter. */
export const CLOUD_BELOW = 1;
export const BALLOON_SPLASH = 2;

/* ---- Ausrüstung ---- */
export const BAR_SLOTS = 6;
export const STACK_MAX = 6;
export const PICKUP_REACH = 2;
/** So weit vor die Füße fällt Abgelegtes; so weit über die Griffweite hinaus muss man, damit es wieder von selbst aufgehoben wird. */
export const DROP_AHEAD = 1.2;
export const DROP_CLEAR = 0.5;
export const SPRING_SECONDS = 1.5;
/** Höhe des Sprungs mit der Sprungfeder; Kästen darunter werden überflogen. */
export const SPRING_HEIGHT = 3.4;
export const BELL_DISTANCE = 14;
export const BELL_SECONDS = 6;
export const BELL_HEAR = 90;
export const SPRING_FACTOR = 1.8;
export const SNOWSHOE_FACTOR = 1.1;
export const WALL = { width: 3, depth: 0.6, height: 1.6, distance: 1.5 } as const;
/** Gegenstände je Ort nach Klasse, dazu lose Funde auf der übrigen Karte (je Quadratkilometer). */
export const LOOT_PER_PLACE = { hot: 30, town: 22, village: 12 } as const;
export const LOOT_WILD_PER_KM2 = 45;
/** Anteil der Funde eines Orts, die in seinen Bauten liegen. */
export const LOOT_INDOORS = 0.65;
/** Gewichte der Seltenheit 1–4. */
export const RARITY_WEIGHTS = {
  /** In Türmen, Höhlen, hinter dem Wasserfall und in der Ruine. */
  fine: [18, 32, 33, 17],
  hot: [30, 35, 25, 10],
  town: [45, 33, 17, 5],
  village: [55, 30, 12, 3],
  wild: [65, 25, 9, 1],
} as const;

/* ---- Schlitten ---- */
/** Schlitten je Platz der Runde (16 Plätze: 6, 32: 13). */
export const SLEDS_PER_SLOT = 0.4;
/** Höchsttempo (dreifaches Laufen). */
export const SLED_TOP = 15;
/** Angeschoben in der Ebene: auf dem Weg und im tiefen Schnee. */
export const SLED_FLAT_PATH = 9;
export const SLED_FLAT = 6.5;
/** Bergab kommt je Einheit Gefälle so viel Tempo dazu; bergauf reicht der Schwung bis zur Steigung `SLED_CLIMB`. */
export const SLED_FALL_PATH = 45;
export const SLED_FALL = 32;
export const SLED_CLIMB = 0.25;
/** Im dichten Wald fehlt dieser Anteil des Tempos. */
export const SLED_WOOD = 0.45;
export const SLED_GAIN = 3;
export const SLED_DRAG = 2;
export const SLED_BRAKE = 8;
/** Wer weiter als so weit (Bogenmaß) nach hinten lenkt, bremst. */
export const SLED_BRAKE_ANGLE = 2.1;
/** Bei diesem Tempo dreht der Schlitten nur noch halb so schnell. */
export const SLED_TURN_FADE = 12;
export const SLED_RADIUS = 0.5;
export const SLED_NOSE = 0.6;
/** Abstand der Sitze von der Mitte (Hörnerschlitten). */
export const SLED_SEAT = 0.42;
export const SLED_REACH = 2.2;
/** Auf einen schnelleren Schlitten springt niemand auf. */
export const SLED_MOUNT_SPEED = 3;
/** Ab diesem Tempo fällt man beim Rempler herunter. */
export const SLED_BUMP = 6;
export const DAZE_SECONDS = 1.2;
/** So nah kommt ein Schlitten Figuren und anderen Schlitten; vorher stoppt er und schiebt sie sanft beiseite. */
export const SLED_GAP = 1.15;
/** Umkreis, in dem man Schlitten bemerkt, auch hinter Deckung (man hört die Kufen). */
export const SLED_SIGHT = 150;

/* ---- Ballon-Abwurf ---- */
export const DROP_MAX = 2;
/** Frühester und spätester Zeitpunkt nach Beginn der Spielphase. */
export const DROP_WINDOW: readonly [number, number] = [150, 420];
export const DROP_FALL_SECONDS = 20;
export const DROP_ITEMS = 4;

/* ---- Sicht und Zeigen ---- */
export const SIGHT_RANGE = 250;
/** Bis hierher werden Fremde auch hinter Deckung gezeichnet (`SquadView.veiled`). */
export const VEIL_RANGE = 150;
export const ITEM_SIGHT = 60;
export const PING_COOLDOWN = 1.5;
export const PING_SECONDS = 8;

/* ---- Bots ---- */
export interface BotTune {
  /** Abstand zwischen zwei Entscheidungen (Reaktionszeit). */
  think: number;
  /** Streuung des Wurfs im Bogenmaß. */
  spread: number;
  /** Wahrscheinlichkeit, einen anfliegenden Ball zu fangen bzw. ihm auszuweichen. */
  catch: number;
  dodge: number;
  /** Ab dieser Entfernung wirft der Bot (mit der Hand). */
  range: number;
}
export const BOT_TUNE: Readonly<Record<'leicht' | 'mittel' | 'schwer', BotTune>> = {
  leicht: { think: 0.7, spread: 0.42, catch: 0.05, dodge: 0.1, range: 12 },
  mittel: { think: 0.45, spread: 0.34, catch: 0.12, dodge: 0.25, range: 13 },
  schwer: { think: 0.3, spread: 0.26, catch: 0.2, dodge: 0.4, range: 14 },
};

/* ---- Spielarten ---- */
/*
 * Was eine Spielart anders macht, steht hier als Daten; alles Übrige gilt für alle. „Klassisch“ zeigt nur auf die Werte oben, damit
 * sich die bisherige Runde nicht ändert (`test/klassisch.test.ts`).
 */
export const MODE_IDS = ['klassisch', 'kurz', 'koop', 'arena', 'frost', 'vorrat', 'voelkerball'] as const;
export type ModeId = (typeof MODE_IDS)[number];

/** Näher als so weit formen Bots vor Fremden keinen Ball, im engen Kreis (`tightFrom`) erst ganz dicht nicht mehr. */
export const PACK_NEAR = 12;
export const PACK_NEAR_TIGHT = 4;

export interface ModeTune {
  name: string;
  /** Ein Satz für die Aufstellung. */
  hint: string;
  flight: number;
  storm: readonly StormStep[];
  /** Faktor auf die Sturmzeiten nach Kantenlänge. */
  stormTime: (size: number) => number;
  section: (slots: number) => Section;
  /** Faktor auf die Funde je Ort und auf die losen Funde. */
  loot: { place: number; wild: number };
  drops: readonly [number, number];
  /** In so vielen Sturmschritten geht die Rückkehr am Lagerfeuer. */
  returnSteps: number;
  /** Ab diesem Sturmschritt formen Bots auch dicht vor Fremden Bälle; im engen letzten Kreis stünden sonst alle mit leerem Beutel da. */
  tightFrom: number;
  /** So viele Sekunden Reserve lassen Bots, wenn sie zum nächsten Kreis aufbrechen. */
  early: number;
  /** Wer zwischen Wand und Möbel klemmt, kommt frei (`settle`). In „Klassisch“ aus, damit sich dort nichts ändert; gehört nach Freigabe überall an. */
  unjam: boolean;
}

const CLASSIC: ModeTune = {
  name: 'Klassisch',
  hint: 'Das letzte Squad mit Wärme gewinnt. Eine Runde dauert bis zu einer Viertelstunde.',
  flight: FLIGHT_SECONDS,
  storm: STORM_STEPS,
  stormTime: stormTimeFactor,
  section: sectionFor,
  loot: { place: 1, wild: 1 },
  drops: DROP_WINDOW,
  returnSteps: RETURN_STEPS,
  tightFrom: STORM_STEPS.length + 1,
  early: 10,
  unjam: true,
};

/** Kurze Runde: Zeiten für eine Schulpause, dafür kleinere Ausschnitte. Die ersten zwei Schritte sind draußen milder, weil im Gelände ein Umweg am Hang mehr Zeit kosten kann, als der Sturm lässt. */
export const SHORT_STORM: readonly StormStep[] = [
  { wait: 105, shrink: 35, diameter: 0.65, cold: 36 },
  { wait: 65, shrink: 25, diameter: 0.35, cold: 24 },
  { wait: 55, shrink: 20, diameter: 0.16, cold: 13 },
  { wait: 50, shrink: 20, diameter: 0.07, cold: 9 },
  { wait: 50, shrink: 20, diameter: 0.03, cold: 7 },
  { wait: 50, shrink: 25, diameter: 0, cold: 5 },
];
export const shortSection = (slots: number): Section => (slots <= 16 ? { size: 1100, places: 2 } : { size: 1500, places: 3 });

export const MODES: Readonly<Record<ModeId, ModeTune>> = {
  klassisch: CLASSIC,
  kurz: {
    ...CLASSIC,
    name: 'Kurze Runde',
    hint: 'Kleinere Karte, schnellerer Sturm, mehr Funde: meist in sechs bis neun Minuten vorbei.',
    flight: 20,
    storm: SHORT_STORM,
    stormTime: () => 1.05,
    section: shortSection,
    loot: { place: 1.4, wild: 2 },
    drops: [75, 200],
    early: 35,
    tightFrom: 3,
    unjam: true,
  },
  koop: {
    ...CLASSIC,
    name: 'Gemeinsam gegen Bots',
    tightFrom: 3,
    unjam: true,
    hint: 'Alle am Tisch sind ein Team gegen Bot-Squads. Geschafft ist es, wenn zuletzt noch jemand von euch dabei ist.',
  },
  arena: {
    ...CLASSIC,
    name: 'Arena',
    hint: 'Schneeballschlacht im engen Schneekessel: vier Minuten, kein Sturm. Wer eingeschneit wird, ist gleich wieder da.',
    flight: 0,
    section: () => ({ size: Infinity, places: 0 }),
    returnSteps: 0,
    tightFrom: 0,
  },
  // Die Regeln der beiden folgenden stehen in `modi.ts` und `frost.ts`; Karte und Ablauf wie in der Arena.
  frost: {
    ...CLASSIC,
    name: 'Einfrieren und Auftauen',
    hint: 'Zwei Teams im Schneekessel: Eingeschneite bleiben es, bis jemand aus dem Team sie auftaut. Drei Durchgänge gewinnen.',
    flight: 0,
    section: () => ({ size: Infinity, places: 0 }),
    returnSteps: 0,
    tightFrom: 0,
  },
  vorrat: {
    ...CLASSIC,
    name: 'Schneeballvorrat',
    hint: 'Ein Treffer schneit ein. Höchstens drei Bälle, Nachschub gibt es nur an den Schneehaufen.',
    flight: 0,
    section: () => ({ size: Infinity, places: 0 }),
    returnSteps: 0,
    tightFrom: 0,
  },
  // Die Regeln stehen in `modi.ts`, `frost.ts` (Durchgänge) und `sim.ts`.
  voelkerball: {
    ...CLASSIC,
    name: 'Völkerball',
    hint: 'Zwei Teams, ein Bach dazwischen: Wer getroffen wird, wirft von hinter dem anderen Feld weiter. Drei Durchgänge gewinnen.',
    flight: 0,
    section: () => ({ size: Infinity, places: 0 }),
    returnSteps: 0,
    tightFrom: 0,
  },
};
export const isMode = (v: unknown): v is ModeId => MODE_IDS.includes(v as ModeId);
/** Werte der Spielart; ein fehlendes oder unbekanntes Feld (älterer Client) gilt als „Klassisch“. */
export const modeTune = (mode: unknown): ModeTune => MODES[isMode(mode) ? mode : 'klassisch'];

/* ---- Gemeinsam gegen Bots ---- */
export const COOP_SQUAD = 4;
/** Bots im Team der Menschen spielen immer auf dieser Stufe; die gewählte Stufe gilt den Bot-Squads. */
export const COOP_MATE_LEVEL = 'mittel';
/**
 * Ausgleich beim Start, gemessen mit `scripts/schneegestoeber-runden.mjs`: Kleidung, die so viele Treffer abfängt, fürs Team und für die
 * Bot-Squads. Ein einzelnes Squad bekommt Vorsprung, gegen bis zu drei Bot-Squads mit mehr als `COOP_FEW` Menschen einen Treffer weniger:
 * Die Runde endet dann nicht so leicht mit dem letzten Menschen. Mehrere verbündete Squads sind den zerstrittenen Bot-Squads sonst weit
 * überlegen; dann startet das Team ohne Kleidung, und für die Bot-Squads gilt `COOP_FOES`.
 */
export const COOP_FEW = 2;
/** Womit eine Bot-Figur gegen mehrere Team-Squads startet. */
export interface FoeStart {
  /** Treffer, die ihre Kleidung abfängt. */
  hits: number;
  /** Schneebälle im Beutel. */
  balls: number;
  /** Faktor auf Streuung und Reaktionszeit ihrer Stufe (`BOT_TUNE`) ab Sturmschritt `COOP_SHARP_FROM`; unter 1 wirft sie genauer und öfter. */
  spread: number;
  think: number;
}
/** Im ersten Sturmschritt (0) spielen alle Bots wie ihre Stufe: Sonst war ein ganzes Team manchmal schon nach zwei Minuten eingeschneit. */
export const COOP_SHARP_FROM = 1;
export const EVEN_FOES: FoeStart = { hits: 0, balls: START_BALLS, spread: 1, think: 1 };
/**
 * Start der Bot-Squads nach Zahl aller Squads und der Team-Squads (Stelle 0 = zwei Team-Squads). Je weniger Bot-Squads
 * gegenüberstehen, desto stärker: In einem vollen Team (drei Viertel der Plätze) kommen drei Figuren auf eine. Mehr als acht Treffer
 * fängt keine ab, sonst wird es zäh; dafür werfen die Bots dann genauer und starten mit vollem Beutel.
 */
export const COOP_FOES: Readonly<Record<number, readonly FoeStart[]>> = {
  4: [{ ...EVEN_FOES, hits: 2 }, { hits: 7, balls: 12, spread: 0.6, think: 1 }],
  8: [EVEN_FOES, { ...EVEN_FOES, hits: 4 }, { ...EVEN_FOES, hits: 7 }, { hits: 7, balls: 12, spread: 0.65, think: 1 }, { hits: 8, balls: 12, spread: 0.35, think: 0.5 }],
};
export const coopStart = (teamSquads: number, squads: number, people: number): { team: number; foes: FoeStart } =>
  teamSquads > 1 ? { team: 0, foes: COOP_FOES[squads]?.[teamSquads - 2] ?? EVEN_FOES } : { team: squads > 4 ? 5 : squads > 2 ? (people > COOP_FEW ? 3 : 4) : 0, foes: EVEN_FOES };
/** Höchstens dieser Anteil der Plätze gehört dem Team, damit genug Bot-Squads bleiben. */
export const COOP_TEAM_SHARE = 0.75;

/* ---- Arena ---- */
export const ARENA_SECONDS = 240;
/** So lange liegt man eingeschneit, danach geht es an einem Startpunkt weiter. */
export const ARENA_BACK_SECONDS = 4;
/** So lange prallen danach Schneebälle ab; wer selbst wirft, gibt den Schutz auf. */
export const ARENA_GUARD_SECONDS = 2.5;
export const ARENA_BALLS = 6;
/** Im Getümmel geht das Formen schneller, sonst stehen alle nur und pressen Schnee. */
export const ARENA_PACK_SECONDS = 0.55;
export const packSeconds = (mode: ModeId): number => (mode === 'arena' || mode === 'frost' ? ARENA_PACK_SECONDS : PACK_SECONDS);
/** Zuerst liegt etwas auf jedem Fundplatz; geholte Funde ersetzt der Zufall im Abstand von so vielen Sekunden. */
export const ARENA_REFILL_SECONDS = 9;
/** Gleitschirm und Glöckchen nützen auf so engem Raum nichts. */
export const ARENA_NO_ITEMS = ['glider', 'bell'] as const;
export const ARENA_SLOTS = 8 as const;
