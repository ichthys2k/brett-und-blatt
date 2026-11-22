/*
 * Weitere Spiele (Links): eigenständige Spiele auf eigenen Seiten. Sie erscheinen in der Bibliothek als Kacheln
 * (nur bei „Alle“ ohne Suche) und öffnen in einem neuen Tab – bewusst kein iframe und kein `GameModule`.
 * Seit #699 hier statt auf der klassischen Startseite (`screens/Home.tsx`).
 */

export interface ExternalGameLink {
  id: string;
  emoji: string;
  title: string;
  description: string;
  badge: string;
  url: string;
}

export const EXTERNAL_GAMES: readonly ExternalGameLink[] = [
  {
    id: 'emoji-clicker',
    emoji: '😀',
    title: 'Emoji-Clicker',
    description: 'Idle-Clicker: Emojis sammeln, Produzenten kaufen und verbessern, mit Prestige und Minispielen.',
    badge: 'Allein · eigene Seite',
    url: 'https://www.thecrazygerman.de/',
  },
];
