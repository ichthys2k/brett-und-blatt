/*
 * Die neue Stadt ist seit dem 1.1.2027 Standard (#2577); `stadt=alt` in der Adresse zeigt noch die alte (Vergleich,
 * Rückfallweg). Die Wahl gilt ab dem Laden der Seite, damit Stadt und Glockenlauf zusammenpassen. Ohne Adresse
 * (Spieleserver, Tests) gilt die neue.
 */
import { abstandMauer } from './plan';

/** Gilt für diese Adresse die neue Stadt? `stadt=neu` darf weiter darin stehen. */
export const stadtNeuAn = (hash: string): boolean => !/[?&]stadt=alt(&|$)/.test(hash);

export const STADT_NEU = stadtNeuAn((globalThis as { location?: { hash?: string } }).location?.hash ?? '');

/** Um so viel (x, z in Metern) rückt der Glockenlauf aus dem Kirchviertel vor die östliche Mauer, nördlich vom Gartentor. */
export const PARCOURS_VERSATZ: readonly [number, number] = STADT_NEU ? [112, 0] : [0, 0];

/** Der eingeebnete Platz des Glockenlaufs vor der Mauer. */
export const LAUF_PLATZ = { x0: 120, x1: 172, z0: -61, z1: -9 } as const;

export const imLaufPlatz = (x: number, z: number): boolean => x > LAUF_PLATZ.x0 && x < LAUF_PLATZ.x1 && z > LAUF_PLATZ.z0 && z < LAUF_PLATZ.z1;

/** Nordrand der Feldflur in der neuen Stadt: die alte Flur ab z = 70 läge halb in der Stadt und unter der Südmauer. */
export const NEUE_FLUR_Z = 122;
const imNeuenFeld = (x: number, z: number): boolean => Math.abs(x) < 59 && z > NEUE_FLUR_Z - 2 && z < NEUE_FLUR_Z + 98;

/** Gehört `(x, z)` zur neuen Stadt oder zum Platz des Glockenlaufs? Dort wächst und lebt nichts Wildes. */
export const stadtFlaeche = (x: number, z: number, rand = 4): boolean => abstandMauer(x, z) <= rand || imLaufPlatz(x, z) || imNeuenFeld(x, z);

/** Wie `stadtFlaeche`, aber nur in der neuen Stadt. */
export const neueStadtBelegt = (x: number, z: number): boolean => STADT_NEU && stadtFlaeche(x, z);

/** Graben, Fällen und Bauen auf dem Gerät: In der neuen Stadt geht es nicht (gesperrt ist nur die Hand am Gerät, der Spieleserver prüft das nicht). */
export function ohneNeueStadt<P extends { mayChange?: (i: number, j: number) => boolean }>(place: P, meterJeFeld: number, an = STADT_NEU): P {
  if (!an) return place;
  return { ...place, mayChange: (i: number, j: number) => !stadtFlaeche(i * meterJeFeld, j * meterJeFeld, 1) && (place.mayChange?.(i, j) ?? true) };
}
