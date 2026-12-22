import { parseSprintCatalog, setSprintCatalog } from '@brett-und-blatt/game-category-sprint';
import { parseDuelCatalog, setDuelCatalog } from '@brett-und-blatt/game-describe-duel';
import { parseEstimateCatalog, setEstimateCatalog } from '@brett-und-blatt/game-estimate';
import { parseMajorityCatalog, setMajorityCatalog } from '@brett-und-blatt/game-majority';
import { parseTimelineCatalog, setTimelineCatalog } from '@brett-und-blatt/game-timeline';
import { parseWhoCatalog, setWhoCatalog } from '@brett-und-blatt/game-who-am-i';
import mehrheitText from '../../../content/klassenspiele/mehrheit.txt';
import schaetzenText from '../../../content/klassenspiele/schaetzen.txt';
import zeitstrahlText from '../../../content/klassenspiele/zeitstrahl.txt';
import begriffeText from '../../../content/wortspiele/begriffe.txt';
import kategorienText from '../../../content/wortspiele/kategorien.txt';
import werBinIchText from '../../../content/wortspiele/wer-bin-ich.txt';
import { duelCatalogFromText, estimateCatalogFromText, majorityCatalogFromText, sprintCatalogFromText, timelineCatalogFromText, whoCatalogFromText } from '@brett-und-blatt/engine';

/*
 * Die Kataloge der Wortspiele (Kategorien-Sprint, Wer bin ich?, Verboten!) sind hier zu
 * Hause wie die Bibel-Quiz-Fragen: Die Web-App holt sie über `GET /wortspiele/<name>` (Rückfall:
 * mitgelieferte Datei), die Online-Räume bekommen sie beim ersten Gebrauch (`kataloge.ts`).
 * Ausgeliefert wird die Datei unverändert – die Spiele prüfen sie beim Einlesen selbst.
 */
function lesen(): Record<string, unknown> {
  const mehrheit = majorityCatalogFromText(mehrheitText, 'klassenspiele/mehrheit');
  const schaetzen = estimateCatalogFromText(schaetzenText, 'klassenspiele/schaetzen');
  const zeitstrahl = timelineCatalogFromText(zeitstrahlText, 'klassenspiele/zeitstrahl');
  const begriffe = duelCatalogFromText(begriffeText, 'wortspiele/begriffe');
  const kategorien = sprintCatalogFromText(kategorienText, 'wortspiele/kategorien');
  const werBinIch = whoCatalogFromText(werBinIchText, 'wortspiele/wer-bin-ich');
  setSprintCatalog(parseSprintCatalog(kategorien));
  setWhoCatalog(parseWhoCatalog(werBinIch));
  setDuelCatalog(parseDuelCatalog(begriffe));
  setEstimateCatalog(parseEstimateCatalog(schaetzen));
  setMajorityCatalog(parseMajorityCatalog(mehrheit));
  setTimelineCatalog(parseTimelineCatalog(zeitstrahl));
  /** Ausgelieferte Kataloge nach Pfad. */
  return {
    '/wortspiele/kategorien': kategorien,
    '/wortspiele/wer-bin-ich': werBinIch,
    '/wortspiele/begriffe': begriffe,
    '/klassenspiele/schaetzen': schaetzen,
    '/klassenspiele/mehrheit': mehrheit,
    '/klassenspiele/zeitstrahl': zeitstrahl,
  };
}

let gelesen: Record<string, unknown> | undefined;
export function wortspielKataloge(): Record<string, unknown> {
  return (gelesen ??= lesen());
}
