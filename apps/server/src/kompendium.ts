import orteText from '../../../content/kompendium/orte.txt';
import geschichteText from '../../../content/kompendium/geschichte.txt';
import naturText from '../../../content/kompendium/natur.txt';
import kunstText from '../../../content/kompendium/kunst.txt';
import sportText from '../../../content/kompendium/sport.txt';
import alltagText from '../../../content/kompendium/alltag.txt';
import starTrekText from '../../../content/kompendium/star-trek.txt';
import starWarsText from '../../../content/kompendium/star-wars.txt';
import { compendiumCatalogFromTexts } from '@brett-und-blatt/engine';
import { parseQuestionCatalog, setQuestionCatalog } from '@brett-und-blatt/game-knowledge-wheel';

/*
 * Der gemeinsame Fragenkatalog „Kompendium“ (#1094/#1088) liegt auf dem Server, nicht im
 * Browser-Bundle. Die Web-App holt ihn über `GET /kompendium/fragen` (Rückfall: mitgelieferte
 * JSON-Datei). Sonderkategorien (Star Trek, Star Wars) liegen daneben unter eigenen Pfaden.
 */
export const questions = compendiumCatalogFromTexts([
  { path: 'kompendium/orte', text: orteText },
  { path: 'kompendium/geschichte', text: geschichteText },
  { path: 'kompendium/natur', text: naturText },
  { path: 'kompendium/kunst', text: kunstText },
  { path: 'kompendium/sport', text: sportText },
  { path: 'kompendium/alltag', text: alltagText },
]);

export const starTrekQuestions = compendiumCatalogFromTexts([{ path: 'kompendium/star-trek', text: starTrekText }]);
export const starWarsQuestions = compendiumCatalogFromTexts([{ path: 'kompendium/star-wars', text: starWarsText }]);

/*
 * Die Online-Räume des Wissensrads brauchen denselben Katalog wie die Web-App: Er wird beim Laden dieses
 * Moduls gesetzt, damit `setup` und der Bot auf dem Server die Fragen kennen (wie beim Bibel-Quiz).
 */
setQuestionCatalog(parseQuestionCatalog(questions));

/** FNV-1a über den Inhalt: ändern sich die Fragen, ändert sich die Version (zum Zwischenspeichern). */
function version(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Was `GET /kompendium/fragen` ausliefert. */
export const kompendiumKatalog = {
  version: version(JSON.stringify(questions)),
  questions,
};

/** Was `GET /kompendium/star-trek` und `GET /kompendium/star-wars` ausliefern. */
export const kompendiumSonderKataloge: Record<string, { version: string; questions: typeof starTrekQuestions }> = {
  '/kompendium/star-trek': { version: version(JSON.stringify(starTrekQuestions)), questions: starTrekQuestions },
  '/kompendium/star-wars': { version: version(JSON.stringify(starWarsQuestions)), questions: starWarsQuestions },
};
