/*
 * Testschalter `stadt=neu` (#2577). Er gilt ab dem Laden der Seite, damit Stadt und Glockenlauf zusammenpassen.
 */

/** Liest den Testschalter aus der Adresse. */
export const stadtNeuAn = (hash: string): boolean => /[?&]stadt=neu(&|$)/.test(hash);

export const STADT_NEU = stadtNeuAn((globalThis as { location?: { hash?: string } }).location?.hash ?? '');

/** Um so viel (x, z in Metern) rückt der Glockenlauf aus dem Kirchviertel vor die Mauer, südlich vom Gartentor. */
export const PARCOURS_VERSATZ: readonly [number, number] = STADT_NEU ? [48, 78] : [0, 0];
