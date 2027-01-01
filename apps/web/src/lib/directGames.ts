import { paths } from './router';

/*
 * Eigenständige 3D-Spiele mit eigener Seite (weder Spielmodul noch Welt), die die Bibliothek, das Start-Regal
 * „Welten & Abenteuer“ und die Übersicht „3D-Welten“ als eigene Kachel zeigen.
 */
// Gleich `FZ_MAX_PLAYERS` (Test); ohne Import, damit die Karten nicht im Startbündel landen.
const MAX_PLAYERS = 32;

export const FIGURENZAUBER = {
  id: 'figurenzauber',
  name: 'Figurenzauber',
  symbol: '🧙',
  // Allein geht es mit Computerspielern.
  players: { min: 1, max: MAX_PLAYERS },
  meta: `3D-Spiel mit geheimen Rollen · 1–${MAX_PLAYERS} Spieler`,
  description: 'Verdeckte Rollen in 3D: Verwandler verzaubern zu Holzfiguren, Wächter enttarnen sie mit der Laterne, Gäste sammeln Siegel und entkommen.',
  howToPlay: [
    'Lege einen Tisch an und lade mit dem Link oder dem Code ein. Zu viert geht es los, „Computer dazu“ füllt freie Plätze.',
    'Deine Rolle ist geheim: Verwandler, Wächter oder Gast.',
    'Gäste holen alle Siegel, besetzen die beiden Winden und entkommen durchs Tor.',
    'Verwandler verzaubern heimlich alle anderen. Wächter leuchten mit der Laterne nur auf Verwandler.',
    'Reden geht nur mit festen Sätzen und Gesten.',
  ],
  href: paths.figurenzauber,
  online: true,
} as const;

export const ECHAZWERK = {
  id: 'echazwerk',
  name: 'Echazwerk',
  symbol: '🏗',
  players: { min: 1, max: 1 },
  meta: '3D-Aufbauspiel an der Echaz · 1 Spieler',
  description: 'Baue Werkstätten und Förderbahnen und mach aus einer Wiese eine Stadt voller Handwerk: von der ersten Mutschel bis zum roten Tuch der Zünfte.',
  howToPlay: [
    'Stelle Häuser auf die Wiese und verbinde sie mit Bahnen. Die Anleitung oben sagt dir den nächsten Schritt.',
    'Jede Stufe hat ein Ziel: so viele Waren in einer Minute. Danach geht es mit derselben Fabrik weiter.',
    'Abreißen gibt alles zurück, und Bretter kannst du immer sägen. Du kannst dich nicht festbauen.',
    'Dein Stand bleibt auf diesem Gerät.',
  ],
  // Gelistet führt in die Spielstufen; die freie Fabrik mit den drei Plätzen bleibt unter `#/echazwerk`.
  href: paths.echazwerkStufe,
  online: false,
} as const;

/** Die öffentliche gemeinsame Stadt (#2577); die der Klasse steht auf der Klassenseite. */
export const GEMEINSAME_STADT = {
  id: 'gemeinsame-stadt',
  name: 'Gemeinsame Stadt',
  symbol: '🏗',
  players: { min: 1, max: 64 },
  meta: '3D-Aufbauspiel mit allen · 1–64 Spieler',
  description: 'Alle graben und bauen in derselben Stadt: Grabe, fälle Bäume, stelle Häuser auf und lege Bahnen. Was du baust, sehen alle.',
  howToPlay: [
    'Grabe und fälle Bäume von Hand. Was du sammelst, liegt in deinem Beutel.',
    'Lege einen Bauplatz an oder baue bei anderen mit. Häuser kosten Material.',
    'Ändern und abreißen kannst du nur, was du selbst gebaut hast.',
    'Hat jemand etwas Gemeines gebaut? Im Menü kannst du die Stelle melden.',
    'Mit deiner Klasse baust du in eurer eigenen Stadt. Den Weg dorthin findest du bei der Klasse.',
  ],
  href: paths.cityWorld('offen'),
  online: true,
} as const;

/** Die eigene Fabrik in Mutschelbach (#2577), allein; das Menü der Stadt führt ebenfalls hin. */
export const MEINE_FABRIK = {
  id: 'meine-fabrik',
  name: 'Meine Fabrik',
  symbol: '🏗',
  players: { min: 1, max: 1 },
  meta: '3D-Aufbauspiel in Mutschelbach · 1 Spieler',
  description: 'Deine eigene Fabrik in Mutschelbach: selbst graben und fällen, bauen, Träger bringen das Material. Maulwurf Mats zeigt dir die ersten Schritte.',
  howToPlay: [
    'Grabe und fälle, was du brauchst. Mats sagt dir, was als Nächstes dran ist.',
    'Gehe zur Fabrik und wähle „Bauen“. Häuser kosten Material, Träger bringen es zur Baustelle.',
    'Stelle Häuser auf und verbinde sie mit Bahnen. Die Beispielfabrik darfst du umbauen.',
    'Du baust allein. Dein Stand bleibt auf diesem Gerät und gilt für alle, die es benutzen.',
    'Zurück in die Stadt kommst du über das Menü.',
  ],
  href: paths.factory,
  online: false,
} as const;

export const DIRECT_GAMES: readonly (typeof FIGURENZAUBER | typeof ECHAZWERK | typeof GEMEINSAME_STADT | typeof MEINE_FABRIK)[] = [FIGURENZAUBER, ECHAZWERK, GEMEINSAME_STADT, MEINE_FABRIK];
