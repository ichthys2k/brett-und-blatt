import { gearParts, isGearKey, isToolKey, toolParts, type GearKey, type GearKind, type ToolKey, type ToolKind, type ToolTier, type WearKey } from './werkzeug';

/*
 * Was die eigene Hand hält, als Modelle aus wenigen Quadern und als Schlagbewegung: reine Daten ohne three, React und DOM.
 * Gezeichnet wird in `ui/WorldHaende.tsx` (Ich-Ansicht und Brille); von außen zeigt es `AvatarRig3D`.
 */

export type HandKey = ToolKey | GearKey;
export type HandKind = ToolKind | GearKind;

/** Quader in Metern, Mitte und Maße; der Stiel zeigt nach vorn (−z), die Schneide nach unten (−y). `head` trägt die Farbe der Stufe. */
export type HandPart = readonly [x: number, y: number, z: number, w: number, h: number, d: number, head: boolean];

export const HAND_PARTS: Readonly<Record<HandKind, readonly HandPart[]>> = {
  spitzhacke: [[0, 0, -0.2, 0.045, 0.045, 0.64, false], [0, 0, -0.5, 0.07, 0.14, 0.08, true], [0, 0.13, -0.48, 0.055, 0.14, 0.065, true], [0, -0.13, -0.48, 0.055, 0.14, 0.065, true], [0, 0.23, -0.44, 0.04, 0.09, 0.05, true], [0, -0.23, -0.44, 0.04, 0.09, 0.05, true]],
  axt: [[0, 0, -0.2, 0.045, 0.045, 0.64, false], [0, 0.045, -0.44, 0.07, 0.06, 0.1, true], [0, -0.08, -0.44, 0.055, 0.12, 0.13, true], [0, -0.17, -0.44, 0.035, 0.08, 0.22, true]],
  schaufel: [[0, 0, -0.2, 0.04, 0.04, 0.66, false], [0, 0, 0.13, 0.14, 0.045, 0.045, false], [0, 0.02, -0.5, 0.055, 0.03, 0.12, true], [0, 0, -0.62, 0.18, 0.03, 0.2, true], [0, 0, -0.75, 0.1, 0.03, 0.07, true]],
  schwert: [[0, 0, 0, 0.04, 0.04, 0.16, false], [0, 0, -0.1, 0.05, 0.18, 0.04, false], [0, 0, -0.4, 0.025, 0.08, 0.56, true]],
  schlaegel: [[0, 0, -0.18, 0.045, 0.045, 0.6, false], [0, 0, -0.52, 0.18, 0.32, 0.18, true]],
  speer: [[0, 0, -0.35, 0.035, 0.035, 1.3, false], [0, 0, -1.08, 0.03, 0.1, 0.2, true]],
  bogen: [[0, 0, 0, 0.045, 0.22, 0.05, false], [0, 0.22, 0.04, 0.035, 0.26, 0.04, true], [0, -0.22, 0.04, 0.035, 0.26, 0.04, true], [0, 0.38, 0.11, 0.03, 0.1, 0.12, true], [0, -0.38, 0.11, 0.03, 0.1, 0.12, true]],
  schutzschild: [[0, 0, -0.06, 0.34, 0.4, 0.04, false], [0, 0.21, -0.06, 0.38, 0.04, 0.06, true], [0, -0.21, -0.06, 0.38, 0.04, 0.06, true], [-0.18, 0, -0.06, 0.04, 0.42, 0.06, true], [0.18, 0, -0.06, 0.04, 0.42, 0.06, true], [0, 0, -0.1, 0.12, 0.12, 0.04, true], [0, 0, -0.02, 0.2, 0.05, 0.04, true]],
};
/** So viele Quader zeichnet die Hand höchstens auf einmal (Schwert oder Bogen mit Sehne und Schild). */
export const HAND_MAX_PARTS = 14;
/** Mitspieler: höchstens so viele Hände (die nächsten zuerst) und Quader auf einmal; mit der Beute am Boden bleibt das unter 10 000 Dreiecken. */
export const REMOTE_HANDS_MAX = 16;
export const REMOTE_HANDS_MAX_PARTS = REMOTE_HANDS_MAX * Math.max(...Object.values(HAND_PARTS).map((p) => p.length));

export function handParts(key: HandKey): { kind: HandKind; tier: ToolTier } {
  return isGearKey(key) ? gearParts(key) : toolParts(key);
}

/** Zuletzt benutztes Werkzeug und Sekunden seit dem letzten Schlag; lebt außerhalb von React. */
export interface HeldState {
  tool: WearKey | null;
  swing: number;
}
export const emptyHand = (): HeldState => ({ tool: null, swing: Infinity });

/**
 * Was die Hand zeigt: das zuletzt benutzte Werkzeug, bis ein Leistenplatz gewählt wird (die Bühne leert dann `used`), sonst die
 * gewählte Ausrüstung. Im Modus „Überleben“ geht die gewählte Ausrüstung vor, denn mit ihr schlägt man. Nur, was im Beutel liegt.
 */
export function itemInHand(used: WearKey | null, chosen: string | null, beutel: Readonly<Partial<Record<string, number>>>, ueberleben: boolean): HandKey | null {
  const gear = isGearKey(chosen) && (beutel[chosen] ?? 0) > 0 ? chosen : null;
  if (ueberleben && gear) return gear;
  // Ein Schild, der im Beutel mitläuft, nutzt sich ab, ohne dass man ihn in die Hand nimmt.
  const tool = used && (isToolKey(used) || (isGearKey(used) && gearParts(used).kind !== 'schutzschild')) && (beutel[used] ?? 0) > 0 ? used : null;
  return tool ?? gear;
}

/** Dauer einer Schlagbewegung in Sekunden, etwas kürzer als der Takt des Abbauens (`SWING_INTERVAL`). */
export const SWING_SECONDS = 0.28;
/** Ausschlag 0 → 1 → 0 während des Schlags; bei reduzierter Bewegung immer 0. */
export function swingAmount(seconds: number, calm: boolean): number {
  return calm || seconds < 0 || seconds >= SWING_SECONDS ? 0 : Math.sin((seconds / SWING_SECONDS) * Math.PI);
}

export type HandPose = readonly [x: number, y: number, z: number, rx: number, ry: number, rz: number];
/** Lage vor der Kamera beim Ausschlag `k`: die Axt schlägt schräg, die Spitzhacke von oben, die Schaufel sticht nach vorn. */
export function firstPersonPose(kind: Exclude<HandKind, 'bogen' | 'schutzschild'>, k: number): HandPose {
  switch (kind) {
    case 'axt':
      return [0.42 - k * 0.26, -0.36 + k * 0.06, -0.68 - k * 0.12, 0.85 - k * 1.05, 0.4 + k * 0.35, -0.1 + k * 0.6];
    case 'spitzhacke':
      return [0.42 - k * 0.2, -0.38 + k * 0.12, -0.68 - k * 0.14, 0.95 - k * 1.35, 0.42 - k * 0.2, 0];
    case 'schaufel':
      return [0.4 - k * 0.16, -0.34 - k * 0.02, -0.6 - k * 0.32, 0.55 - k * 0.55, 0.32 - k * 0.12, 0.35];
    case 'speer':
      return [0.34, -0.3, -0.45 - k * 0.5, 0.08, 0.12, 0];
    default:
      return [0.42 - k * 0.3, -0.38 + k * 0.05, -0.7 - k * 0.15, 0.75 - k * 1.1, 0.25 + k * 0.5, 0];
  }
}
/** In der Brille führt die echte Hand; ein Werkzeug nickt beim Abbauen per Taste nur leicht mit (Bogenmaß um die Querachse). */
export const VR_SWING_TILT = 0.6;
