/*
 * Aufträge, deren Platz in der Stadt gerade ganz verbaut ist (#2452): Die Welt meldet sie, das Quest-Buch bietet dann an, die
 * Tat ohne die Welt abzuschließen, damit es keine Sackgasse gibt. Nur im Arbeitsspeicher, nichts wird gemerkt.
 */
const verbaut = new Set<string>();

export const ohneOrtMerken = (chapter: string): void => void verbaut.add(chapter);
export const ohneOrt = (chapter: string): boolean => verbaut.has(chapter);
