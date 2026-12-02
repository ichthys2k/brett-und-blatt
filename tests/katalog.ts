/*
 * Die Fragenkataloge von Bibel-Quiz und Wissensrad und die Wortspiel-Kataloge liegen bewusst nicht in den
 * Spielpaketen, sondern unter `content/` – im Betrieb holt sie die Plattform vom Spieleserver
 * (`GameModule.prepare`). Tests spielen diese Plattform: Hier werden die Kataloge einmal für
 * alle Testdateien gesetzt (siehe `vitest.config.ts`).
 */
import fragenText from '../content/bibelquiz/fragen.txt';
import orteText from '../content/kompendium/orte.txt';
import geschichteText from '../content/kompendium/geschichte.txt';
import naturText from '../content/kompendium/natur.txt';
import kunstText from '../content/kompendium/kunst.txt';
import sportText from '../content/kompendium/sport.txt';
import alltagText from '../content/kompendium/alltag.txt';
import starTrekText from '../content/kompendium/star-trek.txt';
import starWarsText from '../content/kompendium/star-wars.txt';
import begriffeText from '../content/wortspiele/begriffe.txt';
import kategorienText from '../content/wortspiele/kategorien.txt';
import werBinIchText from '../content/wortspiele/wer-bin-ich.txt';
import mehrheitText from '../content/klassenspiele/mehrheit.txt';
import schaetzenText from '../content/klassenspiele/schaetzen.txt';
import zeitstrahlText from '../content/klassenspiele/zeitstrahl.txt';
import { parseEstimateCatalog, setEstimateCatalog } from '../packages/games/estimate/src';
import { parseMajorityCatalog, setMajorityCatalog } from '../packages/games/majority/src';
import { parseTimelineCatalog, setTimelineCatalog } from '../packages/games/timeline/src';
import { parseQuestionCatalog, setQuestionCatalog } from '../packages/games/bible-quiz/src/questions';
import {
  parseQuestionCatalog as parseWheelCatalog,
  setQuestionCatalog as setWheelCatalog,
} from '../packages/games/knowledge-wheel/src/questions';
import { parseSprintCatalog, setSprintCatalog } from '../packages/games/category-sprint/src/catalog';
import { parseDuelCatalog, setDuelCatalog } from '../packages/games/describe-duel/src/catalog';
import { parseWhoCatalog, setWhoCatalog } from '../packages/games/who-am-i/src/catalog';
import { parseBiblePack, parseCompendiumPack, setLadderCatalog } from '../packages/games/treasure-ladder/src/questions';
import { bibleQuizFromText, compendiumCatalogFromTexts, duelCatalogFromText, estimateCatalogFromText, majorityCatalogFromText, sprintCatalogFromText, timelineCatalogFromText, whoCatalogFromText } from '../packages/engine/src';

const fragen = bibleQuizFromText(fragenText, 'bibelquiz/fragen');
const wissensrad = compendiumCatalogFromTexts([
  { path: 'kompendium/orte', text: orteText },
  { path: 'kompendium/geschichte', text: geschichteText },
  { path: 'kompendium/natur', text: naturText },
  { path: 'kompendium/kunst', text: kunstText },
  { path: 'kompendium/sport', text: sportText },
  { path: 'kompendium/alltag', text: alltagText },
]);
const starTrek = compendiumCatalogFromTexts([{ path: 'kompendium/star-trek', text: starTrekText }]);
const starWars = compendiumCatalogFromTexts([{ path: 'kompendium/star-wars', text: starWarsText }]);
const begriffe = duelCatalogFromText(begriffeText, 'wortspiele/begriffe');
const kategorien = sprintCatalogFromText(kategorienText, 'wortspiele/kategorien');
const werBinIch = whoCatalogFromText(werBinIchText, 'wortspiele/wer-bin-ich');
const mehrheit = majorityCatalogFromText(mehrheitText, 'klassenspiele/mehrheit');
const schaetzen = estimateCatalogFromText(schaetzenText, 'klassenspiele/schaetzen');
const zeitstrahl = timelineCatalogFromText(zeitstrahlText, 'klassenspiele/zeitstrahl');

setQuestionCatalog(parseQuestionCatalog(fragen));
setLadderCatalog([
  ...parseBiblePack(fragen),
  ...parseCompendiumPack(wissensrad, 'kompendium'),
  ...parseCompendiumPack(starTrek, 'star-trek'),
  ...parseCompendiumPack(starWars, 'star-wars'),
]);
setWheelCatalog(parseWheelCatalog(wissensrad));
setSprintCatalog(parseSprintCatalog(kategorien));
setWhoCatalog(parseWhoCatalog(werBinIch));
setDuelCatalog(parseDuelCatalog(begriffe));
setEstimateCatalog(parseEstimateCatalog(schaetzen));
setMajorityCatalog(parseMajorityCatalog(mehrheit));
setTimelineCatalog(parseTimelineCatalog(zeitstrahl));
