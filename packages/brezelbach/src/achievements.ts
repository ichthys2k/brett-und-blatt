import { BUILDINGS, GUILDS } from './buildings';
import { arrivedResidents, RESIDENTS } from './residents';
import { UPGRADES } from './upgrades';
import { guildDayUntil, hasUpgrade, owned, totalClicks, totalEarned, type BrezelbachState } from './state';

/*
 * Erfolge in Brezelbach (#837): Stempel im Pass, kein eigenes Erfolgssystem. Jeder Erfolg folgt allein aus Zählern,
 * die nur wachsen – einmal verdient, bleibt er verdient. Keine Serien, nichts mit Zeitdruck.
 */

export interface Achievement {
  id: string;
  icon: string;
  name: string;
  /** Wofür es ihn gibt. */
  text: string;
  earned(state: BrezelbachState): boolean;
}

const upgradesBought = (s: BrezelbachState) => UPGRADES.filter((u) => hasUpgrade(s, u.id)).length;

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'erste-brezel', icon: '🥨', name: 'Erste Brezel', text: 'Die erste Brezel geschlungen.', earned: (s) => totalClicks(s) >= 1 },
  { id: 'fleissige-haende', icon: '👐', name: 'Fleißige Hände', text: '100 Brezeln von Hand geschlungen.', earned: (s) => totalClicks(s) >= 100 },
  { id: 'brezelmeister', icon: '🎖️', name: 'Brezelmeister', text: '1.000 Brezeln von Hand geschlungen.', earned: (s) => totalClicks(s) >= 1000 },
  { id: 'erstes-gebaeude', icon: '🏠', name: 'Grundstein', text: 'Das erste Gebäude gebaut.', earned: (s) => BUILDINGS.some((b) => owned(s, b.id) > 0) },
  { id: 'teigschuesseln', icon: '🥣', name: 'Zehn Schüsseln', text: '10 Teigschüsseln in der Backstube.', earned: (s) => owned(s, 'dough-bowl') >= 10 },
  { id: 'tausend', icon: '🧺', name: 'Volle Körbe', text: '1.000 Brezeln gebacken.', earned: (s) => totalEarned(s) >= 1e3 },
  { id: 'million', icon: '💰', name: 'Brezelmillion', text: 'Eine Million Brezeln gebacken.', earned: (s) => totalEarned(s) >= 1e6 },
  { id: 'milliarde', icon: '🏰', name: 'Brezelmilliarde', text: 'Eine Milliarde Brezeln gebacken.', earned: (s) => totalEarned(s) >= 1e9 },
  { id: 'erste-backzeit', icon: '⏳', name: 'Erste Backzeit', text: 'Mit einer Partie Backzeit verdient.', earned: (s) => s.credited.length > 0 },
  { id: 'erster-zunfttag', icon: '🎉', name: 'Zunfttag', text: 'Den ersten Zunfttag gefeiert.', earned: (s) => GUILDS.some((g) => guildDayUntil(s, g.id) > 0) },
  {
    id: 'alle-zuenfte',
    icon: '🎪',
    name: 'Alle Zünfte feiern',
    text: 'Jede Zunft hat einmal einen Zunfttag gefeiert.',
    earned: (s) => GUILDS.filter((g) => g.id !== 'baker').every((g) => guildDayUntil(s, g.id) > 0),
  },
  { id: 'erste-verbesserung', icon: '🔧', name: 'Tüftler', text: 'Die erste Verbesserung gekauft.', earned: (s) => upgradesBought(s) >= 1 },
  { id: 'zehn-verbesserungen', icon: '⚙️', name: 'Baumeister', text: '10 Verbesserungen gekauft.', earned: (s) => upgradesBought(s) >= 10 },
  { id: 'volles-dorf', icon: '🏘️', name: 'Volles Dorf', text: 'Alle Bewohner sind eingezogen.', earned: (s) => arrivedResidents(s).length === RESIDENTS.length },
  { id: 'hofbaeckerei', icon: '👑', name: 'Hoflieferant', text: 'Die Königliche Hofbäckerei gebaut.', earned: (s) => owned(s, 'royal-bakery') > 0 },
];

/** Kennungen der verdienten Erfolge, in der Reihenfolge der Liste. */
export function earnedAchievements(state: BrezelbachState): string[] {
  return ACHIEVEMENTS.filter((a) => a.earned(state)).map((a) => a.id);
}
