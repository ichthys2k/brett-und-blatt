/*
 * Boden der neuen Stadt (`stadt=neu`): innerhalb der Mauer eben, nach außen weich ins Gelände, dazu der Kirchberg mit
 * ebener Kuppe und der Rampe der Treppe. Nur Darstellung und Gehen unter dem Schalter; die Höhenfunktion der Welt
 * (`geo/hoehe.ts`, `HEIGHT_VERSION`) bleibt, wie sie ist. Rein, ohne three und DOM.
 */
import type { Relief } from '../relief';
import { abstandMauer, KIRCHBERG, TREPPE } from './plan';

/** So weit vor der Mauer läuft die Ebene ins Gelände aus. */
const AUSLAUF = 8;

/** Höhe des Kirchbergs bei `(x, z)`. */
export function kirchbergHoehe(x: number, z: number): number {
  const k = KIRCHBERG;
  const daneben = Math.max(k.x0 - x, x - k.x1, k.z0 - z, z - k.z1, 0);
  const kuppe = k.hoch * Math.max(0, 1 - daneben / k.rand);
  if (x < TREPPE.x0 || x > TREPPE.x1 || z < TREPPE.z0 || z > TREPPE.z1) return kuppe;
  return Math.max(kuppe, k.hoch * (1 - (z - TREPPE.z0) / (TREPPE.z1 - TREPPE.z0)));
}

const aufTreppe = (x: number, z: number): boolean => x > TREPPE.x0 && x < TREPPE.x1 && z > TREPPE.z0 && z < TREPPE.z1;

export function neuerBoden(alt: Relief): Relief {
  const y = (x: number, z: number): number => {
    const t = Math.min(1, abstandMauer(x, z) / AUSLAUF);
    return alt.y(x, z) * t * t * (3 - 2 * t) + kirchbergHoehe(x, z);
  };
  const { boden, bearbeitet } = alt;
  const k = KIRCHBERG;
  return {
    ...alt,
    y,
    steigung: (x, z) => (abstandMauer(x, z) > AUSLAUF + 2 ? alt.steigung(x, z) : Math.max(Math.abs(y(x + 1, z) - y(x - 1, z)), Math.abs(y(x, z + 1) - y(x, z - 1))) / 2),
    boden: (x, z) => (aufTreppe(x, z) ? 'weg' : (boden?.(x, z) ?? null)),
    // Am Kirchberg zeichnet die Bühne das Gelände im Meterraster.
    bearbeitet: (x0, z0, x1, z1) => (x0 < k.x1 + k.rand && x1 > k.x0 - k.rand && z0 < TREPPE.z1 && z1 > k.z0 - k.rand) || (bearbeitet?.(x0, z0, x1, z1) ?? false),
  };
}
