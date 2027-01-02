/*
 * Lichtstrahlen im Wald, Einstellung und gemeinsamer Stand (ohne three): Standard ist „leicht“ (seit 2.1.2027);
 * `?strahlen=0|2|3` in der Adresse schaltet sie ab bzw. stärker (mittel, stark). Sie laufen in der Nachbearbeitung mit,
 * also nur dort, wo auch das Leuchten läuft.
 */

export type StrahlenStufe = 0 | 1 | 2 | 3;

export const strahlenStufe = (adresse: string): StrahlenStufe => Number(/[?&]strahlen=([0-3])(?![0-9])/.exec(adresse)?.[1] ?? 1) as StrahlenStufe;

/** Die Wahl aus der Adresse der Seite. */
export const strahlenGewaehlt = (): StrahlenStufe => (typeof window === 'undefined' ? 0 : strahlenStufe(window.location.search + window.location.hash));

/** Je Stufe: wie hell die Strahlen höchstens sind und in wie vielen Schritten der Blick abgetastet wird. */
export const STRAHLEN_STAERKEN: Record<Exclude<StrahlenStufe, 0>, { hell: number; schritte: number }> = {
  1: { hell: 0.22, schritte: 32 },
  2: { hell: 0.42, schritte: 40 },
  3: { hell: 0.7, schritte: 48 },
};

/** Wie sehr hier gerade Waldlicht herrscht (0…1: im Wald, bei Tag und Sonne). `Atmosphaere` schreibt ihn. */
export const WALDLICHT = { wald: 0 };
