/*
 * Wie sandig der Boden der Wüste ist: aus der Geografie allein, ohne die Pflanzen und Orte der Landschaften. So hängen die
 * Vorkommen (`vorkommen.ts`) nicht an der Oberfläche, und der Spieleserver kann sie rechnen. Rein, ohne three und DOM.
 */
import { landschaftsAnteil } from '@brett-und-blatt/weltbau';
import { LAGEN, rectWelt } from './geo/lage';
import { kranzTon, richtung } from './kranz';
import { seedNumber, valueNoise } from './rng';
import { WELT_SEED } from './spec';

/** Gebiet der Wüste in ihren eigenen Koordinaten und die Breite ihres Rands. */
export const WUESTE_GEBIET = { x0: 1150, z0: 1850, x1: 2150, z1: 2910 } as const;
export const WUESTE_RAND = 90;

const KRANZ_SEED = seedNumber(WELT_SEED);
const WUESTE_WELT = { gebiet: rectWelt(LAGEN.wueste, WUESTE_GEBIET), rand: WUESTE_RAND };

/** Ferne Länder fransen verrauscht aus, statt am Rechteck zu enden: die Stelle, an der man dafür nachsieht. */
export const ausgefranst = (x: number, z: number): [number, number] =>
  [x + (valueNoise(4711, x, z, 110) - 0.5) * 130 + (valueNoise(4713, x, z, 290) - 0.5) * 260, z + (valueNoise(4712, x, z, 110) - 0.5) * 130 + (valueNoise(4714, x, z, 290) - 0.5) * 260];

/** Wie sandig der Boden der Wüste hier aussieht, 0 bis 1: das Land selbst und der Keil davor. */
export function wuestenAnteil(x: number, z: number): number {
  if (x < 700) return 0;
  const keil = richtung(KRANZ_SEED, x, z) === 'ost' ? (kranzTon(KRANZ_SEED, x, z)?.staerke ?? 0) : 0;
  return Math.max(keil, landschaftsAnteil(WUESTE_WELT, ...ausgefranst(x, z)));
}
