import {
  parseQuestionCatalog,
  setQuestionCatalog,
  type BibleQuestion,
} from '@brett-und-blatt/game-bible-quiz';
import fragenText from '../../../content/bibelquiz/fragen.txt';
import { bibleQuizFromText } from '@brett-und-blatt/engine';

/*
 * Der Fragenkatalog des Bibel-Quiz ist hier zu Hause – nicht im Browser-Bundle. Die Web-App
 * holt ihn über `GET /bibelquiz/fragen`; die Online-Räume bekommen ihn beim ersten Gebrauch
 * (`kataloge.ts`), damit `setup` und der Bibelkenner-Bot auf dem Server dieselben Fragen kennen.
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
  const fragen = bibleQuizFromText(fragenText, 'bibelquiz/fragen');
  const questions: BibleQuestion[] = parseQuestionCatalog(fragen);
  setQuestionCatalog(questions);
  return {
    fragen,
    /** Was `GET /bibelquiz/fragen` ausliefert. */
    katalog: { version: version(JSON.stringify(fragen)), questions },
  };
}

let gelesen: ReturnType<typeof lesen> | undefined;
export function bibelQuiz(): ReturnType<typeof lesen> {
  return (gelesen ??= lesen());
}
