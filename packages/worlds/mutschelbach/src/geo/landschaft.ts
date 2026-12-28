/*
 * Welche Landschaft gilt: seit dem 28.12.2026 überall die neue mit Albhochfläche, Flüssen als Grenzen und Erz in der
 * Hochalb, auch im Spieleserver. Zum Vergleichen zeigt `landschaft=alt` in der Adresse (z. B.
 * `#/welt/mutschelbach?allein=1&landschaft=alt`) die frühere; für Tests und Skripte `MUTSCHEL_LANDSCHAFT=alt`. Festgelegt wird
 * einmal beim Laden.
 */

function gewaehlt(): boolean {
  const g = globalThis as { location?: { hash?: string; search?: string }; process?: { env?: Record<string, string | undefined> } };
  if (g.process?.env?.['MUTSCHEL_LANDSCHAFT'] === 'alt') return false;
  return !/[?&]landschaft=alt(&|$)/.test(`${g.location?.search ?? ''}${g.location?.hash ?? ''}`);
}

/** Gilt die neue Landschaft mit der Albhochfläche? */
export const NEUE_LANDSCHAFT: boolean = gewaehlt();
