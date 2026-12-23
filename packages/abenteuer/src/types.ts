/** Begriffe der Begegnung. Alles im Spielstand ist reines JSON. */
import type { RngState } from '@brett-und-blatt/engine';

/**
 * `touched` (gerührt): verliert mehr Grummel. `distracted` (abgelenkt): wirkt schwächer.
 * `giggle` (Kichern): verliert vor dem Handeln Grummel. `momentum` (Schwung): wirkt stärker.
 * `sleepy` (müde): in der nächsten Runde ein Tatendrang weniger.
 */
export type StatusId = 'touched' | 'distracted' | 'giggle' | 'momentum' | 'sleepy';
export type Statuses = Partial<Record<StatusId, number>>;

export type HeroId = 'bear' | 'fox' | 'hare' | 'beaver';
export type OpponentId =
  | 'mushroom' | 'crow' | 'hedgehog' | 'frog' | 'goat' | 'badger' | 'squirrel'
  /** Prüfung. */
  | 'owl'
  /** Wächter des Dracheneis. */
  | 'yawn-dragon'
  /** Zweiter Akt, mit dem Pfau als Prüfung und dem Küken als Wächter. */
  | 'snail' | 'goose' | 'mole' | 'sheep' | 'peacock' | 'hatchling'
  /** Dritter Akt am Meer, mit dem Hai als Prüfung und dem Gezeitendrachen als Wächter. */
  | 'crab' | 'jellyfish' | 'pufferfish' | 'seagull' | 'octopus' | 'shark' | 'tide-dragon';

/** Tat, Haltung, Gewohnheit. */
export type CardType = 'deed' | 'stance' | 'habit';
/** Was beim Ausspielen gewählt wird: nichts, ein Gegenüber oder eine Person (auch man selbst). */
export type CardTarget = 'none' | 'opponent' | 'player';
/** `target` ist das gewählte Ziel, `foes` alle Gegenüber, `party` alle, die noch mitmachen. */
export type Recipient = 'self' | 'target' | 'foes' | 'party';

export type Effect =
  /** Nimmt Grummel. `perHoney` kommt je ausgegebenem Honig dazu. */
  | { kind: 'soothe'; amount: number; times?: number; perHoney?: number; to: 'target' | 'foes' }
  /** Gibt Gelassenheit. */
  | { kind: 'calm'; amount: number; to: 'self' | 'target' | 'party' }
  | { kind: 'status'; status: StatusId; amount: number; to: Recipient }
  | { kind: 'draw'; count: number; to: 'self' | 'target' }
  | { kind: 'energy'; amount: number; to: 'self' | 'target' }
  /** Füllt den eigenen Vorrat (beim Bären: Honig). */
  | { kind: 'honey'; amount: number }
  | { kind: 'courage'; amount: number; to: 'self' | 'target' | 'party' };

export interface HabitTrigger {
  on: 'roundStart' | 'roundEnd';
  effects: Effect[];
}

export interface CardDef {
  id: string;
  name: string;
  hero: HeroId;
  type: CardType;
  /** Tatendrang. */
  cost: number;
  /** Zusätzlich nötiger Honig; `all` gibt den ganzen Vorrat aus (mindestens 1). */
  honey?: number | 'all';
  target: CardTarget;
  effects: Effect[];
  /** Gewohnheit: wirkt ab jetzt in jeder Runde. */
  habit?: HabitTrigger;
  /** Nach dem Ausspielen bis zum Ende der Begegnung weg. */
  exhaust?: boolean;
  /** Fehlt sie, ist die Karte gewöhnlich. */
  rarity?: 'rare';
  /** Abweichung der verbesserten Fassung (`id+`); fehlt sie, gilt die allgemeine Regel in `cards.ts`. */
  upgrade?: Partial<Pick<CardDef, 'cost' | 'honey' | 'effects' | 'habit' | 'exhaust'>>;
}

/** Vorrat zum Vernaschen: kostet nichts, ist danach weg. */
export interface SnackDef {
  id: string;
  name: string;
  target: CardTarget;
  effects: Effect[];
}

/** Andenken: dauerhafte, stille Regel. */
export interface KeepsakeDef {
  id: string;
  name: string;
  text: string;
  /** Wirkt zu Beginn jeder Begegnung. */
  start?: Effect[];
  /** Wirkt in jeder `every`-ten Runde. */
  round?: { every: number; effects: Effect[] };
  /** Nur dieser Held findet das Andenken. */
  hero?: HeroId;
  /** Zusätzlicher Platz im Vorrat. */
  reserveBonus?: number;
  /** Mut nach jeder gewonnenen Begegnung. */
  healAfterWin?: number;
  /** Knappen nach jeder gewonnenen Begegnung. */
  coinsAfterWin?: number;
  /** Zusätzlicher Mut beim Ausruhen am Lagerfeuer. */
  restBonus?: number;
  /** Nachlass beim Händler in Prozent. */
  discount?: number;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  courage: number;
  energy: number;
  /** Ein Satz zur Spielweise, für die Heldenwahl. */
  about: string;
  /**
   * Eigener Vorrat (im Stand immer `honey`). `gain` sagt, wodurch er sich füllt: ungenutzter Tatendrang,
   * Karten, die Gegenübern einen Status anhängen, jede Karte (verfällt je Runde) oder jede Haltung.
   */
  reserve: { name: string; unit: string; cap: number; gain: 'leftover' | 'status' | 'card' | 'stance' };
  starterDeck: string[];
}

export type FoeEffect =
  /** Nimmt Mut. `all` trifft alle, sonst die angezeigte Person. */
  | { kind: 'grumble'; amount: number; times?: number; all?: boolean }
  | { kind: 'calm'; amount: number }
  | { kind: 'momentum'; amount: number }
  | { kind: 'distract'; amount: number; all?: boolean }
  | { kind: 'tire'; amount: number; all?: boolean };

export interface FoeMove {
  id: string;
  name: string;
  weight: number;
  /** So oft darf der Zug höchstens hintereinander kommen. */
  maxInRow: number;
  effects: FoeEffect[];
}

export interface OpponentDef {
  id: OpponentId;
  name: string;
  grummel: number;
  /** Ein Satz zum Aussehen, Vorlage für die Zeichnung. */
  look: string;
  moves: FoeMove[];
  /** Feste Zugfolge statt Auslosung (Kennungen aus `moves`). */
  cycle?: string[];
}

export interface CardInstance {
  uid: number;
  card: string;
}

export interface PlayerState {
  hero: HeroId;
  courage: number;
  maxCourage: number;
  calm: number;
  energy: number;
  honey: number;
  statuses: Statuses;
  draw: CardInstance[];
  hand: CardInstance[];
  discard: CardInstance[];
  exhausted: CardInstance[];
  habits: CardInstance[];
  keepsakes: string[];
  /** Höchstens drei. */
  snacks: string[];
  ready: boolean;
  /** Mut aufgebraucht: setzt bis zum Ende der Begegnung aus. */
  out: boolean;
}

export interface Intent {
  move: string;
  /** Platz, auf den gezielt wird; `null`, wenn der Zug niemanden oder alle meint. */
  target: number | null;
}

export interface FoeState {
  id: OpponentId;
  grummel: number;
  maxGrummel: number;
  calm: number;
  statuses: Statuses;
  /** Prozent auf den Lärm (Mut-Verlust); wächst mit der Spielerzahl. */
  loudness: number;
  intent: Intent;
  /** Letzte Züge, neuester zuletzt. */
  history: string[];
}

export type Outcome = 'won' | 'lost';

export interface EncounterState {
  round: number;
  players: PlayerState[];
  foes: FoeState[];
  outcome: Outcome | null;
  rng: RngState;
  /** Aufladen durch Aufgaben: Jede Runde beginnt mit einem Tatendrang weniger. */
  recharge?: boolean;
}

export interface PlayerConfig {
  hero: HeroId;
  /** Aktueller Mut aus dem Lauf; fehlt er, ist er voll. */
  courage?: number;
  maxCourage?: number;
  deck?: string[];
  keepsakes?: string[];
  snacks?: string[];
}

export interface EncounterConfig {
  players: PlayerConfig[];
  /** Fehlt die Liste, passt die Gruppe zur Spielerzahl. */
  opponents?: OpponentId[];
  /** Grummel und Lärm in Prozent; fehlen sie, gilt die Tabelle `GROUPS`. */
  grummelPercent?: number;
  loudnessPercent?: number;
  recharge?: boolean;
}

/** `target` ist je nach Karte die Nummer eines Gegenübers oder ein Platz. */
export type Move =
  | { type: 'play'; uid: number; target?: number }
  | { type: 'snack'; slot: number; target?: number }
  | { type: 'ready' };

export type Side = 'player' | 'foe';
export interface Actor {
  side: Side;
  index: number;
}

export type EncounterEvent =
  | { type: 'card'; seat: number; card: string; target?: number }
  | { type: 'snack'; seat: number; snack: string; target?: number }
  | { type: 'intent'; foe: number; move: string; target: number | null }
  /** Grummel (Gegenüber) oder Mut (Spieler) sinkt; `blocked` fing die Gelassenheit ab. */
  | { type: 'loss'; who: Actor; amount: number; blocked: number }
  | { type: 'calm'; who: Actor; amount: number }
  | { type: 'courage'; seat: number; amount: number }
  | { type: 'status'; who: Actor; status: StatusId; amount: number }
  /** Ein Gegenüber lacht und zieht mit. */
  | { type: 'cheered'; foe: number }
  | { type: 'out'; seat: number }
  | { type: 'ready'; seat: number }
  | { type: 'round'; round: number }
  | { type: 'end'; outcome: Outcome };

export interface PlayerView extends Omit<PlayerState, 'draw'> {
  drawCount: number;
  /** Nur beim eigenen Platz: Inhalt des Nachziehstapels, nach Namen sortiert, nie in Ziehfolge. */
  drawCards: string[] | null;
  /** Alle Karten dieses Platzes, nach Kennung sortiert. Welche Karten jemand besitzt, ist im Koop offen. */
  deck: CardInstance[];
}

export interface EncounterView {
  seat: number;
  round: number;
  players: PlayerView[];
  foes: FoeState[];
  outcome: Outcome | null;
  recharge?: boolean;
}
