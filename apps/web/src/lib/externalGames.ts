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

/**
 * Derzeit leer: Der frühere Eintrag „Emoji-Clicker“ (https://www.thecrazygerman.de/) ist seit #823 als eigene Seite
 * „Brezelbach blüht“ (`#/brezelbach`) in Brett & Blatt aufgegangen; die Bibliothek zeigt an seiner Stelle die Kachel dorthin.
 */
export const EXTERNAL_GAMES: readonly ExternalGameLink[] = [];
