/*
 * Apps (Bibliothek → Apps, #715): weitere Projekte aus der Familie Lipponer auf eigenen Seiten. Sie öffnen in einem
 * neuen Tab – bewusst kein iframe. Neue Einträge einfach hier anhängen (Name, Adresse, ein Satz, Zeichen).
 */

export interface ExternalApp {
  id: string;
  emoji: string;
  title: string;
  description: string;
  url: string;
}

export const EXTERNAL_APPS: readonly ExternalApp[] = [
  {
    id: 'stroodle',
    emoji: '📅',
    title: 'Stroodle',
    description: 'Der smarte Event-Planer: Termine finden und Aufgaben verteilen, ganz ohne Anmeldung.',
    url: 'https://stroodle.lipponer.de/',
  },
  {
    id: 'todo-txt',
    emoji: '✅',
    title: 'Todo.txt WebApp',
    description: 'Minimalistische Aufgabenverwaltung im zukunftssicheren todo.txt-Format. Synchronisiert mit Microsoft OneDrive oder läuft lokal im Browser.',
    url: 'https://www.lipponer.de/2do/',
  },
  {
    id: 'grosser-preis',
    emoji: '❓',
    title: 'Der Große Preis',
    description: 'Quiz im Stil von „Jeopardy“ für den Unterricht, gedacht für die spielerische Wiederholung vor Klassenarbeiten.',
    url: 'https://grosser-preis.lipponer.de/',
  },
  {
    id: 'mini-spiele-werkstatt',
    emoji: '🕹️',
    title: 'Mini-Spiele-Werkstatt',
    description: 'Erste eigene Spiele meiner Söhne – entstanden beim Ausprobieren von Vibe Programming.',
    url: 'https://claude.ai/artifact/F6TBgPMupXj2PwUNrVD8jR',
  },
];
