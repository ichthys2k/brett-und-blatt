/*
 * Sauerteig und Gebäudestufen (#928, Vorbild: Zuckerklumpen in Cookie Clicker, kindgerecht): Ab einer Million gebackener
 * Brezeln reift in der Backstube ein Sauerteig-Ansatz, etwa 16 Stunden lang. Reife Ansätze warten im Steinguttopf (höchstens
 * drei), nichts verdirbt. Die erste gewertete Partie oder Lernrunde eines Tages füttert den Sauerteig. Mit den Ansätzen
 * steigen Gebäude um Stufen (je Stufe +3 % für die Art), die Stufen überdauern den Aufstieg.
 *
 * Hier nur Zahlen und reine Rechnungen ohne Stand; Zähler und Buchungen stehen in `state.ts`.
 */

/** Ab so vielen insgesamt gebackenen Brezeln (Lebenssumme) wird der erste Ansatz angestellt. */
export const SOURDOUGH_UNLOCK = 1e6;
/** So lange reift ein Ansatz (ms). */
export const SOURDOUGH_RIPE_MS = 16 * 3600 * 1000;
/** So viele reife Ansätze passen in den Topf; ist er voll, reift nichts weiter nach. */
export const SOURDOUGH_JAR = 3;
/** Füttern (erste gewertete Partie oder Lernrunde des Tages): so viel reift der Ansatz sofort weiter (ms). */
export const SOURDOUGH_FEED_MS = 4 * 3600 * 1000;
/** Jeder so-vielte geerntete Ansatz ist ein Großvater-Ansatz und zählt doppelt (fester Takt, kein Zufall). */
export const SOURDOUGH_BIG_EVERY = 7;
/** Höchste Stufe je Gebäude. */
export const LEVEL_MAX = 10;
/** So viel Prozent mehr Ertrag je Stufe. */
export const LEVEL_PERCENT = 3;
/** So viele Tage merkt sich ein Kassenbuch, an denen gefüttert wurde. */
export const FED_DAYS_KEPT = 7;

/** Ansätze, die `harvested` geerntete insgesamt wert sind (jeder siebte doppelt). */
export function sourdoughUnits(harvested: number): number {
  const h = Math.max(0, Math.floor(harvested));
  return h + Math.floor(h / SOURDOUGH_BIG_EVERY);
}

/** Ist der nächste geerntete Ansatz (nach `harvested` bisherigen) ein Großvater-Ansatz? */
export const isBigNext = (harvested: number): boolean => (Math.floor(harvested) + 1) % SOURDOUGH_BIG_EVERY === 0;

/** Was Stufe `level` (1 … `LEVEL_MAX`) kostet: so viele Ansätze. */
export const levelCost = (level: number): number => Math.max(1, Math.floor(level));
