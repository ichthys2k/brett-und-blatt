/** Alle Zahlen des Laufs an einer Stelle, mit dem Bot abgestimmt (Index der Listen: Spielerzahl − 1). */
import type { OpponentId } from './types';

export type FightKind = 'early' | 'middle' | 'late' | 'trial' | 'guardian';

/**
 * Aufstellungen für eine Person. Je weitere Person kommt ein Gegenüber aus derselben Liste dazu
 * (höchstens fünf); Prüfung und Wächter bleiben allein bzw. zu zweit und werden stattdessen stärker.
 */
export const FIGHTS: Record<FightKind, OpponentId[][]> = {
  early: [['mushroom'], ['crow'], ['hedgehog'], ['frog'], ['squirrel']],
  middle: [['mushroom', 'squirrel'], ['crow', 'frog'], ['hedgehog', 'frog'], ['goat'], ['badger']],
  late: [['goat', 'crow'], ['badger', 'squirrel'], ['mushroom', 'hedgehog'], ['frog', 'goat'], ['badger', 'crow']],
  trial: [['owl']],
  guardian: [['yawn-dragon']],
};

/** Zweiter Akt: eigene Gegenüber. Grummel und Lärm kommen aus `fights`, dazu der Aufschlag `act2`. */
export const FIGHTS_ACT2: Record<FightKind, OpponentId[][]> = {
  early: [['snail'], ['goose'], ['mole'], ['sheep']],
  middle: [['snail', 'goose'], ['mole', 'squirrel'], ['sheep', 'crow'], ['goose', 'frog']],
  late: [['mole', 'goose'], ['sheep', 'snail'], ['goose', 'badger'], ['mole', 'goat']],
  trial: [['peacock']],
  guardian: [['hatchling']],
};

/** Der Lauf führt durch so viele Akte; alte gespeicherte Läufe behalten einen. */
export const ACTS = 2;

export const BALANCE = {
  /** Grummel und Lärm im zweiten Akt in Prozent der Werte unten, je Spielerzahl; Gegenüber sind dort von Haus aus zäher. */
  act2: { grummel: [97, 100, 100, 101], loudness: [91, 95, 95, 97] },
  /** Grummel und Lärm in Prozent je Art und Spielerzahl. */
  fights: {
    early: { grummel: [120, 125, 155, 155], loudness: [125, 195, 238, 270] },
    middle: { grummel: [120, 130, 160, 160], loudness: [125, 200, 255, 290] },
    late: { grummel: [120, 130, 160, 170], loudness: [125, 210, 266, 305] },
    trial: { grummel: [115, 230, 375, 500], loudness: [112, 180, 212, 240] },
    guardian: { grummel: [108, 240, 390, 550], loudness: [112, 180, 212, 245] },
  } satisfies Record<FightKind, { grummel: number[]; loudness: number[] }>,
  startCoins: 30,
  coins: { early: 22, middle: 27, late: 32, trial: 50, guardian: 0 } satisfies Record<FightKind, number>,
  treasureCoins: 25,
  /** Mut, den nach jeder gewonnenen Begegnung alle zurückbekommen. */
  breather: 6,
  /** Ausruhen: Anteil des höchsten Muts in Prozent. */
  restPercent: 35,
  /** Chance auf einen Vorrat nach einer Begegnung, in Prozent. */
  snackPercent: 30,
  prices: { card: 45, rareCard: 75, keepsake: 110, snack: 30, remove: 60 },
};
