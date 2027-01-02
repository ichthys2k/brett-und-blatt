import { baseGameId } from '@brett-und-blatt/engine';
import { gameInfos } from '../../lib/modules';

/* Die Spiele zur Wahl im Quest-Editor (#1658): was die Bibliothek anbietet (keine Entwürfe, nichts Ungelistetes). */

export const playGames = gameInfos.filter((g) => !g.draft && !g.unlisted);

/** Nehmen zwar Lernstoff an, melden aber keine richtigen Antworten (kein `GameUi.learning`): Dort zählte eine Aufgabe nie. */
export const NO_ANSWER_REPORT: readonly string[] = ['grosser-preis', 'majority'];

/** Spiele, in denen richtige Antworten aus eigenem Lernstoff zählen. */
export const answerGames = playGames.filter((g) => g.learn && !NO_ANSWER_REPORT.includes(baseGameId(g.id)));
