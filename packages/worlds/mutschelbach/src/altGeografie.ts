/*
 * Eingefrorene Geografie von vor dem Umbau nach der echten Reutlinger Lage (Echaz von Ost nach West, Achalm im Südosten).
 * Nur für den Bestandsschutz (`relief.altesRelief`, `relief.reliefVorKranz`, `grund.ts`): Damit bleibt Gebautes aus dem
 * Welt-Editor, wo es ist, und Bäume behalten ihre Kennungen. Nicht ändern.
 */
import { linienAbstand } from './linie';

export const ALT_ACHALM = { x: 470, z: 640 } as const;

export const ALT_ECHAZ: readonly (readonly [number, number])[] = [
  [2700, 520],
  [1500, 470],
  [900, 420],
  [500, 330],
  [200, 300],
  [-100, 270],
  [-500, 340],
  [-900, 260],
  [-1500, 330],
  [-2700, 390],
];

export const altEchazDistance = (x: number, z: number): number => linienAbstand(x, z, ALT_ECHAZ);
