import { parseBiblePack, parseCompendiumPack, setLadderCatalog } from '@brett-und-blatt/game-treasure-ladder';
import { bibelQuiz } from './bibelquiz';
import { kompendium } from './kompendium';

/*
 * Die Fragenpakete der Schatzleiter (Bibel, Allgemeinwissen, Star Trek, Star Wars) stammen aus denselben Dateien wie
 * Bibel-Quiz und Wissensrad. Die Online-Räume bekommen den Katalog beim ersten Gebrauch (`kataloge.ts`), damit `setup`
 * und die Schatzsucherin auf dem Server dieselben Fragen kennen wie die Web-App (die ihn über `prepare` holt).
 */
let gesetzt = false;
export function schatzleiterKatalog(): void {
  if (gesetzt) return;
  const { questions, starTrekQuestions, starWarsQuestions } = kompendium();
  setLadderCatalog([
    ...parseBiblePack(bibelQuiz().fragen),
    ...parseCompendiumPack(questions, 'kompendium'),
    ...parseCompendiumPack(starTrekQuestions, 'star-trek'),
    ...parseCompendiumPack(starWarsQuestions, 'star-wars'),
  ]);
  gesetzt = true;
}
