import { parseBiblePack, parseCompendiumPack, setLadderCatalog } from '@brett-und-blatt/game-treasure-ladder';
import { fragen } from './bibelquiz';
import { questions, starTrekQuestions, starWarsQuestions } from './kompendium';

/*
 * Die Fragenpakete der Schatzleiter (Bibel, Allgemeinwissen, Star Trek, Star Wars) stammen aus denselben Dateien wie
 * Bibel-Quiz und Wissensrad. Die Online-Räume setzen den Katalog beim Laden dieses Moduls, damit `setup` und die
 * Schatzsucherin auf dem Server dieselben Fragen kennen wie die Web-App (die ihn über `prepare` holt).
 */
setLadderCatalog([
  ...parseBiblePack(fragen),
  ...parseCompendiumPack(questions, 'kompendium'),
  ...parseCompendiumPack(starTrekQuestions, 'star-trek'),
  ...parseCompendiumPack(starWarsQuestions, 'star-wars'),
]);
