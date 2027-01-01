/* Spiel-Schauplätze in den fernen Ländern, je Gegend in einer eigenen Datei. */
import { FERN_OST } from './land-fern-ost';
import { FERN_SUED } from './land-fern-sued';
import { FERN_WALD } from './land-fern-wald';
import type { SpielOrt } from './teile';

export const FERN_ORTE: readonly SpielOrt[] = [...FERN_SUED(), ...FERN_WALD(), ...FERN_OST()];
