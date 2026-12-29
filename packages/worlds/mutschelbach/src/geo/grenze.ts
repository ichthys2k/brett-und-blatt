/*
 * Was die Figur erfährt, wenn sie an einen Rand der Welt kommt: erst sieht man ihn, dann ein kurzer Satz, dann dreht sie
 * um. Niemand stirbt und nichts geht verloren. Rein, ohne three und DOM.
 */
import { begrenze } from './ferne';

export type Rand = 'sued' | 'nord' | 'west' | 'ost';

export const RAND_SATZ: Readonly<Record<Rand, string>> = {
  sued: 'Der Föhn bläst dich zurück. Die Alpen sind zu hoch.',
  nord: 'Die Tafelberge sind zu steil. Gewitterwolken drehen dich um.',
  west: 'Hinter der Schlucht beginnt der Schwarzwald. Da kommt niemand durch.',
  ost: 'Der Sandsturm ist zu stark. Der Wind dreht dich um.',
};

/** Welcher Rand liegt bei `(x, z)` gleich nebenan? */
export function randBei(x: number, z: number): Rand {
  if (begrenze(x, z + 14)[1] < z + 13.5) return 'sued';
  if (begrenze(x, z - 14)[1] > z - 13.5) return 'nord';
  return begrenze(x - 14, z)[0] > x - 13.5 ? 'west' : 'ost';
}
