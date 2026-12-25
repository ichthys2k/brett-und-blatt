import type { BotLevel, RngState } from '@brett-und-blatt/engine';

/** Erlaubte Grundfarben (Klassisch / Helle Seite). */
export const LIGHT_COLORS = ['red', 'yellow', 'green', 'blue'] as const;
export type LightColor = (typeof LIGHT_COLORS)[number];

/** Dunkle Farben für die Wenden-Variante (Flip Dark Side). */
export const DARK_COLORS = ['orange', 'teal', 'purple', 'pink'] as const;
export type DarkColor = (typeof DARK_COLORS)[number];

export type UnoColor = LightColor | DarkColor | 'wild';

/** Alle Spielvarianten. */
export const UNO_VARIANTS = [
  'classic',
  'no-mercy',
  'flip',
  'all-wild',
  'attack',
  'spin',
  'flex',
  'junior',
] as const;
export type UnoVariantId = (typeof UNO_VARIANTS)[number];

/** Kartenwerte und Sonderfunktionen. */
export type UnoCardType =
  // Zahlen 0-9
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  // Klassische Sonderkarten
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wildDraw4'
  // Keine Gnade (No Mercy)
  | 'draw4'
  | 'discardAll'
  | 'skipAll'
  | 'roulette'
  | 'wildDraw6'
  | 'wildDraw10'
  | 'wildReverseDraw4'
  // Wenden (Flip)
  | 'flip'
  | 'draw1'
  | 'flipDraw5'
  | 'wildDrawColor'
  // Nur Joker (All Wild)
  | 'wildSkip'
  | 'wildSkipAll'
  | 'wildTargetDraw2'
  | 'wildSwap'
  // Werfer (nach Uno Extreme/Attack): statt zu ziehen wird auf den Kartenwerfer gedrückt
  | 'hit2'
  | 'tradeHands'
  | 'wildAllHit'
  | 'wildHitFire';

/**
 * Die fünf gleich großen Felder des Glücksrads (Neuauflage 2025): Farbe ziehen (vier Farbabschnitte, der
 * Abschnitt entscheidet die Farbe), Joker-Farbe ziehen, Farbe abwerfen, Handtausch, Doppel-Dreh.
 */
export const SPIN_FIELDS = ['colorDraw', 'wildColorDraw', 'colorDiscard', 'swapHands', 'doubleSpin'] as const;
export type SpinField = (typeof SPIN_FIELDS)[number];

export interface CardFace {
  color: UnoColor;
  type: UnoCardType;
  animal?: string; // Für Junior (z. B. '🦁', '🐻', '🐼', '🐵')
  /** Spin-Karte (Glücksrad, #1039): Wer sie legt, dreht am Rad. */
  spin?: boolean;
}

export interface UnoCard {
  id: string;
  front: CardFace;
  back?: CardFace; // Für Flip
}

export interface UnoOptions {
  variant: UnoVariantId;
  /** Strafkarten stapeln (+2 auf +2, +4 auf +4). */
  stacking: 'off' | 'same' | 'progressive';
  /** 7 = Handtausch mit Wunschspieler, 0 = alle Hände wandern in Spielrichtung. */
  sevenZero: 'off' | 'on';
  /** Identische Karte (Farbe + Wert) darf sofort reingeworfen werden. */
  jumpIn: 'off' | 'on';
  /** Zwei exakt identische Karten (Farbe + Wert) dürfen auf einmal gelegt werden; die Wirkung zählt doppelt. */
  doublePlay: 'off' | 'on';
  /** Nachzieh-Regel: eine Karte oder ziehen bis passend. */
  drawRule: 'one' | 'untilMatch' | 'upToThree';
  /** Muss vor der letzten Karte "Eins!" gerufen werden? */
  callUno: 'on' | 'off';
  /** Handkartenlimit bis K.O. (z. B. 25 bei No Mercy). 0 = deaktiviert. */
  mercyLimit: number;
  /** Mathe-Karten: Zahlenkarten (0–9) zeigen Rechenterme & Brüche statt der Ziffer. */
  mathLabels?: 'off' | 'on';
  /**
   * Sind nach Ausscheiden nur noch zwei im Spiel, wirkt der Richtungswechsel wie zu zweit als Aussetzen (verborgene Option
   * `twoLeft`). Fehlt in Partien, die vorher begonnen wurden.
   */
  twoLeft?: 'skip';
}

export interface UnoState {
  options: UnoOptions;
  hands: UnoCard[][];
  stock: UnoCard[];
  discard: UnoCard[];
  activeColor: UnoColor;
  activeSide: 'light' | 'dark';
  direction: 1 | -1;
  turn: number;
  /** Kumulierte Strafkarten im Stapel (+2, +4, +6...). */
  pendingDraw: number;
  /** Hat der Spieler in diesem Zug bereits gezogen? */
  hasDrawn: boolean;
  /** Wer hat aktuell nur 1 Karte und muss geschützt oder ertappt werden? */
  unoProtection: boolean[];
  /**
   * Farbroulette (Keine Gnade): Platz, der gerade die Farbe wählen muss, bis zu der er ziehen wird.
   * `null` oder fehlend, wenn keine Wahl aussteht.
   */
  rouletteVictim?: number | null;
  /** Glücksrad (#1039): Platz, der gerade am Rad drehen muss. */
  spinPending?: number | null;
  /** Glücksrad: Das Rad ist stehen geblieben und verlangt vom Dreher noch eine Wahl (Farbe oder Mitspieler). */
  spinChoice?: { player: number; field: SpinField } | null;
  /** Glücksrad „Doppel-Dreh“: Bis zur nächsten Spin-Karte darf jeder zwei Karten je Zug legen. */
  doubleSpin?: boolean;
  /** Bei „Doppel-Dreh“: Der Spieler am Zug hat schon eine Karte gelegt und darf noch eine legen oder beenden. */
  extraPlay?: boolean;
  /** Ausgeschiedene Spieler (Mercy-Regel). */
  eliminated: boolean[];
  /** Zufallsgenerator-Zustand für rezyklierte Nachziehstapel und Deterministik. */
  rng: RngState;
  /** Zuletzt gespielte Karte oder Aktion (für Animationen und Feedback). */
  lastAction?: {
    player: number;
    text: string;
    /** Werfer gedrückt oder Rad gedreht: Die Oberfläche spielt eine Spannungs-Animation, Bots warten so lange. */
    kind?: 'launcher' | 'spin';
    card?: UnoCard;
    target?: number;
  };
  winner: number | null;
}

export type UnoMove =
  | {
      type: 'play';
      cardId: string;
      chosenColor?: UnoColor;
      callUno?: boolean;
      targetPlayer?: number; // z. B. bei Handtausch (7) oder gezieltem Ziehen
      /** Zweite, identische Karte, die gleichzeitig gelegt wird (Option doublePlay). */
      alsoCardId?: string;
    }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'catchUno'; target: number }
  | { type: 'callUno' }
  /** Glücksrad: am Rad drehen. */
  | { type: 'spin' }
  /** Glücksrad: Farbe für „Joker-Farbe ziehen“ oder „Farbe abwerfen“ wählen. */
  | { type: 'spinColor'; color: UnoColor }
  /** Glücksrad: Mitspieler für den Handtausch wählen. */
  | { type: 'spinTarget'; target: number }
  /** Glücksrad „Doppel-Dreh“: nach der ersten Karte keine zweite legen. */
  | { type: 'endTurn' }
  /** Farbroulette: Der Getroffene wählt die Farbe und zieht, bis sie kommt. */
  | { type: 'rouletteColor'; color: UnoColor }
  | {
      type: 'jumpIn';
      cardId: string;
      chosenColor?: UnoColor;
      callUno?: boolean;
      alsoCardId?: string;
    };
