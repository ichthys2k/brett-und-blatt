import { BUILDINGS, GUILDS, type BuildingId } from './buildings';
import { arrivedResidents, RESIDENTS } from './residents';
import { CITY_RANKS } from './rights';
import { TREATS } from './treats';
import { FEST_IDS } from './calendar';
import { FESTIVALS } from './festivals';
import { birthdayWreathYears, bestFestYear, hasHofMark, festCount, bookStampCount, everNamedBakery, levelOf, sourdoughHarvested, everGuildDay, everOwned, everUpgrades, gamesEverOf, goldenTotal, heraldTotal, stageNow, totalClicks, totalEarned, treatCount, xmasBestDoors, xmasFeastsEver, type BrezelbachState } from './state';

/*
 * Erfolge in Brezelbach (#837): Stempel im Pass, kein eigenes Erfolgssystem. Jeder Erfolg folgt allein aus Zählern,
 * die nur wachsen – einmal verdient, bleibt er verdient. Keine Serien, nichts mit Zeitdruck.
 *
 * Keine Bedingung darf `production`, `buildingRate` oder `balance` aufrufen (#881): Der Salzglanz rechnet aus den
 * verdienten Stempeln einen Ertragsfaktor, sonst liefe die Rechnung im Kreis (und Vorrat und Ertrag sinken beim Aufstieg).
 */

export type StampGroup = 'backen' | 'gebaeude' | 'dorf' | 'spielen';

export const STAMP_GROUPS: readonly { id: StampGroup; name: string }[] = [
  { id: 'backen', name: 'Backen' },
  { id: 'gebaeude', name: 'Gebäude' },
  { id: 'dorf', name: 'Dorf' },
  { id: 'spielen', name: 'Spielen' },
];

export interface Achievement {
  id: string;
  group: StampGroup;
  /** Nur bei den erzeugten Gebäude-Stempeln: Gebäude und Stückzahl. */
  building?: BuildingId;
  step?: number;
  icon: string;
  name: string;
  /** Wofür es ihn gibt. */
  text: string;
  earned(state: BrezelbachState): boolean;
}

const upgradesBought = (s: BrezelbachState) => everUpgrades(s).length;

const BASE_ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'erste-brezel', group: 'backen', icon: '🥨', name: 'Erste Mutschel', text: 'Die erste Mutschel geschlungen.', earned: (s) => totalClicks(s) >= 1 },
  { id: 'fleissige-haende', group: 'backen', icon: '👐', name: 'Fleißige Hände', text: '100 Mutscheln von Hand geschlungen.', earned: (s) => totalClicks(s) >= 100 },
  { id: 'brezelmeister', group: 'backen', icon: '🎖️', name: 'Mutschelmeister', text: '1.000 Mutscheln von Hand geschlungen.', earned: (s) => totalClicks(s) >= 1000 },
  { id: 'erstes-gebaeude', group: 'gebaeude', icon: '🏠', name: 'Grundstein', text: 'Das erste Gebäude gebaut.', earned: (s) => BUILDINGS.some((b) => everOwned(s, b.id) > 0) },
  { id: 'teigschuesseln', group: 'gebaeude', icon: '🥣', name: 'Zehn Schüsseln', text: '10 Teigschüsseln in der Backstube.', earned: (s) => everOwned(s, 'dough-bowl') >= 10 },
  { id: 'tausend', group: 'backen', icon: '🧺', name: 'Volle Körbe', text: '1.000 Mutscheln gebacken.', earned: (s) => totalEarned(s) >= 1e3 },
  { id: 'million', group: 'backen', icon: '💰', name: 'Mutschelmillion', text: 'Eine Million Mutscheln gebacken.', earned: (s) => totalEarned(s) >= 1e6 },
  { id: 'milliarde', group: 'backen', icon: '🏰', name: 'Mutschelmilliarde', text: 'Eine Milliarde Mutscheln gebacken.', earned: (s) => totalEarned(s) >= 1e9 },
  { id: 'erste-backzeit', group: 'spielen', icon: '⏳', name: 'Erste Backzeit', text: 'Mit einer Partie Backzeit verdient.', earned: (s) => s.credited.length > 0 },
  { id: 'erster-zunfttag', group: 'spielen', icon: '🎉', name: 'Zunfttag', text: 'Den ersten Zunfttag gefeiert.', earned: (s) => everGuildDay(s) },
  {
    id: 'alle-zuenfte',
    group: 'spielen',
    icon: '🎪',
    name: 'Alle Zünfte feiern',
    text: 'Jede Zunft hat einmal einen Zunfttag gefeiert.',
    earned: (s) => GUILDS.filter((g) => g.id !== 'baker').every((g) => everGuildDay(s, g.id)),
  },
  { id: 'erste-verbesserung', group: 'backen', icon: '🔧', name: 'Tüftler', text: 'Die erste Verbesserung gekauft.', earned: (s) => upgradesBought(s) >= 1 },
  { id: 'zehn-verbesserungen', group: 'backen', icon: '⚙️', name: 'Baumeister', text: '10 Verbesserungen gekauft.', earned: (s) => upgradesBought(s) >= 10 },
  { id: 'volles-dorf', group: 'dorf', icon: '🏘️', name: 'Volles Dorf', text: 'Alle Bewohner sind eingezogen.', earned: (s) => arrivedResidents(s).length === RESIDENTS.length },
  { id: 'dickes-buch', group: 'spielen', icon: '📖', name: 'Dickes Stempelbuch', text: 'Hundert Striche im Stempelbuch der Backstube.', earned: (s) => bookStampCount(s) >= 100 },
  { id: 'brezelbacher-jahr', group: 'dorf', icon: '📅', name: 'Mutschelbacher Jahr', text: 'In einem Kalenderjahr aus mindestens sechs verschiedenen Festen etwas gefunden.', earned: (s) => bestFestYear(s) >= 6 },
  ...FEST_IDS.map((id): Achievement => ({ id: `fest-voll-${id}`, group: 'dorf', icon: FESTIVALS[id].emoji, name: `Alles gesammelt: ${FESTIVALS[id].name}`, text: `Alle ${FESTIVALS[id].items.length} ${FESTIVALS[id].noun} aus „${FESTIVALS[id].name}“ gefunden.`, earned: (s) => festCount(s, id) >= FESTIVALS[id].items.length })),
  { id: 'geburtstagskranz', group: 'dorf', icon: '🎂', name: 'Geburtstagskranz', text: 'In einer Geburtstagswoche alle fünf Wünsche der Bewohner erfüllt.', earned: (s) => birthdayWreathYears(s).length > 0 },
  { id: 'hof-ernte', group: 'dorf', icon: '🧺', name: 'Erste Hofernte', text: 'Die erste Ernte vom Hof eingefahren.', earned: (s) => hasHofMark(s, 0) },
  { id: 'hof-grundpflanzen', group: 'dorf', icon: '🌾', name: 'Fünf Gaben vom Hof', text: 'Alle fünf Grundpflanzen des Hofs geerntet oder im Klostergarten gezogen.', earned: (s) => hasHofMark(s, 1) },
  { id: 'hof-kreuzungen', group: 'dorf', icon: '🧬', name: 'Kreuzungsmeisterin', text: 'Alle zehn Kreuzungen auf dem Hof freigeschaltet.', earned: (s) => hasHofMark(s, 2) },
  { id: 'hof-album', group: 'dorf', icon: '📗', name: 'Volles Pflanzen-Album', text: 'Alle fünfzehn Pflanzen je geerntet oder im Klostergarten gezogen.', earned: (s) => hasHofMark(s, 3) },
  { id: 'hof-koch', group: 'dorf', icon: '🍲', name: 'Hofköchin', text: 'Das erste Rezept aus der Ernte des Hofs gekocht.', earned: (s) => hasHofMark(s, 4) },
  { id: 'hof-meisterkoch', group: 'dorf', icon: '🍳', name: 'Meisterkoch vom Hof', text: 'Alle Rezepte des Hofs gekocht.', earned: (s) => hasHofMark(s, 5) },
  { id: 'wie-heisst-du', group: 'dorf', icon: '🪧', name: 'Wie heißt du?', text: 'Der Backstube einen Namen gegeben.', earned: (s) => everNamedBakery(s) },
  { id: 'erster-ansatz', group: 'dorf', icon: '🫙', name: 'Erster Ansatz', text: 'Den ersten Sauerteig-Ansatz geerntet.', earned: (s) => sourdoughHarvested(s) >= 1 },
  { id: 'erste-stufe', group: 'gebaeude', icon: '⭐', name: 'Erste Stufe', text: 'Ein Gebäude mit Sauerteig um eine Stufe gehoben.', earned: (s) => BUILDINGS.some((b) => levelOf(s, b.id) >= 1) },
  { id: 'stufe-5', group: 'gebaeude', icon: '🌟', name: 'Stufe 5', text: 'Ein Gebäude auf Stufe 5 gehoben.', earned: (s) => BUILDINGS.some((b) => levelOf(s, b.id) >= 5) },
  { id: 'stufe-10', group: 'gebaeude', icon: '🏅', name: 'Stufe 10', text: 'Ein Gebäude auf die höchste Stufe gehoben.', earned: (s) => BUILDINGS.some((b) => levelOf(s, b.id) >= 10) },
  { id: 'alle-stufe-1', group: 'gebaeude', icon: '🎖️', name: 'Jedes Gebäude veredelt', text: 'Jedes Gebäude hat mindestens Stufe 1.', earned: (s) => BUILDINGS.slice(0, 14).every((b) => levelOf(s, b.id) >= 1) },
  { id: 'hofbaeckerei', group: 'gebaeude', icon: '👑', name: 'Hoflieferant', text: 'Die Königliche Hofbäckerei gebaut.', earned: (s) => everOwned(s, 'royal-bakery') > 0 },
];

/** Stückzahlen, für die es je Gebäude einen Stempel gibt (Teigschüssel ×10 und Hofbäckerei erbaut gibt es schon). */
const BUILDING_STEPS = [1, 10, 25, 50, 100] as const;
const HAVE_ALREADY = new Set(['dough-bowl:10', 'royal-bakery:1']);

const BUILDING_STAMPS: readonly Achievement[] = BUILDINGS.flatMap((b) =>
  BUILDING_STEPS.filter((n) => !HAVE_ALREADY.has(`${b.id}:${n}`)).map(
    (n): Achievement => ({
      id: `bau-${b.id}-${n}`,
      group: 'gebaeude',
      building: b.id,
      step: n,
      icon: b.emoji,
      name: n === 1 ? `${b.name} erbaut` : `${b.name} ×${n}`,
      text: `${n} Stück ${b.name} gebaut.`,
      earned: (s) => everOwned(s, b.id) >= n,
    }),
  ),
);

const ranks = CITY_RANKS.slice(1);

const MORE_ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'billion', group: 'backen', icon: '🌟', name: 'Mutschelbillion', text: 'Eine Billion Mutscheln gebacken.', earned: (s) => totalEarned(s) >= 1e12 },
  { id: 'billiarde', group: 'backen', icon: '🌠', name: 'Mutschelbilliarde', text: 'Eine Billiarde Mutscheln gebacken.', earned: (s) => totalEarned(s) >= 1e15 },
  { id: 'trillion', group: 'backen', icon: '🌌', name: 'Mutscheltrillion', text: 'Eine Trillion Mutscheln gebacken.', earned: (s) => totalEarned(s) >= 1e18 },
  { id: 'zehntausend-haende', group: 'backen', icon: '🙌', name: 'Unermüdliche Hände', text: '10.000 Mutscheln von Hand geschlungen.', earned: (s) => totalClicks(s) >= 10_000 },
  { id: 'meisterwerkstatt', group: 'backen', icon: '🛠️', name: 'Meister der Werkstatt', text: '25 Verbesserungen gekauft.', earned: (s) => upgradesBought(s) >= 25 },
  { id: 'goldene-brezel', group: 'backen', icon: '✨', name: 'Goldfund', text: 'Die erste goldene Mutschel gefunden.', earned: (s) => goldenTotal(s) >= 1 },
  { id: 'goldschmied', group: 'backen', icon: '🏅', name: 'Goldschmied', text: '25 goldene Mutscheln gefunden.', earned: (s) => goldenTotal(s) >= 25 },
  ...ranks.map(
    (r, i): Achievement => ({
      id: `rang-${r.id === 'residenz' ? 'residenz' : r.id}`,
      group: 'dorf',
      icon: r.emoji,
      name: `Stadtrecht: ${r.name}`,
      text: `Mutschelland ist ${r.name === 'Städtchen' ? 'ein Städtchen' : r.name === 'Stadt' ? 'eine Stadt' : r.name === 'Reichsstadt' ? 'eine Reichsstadt' : 'Residenzstadt'} geworden.`,
      earned: (s) => stageNow(s) >= i + 1,
    }),
  ),
  { id: 'ausrufer-1', group: 'spielen', icon: '📯', name: 'Hört, hört!', text: 'Den ersten Auftrag des Ausrufers erfüllt.', earned: (s) => heraldTotal(s) >= 1 },
  { id: 'ausrufer-5', group: 'spielen', icon: '🎺', name: 'Stammgast am Markt', text: '5 Aufträge des Ausrufers erfüllt.', earned: (s) => heraldTotal(s) >= 5 },
  { id: 'ausrufer-20', group: 'spielen', icon: '🔔', name: 'Freund des Ausrufers', text: '20 Aufträge des Ausrufers erfüllt.', earned: (s) => heraldTotal(s) >= 20 },
  { id: 'ausrufer-50', group: 'spielen', icon: '📣', name: 'Stimme des Marktes', text: '50 Aufträge des Ausrufers erfüllt.', earned: (s) => heraldTotal(s) >= 50 },
  { id: 'vielfalt-5', group: 'spielen', icon: '🎲', name: 'Vielspieler', text: '5 verschiedene Spiele gespielt.', earned: (s) => playedKinds(s) >= 5 },
  { id: 'vielfalt-10', group: 'spielen', icon: '🧭', name: 'Spielekenner', text: '10 verschiedene Spiele gespielt.', earned: (s) => playedKinds(s) >= 10 },
  { id: 'vielfalt-25', group: 'spielen', icon: '🗺️', name: 'Weltenbummler', text: '25 verschiedene Spiele gespielt.', earned: (s) => playedKinds(s) >= 25 },
  { id: 'gebaeck-4', group: 'dorf', icon: '🍪', name: 'Plätzchenfreund', text: 'Vier Sorten Weihnachtsgebäck gesammelt.', earned: (s) => treatCount(s) >= 4 },
  { id: 'weihnachtsbaecker', group: 'dorf', icon: '🎄', name: 'Weihnachtsbäcker', text: 'Alle Sorten Weihnachtsgebäck gesammelt.', earned: (s) => treatCount(s) >= TREATS.length },
  { id: 'advent-24', group: 'spielen', icon: '🕯️', name: 'Alle Türchen', text: 'Alle 24 Türchen des Adventskalenders geöffnet.', earned: (s) => xmasBestDoors(s) >= 24 },
  { id: 'feste-2', group: 'spielen', icon: '🎅', name: 'Festtagsbäcker', text: 'Nikolaustag und Neujahrsmutschel gefeiert.', earned: (s) => xmasFeastsEver(s) >= 2 },
  { id: 'lernrunde', group: 'spielen', icon: '📖', name: 'Klosterschüler', text: 'Eine Lernrunde gespielt.', earned: (s) => gamesEverOf(s).includes('lernen') },
];

/** Verschiedene Spiele ohne Lernrunden. */
const playedKinds = (s: BrezelbachState) => gamesEverOf(s).filter((id) => id !== 'lernen').length;

export const ACHIEVEMENTS: readonly Achievement[] = [...BASE_ACHIEVEMENTS, ...BUILDING_STAMPS, ...MORE_ACHIEVEMENTS];

/** Salzglanz (#881): Jeder Stempel lässt alle Gebäude so viel Prozent mehr backen. */
export const SALT_GLAZE_PERCENT = 1;

export function glazeFactor(state: BrezelbachState): number {
  return 1 + (SALT_GLAZE_PERCENT / 100) * earnedAchievements(state).length;
}

export interface StampOverview {
  groups: { group: StampGroup; name: string; earned: Achievement[]; open: Achievement[] }[];
  /** Noch offene Stempel, die nicht in `open` stehen (keine Vorschau auf das ganze Dorf). */
  hiddenCount: number;
}

/**
 * Stempel nach Gruppen: verdiente und die „nächsten“ offenen. Bei den Gebäuden steht je bekanntem Gebäude (schon
 * gebaut, oder das erste noch nie gebaute) nur die nächste offene Stufe; alles übrige Offene zählt in `hiddenCount`.
 */
export function stampOverview(state: BrezelbachState): StampOverview {
  const got = new Set(earnedAchievements(state));
  const firstUnbuilt = BUILDINGS.find((b) => everOwned(state, b.id) === 0)?.id;
  const shown = new Set<string>();
  const seenBuilding = new Set<BuildingId>();
  for (const a of ACHIEVEMENTS) {
    if (got.has(a.id)) continue;
    if (a.group !== 'gebaeude' || !a.building) {
      shown.add(a.id);
      continue;
    }
    const known = everOwned(state, a.building) > 0 || a.building === firstUnbuilt;
    if (known && !seenBuilding.has(a.building)) {
      seenBuilding.add(a.building);
      shown.add(a.id);
    }
  }
  const groups = STAMP_GROUPS.map((g) => ({
    group: g.id,
    name: g.name,
    earned: ACHIEVEMENTS.filter((a) => a.group === g.id && got.has(a.id)),
    open: ACHIEVEMENTS.filter((a) => a.group === g.id && shown.has(a.id)),
  }));
  return { groups, hiddenCount: ACHIEVEMENTS.length - got.size - shown.size };
}

/** Kennungen der verdienten Erfolge, in der Reihenfolge der Liste. */
export function earnedAchievements(state: BrezelbachState): string[] {
  return ACHIEVEMENTS.filter((a) => a.earned(state)).map((a) => a.id);
}
