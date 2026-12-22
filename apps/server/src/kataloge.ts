import { bibelQuiz } from './bibelquiz';
import { kompendium } from './kompendium';
import { schatzleiterKatalog } from './schatzleiter';
import { wortspielKataloge } from './wortspiele';

/*
 * Fragenkataloge der Online-Räume. Sie werden nicht beim Start des Workers gelesen (dessen Rechenzeit ist bei Cloudflare
 * knapp begrenzt), sondern beim ersten Gebrauch: vor jeder Anfrage an den Worker und beim Aufbau eines Spielraums.
 * Nach dem ersten Mal kostet der Aufruf nichts.
 */
export function ladeKataloge(): void {
  bibelQuiz();
  kompendium();
  wortspielKataloge();
  schatzleiterKatalog();
}
