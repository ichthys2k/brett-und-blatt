/*
 * Welche Landschaft gilt: die heutige oder der Umbau fürs Aufbauspiel (Albhochfläche im Süden und Osten, später die
 * Flüsse als Grenzen; Plan im Aufbauspiel-Konzept). Der Umbau liegt hinter dem Schalter `landschaft=neu` in der Adresse
 * (z. B. `#/mutschelbach?landschaft=neu`) und wird beim Laden einmal festgelegt; umgeschaltet wird für alle gemeinsam,
 * wenn Alb und Flüsse fertig sind. Im Spieleserver gilt immer die heutige.
 */

function gewaehlt(): boolean {
  const g = globalThis as { location?: { hash?: string; search?: string }; process?: { env?: Record<string, string | undefined> } };
  if (g.process?.env?.['MUTSCHEL_LANDSCHAFT'] === 'neu') return true;
  return /[?&]landschaft=neu(&|$)/.test(`${g.location?.search ?? ''}${g.location?.hash ?? ''}`);
}

/** Gilt die neue Landschaft mit der Albhochfläche? */
export const NEUE_LANDSCHAFT: boolean = gewaehlt();
