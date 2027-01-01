/*
 * Spiel-Schauplätze (#2577): Ein Datenmodul je Ort treibt die Welt (`welt.ts` hier) und die Miniaturwelt um den 3D-Tisch
 * (`miniatur.ts`). Die Orte draußen stehen für alle; `?spielorte=0` lässt sie zum Vergleich weg. `stadt=neu` bringt die
 * Tische der neuen Stadt (`stadt.ts`) mit.
 */
import { DORF_ORTE } from './doerfer';
import { ALB_ORTE } from './land-alb';
import { BODENSEE_ORTE } from './land-bodensee';
import { FERN_ORTE } from './land-fern';
import { TUEBINGEN_ORTE } from './land-tuebingen';
import { PYRAMIDEN } from './pyramiden';
import { SCHACH } from './schach';
import { STADT_ORTE } from './stadt';
import { stadtNeuAn } from '../stadtNeu/an';
import type { SpielOrt } from './teile';
import { WIRTSHAUS } from './wirtshaus';

export * from './teile';
export { STADT_ORTE };
export { GROSSES_BRETT, grossesBrett } from './schach';
export const SPIELORTE: readonly SpielOrt[] = [SCHACH, WIRTSHAUS, PYRAMIDEN, ...DORF_ORTE, ...ALB_ORTE, ...TUEBINGEN_ORTE, ...BODENSEE_ORTE, ...FERN_ORTE];

/** Welche Orte in der Welt stehen. */
export function spielorteAn(hash: string): readonly SpielOrt[] {
  const draussen = /[?&]spielorte=0(&|$)/.test(hash) ? [] : SPIELORTE;
  // Mit `stadt=neu` stehen die Tische in den Vierteln immer.
  return stadtNeuAn(hash) ? [...draussen, ...STADT_ORTE] : draussen;
}
