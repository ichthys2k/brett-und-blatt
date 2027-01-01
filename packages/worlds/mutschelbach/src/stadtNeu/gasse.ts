/*
 * Die breitere Brettgasse der neuen Stadt. Eigenes Modul ohne Importe: `fachwerk/brettgasse.ts` rechnet damit schon beim
 * Laden, über `raum.ts` gäbe das einen Kreis (`welt` → `stuben` → `brettgasse` → `raum` → `welt`).
 */

/**
 * So weit rücken die Häuserzeilen der Brettgasse nach außen. Nach Süden nur ein Stück: Dahinter stehen die Stände eines
 * Auftrags (`wortkisten`) und das Rathaus.
 */
export const WEITER_NORD = 5.2;
export const WEITER_SUED = 0.6;
const GASSE_Z = -27.6;
export const GASSE_NORD = -34 - WEITER_NORD;
export const GASSE_SUED = -20.7 + WEITER_SUED;

export const rueck = (z: number): number => (z < GASSE_Z ? -WEITER_NORD : WEITER_SUED);
