import { BUILDINGS, type Building } from './buildings';
import { arrivedResidents } from './residents';
import { earnedAchievements } from './achievements';
import { cribCount, everOwned, festTotal, gamesEverOf, goldenTotal, rankOf, santaOf, totalEarned, treatCount, type BrezelbachState } from './state';

/**
 * Einstieg ohne Überforderung (#1029, Plan `docs/spiele/brezelbach-einstieg.md`): Was die Seite zeigt, wächst mit dem
 * Dorf. Die Regeln stehen nur hier, als reine Funktion; die Seite fragt sie ab, statt eigene Bedingungen zu verstreuen.
 *
 * Alle Regeln beruhen auf Größen, die nie fallen (insgesamt gebacken, je gekauft, je gefunden, Stufe des Stadtrechts).
 * Was einmal frei war, bleibt deshalb frei – auch nach dem Aufstieg und auf jedem Gerät des Passes, ohne eigenen Speicher.
 * Wer schon länger spielt, sieht sofort alles wie bisher.
 */
export type BrezelbachFeature =
  /** Der Ausrufer mit dem Auftrag des Tages. */
  | 'herald'
  /** „Backzeit verdienen“: der Weg zu den Spielen. */
  | 'earn'
  /** Das Backbuch mit Tagesration und Statistik. */
  | 'book'
  | 'residents'
  /** Erfolge (Stempel). */
  | 'stamps'
  /** Erklärung der goldenen Brezel und ihr Glöckchen. */
  | 'golden'
  /** Verweis auf den Hof. */
  | 'hof'
  /** „Das Jahr in Brezelbach“: Feste nach dem Kalender. */
  | 'fests'
  /** Weihnachtsbäckerei: Adventskalender und Weihnachtsgeschichte. */
  | 'advent'
  /** Weihnachtsbäckerei: Gebäck und Nikolaus. */
  | 'treats'
  /** Hinweis auf die Übernahme aus dem alten Emoji Clicker oben auf der Seite (sonst nur in den Einstellungen). */
  | 'importHint';

export const BREZELBACH_FEATURES: readonly BrezelbachFeature[] = ['herald', 'earn', 'book', 'residents', 'stamps', 'golden', 'hof', 'fests', 'advent', 'treats', 'importHint'];

/** Ab so vielen insgesamt gebackenen Brezeln (und mit einem Gebäude) erscheinen die Bewohner. */
export const RESIDENTS_UNLOCK = 60;
/** Ab so vielen insgesamt gebackenen Brezeln erscheinen Backbuch und Stempel. */
export const BOOK_UNLOCK = 100;
/** Ab so vielen insgesamt gebackenen Brezeln erscheinen die Feste und die Weihnachtsbäckerei. */
export const FESTS_UNLOCK = 200;
/** Ab so vielen insgesamt gebackenen Brezeln erscheint der Hof, auch ohne gespielte Partie. */
export const HOF_UNLOCK = 1_000;
/** Ab so vielen insgesamt gebackenen Brezeln erscheinen Gebäck und Nikolaus, auch ohne Backofen. */
export const TREATS_UNLOCK = 500;
/** Bis zu so vielen insgesamt gebackenen Brezeln steht der Hinweis auf den alten Emoji Clicker oben. */
export const IMPORT_HINT_UNTIL = 1_000;
/** Ein Gebäude wird sichtbar, sobald insgesamt dieser Anteil seines Grundpreises gebacken ist. */
export const BUILDING_REVEAL_SHARE = 0.5;

const anyBuildingEver = (state: BrezelbachState): boolean => BUILDINGS.some((b) => everOwned(state, b.id) > 0);

/** Welche Teile der Seite schon zu sehen sind. Ab dem ersten Stadtrecht ist alles frei. */
export function unlockedFeatures(state: BrezelbachState): Set<BrezelbachFeature> {
  if (rankOf(state) > 0) return new Set(BREZELBACH_FEATURES.filter((f) => f !== 'importHint'));
  const earned = totalEarned(state);
  const built = anyBuildingEver(state);
  const played = gamesEverOf(state).length > 0;
  const out = new Set<BrezelbachFeature>();
  // Schritt für Schritt (#1029): Gebäude → Ausrufer und Backzeit, dann Bewohner, Backbuch und Stempel, dann die Feste.
  if (built || played) {
    out.add('herald');
    out.add('earn');
  }
  if (played || (built && earned >= RESIDENTS_UNLOCK)) out.add('residents');
  if (played || earned >= BOOK_UNLOCK) {
    out.add('book');
    // Die erste Brezel bringt schon einen Stempel; gezeigt wird er mit dem Backbuch.
    if (earnedAchievements(state).length > 0) out.add('stamps');
  }
  if (played || earned >= FESTS_UNLOCK) {
    out.add('fests');
    out.add('advent');
  }
  if (goldenTotal(state) > 0) out.add('golden');
  if (played || earned >= HOF_UNLOCK) out.add('hof');
  if (everOwned(state, 'oven') > 0 || earned >= TREATS_UNLOCK || treatCount(state) > 0 || santaOf(state) > 0) out.add('treats');
  // Wer schon etwas gesammelt hat, sieht die Sammlung in jedem Fall.
  if (festTotal(state) > 0) out.add('fests');
  if (cribCount(state) > 0) out.add('advent');
  if (earned < IMPORT_HINT_UNTIL) out.add('importHint');
  return out;
}

export interface RevealedBuildings {
  /** Gebäude mit Name, Preis und Ertrag: die bisher gekauften und die, für die genug gebacken ist. */
  shown: readonly Building[];
  /** Das nächste Gebäude als Umriss „???“, oder `null`, wenn alle sichtbar sind. */
  teaser: Building | null;
}

/**
 * Sichtbare Gebäude wie im Laden von Cookie Clicker: sichtbar wird ein Gebäude, sobald es je gekauft wurde oder
 * insgesamt die Hälfte seines Grundpreises gebacken ist – ob es leistbar ist, zeigt erst der Preis. Dahinter steht genau
 * ein Umriss, alles Weitere bleibt eine Überraschung. Die Teigschüssel ist immer zu sehen.
 */
export function revealedBuildings(state: BrezelbachState): RevealedBuildings {
  const earned = totalEarned(state);
  let last = 0;
  BUILDINGS.forEach((b, index) => {
    if (everOwned(state, b.id) > 0 || earned >= b.baseCost * BUILDING_REVEAL_SHARE) last = index;
  });
  return { shown: BUILDINGS.slice(0, last + 1), teaser: BUILDINGS[last + 1] ?? null };
}
