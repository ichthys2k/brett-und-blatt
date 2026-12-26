/*
 * Belegung der Bauansicht als Daten: Wer die Steuerung ändern will, ändert sie hier. Die Bedeutung jeder Handlung steht in
 * `Bauleiste.tsx` (`tue`). Belegung nach dem Gesamtplan, Abschnitt „Gesten und Tasten“.
 */
import { MOUSE, TOUCH } from 'three';

export type Handlung =
  /** Angefangenes verwerfen, sonst das Werkzeug weglegen. */
  | { art: 'abbrechen' }
  | { art: 'abreissen' }
  | { art: 'drehen' }
  | { art: 'zurueck' }
  | { art: 'vor' }
  | { art: 'zoom'; faktor: number }
  | { art: 'werkzeug'; nummer: number };

/** Tasten; `strg` gilt auch für die Befehlstaste am Mac. */
export const TASTEN: readonly { taste: string; strg?: true; handlung: Handlung }[] = [
  { taste: 'z', strg: true, handlung: { art: 'zurueck' } },
  { taste: 'y', strg: true, handlung: { art: 'vor' } },
  { taste: 'Escape', handlung: { art: 'abbrechen' } },
  { taste: 'Delete', handlung: { art: 'abreissen' } },
  { taste: 'r', handlung: { art: 'drehen' } },
  { taste: '+', handlung: { art: 'zoom', faktor: 0.8 } },
  { taste: '-', handlung: { art: 'zoom', faktor: 1.25 } },
  ...[0, 1, 2, 3, 4].map((nummer) => ({ taste: String(nummer + 1), handlung: { art: 'werkzeug' as const, nummer } })),
];

/** Maus und Finger je nachdem, ob ein Werkzeug in der Hand ist. `null`: Die Geste gehört dem Werkzeug. */
export const ZEIGER = {
  schauen: { mouseButtons: { LEFT: MOUSE.PAN, MIDDLE: MOUSE.ROTATE, RIGHT: MOUSE.ROTATE }, touches: { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE } },
  bauen: { mouseButtons: { LEFT: null, MIDDLE: MOUSE.ROTATE, RIGHT: MOUSE.PAN }, touches: { ONE: null, TWO: TOUCH.DOLLY_PAN } },
} as const;
