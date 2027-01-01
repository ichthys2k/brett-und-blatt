/*
 * Spiel-Schauplätze mit Testschalter (#2577): Ein Datenmodul je Ort treibt die Welt (`welt.ts` hier) und die Miniaturwelt
 * um den 3D-Tisch (`miniatur.ts`). `?spielorte=1` zeigt alle, `?schach=1` nur den Schachgarten. Ohne Schalter ändert sich
 * nichts.
 */
import { DORF_ORTE } from './doerfer';
import { PYRAMIDEN } from './pyramiden';
import { SCHACH } from './schach';
import type { SpielOrt } from './teile';
import { WIRTSHAUS } from './wirtshaus';

export * from './teile';
export { GROSSES_BRETT, grossesBrett } from './schach';
export const SPIELORTE: readonly SpielOrt[] = [SCHACH, WIRTSHAUS, PYRAMIDEN, ...DORF_ORTE];

/** Welche Orte die Adresse einschaltet. */
export function spielorteAn(hash: string): readonly SpielOrt[] {
  if (/[?&]spielorte=1(&|$)/.test(hash)) return SPIELORTE;
  return /[?&]schach=1(&|$)/.test(hash) ? [SCHACH] : [];
}
