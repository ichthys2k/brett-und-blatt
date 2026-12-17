/*
 * „Weniger Bewegung“ der Spielfigur (#1585): ein eigener Schalter neben `prefers-reduced-motion`. Die Web-App setzt ihn
 * aus ihrem Speicher (`figurRuhig`); alle Figuren fragen nur `figureReduced()`.
 */
let calm = false;

export const setFigureCalm = (on: boolean): void => {
  calm = on;
};

/** Soll sich die Figur nicht von selbst bewegen? (Systemwunsch oder eigener Schalter) */
export const figureReduced = (): boolean => calm || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true);
