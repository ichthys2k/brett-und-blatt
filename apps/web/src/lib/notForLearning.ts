/**
 * Nicht als Lernstoff angeboten: Quartett (Steckbriefe brauchen die Quiz-Spiele noch nicht), Kategorien-Sprint und Wer bin ich? (Wortlisten
 * und Ja-Fragen, keine Fragen mit Antwort) und die Mehrheitsfrage (Umfragen ohne richtige Antwort). Auch beim Bauen gebraucht.
 */
const NOT_FOR_LEARNING = ['quartett/', 'wortspiele/kategorien', 'wortspiele/wer-bin-ich', 'klassenspiele/mehrheit'];

export const isForLearning = (pfad: string): boolean => !NOT_FOR_LEARNING.some((prefix) => pfad.startsWith(prefix));

/** Bündel, in dem ein Paket steckt: je oberstem Ordner eines (`inhalte/buendel/<name>.json`). */
export const bundleOf = (pfad: string): string => pfad.split('/')[0]!;
