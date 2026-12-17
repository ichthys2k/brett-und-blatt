import { FIGURE_IDLE, figureClipFor } from './player-figure-clips';

/*
 * Grundbewegung der Spielfigur nach festen Plätzen (#1585, Stufe A): Zehn Plätze, auf die Spiele und Oberfläche
 * zugreifen, ohne Katalognamen zu kennen. Jeder Platz nennt genau eine Bewegung aus dem `FIGURE_CATALOG`; fehlt sie noch,
 * spielt `figureClipFor` automatisch den Ersatz. Reine Daten, keine Zufallsquelle (die Langeweile wählt `FIGURE_IDLE`).
 */

export const FIGURE_MOTION_SLOTS = {
  stehen: 'stehen',
  gehen: 'gehen',
  laufen: 'laufen',
  springen: 'springen',
  fallen: 'fallen',
  landen: 'landen',
  klettern: 'klettern',
  kriechen: 'kriechen',
  schwimmen: 'schwimmen',
  sitzen: 'sitzen',
} as const satisfies Record<string, string>;

export type FigureMotionSlot = keyof typeof FIGURE_MOTION_SLOTS;

/** Alle Plätze in fester Reihenfolge. */
export const FIGURE_MOTION_ORDER = Object.keys(FIGURE_MOTION_SLOTS) as readonly FigureMotionSlot[];

/** Katalogname der Bewegung eines Platzes. */
export const figureMotionName = (slot: FigureMotionSlot): string => FIGURE_MOTION_SLOTS[slot];

/** Die Bewegung eines Platzes für Kind oder Tier (der gebaute Clip oder sein Ersatz); nie leer. */
export function figureMotion(slot: FigureMotionSlot, who: 'person' | 'pet' = 'person') {
  return figureClipFor(FIGURE_MOTION_SLOTS[slot], who) ?? figureClipFor('stehen', who)!;
}

/** Langeweile-Bewegungen für „stehen“: was die Figur ab und zu spielt, wenn nichts zu tun ist. */
export const figureStandVariants = (who: 'person' | 'pet' = 'person'): readonly string[] => FIGURE_IDLE[who];
