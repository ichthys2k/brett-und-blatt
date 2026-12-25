import type { ModeId } from './tuning';

/*
 * Die Spielarten im Schneekessel („Arena“, „Einfrieren und Auftauen“, „Schneeballvorrat“): Zahlen und kleine reine Helfer. Ohne
 * Abhängigkeit von Regeln oder Darstellung, damit beide Seiten sie nutzen können.
 */

/** Spielt diese Art auf der kleinen Karte, ohne Luftschiff, Sturm und Schlitten? */
export const isKessel = (mode: ModeId): boolean => mode === 'arena' || mode === 'frost' || mode === 'vorrat';
/** Kann man Eingeschneite auftauen? Nicht, wo sie von selbst wiederkommen. */
export const mayThaw = (mode: ModeId): boolean => mode !== 'arena' && mode !== 'vorrat';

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
