/*
 * Die Comic-Bäume in drei Feinheiten (`form.ts`, `ui/baumStufen.ts`) sind der Standard. Mit `baum=alt` in der Adresse
 * (z. B. `#/welt/mutschelbach?allein=1&baum=alt`) stehen zum Vergleich die alten. Festgelegt wird einmal beim Laden.
 */

import type { Guete } from './form';

function gewaehlt(): boolean {
  const g = globalThis as { location?: { hash?: string; search?: string } };
  return !/[?&]baum=alt(&|$)/.test(`${g.location?.search ?? ''}${g.location?.hash ?? ''}`);
}

export const NEUE_BAEUME: boolean = gewaehlt();

export interface Stufung {
  guete: Guete;
  /** Bis zu diesem waagrechten Abstand (Meter) zur Kamera steht die feine Form. */
  nah: number;
  /** Bis hierhin die mittlere; gleich `nah` = es gibt keine. Dahinter die grobe. */
  mittel: number;
}

/** Nach Gerät und Grafikstufe. `spar`: Fire-Tablets, „Sparsam“ und Brille; `weite` wie `useGrafik().weite`. */
export function stufungFuer(spar: boolean, handy: boolean, weite: number): Stufung {
  if (spar) return { guete: 'spar', nah: 24, mittel: 24 };
  if (handy) return { guete: 'normal', nah: 26, mittel: 55 };
  return { guete: weite > 1 ? 'hoch' : 'normal', nah: 30, mittel: 75 * Math.min(weite, 1.5) };
}
