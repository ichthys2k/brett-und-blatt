import { paths } from '../lib/router';

/*
 * Navigationsplan der Konsole (#638, U3): fünf Hauptreiter mit Unterreitern; jede Route hat genau einen Platz
 * oder steht ausdrücklich ohne Rahmen da. Rein, damit Zuordnung und Nachbarn ohne DOM testbar sind.
 */

export type ConsoleTab = 'start' | 'play' | 'learn' | 'together' | 'me';

export interface ConsoleSubTab {
  id: string;
  labelKey: string;
  path: string;
  /** Routen (`Route['name']`), die zu diesem Unterreiter gehören; `name:variante` für eine Seite mit Filter (z. B. `home:worlds`). */
  routes: readonly string[];
}

export interface ConsoleTabEntry {
  id: ConsoleTab;
  labelKey: string;
  icon: string;
  path: string;
  /** Unterreiter; leer, wenn der Hauptreiter keine hat. */
  sub: readonly ConsoleSubTab[];
  /** Routen ohne Unterreiter, die zu diesem Hauptreiter gehören. */
  routes: readonly string[];
}

/**
 * Reiter nach Absicht (#1881, Entscheidung 18.12.2026): Start (was jetzt?), Spielen (was spielen?), Lernen (was üben?),
 * Gemeinsam (mit wem?), Ich (mein Kram). Jeder Hauptreiter hat höchstens fünf Unterreiter.
 */
export const CONSOLE_TABS: readonly ConsoleTabEntry[] = [
  { id: 'start', labelKey: 'console.tab.start', icon: '🏠', path: paths.menu, sub: [], routes: ['menu', 'brezelbach', 'hof'] },
  {
    id: 'play',
    labelKey: 'console.tab.play',
    icon: '🎲',
    path: paths.home,
    sub: [
      { id: 'games', labelKey: 'console.sub.games', path: paths.home, routes: ['home', 'setup'] },
      { id: 'worlds', labelKey: 'console.sub.worlds', path: `${paths.home}?filter=worlds`, routes: ['home:worlds', 'threeD'] },
      { id: 'helpers', labelKey: 'console.sub.helpers', path: paths.helpers, routes: ['helpers'] },
    ],
    routes: [],
  },
  {
    id: 'learn',
    labelKey: 'console.tab.learn',
    icon: '📚',
    path: paths.learn,
    sub: [
      { id: 'learn', labelKey: 'console.sub.stuff', path: paths.learn, routes: ['learn', 'learning', 'learnHub', 'library', 'collection', 'packView', 'sheetSolve', 'prizeBoards', 'faltwerkstatt', 'lernmodule'] },
      { id: 'quests', labelKey: 'console.sub.quests', path: paths.quests, routes: ['quests'] },
      { id: 'classes', labelKey: 'console.sub.classes', path: paths.classes, routes: ['classes', 'class', 'stillarbeit', 'orgs', 'org', 'schoolClass'] },
    ],
    routes: [],
  },
  {
    id: 'together',
    labelKey: 'console.tab.together',
    icon: '🤝',
    path: paths.online,
    sub: [
      { id: 'now', labelKey: 'console.sub.now', path: paths.online, routes: ['online', 'board', 'room'] },
      { id: 'people', labelKey: 'console.sub.people', path: paths.party, routes: ['party', 'friends', 'friendWorlds'] },
      { id: 'tournaments', labelKey: 'console.sub.tournaments', path: paths.tournaments, routes: ['tournaments', 'tournament', 'series'] },
    ],
    routes: [],
  },
  {
    id: 'me',
    labelKey: 'console.tab.me',
    icon: '👤',
    path: paths.pass,
    sub: [
      { id: 'pass', labelKey: 'console.sub.pass', path: paths.pass, routes: ['pass', 'passView'] },
      { id: 'rank', labelKey: 'console.sub.rank', path: paths.rank, routes: ['rank'] },
      { id: 'account', labelKey: 'console.sub.account', path: paths.account, routes: ['account', 'passFetch', 'passSend', 'pairing', 'classLogin', 'rescueOpen', 'redeem', 'connect'] },
      { id: 'options', labelKey: 'console.sub.options', path: paths.sound, routes: ['sound'] },
      { id: 'about', labelKey: 'console.sub.about', path: paths.apps, routes: ['apps', 'news', 'imprint', 'privacy', 'operator'] },
    ],
    routes: [],
  },
];

/** Routen, die bewusst ohne Konsolen-Rahmen erscheinen: die Partie, Bildschirme für Fernseher und Beamer, Einbettungen, die Schauseiten. */
export const ROUTES_WITHOUT_PLACE: readonly string[] = ['play', 'display', 'tournamentBeamer', 'tournamentEmbed', 'seriesEmbed', 'gallery', 'benchmark', 'fabrikMessung', 'abbauProbe', 'dig', 'greatBuild', 'riddles', 'workGroups', 'hillFactory', 'echazwerk', 'backdrops', 'backdropBuild', 'playground', 'movementLab', 'minigolf', 'obstacleRace', 'figurenzauber', 'world', 'recordScanner', 'figures', 'learnTools', 'demo', 'dorf', 'mutschelbachKenney', 'mutschelbachBau'];

/** Haupt- und Unterreiter einer Route; `null`, wenn die Route keinen Platz in der Navigation hat. */
export function placeForRoute(routeName: string, variant?: string): { tab: ConsoleTab; sub: string | null } | null {
  const keys = variant ? [`${routeName}:${variant}`, routeName] : [routeName];
  for (const key of keys) {
    for (const tab of CONSOLE_TABS) {
      if (tab.routes.includes(key)) return { tab: tab.id, sub: null };
      const sub = tab.sub.find((entry) => entry.routes.includes(key));
      if (sub) return { tab: tab.id, sub: sub.id };
    }
  }
  return null;
}

/** Der Hauptreiter einer Route oder `null`. */
export function tabForRoute(routeName: string): ConsoleTab | null {
  return placeForRoute(routeName)?.tab ?? null;
}

/** Der Nachbar-Reiter (delta −1 oder +1), ohne Umlauf; von `null` aus: start. */
export function neighborTab(current: ConsoleTab | null, delta: -1 | 1): ConsoleTab {
  if (current === null) return 'start';
  const index = CONSOLE_TABS.findIndex((tab) => tab.id === current);
  const next = Math.min(CONSOLE_TABS.length - 1, Math.max(0, index + delta));
  return CONSOLE_TABS[next]!.id;
}
