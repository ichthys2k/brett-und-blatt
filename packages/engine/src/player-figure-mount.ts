/*
 * Sitz- und Fahrzeug-Anker der Spielfigur (#1585, Stufe B): Wo und wie sitzt eine Figur auf einem Sessel, im Sattel, im
 * Boot, auf dem Wagen – oder ein Tier auf der Schulter? Reine Daten und zwei reine Funktionen, keine Zufallsquelle, kein
 * neues Feld im Figurtext. Noch von keinem Spiel benutzt.
 */

/** Wer sitzt: das Kind oder das Tier. */
export type FigureMountWho = 'person' | 'pet';

/** Beinhaltung auf dem Fahrzeug: baumelnd, angewinkelt oder verdeckt (Boot, Wagenkorb). */
export type FigureMountLegs = 'hang' | 'bent' | 'hidden';

export interface FigureMount {
  /** Name der Bewegung im `FIGURE_CATALOG` (sitzen, reiten, lenken, schulter). */
  clip: string;
  /** Anker der Figur (`figureBlocks(…).anchors`), der auf dem Sitzpunkt des Fahrzeugs liegt. */
  anchor: 'sitz';
  /**
   * Versatz der Figur gegenüber dem Stehen in Bildpunkten des 2D-Skeletts (x rechts, y unten). Stehend liegt die Hüfte
   * bei y = 200 über den Füßen bei y = 252 (52 Punkte); Sitzen senkt die Hüfte, Reiten hebt die Figur auf den Rücken.
   */
  offset: { x: number; y: number };
  /** Neigung in Fahrtrichtung je Fahrgeschwindigkeit, 0 (starr) bis 1 (volle Neigung, `MAX_LEAN_DEG`). */
  lean: number;
  /** Beinhaltung. */
  legs: FigureMountLegs;
}

/** Größte Neigung in Grad bei Geschwindigkeit 1 und Neigungsfaktor 1. */
export const MAX_LEAN_DEG = 12;
/** Größtes Wippen in Bildpunkten bei Geschwindigkeit 1 und Neigungsfaktor 1. */
export const MAX_BOB_PX = 4;

export const FIGURE_MOUNTS = {
  /** Sessel, Bank, Thron: Hüfte etwa 14 Punkte tiefer als beim Stehen, Beine baumeln, keine Neigung. */
  sessel: { clip: 'sitzen', anchor: 'sitz', offset: { x: 0, y: 14 }, lean: 0, legs: 'hang' },
  /** Sattel: Figur sitzt auf dem Rücken des Reittiers, etwa 38 Punkte höher, lehnt sich beim Galopp vor. */
  sattel: { clip: 'reiten', anchor: 'sitz', offset: { x: 0, y: -38 }, lean: 0.8, legs: 'bent' },
  /** Boot: Hüfte tief im Rumpf (die Beine verschwinden hinter der Bordwand), leichtes Lehnen. */
  boot: { clip: 'lenken', anchor: 'sitz', offset: { x: 0, y: 20 }, lean: 0.3, legs: 'hidden' },
  /** Wagen, Karren, Schlitten: Bank oberhalb der Räder, Beine baumeln, lenkt, lehnt sich etwas vor. */
  wagen: { clip: 'lenken', anchor: 'sitz', offset: { x: 0, y: -10 }, lean: 0.5, legs: 'hang' },
  /** Tier auf der Schulter des Kindes: Das Tier (klein) sitzt an der Schulter, eng an den Körper gedrückt. */
  schulter: { clip: 'schulter', anchor: 'sitz', offset: { x: -18, y: -118 }, lean: 0.2, legs: 'bent' },
} as const satisfies Record<string, FigureMount>;

export type FigureMountKind = keyof typeof FIGURE_MOUNTS;

/** Alle Arten in fester Reihenfolge. */
export const FIGURE_MOUNT_KINDS = Object.keys(FIGURE_MOUNTS) as readonly FigureMountKind[];

/** Der Eintrag einer Art; Unbekanntes und Leeres fallen auf `sessel` zurück. `who` ist für spätere Tierfassungen vorgesehen. */
export function figureMount(kind: string | undefined, _who: FigureMountWho = 'person'): FigureMount {
  return Object.hasOwn(FIGURE_MOUNTS, kind ?? '') ? FIGURE_MOUNTS[kind as FigureMountKind] : FIGURE_MOUNTS.sessel;
}

export interface MountPose {
  /** Körperneigung in Grad (positiv = im Uhrzeigersinn, also nach vorn bei Blick nach rechts). */
  lean: number;
  /** Versatz in Bildpunkten gegenüber `offset` (x rechts, y unten): leichtes Wippen bei Fahrt. */
  dx: number;
  dy: number;
}

/** Geschwindigkeit auf 0 bis 1 klemmen; NaN, Unendlich und Negatives werden 0 bzw. 1. */
const clampSpeed = (speed: number): number => (Number.isNaN(speed) ? 0 : Math.min(1, Math.max(0, speed)));

/** Neigung und Versatz einer Figur auf dem Fahrzeug bei Fahrgeschwindigkeit 0…1 (reine Funktion, NaN-sicher, geklemmt). */
export function mountPose(kind: string | undefined, speed: number): MountPose {
  const { lean, offset } = figureMount(kind);
  const s = clampSpeed(speed);
  return { lean: lean * s * MAX_LEAN_DEG, dx: 0, dy: offset.y === 0 ? 0 : -lean * s * MAX_BOB_PX * 0.5 };
}
