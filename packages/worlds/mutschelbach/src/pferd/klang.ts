/* Klänge zum Reitpferd: welche es gibt und welcher Hufschlag zum Boden und Tempo passt. Reine Rechnung. */
import { brueckenHoehe } from '../bruecke';
import { haengeWelt, urwaldDeckWelt } from '../lande';
import type { Boden } from '../geo/boden';

export const HUF_BOEDEN = ['weich', 'hart', 'holz', 'wasser'] as const;
export type HufBoden = (typeof HUF_BOEDEN)[number];

export type PferdKlang =
  | `huf-${HufBoden}-${'a' | 'b'}`
  | 'pferd-absprung'
  | 'pferd-landung'
  | 'pferd-schnauben'
  | 'pferd-wiehern'
  | 'pferd-aufsitzen'
  | 'pferd-apfel'
  | 'pferd-buersten'
  | 'pferd-keuchen';

export const PFERD_KLAENGE: PferdKlang[] = [
  ...HUF_BOEDEN.flatMap((b): PferdKlang[] => [`huf-${b}-a`, `huf-${b}-b`]),
  'pferd-absprung',
  'pferd-landung',
  'pferd-schnauben',
  'pferd-wiehern',
  'pferd-aufsitzen',
  'pferd-apfel',
  'pferd-buersten',
  'pferd-keuchen',
];

/** Worauf der Huf trifft. `gepflastert` gilt in der Stadt. */
export function hufBoden(x: number, z: number, art: Boden, tiefe: number, gepflastert: boolean): HufBoden {
  if (brueckenHoehe(x, z) !== null || haengeWelt(x, z) !== null || urwaldDeckWelt(x, z) !== null) return 'holz';
  if (tiefe > 0.05) return 'wasser';
  if (gepflastert || art === 'weg' || art === 'fels') return 'hart';
  return 'weich';
}

/** Schneller heißt kräftiger; `abstand` (m) dämpft das Pferd, das von fern herankommt. */
export function hufLaut(v: number, abstand = 0): number {
  return Math.min(1, 0.4 + v * 0.04) * Math.max(0, 1 - abstand / 40);
}
