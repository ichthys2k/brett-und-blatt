import type { ModeId } from './tuning';

/*
 * Die Spielarten im Schneekessel („Arena“, „Einfrieren und Auftauen“, „Schneeballvorrat“, „Völkerball“): Zahlen und kleine reine Helfer. Ohne
 * Abhängigkeit von Regeln oder Darstellung, damit beide Seiten sie nutzen können.
 */

/** Spielt diese Art auf der kleinen Karte, ohne Luftschiff, Sturm und Schlitten? */
export const isKessel = (mode: ModeId): boolean => mode === 'arena' || mode === 'frost' || mode === 'vorrat' || mode === 'voelkerball';
/** Kann man Eingeschneite auftauen? Nicht, wo sie von selbst wiederkommen. */
export const mayThaw = (mode: ModeId): boolean => mode !== 'arena' && mode !== 'vorrat' && mode !== 'voelkerball';
/** Feste zwei Teams mit Durchgängen (`frost.ts`). */
export const isSeries = (mode: ModeId): boolean => mode === 'frost' || mode === 'voelkerball';

/* ---- Einfrieren und Auftauen ---- */
/** So viele gewonnene Durchgänge entscheiden. */
export const FROST_WINS = 3;
/** Danach zählt, wer mehr hat: So endet auch eine Runde mit lauter unentschiedenen Durchgängen. */
export const FROST_MAX_ROUNDS = 7;
/** Höchstdauer eines Durchgangs. */
export const FROST_ROUND_SECONDS = 120;
/** Pause zwischen zwei Durchgängen. */
export const FROST_PAUSE_SECONDS = 4;
/** Zwei Teams: halb so groß wie die Plätze. */
export const frostSquadSize = (slots: number): 4 | 8 => (slots <= 8 ? 4 : 8);
/** Durchgänge je Spielart: so viele Siege entscheiden, höchstens so viele Durchgänge, Höchstdauer eines Durchgangs (s). */
export const seriesOf = (mode: ModeId): { wins: number; rounds: number; seconds: number } =>
  mode === 'voelkerball' ? { wins: VB_WINS, rounds: VB_MAX_ROUNDS, seconds: VB_ROUND_SECONDS } : { wins: FROST_WINS, rounds: FROST_MAX_ROUNDS, seconds: FROST_ROUND_SECONDS };

/* ---- Völkerball ---- */
/*
 * Das Feld liegt mitten im Schneekessel (x nach Osten, z nach Süden): Ein Bach bei z = 0 teilt es, Team 0 spielt im Süden, Team 1 im
 * Norden. Hinter dem Feld des Gegners liegt der eigene Außenstreifen. Wo jemand steht, folgt allein aus Team und z, darum braucht
 * weder der Spielstand noch das Netz ein weiteres Feld.
 */
export const VB_WINS = 3;
export const VB_MAX_ROUNDS = 7;
export const VB_ROUND_SECONDS = 150;
/** Halbe Breite von Feld und Außenstreifen. */
export const VB_HALF_W = 9;
/** Halbe Breite des Bachs: Näher als so weit kommt niemand an die Mitte. */
export const VB_BROOK = 0.9;
/** Grundlinie der Felder. */
export const VB_END = 12;
/** Außenstreifen von … bis. */
export const VB_OUT_FROM = 12.8;
export const VB_OUT_TO = 16.8;
/** So viele Bälle trägt man höchstens; so viele hat man zu Beginn; so oft kommt von selbst einer dazu (s). */
export const VB_BALLS = 3;
export const VB_START_BALLS = 1;
export const VB_REFILL_SECONDS = 3;
/** So lange prallt nach dem Seitenwechsel alles ab. */
export const VB_GUARD_SECONDS = 1.2;

/** Auf welcher Seite die eigene Feldhälfte liegt: +1 = Süden. */
export const homeSide = (squad: number): 1 | -1 => (squad === 0 ? 1 : -1);
/** Steht jemand aus diesem Team hier im Außenstreifen? */
export const isOuter = (squad: number, z: number): boolean => z * homeSide(squad) < 0;

/** Wo jemand stehen darf, der jetzt bei `z` steht: in der eigenen Hälfte oder im eigenen Außenstreifen. */
export function zoneOfPlayer(squad: number, z: number): { x0: number; x1: number; z0: number; z1: number } {
  const out = isOuter(squad, z);
  const side = out ? -homeSide(squad) : homeSide(squad);
  const [near, far] = out ? [VB_OUT_FROM, VB_OUT_TO] : [VB_BROOK, VB_END];
  return { x0: -VB_HALF_W, x1: VB_HALF_W, z0: side > 0 ? near : -far, z1: side > 0 ? far : -near };
}

/* ---- Schneeballvorrat ---- */
/** Mehr passt nicht in den Beutel. */
export const VORRAT_BALLS = 3;
/** Am Haufen kommt in diesem Abstand ein Ball dazu. */
export const VORRAT_FILL_SECONDS = 0.45;
/** So nah muss man am Haufen stehen (Meter in der Ebene). */
export const VORRAT_REACH = 2.2;

/** Die Schneehaufen im Schneekessel: im Freien, rings um die Mitte verteilt. */
export const PILES: readonly { x: number; z: number }[] = [
  { x: 0, z: 10 },
  { x: 1, z: -9 },
  { x: -13, z: 4 },
  { x: 14, z: -5 },
  { x: -17, z: -15 },
  { x: 16, z: 20 },
  { x: -11, z: 25 },
  { x: 14, z: -30 },
];

export const atPile = (p: { x: number; z: number }): boolean => PILES.some((h) => (h.x - p.x) ** 2 + (h.z - p.z) ** 2 <= VORRAT_REACH ** 2);
