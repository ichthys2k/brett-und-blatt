/*
 * Spiel-Schauplätze (#2577): Ein Datenmodul je Ort treibt die Welt (`welt.ts` hier) und die Miniaturwelt um den 3D-Tisch
 * (`miniatur.ts`). Die Orte draußen stehen für alle; `?spielorte=0` lässt sie zum Vergleich weg. Die neue Stadt bringt ihre
 * Tische (`stadt.ts`) immer mit.
 */
import { DORF_ORTE } from './doerfer';
import { ALB_ORTE } from './land-alb';
import { BODENSEE_ORTE } from './land-bodensee';
import { FERN_ORTE } from './land-fern';
import { TUEBINGEN_ORTE } from './land-tuebingen';
import { PYRAMIDEN } from './pyramiden';
import { SCHACH } from './schach';
import { STADT_ORTE } from './stadt';
import { STADT_NEU } from '../stadtNeu/an';
import type { SpielOrt } from './teile';
import { WIRTSHAUS } from './wirtshaus';

export * from './teile';
export { STADT_ORTE };
export { GROSSES_BRETT, grossesBrett } from './schach';
export const SPIELORTE: readonly SpielOrt[] = [SCHACH, WIRTSHAUS, PYRAMIDEN, ...DORF_ORTE, ...ALB_ORTE, ...TUEBINGEN_ORTE, ...BODENSEE_ORTE, ...FERN_ORTE];

/** Welche Orte in der Welt stehen. */
export function spielorteAn(hash: string, neu = STADT_NEU): readonly SpielOrt[] {
  const draussen = /[?&]spielorte=0(&|$)/.test(hash) ? [] : SPIELORTE;
  // Die Tische der neuen Stadt stehen immer in ihren Vierteln; welche Stadt gilt, steht seit dem Laden fest.
  return neu ? [...draussen, ...STADT_ORTE] : draussen;
}
