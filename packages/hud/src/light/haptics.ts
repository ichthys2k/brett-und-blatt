/*
 * Vibrationsmuster der VR-Controller (HUD H3 #1806, Abschnitt 4.3): dieselben fünf Muster wie in der Taverne
 * (`apps/xr/src/haptics.ts`, #380), die sie von hier liest. Reine Daten; abspielen tut `@brett-und-blatt/hud/xr`.
 */

export type XrHapticKind = 'hover' | 'select' | 'move' | 'turn' | 'error';

/** Stärke (0–1) und Dauer (ms) je Impuls; ein Muster ist eine Folge von Impulsen mit Pausen. */
export interface XrHapticPulse {
  strength: number;
  ms: number;
  /** Pause bis zum nächsten Impuls des Musters. */
  gap?: number;
}

/** `hover` beim Überfahren, `select` beim Aufnehmen bzw. Wählen, `move` beim Ablegen, `error` bei Ablehnung. */
export const XR_HAPTIC_PATTERNS: Readonly<Record<XrHapticKind, readonly XrHapticPulse[]>> = {
  hover: [{ strength: 0.12, ms: 15 }],
  select: [{ strength: 0.35, ms: 35 }],
  move: [{ strength: 0.7, ms: 80 }],
  turn: [
    { strength: 0.45, ms: 60, gap: 70 },
    { strength: 0.45, ms: 60 },
  ],
  error: [
    { strength: 0.8, ms: 40, gap: 50 },
    { strength: 0.8, ms: 40, gap: 50 },
    { strength: 0.8, ms: 40 },
  ],
};

/** Hover-Impulse höchstens so oft, damit schnelles Überfahren nicht brummt. */
export const XR_HOVER_MIN_GAP_MS = 90;

/** Gemeinsamer Schalter „Vibration“ von Taverne und Welten (lokal je Gerät, Wert `aus` schaltet ab). */
export const XR_VIBRATION_STORE = 'brett-und-blatt-xr-vibration';
