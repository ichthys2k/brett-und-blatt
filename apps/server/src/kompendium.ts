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
 *
 * Gelesen wird erst beim ersten Gebrauch (`kataloge.ts`): Beim Start des Workers kostete das Einlesen
 * so viel Rechenzeit, dass Cloudflare die Veröffentlichung abgelehnt hat.
 */
/** FNV-1a über den Inhalt: ändern sich die Fragen, ändert sich die Version (zum Zwischenspeichern). */
function version(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function lesen() {
  const questions = compendiumCatalogFromTexts([
    { path: 'kompendium/orte', text: orteText },
    { path: 'kompendium/geschichte', text: geschichteText },
    { path: 'kompendium/natur', text: naturText },
    { path: 'kompendium/kunst', text: kunstText },
    { path: 'kompendium/sport', text: sportText },
    { path: 'kompendium/alltag', text: alltagText },
  ]);
  const starTrekQuestions = compendiumCatalogFromTexts([{ path: 'kompendium/star-trek', text: starTrekText }]);
  const starWarsQuestions = compendiumCatalogFromTexts([{ path: 'kompendium/star-wars', text: starWarsText }]);
  // Die Online-Räume des Wissensrads brauchen denselben Katalog wie die Web-App, damit `setup` und der Bot die Fragen kennen.
  setQuestionCatalog(parseQuestionCatalog(questions));
  return {
    questions,
    starTrekQuestions,
    starWarsQuestions,
    /** Was `GET /kompendium/fragen` ausliefert. */
    katalog: { version: version(JSON.stringify(questions)), questions },
    /** Was `GET /kompendium/star-trek` und `GET /kompendium/star-wars` ausliefern. */
    sonderKataloge: {
      '/kompendium/star-trek': { version: version(JSON.stringify(starTrekQuestions)), questions: starTrekQuestions },
      '/kompendium/star-wars': { version: version(JSON.stringify(starWarsQuestions)), questions: starWarsQuestions },
    } as Record<string, { version: string; questions: typeof starTrekQuestions }>,
  };
}

let gelesen: ReturnType<typeof lesen> | undefined;
export function kompendium(): ReturnType<typeof lesen> {
  return (gelesen ??= lesen());
}
